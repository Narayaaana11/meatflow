-- SaaS Marketing Demo Leads & Subscriptions CRM
CREATE TABLE IF NOT EXISTS demo_leads (
  id TEXT PRIMARY KEY,
  shop_name TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  mobile TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  district TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'Landing Page',
  plan_interest TEXT NOT NULL DEFAULT 'Growth ERP',
  status TEXT NOT NULL DEFAULT 'New',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS saas_subscriptions (
  id TEXT PRIMARY KEY,
  shop_name TEXT NOT NULL,
  district TEXT NOT NULL DEFAULT '',
  plan TEXT NOT NULL DEFAULT 'Growth ERP',
  amount INTEGER NOT NULL DEFAULT 1999,
  cycle TEXT NOT NULL DEFAULT 'Monthly',
  payment_method TEXT NOT NULL DEFAULT 'UPI AutoPay',
  status TEXT NOT NULL DEFAULT 'Active',
  next_billing_date TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO demo_leads (id, shop_name, owner_name, mobile, email, city, district, source, plan_interest, status, notes) VALUES
  ('lead-1', 'Godavari Fresh Chicken', 'Venkatesh Rao', '98481 33445', 'venkatesh@godavarimeats.in', 'Rajahmundry', 'East Godavari', 'Landing Page', 'Growth ERP', 'Demo Scheduled', 'Needs 2 counter POS + AP Chicken API sync'),
  ('lead-2', 'Deccan Mutton & Halal', 'Mohammed Irfan', '99490 77881', 'irfan@deccanmutton.in', 'Eluru', 'Eluru', 'Pricing Page', 'Enterprise', 'Trial Active', 'Multi-branch mutton & goat tracking'),
  ('lead-3', 'Kanakadurga Poultry Mart', 'Suresh Babu', '97012 44556', '', 'Tenali', 'Guntur', 'Landing Page', 'Starter Shop', 'New', 'Single counter retail chicken shop'),
  ('lead-4', 'Sri Sai Wholesale Meats', 'Prasad Reddy', '98660 11229', 'prasad@srisaiwholesale.in', 'Tirupati', 'Tirupati', 'Contact Form', 'Growth ERP', 'Converted', 'Converted via UPI AutoPay');

INSERT OR IGNORE INTO saas_subscriptions (id, shop_name, district, plan, amount, cycle, payment_method, status, next_billing_date) VALUES
  ('sub-1', 'Sri Lakshmi Chicken & Mutton', 'NTR District', 'Growth ERP', 1999, 'Monthly', 'UPI AutoPay', 'Active', '03 Jan 2027'),
  ('sub-2', 'Srinivasa Poultry Mart', 'Guntur', 'Growth ERP', 19190, 'Annual', 'Bank Transfer', 'Active', '15 Nov 2027'),
  ('sub-3', 'Sri Sai Wholesale Meats', 'Tirupati', 'Growth ERP', 1999, 'Monthly', 'UPI AutoPay', 'Active', '01 Jan 2027'),
  ('sub-4', 'NTR Mutton House', 'Vijayawada', 'Enterprise', 3999, 'Monthly', 'Card', 'Active', '10 Jan 2027'),
  ('sub-5', 'Amaravati Broilers', 'Guntur', 'Starter Shop', 999, 'Monthly', 'UPI AutoPay', 'Past Due', '28 Nov 2026');
