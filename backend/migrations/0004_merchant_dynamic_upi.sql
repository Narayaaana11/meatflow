-- Multi-provider Merchant Dynamic UPI API config + per-order economics ledger

ALTER TABLE shops ADD COLUMN upi_provider TEXT NOT NULL DEFAULT 'DIRECT_VPA';
ALTER TABLE shops ADD COLUMN upi_merchant_id TEXT NOT NULL DEFAULT '';
ALTER TABLE shops ADD COLUMN upi_api_key TEXT NOT NULL DEFAULT '';
ALTER TABLE shops ADD COLUMN upi_api_secret TEXT NOT NULL DEFAULT '';
ALTER TABLE shops ADD COLUMN upi_salt_index TEXT NOT NULL DEFAULT '1';
ALTER TABLE shops ADD COLUMN upi_webhook_secret TEXT NOT NULL DEFAULT '';
ALTER TABLE shops ADD COLUMN upi_env TEXT NOT NULL DEFAULT 'SANDBOX';
ALTER TABLE shops ADD COLUMN upi_unique_paise INTEGER NOT NULL DEFAULT 0;
ALTER TABLE shops ADD COLUMN platform_fee_per_order REAL NOT NULL DEFAULT 0;

ALTER TABLE payment_intents ADD COLUMN provider TEXT NOT NULL DEFAULT 'DIRECT_VPA';
ALTER TABLE payment_intents ADD COLUMN provider_ref_id TEXT NOT NULL DEFAULT '';
ALTER TABLE payment_intents ADD COLUMN base_amount REAL NOT NULL DEFAULT 0;
ALTER TABLE payment_intents ADD COLUMN payable_amount REAL NOT NULL DEFAULT 0;
ALTER TABLE payment_intents ADD COLUMN mdr_fee REAL NOT NULL DEFAULT 0;
ALTER TABLE payment_intents ADD COLUMN estimated_savings REAL NOT NULL DEFAULT 0;
ALTER TABLE payment_intents ADD COLUMN platform_commission REAL NOT NULL DEFAULT 0;
ALTER TABLE payment_intents ADD COLUMN last_provider_check_at TEXT;
ALTER TABLE payment_intents ADD COLUMN provider_raw_json TEXT NOT NULL DEFAULT '{}';
