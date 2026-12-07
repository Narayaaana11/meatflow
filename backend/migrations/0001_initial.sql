-- MeatFlow ERP + POS Multi-Shop D1 Schema
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS shops (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  mobile TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  state TEXT NOT NULL DEFAULT '',
  district TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  pin TEXT NOT NULL DEFAULT '',
  gstin TEXT NOT NULL DEFAULT '',
  branch TEXT NOT NULL DEFAULT 'Main',
  branches_json TEXT NOT NULL DEFAULT '["Main"]',
  language TEXT NOT NULL DEFAULT 'English (India)',
  receipt_width TEXT NOT NULL DEFAULT '80mm Thermal Printer',
  rules_json TEXT NOT NULL DEFAULT '{"requireAdjustmentReason":true,"warnWeightMismatch":true,"protectShopPrices":true}',
  categories_json TEXT NOT NULL DEFAULT '[]',
  enabled_products_json TEXT NOT NULL DEFAULT '[]',
  operations_json TEXT NOT NULL DEFAULT '[]',
  chicken_api_dismissed INTEGER NOT NULL DEFAULT 0,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  mobile TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (shop_id, mobile)
);

CREATE INDEX IF NOT EXISTS idx_users_mobile ON users(mobile);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  refresh_token_hash TEXT NOT NULL UNIQUE,
  platform TEXT NOT NULL DEFAULT 'web',
  device_name TEXT NOT NULL DEFAULT '',
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS idempotency_keys (
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  idem_key TEXT NOT NULL,
  method TEXT NOT NULL,
  path TEXT NOT NULL,
  status_code INTEGER NOT NULL,
  response_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (shop_id, idem_key, method, path)
);

CREATE TABLE IF NOT EXISTS catalog_items (
  id TEXT NOT NULL,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  category_key TEXT NOT NULL,
  name TEXT NOT NULL,
  retail REAL NOT NULL,
  wholesale REAL NOT NULL,
  bulk REAL,
  stock_kg REAL NOT NULL DEFAULT 0,
  unit TEXT,
  unit_label TEXT NOT NULL DEFAULT '0.00 kg',
  low INTEGER NOT NULL DEFAULT 0,
  image TEXT NOT NULL DEFAULT '/images/chicken-curry-cut.jpg',
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (shop_id, id)
);

CREATE INDEX IF NOT EXISTS idx_catalog_shop_cat ON catalog_items(shop_id, category_key);

CREATE TABLE IF NOT EXISTS cut_inventory (
  id TEXT NOT NULL,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  product TEXT NOT NULL,
  category TEXT NOT NULL,
  opening REAL NOT NULL DEFAULT 0,
  purchased REAL NOT NULL DEFAULT 0,
  processed REAL NOT NULL DEFAULT 0,
  sales REAL NOT NULL DEFAULT 0,
  wastage REAL NOT NULL DEFAULT 0,
  adjustments REAL NOT NULL DEFAULT 0,
  available REAL NOT NULL DEFAULT 0,
  reorder REAL NOT NULL DEFAULT 5,
  image TEXT NOT NULL DEFAULT '/images/chicken-curry-cut.jpg',
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (shop_id, id)
);

CREATE TABLE IF NOT EXISTS livestock (
  id TEXT NOT NULL,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  short_id TEXT NOT NULL,
  category TEXT NOT NULL,
  breed TEXT NOT NULL,
  weight REAL NOT NULL,
  rate REAL NOT NULL,
  supplier TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Available',
  date TEXT NOT NULL,
  image TEXT NOT NULL DEFAULT '/images/live-chicken.jpg',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (shop_id, id)
);

CREATE TABLE IF NOT EXISTS customer_orders (
  id TEXT NOT NULL,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  customer TEXT NOT NULL,
  type TEXT NOT NULL,
  items TEXT NOT NULL,
  summary TEXT NOT NULL,
  total REAL NOT NULL,
  advance REAL NOT NULL DEFAULT 0,
  balance REAL NOT NULL DEFAULT 0,
  schedule TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Confirmed',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (shop_id, id)
);

CREATE TABLE IF NOT EXISTS purchase_orders (
  id TEXT NOT NULL,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  supplier TEXT NOT NULL,
  product TEXT NOT NULL,
  units INTEGER NOT NULL,
  expected_wt REAL NOT NULL,
  received_wt REAL NOT NULL DEFAULT 0,
  rate REAL NOT NULL,
  value REAL NOT NULL,
  delivery TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending',
  terms TEXT NOT NULL DEFAULT 'Pay on Delivery',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (shop_id, id)
);

CREATE TABLE IF NOT EXISTS stock_ledger (
  id TEXT NOT NULL,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  datetime TEXT NOT NULL,
  ref TEXT NOT NULL,
  product TEXT NOT NULL,
  type TEXT NOT NULL,
  category TEXT NOT NULL,
  change TEXT NOT NULL,
  balance TEXT NOT NULL,
  user_name TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (shop_id, id)
);

CREATE TABLE IF NOT EXISTS market_rates (
  id TEXT NOT NULL,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  product TEXT NOT NULL,
  sub TEXT NOT NULL DEFAULT '',
  market_ref REAL NOT NULL,
  prev_ref REAL NOT NULL,
  delta TEXT NOT NULL DEFAULT '0',
  source TEXT NOT NULL DEFAULT '',
  data_status TEXT NOT NULL DEFAULT 'Manual',
  shop_retail REAL NOT NULL,
  shop_wholesale REAL NOT NULL,
  synced_at TEXT NOT NULL,
  is_chicken_api INTEGER NOT NULL DEFAULT 0,
  image TEXT NOT NULL DEFAULT '/images/chicken-curry-cut.jpg',
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (shop_id, id)
);

CREATE TABLE IF NOT EXISTS customers (
  id TEXT NOT NULL,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  mobile TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'Retail',
  orders INTEGER NOT NULL DEFAULT 0,
  total_purchases REAL NOT NULL DEFAULT 0,
  pending REAL NOT NULL DEFAULT 0,
  last_purchase TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (shop_id, id)
);

CREATE TABLE IF NOT EXISTS suppliers (
  id TEXT NOT NULL,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  contact TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '',
  total_purchases REAL NOT NULL DEFAULT 0,
  paid REAL NOT NULL DEFAULT 0,
  payable REAL NOT NULL DEFAULT 0,
  last_purchase TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Active',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (shop_id, id)
);

CREATE TABLE IF NOT EXISTS transactions (
  txn_id TEXT NOT NULL,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  invoice_id TEXT NOT NULL,
  customer TEXT NOT NULL,
  product TEXT NOT NULL,
  detail TEXT NOT NULL,
  type TEXT NOT NULL,
  method TEXT NOT NULL,
  bill_value REAL NOT NULL,
  collected REAL NOT NULL,
  datetime TEXT NOT NULL,
  date TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (shop_id, txn_id)
);

CREATE TABLE IF NOT EXISTS processing_history (
  id TEXT NOT NULL,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  category TEXT NOT NULL,
  units INTEGER NOT NULL,
  input_kg REAL NOT NULL,
  output_kg REAL NOT NULL,
  yield_pct REAL NOT NULL,
  operator TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (shop_id, id)
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT NOT NULL,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  badge TEXT NOT NULL,
  tone TEXT NOT NULL,
  title TEXT NOT NULL,
  desc TEXT NOT NULL,
  action_label TEXT NOT NULL,
  action_path TEXT NOT NULL,
  read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (shop_id, id)
);

CREATE TABLE IF NOT EXISTS permissions (
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  label TEXT NOT NULL,
  owner_allowed INTEGER NOT NULL DEFAULT 1,
  admin_allowed INTEGER NOT NULL DEFAULT 1,
  cashier_allowed INTEGER NOT NULL DEFAULT 0,
  inventory_mgr_allowed INTEGER NOT NULL DEFAULT 0,
  processor_allowed INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (shop_id, key)
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id TEXT NOT NULL,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  time TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (shop_id, id)
);
