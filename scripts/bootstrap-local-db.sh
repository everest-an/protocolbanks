#!/usr/bin/env bash
# 一键引导本地隔离库到可登录状态（R1）。
# 用法：
#   scripts/bootstrap-local-db.sh --container NAME [--port 5453]   # 新建空容器并全量引导
#   scripts/bootstrap-local-db.sh --db-url postgresql://...        # 引导既有空库（需本地 psql）
# 可选：--no-seed 跳过种子；--skip-prisma 跳过 prisma db push。
# 序：prisma db push → tradefi/paper SQL（帧7 验证序）→ 自包含认证 DDL → 种子 → 验收断言。
set -euo pipefail
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONTAINER_NAME="" PORT=5453 DB_URL="" NO_SEED=0 SKIP_PRISMA=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --container) CONTAINER_NAME="$2"; shift 2 ;;
    --port) PORT="$2"; shift 2 ;;
    --db-url) DB_URL="$2"; shift 2 ;;
    --no-seed) NO_SEED=1; shift ;;
    --skip-prisma) SKIP_PRISMA=1; shift ;;
    *) echo "unknown arg: $1" >&2; exit 2 ;;
  esac
done

if [[ -n "$CONTAINER_NAME" ]]; then
  docker rm -f "$CONTAINER_NAME" >/dev/null 2>&1 || true
  docker run -d --name "$CONTAINER_NAME" \
    -p "127.0.0.1:${PORT}:5432" \
    -e POSTGRES_PASSWORD=tradefi -e POSTGRES_DB=tradefi \
    postgres:16-alpine >/dev/null
  DB_URL="postgresql://postgres:tradefi@127.0.0.1:${PORT}/tradefi"
  echo "[bootstrap] container ${CONTAINER_NAME} up at ${DB_URL}"
fi
[[ -n "$DB_URL" ]] || { echo "need --container or --db-url" >&2; exit 2; }
DB_NAME="$(printf '%s' "$DB_URL" | sed -E 's|.*/([^/?]+)(\?.*)?$|\1|')"

psql_run() {
  if [[ -n "$CONTAINER_NAME" ]]; then
    docker exec -i "$CONTAINER_NAME" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d "$DB_NAME"
  else
    psql -X -q -v ON_ERROR_STOP=1 "$DB_URL"
  fi
}

if [[ -n "$CONTAINER_NAME" ]]; then
  for _ in $(seq 1 30); do
    docker exec "$CONTAINER_NAME" pg_isready -U postgres -q && break
    sleep 1
  done
  docker exec "$CONTAINER_NAME" pg_isready -U postgres -q || { echo "postgres not ready" >&2; exit 1; }
fi

echo "[bootstrap] step 1/5: prisma db push"
if [[ "$SKIP_PRISMA" -eq 0 ]]; then
  ( cd "$REPO_ROOT" && \
    DATABASE_URL="$DB_URL" DIRECT_DATABASE_URL="$DB_URL" \
    pnpm exec prisma db push >/dev/null )
fi

echo "[bootstrap] step 2/5: tradefi/paper SQL（帧7 验证序）"
for f in tradefi-b1 tradefi-budget tradefi-bugA-release tradefi-r2-channel tradefi-follows tradefi-signals \
         paper-ledger-b3 paper-fee-entry paper-http-entry paper-reconciliation \
         paper-sim-market paper-journal-valuation tradefi-chain-txs tradefi-r4-reversals tradefi-statement \
         tradefi-h1-feed-status; do
  psql_run < "$REPO_ROOT/scripts/${f}.sql" >/dev/null || { echo "FAILED at ${f}.sql" >&2; exit 1; }
done

echo "[bootstrap] step 3/5: 自包含认证 DDL"
psql_run < "$REPO_ROOT/scripts/local-auth-tables.sql" >/dev/null

if [[ "$NO_SEED" -eq 0 ]]; then
  echo "[bootstrap] step 4/5: 种子（A/B/C + 会话 + 预算 + 策略 + tick）"
  psql_run < "$REPO_ROOT/scripts/seed-tradefi-local.sql" >/dev/null
else
  echo "[bootstrap] step 4/5: --no-seed 跳过"
fi

echo "[bootstrap] step 5/5: 验收断言"
psql_run < "$REPO_ROOT/scripts/verify-local-bootstrap.sql"

cat <<EOF

[bootstrap] OK — 可登录验证：
  curl -s -H 'Cookie: pb_session=isolated-test-session-a' "${DB_URL%/*}/../../api" >/dev/null
  # 或起 dev 后： curl -H 'Cookie: pb_session=isolated-test-session-a' http://127.0.0.1:<port>/api/tradefi/v1/portfolio
EOF
