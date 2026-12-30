-- R2 渠道归属：follow 记录其确认时的渠道标识（可空；白名单校验在服务端应用层）。
-- 只加列，不改既有语义；NULL=无渠道（分账归平台，帧7 原样）。
BEGIN;
ALTER TABLE tradefi_budget.follows ADD COLUMN IF NOT EXISTS channel_ref text;
COMMIT;
