# Paper ledger B3 slice evidence

Scope: isolated paper bookkeeping only; not B3 completion. USDT and BTC quantities are integer minimum units (6 and 8 decimals respectively). Fill amounts are supplied as already calculated units; no floating-point price calculation occurs here. Account initialization is insert-only. The four entries per fill balance independently for each asset against a paper clearing book. No real funds are touched.

Security boundary: `p_owner` must be derived by a trusted server from an authenticated session, never from request input. SQL functions execute with caller privileges; this slice does not provision database roles, RLS, API/session integration, or prevent a database user with direct table access from bypassing the functions. Restrict database privileges before integration. The schema itself does not prove the database is physically dedicated to paper data; apply only to a dedicated paper database.

Not implemented: fees (including the specified replay's 2 bps), fee revenue, payables, allocation, reconciliation, reservations, order state, or real/testnet settlement. Opening balances are simulation seeds, not journaled transfers. No API integration is provided.

Local evidence (no .env or network):

- `docker exec tradefi-sol-test-db createdb -U postgres tradefi_sol_paper_ledger_b3_20261230`: success; newly created database, retained for inspection.
- `docker exec -i tradefi-sol-test-db psql -X -U postgres -d tradefi_sol_paper_ledger_b3_20261230 < __tests__/tradefi/paper-ledger.test.sql` before implementation: exit 3, schema `paper_ledger` missing.
- `docker exec -i tradefi-sol-test-db psql -X -v ON_ERROR_STOP=1 -U postgres -d tradefi_sol_paper_ledger_b3_20261230 < scripts/paper-ledger-b3.sql`: success.
- Repeat the test command above: exit 0; checks exact balances, per-asset balance, replay, conflicting replay, ownership mismatch, rejected short sale and rollback.
- `seq 1 10 | xargs -P 10 -I '{}' docker exec tradefi-sol-test-db psql -X -q -v ON_ERROR_STOP=1 -U postgres -d tradefi_sol_paper_ledger_b3_20261230 -c "SELECT paper_ledger.record_fill('alice','alice-account','sim','venue-account','concurrent-1','sell',50000,55000000)"`: exit 0, all ten returned fill id 5. A subsequent PostgreSQL DO assertion confirmed one fill, eight total entries, per-asset balancing, and Alice balances 50000 BTC units and 955000000 USDT units.

Independent rerun: created fresh isolated database `tradefi_sol_verify_paper_1229`, applied `scripts/paper-ledger-b3.sql` and ran `__tests__/tradefi/paper-ledger.test.sql` using `docker exec -i ... psql -X -v ON_ERROR_STOP=1`; all three commands exited 0. The test is stateful and intended for a newly created isolated database, not an existing or reset database. Identity sequence gaps after rejected transactions are expected.
