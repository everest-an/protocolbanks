# X handle rename: `@0xPrococolBank` → `@0xProtocolBank`

## Why

- `@0xProtocolBank` currently returns **404 / User Not Found** on X (checked 2026-12-06). It is available.
- The live account is `@0xPrococolBank` — a typo (missing `t`) that is hard to read, hard to search, and inconsistent with the brand.
- The account has **6 followers and 10 posts**. This is the cheapest moment to fix it. Waiting makes the migration more expensive.
- The X API token is tied to the account ID, not the handle, so the existing credentials keep working after the rename.

## Do it manually (X API cannot change the username)

1. Sign in to X as the ProtocolBANKS account.
2. Settings and privacy → Your account → Account information → **Change your username**.
3. Enter `0xProtocolBank` (no underscore, no extra letters).
4. Confirm. X may hold the old handle for a period; that is fine.
5. Update the profile name to `ProtocolBANKS` if it is not already.

## After the rename, update every reference

Search the repo for `0xPrococolBank` and replace with `0xProtocolBank`:

- [ ] `components/footer.tsx`
- [ ] `app/contact/page.tsx`
- [ ] `scripts/post-x-image.ts` (display URL only)
- [ ] `docs/growth/x-agent/config.json` → `x.handle`
- [ ] `README.md`
- [ ] `SUPPORT.md`
- [ ] `docs/growth/*` copy decks
- [ ] DoraHacks project page (currently lists `@0xProtocolBank` — it will finally be correct)
- [ ] Any TG/Discord pinned messages that mention the old handle

## Verify

- Open `https://x.com/0xProtocolBank` and confirm it is the ProtocolBANKS profile.
- Open `https://x.com/0xPrococolBank` and confirm it redirects or shows the old handle as unavailable.
- Post one test from the API after the rename (once credits are topped up) and check the returned URL uses the new handle.

## If you decide not to rename

Keep the current handle, but add a line in the bio or pinned post: “handle has a typo; the account is real.” The website and docs already point to the correct live handle. Do not create a second account with the correct handle unless you are ready to migrate the audience and the API credentials.
