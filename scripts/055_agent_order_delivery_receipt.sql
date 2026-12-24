-- Verifiable delivery receipts (AER-1) attached to an agent order delivery.
-- Stores the normalized receipt + verification result; NULL means legacy
-- self-reported deliveryHash only.
ALTER TABLE "agent_orders" ADD COLUMN IF NOT EXISTS "delivery_receipt" JSONB;
