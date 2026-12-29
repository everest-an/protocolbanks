// SPDX-License-Identifier: GPL-3.0-only
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/// @notice Local-only settlement ledger for one six-decimal test token.
contract LocalSettlement {
    using SafeERC20 for IERC20;

    uint256 public constant MAX_ENTRIES = 20;
    uint8 public constant tokenDecimals = 6;

    struct Entitlement {
        address recipient;
        uint256 amountUnits;
        bool published;
        bool claimed;
    }

    IERC20 public immutable token;
    address public immutable multisig;
    address public immutable approvedTestVault;
    uint256 public immutable networkChainId;
    string public version;

    bool public publicationPaused;
    uint256 public batchCount;
    uint256 public totalLocked;
    uint256 public totalPaid;
    uint256 public totalFunded;

    mapping(bytes32 => Entitlement) public entitlements;
    mapping(bytes32 => bool) public seenEntitlements;
    mapping(bytes32 => bool) public seenBatches;

    event Funded(address indexed vault, uint256 amountUnits);
    event Published(bytes32 indexed batchId, uint256 amountUnits, uint256 entryCount);
    event EntitlementPublished(bytes32 indexed batchId, bytes32 indexed entitlementId, address indexed recipient, uint256 amountUnits);
    event Paid(bytes32 indexed entitlementId, address indexed recipient, uint256 amountUnits);
    event PublicationPaused();
    event PublicationResumed();

    error OnlyMultisig();
    error OnlyApprovedVault();
    error InvalidAddress();
    error InvalidTokenDecimals();
    error InvalidVersion();
    error EmptyBatch();
    error TooManyEntries();
    error DuplicateBatch();
    error DuplicateEntitlement(bytes32 entitlementId);
    error InvalidEntitlement();
    error InsufficientFunds(uint256 required, uint256 available);
    error PublicationPausedError();
    error AlreadyClaimed();
    error UnknownEntitlement();

    constructor(address token_, address multisig_, address vault_, string memory version_) {
        if (token_ == address(0) || multisig_ == address(0) || vault_ == address(0)) {
            revert InvalidAddress();
        }
        if (bytes(version_).length == 0) revert InvalidVersion();
        if (IERC20Metadata(token_).decimals() != tokenDecimals) revert InvalidTokenDecimals();

        token = IERC20(token_);
        multisig = multisig_;
        approvedTestVault = vault_;
        networkChainId = block.chainid;
        version = version_;
    }

    function availableFunds() public view returns (uint256) {
        return totalFunded - totalLocked;
    }

    function fund(uint256 amountUnits) external {
        if (msg.sender != approvedTestVault) revert OnlyApprovedVault();
        uint256 beforeBalance = token.balanceOf(address(this));
        token.safeTransferFrom(msg.sender, address(this), amountUnits);
        require(token.balanceOf(address(this)) == beforeBalance + amountUnits, "incompatible token");
        totalFunded += amountUnits;
        emit Funded(msg.sender, amountUnits);
    }

    function publish(bytes32 batchId, EntitlementInput[] calldata entries) external {
        if (msg.sender != multisig) revert OnlyMultisig();
        if (publicationPaused) revert PublicationPausedError();
        if (entries.length == 0) revert EmptyBatch();
        if (entries.length > MAX_ENTRIES) revert TooManyEntries();
        if (seenBatches[batchId]) revert DuplicateBatch();

        uint256 batchAmount;
        for (uint256 i; i < entries.length; ++i) {
            EntitlementInput calldata item = entries[i];
            if (item.entitlementId == bytes32(0) || item.recipient == address(0) || item.amountUnits == 0) {
                revert InvalidEntitlement();
            }
            if (seenEntitlements[item.entitlementId]) revert DuplicateEntitlement(item.entitlementId);
            seenEntitlements[item.entitlementId] = true;
            batchAmount += item.amountUnits;
        }
        uint256 available = availableFunds();
        if (batchAmount > available) revert InsufficientFunds(batchAmount, available);

        seenBatches[batchId] = true;
        for (uint256 i; i < entries.length; ++i) {
            EntitlementInput calldata item = entries[i];
            entitlements[item.entitlementId] = Entitlement(item.recipient, item.amountUnits, true, false);
            emit EntitlementPublished(batchId, item.entitlementId, item.recipient, item.amountUnits);
        }
        totalLocked += batchAmount;
        ++batchCount;
        emit Published(batchId, batchAmount, entries.length);
    }

    function claim(bytes32 entitlementId) external {
        Entitlement storage item = entitlements[entitlementId];
        if (!item.published) revert UnknownEntitlement();
        if (item.claimed) revert AlreadyClaimed();

        item.claimed = true;
        totalPaid += item.amountUnits;
        token.safeTransfer(item.recipient, item.amountUnits);
        emit Paid(entitlementId, item.recipient, item.amountUnits);
    }

    function pausePublication() external {
        if (msg.sender != multisig) revert OnlyMultisig();
        publicationPaused = true;
        emit PublicationPaused();
    }

    function resumePublication() external {
        if (msg.sender != multisig) revert OnlyMultisig();
        publicationPaused = false;
        emit PublicationResumed();
    }

    struct EntitlementInput {
        bytes32 entitlementId;
        address recipient;
        uint256 amountUnits;
    }
}

interface IERC20Metadata {
    function decimals() external view returns (uint8);
}
