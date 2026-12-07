-- 0002: Complete end-to-end branches, itemized transactions, and held bills (schema only, zero seed data)
ALTER TABLE transactions ADD COLUMN branch TEXT NOT NULL DEFAULT 'Main Counter';
ALTER TABLE transactions ADD COLUMN discount REAL NOT NULL DEFAULT 0;
ALTER TABLE transactions ADD COLUMN notes TEXT NOT NULL DEFAULT '';
ALTER TABLE transactions ADD COLUMN items_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE transactions ADD COLUMN created_iso TEXT NOT NULL DEFAULT '';

ALTER TABLE customer_orders ADD COLUMN branch TEXT NOT NULL DEFAULT 'Main Counter';
ALTER TABLE purchase_orders ADD COLUMN branch TEXT NOT NULL DEFAULT 'Main Counter';
ALTER TABLE stock_ledger ADD COLUMN branch TEXT NOT NULL DEFAULT 'Main Counter';
ALTER TABLE processing_history ADD COLUMN branch TEXT NOT NULL DEFAULT 'Main Counter';

CREATE TABLE IF NOT EXISTS held_bills (
  id TEXT NOT NULL,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  branch TEXT NOT NULL DEFAULT 'Main Counter',
  label TEXT NOT NULL DEFAULT 'Held Bill',
  customer_name TEXT NOT NULL DEFAULT 'Walk-in Customer',
  price_tier TEXT NOT NULL DEFAULT 'retail',
  items_json TEXT NOT NULL DEFAULT '[]',
  discount REAL NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (shop_id, id)
);
