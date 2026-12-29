-- 本地自包含认证表 DDL（仅本地开发/隔离容器；不建 RLS，禁止用于生产）。
-- 背景：scripts/005-auth-tables.sql 依赖 Supabase auth schema（auth.uid()），
-- prisma db push 又不覆盖裸 SQL 访问的 auth_sessions，导致空库无法登录。
-- embedded_wallets / auth_users 正常由 prisma db push 创建；这里 IF NOT EXISTS
-- 兜底，使本文件在无 prisma 的裸容器里也可独立使用。
BEGIN;
CREATE TABLE IF NOT EXISTS auth_users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE,
  email_verified BOOLEAN DEFAULT FALSE,
  wallet_address TEXT,
  has_wallet BOOLEAN DEFAULT FALSE,
  google_id TEXT UNIQUE,
  apple_id TEXT UNIQUE,
  onboarding_completed BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS embedded_wallets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  address TEXT NOT NULL,
  wallet_address TEXT,
  server_share TEXT,
  server_iv TEXT,
  server_share_encrypted TEXT,
  server_share_iv TEXT,
  encrypted_share TEXT,
  encrypted_share_b TEXT,
  recovery_share TEXT,
  recovery_iv TEXT,
  recovery_hash TEXT,
  share_c_hash TEXT,
  encrypted_key_share TEXT,
  salt TEXT,
  chain_type TEXT DEFAULT 'EVM',
  is_primary BOOLEAN DEFAULT TRUE,
  derivation_path TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS embedded_wallets_user_id_idx ON embedded_wallets(user_id);
CREATE INDEX IF NOT EXISTS embedded_wallets_address_idx ON embedded_wallets(address);

-- 会话表：lib/auth/session.ts 裸 SQL 的唯一载体；token 只存 sha256 哈希。
CREATE TABLE IF NOT EXISTS auth_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  session_token_hash TEXT NOT NULL UNIQUE,
  device_fingerprint TEXT,
  ip_address TEXT,
  user_agent TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  last_active_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS auth_sessions_user_id_idx ON auth_sessions(user_id);
CREATE INDEX IF NOT EXISTS auth_sessions_expires_at_idx ON auth_sessions(expires_at);
COMMIT;
