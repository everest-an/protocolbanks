import { expect } from "chai";
import { ethers } from "hardhat";

describe("LocalSettlement C1", () => {
  const ONE_USDT = 1_000_000n;

  async function deploy() {
    const [multisig, vault, author, channel, recipient, other] = await ethers.getSigners();
    const token = await (await ethers.getContractFactory("SettlementToken")).deploy();
    const settlement = await (
      await ethers.getContractFactory("LocalSettlement")
    ).deploy(await token.getAddress(), multisig.address, vault.address, "c1-local");
    await token.mint(vault.address, 100_000n * ONE_USDT);
    return { multisig, vault, author, channel, recipient, other, token, settlement };
  }

  function entry(entitlementId: string, recipient: string, amount: bigint) {
    return { entitlementId, recipient, amountUnits: amount };
  }

  it("records fixed six-decimal metadata and accepts funding only from the approved vault", async () => {
    const ctx = await deploy();

    expect(await ctx.settlement.token()).to.equal(await ctx.token.getAddress());
    expect(await ctx.settlement.tokenDecimals()).to.equal(6);
    expect(await ctx.settlement.multisig()).to.equal(ctx.multisig.address);
    expect(await ctx.settlement.approvedTestVault()).to.equal(ctx.vault.address);
    expect(await ctx.settlement.version()).to.equal("c1-local");

    await ctx.token.connect(ctx.vault).approve(await ctx.settlement.getAddress(), 42_000n);
    await expect(ctx.settlement.connect(ctx.vault).fund(42_000n))
      .to.emit(ctx.settlement, "Funded")
      .withArgs(ctx.vault.address, 42_000n);
    expect(await ctx.settlement.availableFunds()).to.equal(42_000n);
    await expect(ctx.settlement.connect(ctx.other).fund(1n)).to.be.revertedWithCustomError(
      ctx.settlement,
      "OnlyApprovedVault",
    );
  });

  it("publishes an approved batch and claims each locked recipient once", async () => {
    const ctx = await deploy();
    const authorAmount = 12_600n;
    const channelAmount = 6_300n;
    const batchId = ethers.id("batch-1");
    const authorEntitlement = ethers.id("author-entitlement");
    const channelEntitlement = ethers.id("channel-entitlement");

    await ctx.token.connect(ctx.vault).approve(await ctx.settlement.getAddress(), 18_900n);
    await ctx.settlement.connect(ctx.vault).fund(18_900n);
    await expect(
      ctx.settlement.connect(ctx.multisig).publish(batchId, [
        entry(authorEntitlement, ctx.author.address, authorAmount),
        entry(channelEntitlement, ctx.channel.address, channelAmount),
      ]),
    )
      .to.emit(ctx.settlement, "Published")
      .withArgs(batchId, 18_900n, 2);

    await expect(ctx.settlement.connect(ctx.other).claim(authorEntitlement))
      .to.emit(ctx.settlement, "Paid")
      .withArgs(authorEntitlement, ctx.author.address, authorAmount);
    expect(await ctx.token.balanceOf(ctx.author.address)).to.equal(authorAmount);
    await expect(ctx.settlement.connect(ctx.other).claim(authorEntitlement)).to.be.revertedWithCustomError(
      ctx.settlement,
      "AlreadyClaimed",
    );
    await ctx.settlement.connect(ctx.channel).claim(channelEntitlement);
    expect(await ctx.token.balanceOf(ctx.channel.address)).to.equal(channelAmount);
    expect(await ctx.settlement.totalPaid()).to.equal(authorAmount + channelAmount);
  });

  it("rejects duplicate entitlement ids, over-sized batches, and unfunded batches atomically", async () => {
    const ctx = await deploy();
    const batchId = ethers.id("batch-rejected");
    const entitlement = ethers.id("same-entitlement");
    const item = entry(entitlement, ctx.recipient.address, 1n);
    await ctx.token.connect(ctx.vault).approve(await ctx.settlement.getAddress(), 1n);
    await ctx.settlement.connect(ctx.vault).fund(1n);

    await expect(ctx.settlement.connect(ctx.multisig).publish(batchId, [item, item])).to.be.revertedWithCustomError(
      ctx.settlement,
      "DuplicateEntitlement",
    );
    expect(await ctx.settlement.batchCount()).to.equal(0);

    const tooMany = Array.from({ length: 21 }, (_, i) =>
      entry(ethers.id(`entitlement-${i}`), ctx.recipient.address, 1n),
    );
    await expect(ctx.settlement.connect(ctx.multisig).publish(batchId, tooMany)).to.be.revertedWithCustomError(
      ctx.settlement,
      "TooManyEntries",
    );

    await expect(
      ctx.settlement.connect(ctx.multisig).publish(batchId, [entry(ethers.id("unfunded"), ctx.recipient.address, 2n)]),
    ).to.be.revertedWithCustomError(ctx.settlement, "InsufficientFunds");
  });

  it("emits each published entitlement for replay and accounts for two independent batches", async () => {
    const ctx = await deploy();
    const id1 = ethers.id("source-1-author");
    const id2 = ethers.id("source-1-channel");
    const id3 = ethers.id("source-2-author");
    await ctx.token.connect(ctx.vault).approve(await ctx.settlement.getAddress(), 31_500n);
    await ctx.settlement.connect(ctx.vault).fund(31_500n);
    await expect(ctx.settlement.connect(ctx.multisig).publish(ethers.id("source-1"), [
      entry(id1, ctx.author.address, 12_600n), entry(id2, ctx.channel.address, 6_300n),
    ])).to.emit(ctx.settlement, "EntitlementPublished").withArgs(ethers.id("source-1"), id1, ctx.author.address, 12_600n);
    await ctx.settlement.connect(ctx.multisig).publish(ethers.id("source-2"), [entry(id3, ctx.author.address, 12_600n)]);
    await ctx.settlement.claim(id1);
    await ctx.settlement.claim(id2);
    await ctx.settlement.claim(id3);
    expect(await ctx.token.balanceOf(ctx.author.address)).to.equal(25_200n);
    expect(await ctx.token.balanceOf(ctx.channel.address)).to.equal(6_300n);
    expect(await ctx.settlement.totalPaid()).to.equal(31_500n);
    expect(await ctx.settlement.totalLocked()).to.equal(31_500n);
  });

  it("ignores unsolicited transfers and prevents cross-batch reuse of funding or entitlement ids", async () => {
    const ctx = await deploy();
    const id = ethers.id("global-entitlement");
    const target = await ctx.settlement.getAddress();
    await ctx.token.mint(ctx.other.address, 100n);
    await ctx.token.connect(ctx.other).transfer(target, 100n);
    await expect(ctx.settlement.connect(ctx.multisig).publish(ethers.id("unfunded-batch"), [
      entry(id, ctx.recipient.address, 1n),
    ])).to.be.revertedWithCustomError(ctx.settlement, "InsufficientFunds");
    await ctx.token.connect(ctx.vault).approve(target, 10n);
    await ctx.settlement.connect(ctx.vault).fund(10n);
    await expect(ctx.settlement.connect(ctx.other).publish(ethers.id("unauthorized"), [
      entry(id, ctx.recipient.address, 1n),
    ])).to.be.revertedWithCustomError(ctx.settlement, "OnlyMultisig");
    await ctx.settlement.connect(ctx.multisig).publish(ethers.id("first"), [entry(id, ctx.recipient.address, 10n)]);
    await expect(ctx.settlement.connect(ctx.multisig).publish(ethers.id("second"), [
      entry(ethers.id("distinct"), ctx.recipient.address, 1n),
    ])).to.be.revertedWithCustomError(ctx.settlement, "InsufficientFunds");
    await expect(ctx.settlement.connect(ctx.multisig).publish(ethers.id("second"), [
      entry(id, ctx.recipient.address, 1n),
    ])).to.be.revertedWithCustomError(ctx.settlement, "DuplicateEntitlement");
    expect(await ctx.settlement.totalLocked()).to.equal(10n);
    expect(await ctx.settlement.totalFunded()).to.equal(10n);
  });

  it("rolls back a failed transfer and pays once on recovery", async () => {
    const ctx = await deploy();
    const id = ethers.id("recoverable");
    await ctx.token.connect(ctx.vault).approve(await ctx.settlement.getAddress(), 3n);
    await ctx.settlement.connect(ctx.vault).fund(3n);
    await ctx.settlement.connect(ctx.multisig).publish(ethers.id("recoverable-batch"), [entry(id, ctx.recipient.address, 3n)]);
    await ctx.token.setFailTransfers(true);
    await expect(ctx.settlement.claim(id)).to.be.reverted;
    expect((await ctx.settlement.entitlements(id)).claimed).to.equal(false);
    expect(await ctx.settlement.totalPaid()).to.equal(0);
    await ctx.token.setFailTransfers(false);
    await ctx.settlement.claim(id);
    for (let i = 0; i < 10; i++) {
      await expect(ctx.settlement.claim(id)).to.be.revertedWithCustomError(ctx.settlement, "AlreadyClaimed");
    }
    expect(await ctx.token.balanceOf(ctx.recipient.address)).to.equal(3n);
    expect(await ctx.settlement.totalPaid()).to.equal(3n);
  });

  it("rejects a token with incompatible decimals", async () => {
    const [multisig, vault] = await ethers.getSigners();
    const token = await (await ethers.getContractFactory("MockERC20")).deploy("Wrong decimals", "BAD");
    const factory = await ethers.getContractFactory("LocalSettlement");
    await expect(factory.deploy(await token.getAddress(), multisig.address, vault.address, "c1-local"))
      .to.be.revertedWithCustomError(factory, "InvalidTokenDecimals");
  });

  it("allows existing claims while publication is paused and rejects new publication", async () => {
    const ctx = await deploy();
    const entitlement = ethers.id("pause-entitlement");
    await ctx.token.connect(ctx.vault).approve(await ctx.settlement.getAddress(), 1n);
    await ctx.settlement.connect(ctx.vault).fund(1n);
    await ctx.settlement.connect(ctx.multisig).publish(ethers.id("pause-batch"), [
      entry(entitlement, ctx.recipient.address, 1n),
    ]);
    await ctx.settlement.connect(ctx.multisig).pausePublication();

    await expect(ctx.settlement.connect(ctx.multisig).publish(ethers.id("new-batch"), [
      entry(ethers.id("new-entitlement"), ctx.recipient.address, 1n),
    ])).to.be.revertedWithCustomError(ctx.settlement, "PublicationPausedError");
    await expect(ctx.settlement.connect(ctx.other).claim(entitlement)).to.not.be.reverted;
  });
});
