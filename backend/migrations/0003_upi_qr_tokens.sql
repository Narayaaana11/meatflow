-- 0003: UPI QR payment intents and Cutter Queue pickup tokens
ALTER TABLE shops ADD COLUMN upi_vpa TEXT NOT NULL DEFAULT '';
ALTER TABLE shops ADD COLUMN upi_payee_name TEXT NOT NULL DEFAULT '';
ALTER TABLE shops ADD COLUMN auto_print_upi INTEGER NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS payment_intents (
  id TEXT NOT NULL,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  branch TEXT NOT NULL DEFAULT 'Main Counter',
  customer_name TEXT NOT NULL DEFAULT 'Walk-in Customer',
  items_json TEXT NOT NULL DEFAULT '[]',
  discount REAL NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  animal_ids_json TEXT NOT NULL DEFAULT '[]',
  amount REAL NOT NULL,
  upi_vpa TEXT NOT NULL,
  upi_uri TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING',
  utr_ref TEXT NOT NULL DEFAULT '',
  invoice_id TEXT NOT NULL DEFAULT '',
  txn_id TEXT NOT NULL DEFAULT '',
  token_id TEXT NOT NULL DEFAULT '',
  token_code TEXT NOT NULL DEFAULT '',
  expires_at TEXT NOT NULL,
  paid_at TEXT,
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (shop_id, id)
);

CREATE INDEX IF NOT EXISTS idx_payment_intents_status ON payment_intents(shop_id, status);

CREATE TABLE IF NOT EXISTS cutter_tokens (
  id TEXT NOT NULL,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  branch TEXT NOT NULL DEFAULT 'Main Counter',
  token_code TEXT NOT NULL,
  pickup_secret TEXT NOT NULL,
  invoice_id TEXT NOT NULL,
  txn_id TEXT NOT NULL,
  payment_intent_id TEXT,
  customer_name TEXT NOT NULL DEFAULT 'Walk-in Customer',
  items_json TEXT NOT NULL DEFAULT '[]',
  total_amount REAL NOT NULL DEFAULT 0,
  payment_mode TEXT NOT NULL DEFAULT 'UPI',
  cutter_status TEXT NOT NULL DEFAULT 'QUEUED',
  called_at TEXT,
  handed_over_at TEXT,
  handed_over_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (shop_id, id)
);

CREATE INDEX IF NOT EXISTS idx_cutter_tokens_status ON cutter_tokens(shop_id, cutter_status);
CREATE INDEX IF NOT EXISTS idx_cutter_tokens_code ON cutter_tokens(shop_id, token_code);
