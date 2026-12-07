-- Optional demo seed for automated tests and demo mode
INSERT OR IGNORE INTO shops (
  id, name, owner_name, mobile, email, address, state, district, city, pin, gstin,
  branch, branches_json, language, receipt_width, rules_json, categories_json,
  enabled_products_json, operations_json, chicken_api_dismissed, is_demo
) VALUES (
  'shop-demo-srilakshmi',
  'Sri Lakshmi Chicken & Mutton',
  'Ramesh Babu',
  '98480 22334',
  'owner@srilakshmimeats.in',
  '42-1-18, Benz Circle Main Road',
  'Andhra Pradesh',
  'NTR District',
  'Vijayawada',
  '520010',
  '37AABCS1429B1Z5',
  'Benz Circle (Main)',
  '["Benz Circle (Main)","Patamata Wholesale Yard"]',
  'English (India)',
  '80mm Thermal Printer',
  '{"requireAdjustmentReason":true,"warnWeightMismatch":true,"protectShopPrices":true}',
  '["Poultry","Chicken","Mutton","Goat","Sheep","Fish & Seafood","Pork","Beef / Buffalo","Wholesale meat","Retail meat"]',
  '[]',
  '["Retail billing","Wholesale billing","Livestock sales","Processing","UPI","Cash","Credit billing"]',
  0,
  1
);

INSERT OR IGNORE INTO users (id, shop_id, name, mobile, email, role, password_hash, password_salt) VALUES
  ('usr-demo-owner', 'shop-demo-srilakshmi', 'Ramesh Babu', '98480 22334', 'owner@srilakshmimeats.in', 'Owner', '1b17a633aad756e896209dc4f787b982676e7c1e468d343ae52780535ba201a4', '0123456789abcdef0123456789abcdef'),
  ('usr-demo-cashier', 'shop-demo-srilakshmi', 'Suresh', '98480 55110', 'cashier@srilakshmimeats.in', 'Cashier', '1b17a633aad756e896209dc4f787b982676e7c1e468d343ae52780535ba201a4', '0123456789abcdef0123456789abcdef'),
  ('usr-demo-processor', 'shop-demo-srilakshmi', 'Kiran', '98480 77442', 'processor@srilakshmimeats.in', 'Processor', '1b17a633aad756e896209dc4f787b982676e7c1e468d343ae52780535ba201a4', '0123456789abcdef0123456789abcdef');

INSERT OR IGNORE INTO catalog_items (shop_id, id, category_key, name, retail, wholesale, stock_kg, unit, unit_label, low, image, sort_order) VALUES
  ('shop-demo-srilakshmi', 'c1', 'chicken', 'Chicken Curry Cut', 280, 260, 24.5, NULL, '24.50 kg', 0, '/images/chicken-curry-cut.jpg', 1),
  ('shop-demo-srilakshmi', 'c2', 'chicken', 'Chicken Boneless', 380, 350, 12.75, NULL, '12.75 kg', 1, '/images/chicken-boneless.jpg', 2),
  ('shop-demo-srilakshmi', 'c3', 'chicken', 'Whole Dressed Chicken', 240, 220, 18.2, NULL, '18.20 kg', 0, '/images/whole-chicken.jpg', 3),
  ('shop-demo-srilakshmi', 'c4', 'chicken', 'Skinless Chicken', 265, 245, 14.0, NULL, '14.00 kg', 0, '/images/whole-chicken.jpg', 4),
  ('shop-demo-srilakshmi', 'c5', 'chicken', 'Chicken Breast', 340, 315, 9.4, NULL, '9.40 kg', 0, '/images/chicken-boneless.jpg', 5),
  ('shop-demo-srilakshmi', 'c6', 'chicken', 'Chicken Legs & Drumsticks', 290, 270, 8.4, NULL, '8.40 kg', 0, '/images/chicken-curry-cut.jpg', 6),
  ('shop-demo-srilakshmi', 'c7', 'chicken', 'Chicken Wings', 220, 200, 5.1, NULL, '5.10 kg', 0, '/images/chicken-curry-cut.jpg', 7),
  ('shop-demo-srilakshmi', 'c8', 'chicken', 'Chicken Liver', 160, 140, 3.8, NULL, '3.80 kg', 0, '/images/chicken-curry-cut.jpg', 8),
  ('shop-demo-srilakshmi', 'm1', 'mutton', 'Mutton Curry Cut', 780, 740, 32.8, NULL, '32.80 kg', 0, '/images/mutton-curry-cut.jpg', 9),
  ('shop-demo-srilakshmi', 'm2', 'mutton', 'Mutton Boneless', 960, 910, 8.4, NULL, '8.40 kg', 0, '/images/mutton-curry-cut.jpg', 10),
  ('shop-demo-srilakshmi', 'm3', 'mutton', 'Mutton Bones / Nalli', 420, 390, 4.2, NULL, '4.20 kg', 1, '/images/mutton-curry-cut.jpg', 11),
  ('shop-demo-srilakshmi', 'm4', 'mutton', 'Mutton Keema (Minced)', 880, 830, 5.6, NULL, '5.60 kg', 0, '/images/mutton-curry-cut.jpg', 12),
  ('shop-demo-srilakshmi', 'm5', 'mutton', 'Mutton Liver', 620, 580, 3.1, NULL, '3.10 kg', 0, '/images/mutton-curry-cut.jpg', 13),
  ('shop-demo-srilakshmi', 'f1', 'seafood', 'Rohu Fish (Curry Cut)', 240, 215, 19.5, NULL, '19.50 kg', 0, '/images/fish-seafood.jpg', 14),
  ('shop-demo-srilakshmi', 'f2', 'seafood', 'Seer Fish (Vanjaram Steaks)', 820, 770, 11.2, NULL, '11.20 kg', 0, '/images/fish-seafood.jpg', 15),
  ('shop-demo-srilakshmi', 'f3', 'seafood', 'Katla Fish Steaks', 260, 235, 14.0, NULL, '14.00 kg', 0, '/images/fish-seafood.jpg', 16),
  ('shop-demo-srilakshmi', 'f4', 'seafood', 'Cleaned Prawns (Jhinga)', 540, 495, 8.6, NULL, '8.60 kg', 0, '/images/prawns.jpg', 17),
  ('shop-demo-srilakshmi', 'p1', 'pork', 'Pork Curry Cut', 360, 330, 16.4, NULL, '16.40 kg', 0, '/images/pork-cuts.jpg', 18),
  ('shop-demo-srilakshmi', 'p2', 'pork', 'Pork Belly (Skin-On)', 420, 390, 9.8, NULL, '9.80 kg', 0, '/images/pork-cuts.jpg', 19),
  ('shop-demo-srilakshmi', 'p3', 'pork', 'Pork Ribs', 380, 350, 7.5, NULL, '7.50 kg', 0, '/images/pork-cuts.jpg', 20),
  ('shop-demo-srilakshmi', 'p4', 'pork', 'Pork Boneless', 440, 410, 6.2, NULL, '6.20 kg', 0, '/images/pork-cuts.jpg', 21),
  ('shop-demo-srilakshmi', 'b1', 'beef', 'Buffalo Curry Cut', 340, 315, 21.0, NULL, '21.00 kg', 0, '/images/beef-cuts.jpg', 22),
  ('shop-demo-srilakshmi', 'b2', 'beef', 'Buffalo Boneless', 410, 385, 15.4, NULL, '15.40 kg', 0, '/images/beef-cuts.jpg', 23),
  ('shop-demo-srilakshmi', 'b3', 'beef', 'Buffalo Tenderloin', 460, 430, 8.2, NULL, '8.20 kg', 0, '/images/beef-cuts.jpg', 24),
  ('shop-demo-srilakshmi', 'b4', 'beef', 'Beef / Buffalo Ribs', 320, 295, 10.5, NULL, '10.50 kg', 0, '/images/beef-cuts.jpg', 25),
  ('shop-demo-srilakshmi', 'o1', 'other', 'Country Chicken (Natu Kodi)', 480, 450, 11.2, NULL, '11.20 kg', 0, '/images/whole-chicken.jpg', 26),
  ('shop-demo-srilakshmi', 'o2', 'other', 'Duck Meat (Curry Cut)', 390, 360, 6.5, NULL, '6.50 kg', 0, '/images/chicken-curry-cut.jpg', 27),
  ('shop-demo-srilakshmi', 'o3', 'other', 'Quail (Bataer Dressed)', 520, 480, 4.2, NULL, '4.20 kg', 0, '/images/whole-chicken.jpg', 28),
  ('shop-demo-srilakshmi', 'o4', 'other', 'Farm Eggs (Tray of 30)', 195, 180, 24, 'tray', '24 trays', 0, '/images/farm-eggs.jpg', 29);

INSERT OR IGNORE INTO livestock (shop_id, id, short_id, category, breed, weight, rate, supplier, status, date, image) VALUES
  ('shop-demo-srilakshmi', 'CHK-2026-014', 'CHK-014', 'Chicken', 'Broiler', 2.3, 148, 'Srinivasa Poultry Farm', 'Available', '02 Dec 2026', '/images/live-chicken.jpg'),
  ('shop-demo-srilakshmi', 'CHK-2026-015', 'CHK-015', 'Chicken', 'Broiler', 2.5, 148, 'Srinivasa Poultry Farm', 'Available', '02 Dec 2026', '/images/live-chicken.jpg'),
  ('shop-demo-srilakshmi', 'CHK-2026-016', 'CHK-016', 'Chicken', 'Broiler', 2.4, 148, 'Srinivasa Poultry Farm', 'Available', '02 Dec 2026', '/images/live-chicken.jpg'),
  ('shop-demo-srilakshmi', 'CHK-2026-017', 'CHK-017', 'Chicken', 'Broiler', 2.65, 148, 'Srinivasa Poultry Farm', 'Available', '02 Dec 2026', '/images/live-chicken.jpg'),
  ('shop-demo-srilakshmi', 'GOT-2026-003', 'GOT-003', 'Goat', 'Osmanabadi', 23.4, 390, 'Krishna Livestock Traders', 'Available', '02 Dec 2026', '/images/live-goat.jpg'),
  ('shop-demo-srilakshmi', 'GOT-2026-004', 'GOT-004', 'Goat', 'Osmanabadi', 22.8, 390, 'Krishna Livestock Traders', 'Available', '02 Dec 2026', '/images/live-goat.jpg'),
  ('shop-demo-srilakshmi', 'SHP-2026-002', 'SHP-002', 'Sheep', 'Nellore Jodipi', 22.0, 370, 'Guntur Mandi Livestock', 'Available', '01 Dec 2026', '/images/live-goat.jpg'),
  ('shop-demo-srilakshmi', 'DCK-2026-001', 'DCK-001', 'Duck', 'Kuttanad', 2.15, 260, 'Srinivasa Poultry Farm', 'Available', '02 Dec 2026', '/images/live-chicken.jpg'),
  ('shop-demo-srilakshmi', 'CHK-2026-019', 'CHK-019', 'Chicken', 'Broiler', 2.1, 148, 'Srinivasa Poultry Farm', 'Dead', '03 Dec 2026', '/images/live-chicken.jpg');

INSERT OR IGNORE INTO cut_inventory (shop_id, id, product, category, opening, purchased, processed, sales, wastage, adjustments, available, reorder, image, sort_order) VALUES
  ('shop-demo-srilakshmi', 'cut-1', 'Chicken Curry Cut', 'Chicken', 15.0, 8.0, 20.0, 18.0, 0.5, 0.0, 24.5, 12.0, '/images/chicken-curry-cut.jpg', 1),
  ('shop-demo-srilakshmi', 'cut-2', 'Chicken Boneless', 'Chicken', 9.0, 0.0, 11.25, 7.2, 0.3, 0.0, 12.75, 15.0, '/images/chicken-boneless.jpg', 2),
  ('shop-demo-srilakshmi', 'cut-3', 'Whole Dressed Chicken', 'Chicken', 12.0, 10.0, 6.2, 10.0, 0.0, 0.0, 18.2, 10.0, '/images/whole-chicken.jpg', 3),
  ('shop-demo-srilakshmi', 'cut-4', 'Mutton Curry Cut', 'Mutton', 18.5, 0.0, 25.3, 10.5, 0.5, 0.0, 32.8, 15.0, '/images/mutton-curry-cut.jpg', 4),
  ('shop-demo-srilakshmi', 'cut-5', 'Mutton Bones / Nalli', 'Mutton', 5.0, 0.0, 3.2, 4.0, 0.0, 0.0, 4.2, 8.0, '/images/mutton-curry-cut.jpg', 5),
  ('shop-demo-srilakshmi', 'cut-6', 'Rohu Fish (Curry Cut)', 'Seafood', 10.0, 18.0, 0.0, 8.2, 0.3, 0.0, 19.5, 10.0, '/images/fish-seafood.jpg', 6),
  ('shop-demo-srilakshmi', 'cut-7', 'Cleaned Prawns (Jhinga)', 'Seafood', 4.0, 9.0, 0.0, 4.4, 0.0, 0.0, 8.6, 6.0, '/images/prawns.jpg', 7),
  ('shop-demo-srilakshmi', 'cut-8', 'Pork Curry Cut', 'Pork', 8.0, 12.0, 0.0, 3.6, 0.0, 0.0, 16.4, 8.0, '/images/pork-cuts.jpg', 8),
  ('shop-demo-srilakshmi', 'cut-9', 'Buffalo Boneless', 'Beef', 11.0, 14.0, 0.0, 9.6, 0.0, 0.0, 15.4, 10.0, '/images/beef-cuts.jpg', 9);

INSERT OR IGNORE INTO customer_orders (shop_id, id, customer, type, items, summary, total, advance, balance, schedule, status, branch) VALUES
  ('shop-demo-srilakshmi', 'ORD-2026-214', 'Sai Caterers (Bulk)', 'Advance & Bulk', 'Chicken Curry Cut (25.00 kg), Mutton Curry Cut (10.00 kg)', 'Chicken & Mutton (35.00 kg)', 13900, 5000, 8900, '03 Dec, 05:00 PM', 'Ready', 'Benz Circle (Main)'),
  ('shop-demo-srilakshmi', 'ORD-2026-213', 'Venkateswara Hotel', 'Delivery', 'Chicken Boneless (12.00 kg)', 'Chicken Boneless (12.00 kg)', 4200, 0, 4200, '04 Dec, 07:30 AM', 'Preparing', 'Benz Circle (Main)'),
  ('shop-demo-srilakshmi', 'ORD-2026-212', 'Balaji Function Hall', 'Advance & Bulk', 'Mutton Curry Cut (30.00 kg)', 'Mutton Curry Cut (30.00 kg)', 22200, 10000, 12200, '05 Dec, 06:00 AM', 'Confirmed', 'Benz Circle (Main)'),
  ('shop-demo-srilakshmi', 'ORD-2026-211', 'Annapurna Mess', 'Pickup', 'Rohu Fish (Curry Cut) (18.00 kg)', 'Rohu Fish (18.00 kg)', 3870, 1500, 2370, '04 Dec, 08:00 AM', 'Confirmed', 'Benz Circle (Main)'),
  ('shop-demo-srilakshmi', 'ORD-2026-210', 'Srinivas Rao', 'Pickup', 'Cleaned Prawns (Jhinga) (4.00 kg)', 'Cleaned Prawns (4.00 kg)', 2160, 1000, 1160, '03 Dec, 06:30 PM', 'Ready', 'Benz Circle (Main)'),
  ('shop-demo-srilakshmi', 'ORD-2026-209', 'Kanakadurga Catering', 'Delivery', 'Buffalo Boneless (25.00 kg)', 'Buffalo Boneless (25.00 kg)', 9625, 4000, 5625, '06 Dec, 05:30 AM', 'Preparing', 'Benz Circle (Main)');

INSERT OR IGNORE INTO purchase_orders (shop_id, id, supplier, product, units, expected_wt, received_wt, rate, value, delivery, status, terms, branch) VALUES
  ('shop-demo-srilakshmi', 'PO-2026-041', 'Srinivasa Poultry Farm', 'Live Broiler Chicken', 40, 96.0, 0.0, 148, 14208, '03 Dec 2026', 'Pending', 'Pay on Delivery', 'Benz Circle (Main)'),
  ('shop-demo-srilakshmi', 'PO-2026-040', 'Krishna Livestock Traders', 'Live Goat (Osmanabadi)', 6, 140.0, 92.4, 390, 54600, '02 Dec 2026', 'Partial', '7 Days Credit', 'Benz Circle (Main)'),
  ('shop-demo-srilakshmi', 'PO-2026-039', 'Godavari Coastal Fisheries', 'Rohu & Seer Fish Lot', 24, 55.0, 54.6, 185, 10101, '01 Dec 2026', 'Completed', 'Advance Paid', 'Benz Circle (Main)');

INSERT OR IGNORE INTO stock_ledger (shop_id, id, datetime, ref, product, type, category, change, balance, user_name, notes, branch) VALUES
  ('shop-demo-srilakshmi', 'led-1', '03 Dec, 11:24 AM', 'INV-2026-1084', 'Live Chicken', 'Live Sale', 'Sales (-)', '-2 units (-4.80 kg)', '20 units (48.50 kg)', 'Suresh (Cashier)', 'POS counter sale', 'Benz Circle (Main)'),
  ('shop-demo-srilakshmi', 'led-2', '03 Dec, 09:42 AM', 'INV-2026-1082', 'Chicken Curry Cut', 'POS Sale', 'Sales (-)', '-0.50 kg', '24.50 kg', 'Suresh (Cashier)', 'Retail counter bill', 'Benz Circle (Main)'),
  ('shop-demo-srilakshmi', 'led-3', '03 Dec, 07:45 AM', 'PROC-2026-088', 'Chicken Curry Cut', 'Processing (+)', 'Processing (+)', '+14.00 kg', '25.00 kg', 'Kiran (Processor)', 'From 12 broilers (71.0% yield)', 'Benz Circle (Main)'),
  ('shop-demo-srilakshmi', 'led-4', '03 Dec, 06:15 AM', 'CHK-2026-019', 'Live Chicken', 'Mortality', 'Adjustments', '-1 unit (-2.10 kg)', '22 units (53.30 kg)', 'Kiran (Processor)', 'Pending owner review', 'Benz Circle (Main)'),
  ('shop-demo-srilakshmi', 'led-5', '02 Dec, 06:30 PM', 'ADJ-2026-019', 'Chicken Boneless', 'Adjustment', 'Adjustments', '-0.30 kg', '12.75 kg', 'Ramesh Babu', 'Chiller trim & moisture loss', 'Benz Circle (Main)');

INSERT OR IGNORE INTO market_rates (shop_id, id, category, product, sub, market_ref, prev_ref, delta, source, data_status, shop_retail, shop_wholesale, synced_at, is_chicken_api, image, sort_order) VALUES
  ('shop-demo-srilakshmi', 'mr-1', 'Chicken', 'Live Broiler Chicken', 'AP Poultry Feed', 198, 194, '+₹4', 'Vijayawada · AP Poultry', 'Demo Ref', 200, 188, '03 Dec, 07:30 AM', 1, '/images/live-chicken.jpg', 1),
  ('shop-demo-srilakshmi', 'mr-2', 'Chicken', 'Whole Dressed Chicken', 'Skin-on dressed', 235, 230, '+₹5', 'Vijayawada · AP Poultry', 'Demo Ref', 240, 220, '03 Dec, 07:30 AM', 1, '/images/whole-chicken.jpg', 2),
  ('shop-demo-srilakshmi', 'mr-3', 'Chicken', 'Chicken Curry Cut', 'Skinless pieces', 275, 270, '+₹5', 'Guntur Market · Local', 'Demo Ref', 280, 260, '03 Dec, 07:30 AM', 1, '/images/chicken-curry-cut.jpg', 3),
  ('shop-demo-srilakshmi', 'mr-4', 'Chicken', 'Chicken Boneless', 'Breast & thigh', 370, 360, '+₹10', 'Vijayawada · Local', 'Demo Ref', 380, 350, '03 Dec, 07:30 AM', 1, '/images/chicken-boneless.jpg', 4),
  ('shop-demo-srilakshmi', 'mr-5', 'Chicken', 'Country Chicken (Natu Kodi)', 'Live / dressed avg', 420, 420, '0', 'Vijayawada · Local', 'Demo Ref', 480, 450, '03 Dec, 07:30 AM', 1, '/images/whole-chicken.jpg', 5),
  ('shop-demo-srilakshmi', 'mr-6', 'Mutton', 'Live Goat', 'Osmanabadi live', 455, 455, '0', 'Kankipadu Mandi', 'Manual', 460, 440, '03 Dec, 06:45 AM', 0, '/images/live-goat.jpg', 6),
  ('shop-demo-srilakshmi', 'mr-7', 'Mutton', 'Mutton Curry Cut', 'Bone-in curry cut', 770, 770, '0', 'Vijayawada Avg', 'Manual', 780, 740, '03 Dec, 06:45 AM', 0, '/images/mutton-curry-cut.jpg', 7),
  ('shop-demo-srilakshmi', 'mr-8', 'Seafood', 'Rohu Fish (Curry Cut)', 'Freshwater steaks', 230, 225, '+₹5', 'Bhavanipuram Fish Market', 'Manual', 240, 215, '03 Dec, 06:30 AM', 0, '/images/fish-seafood.jpg', 8),
  ('shop-demo-srilakshmi', 'mr-9', 'Seafood', 'Cleaned Prawns (Jhinga)', 'Deveined tail-on', 520, 510, '+₹10', 'Machilipatnam Coastal', 'Manual', 540, 495, '03 Dec, 06:30 AM', 0, '/images/prawns.jpg', 9),
  ('shop-demo-srilakshmi', 'mr-10', 'Pork', 'Pork Curry Cut', 'Shoulder & leg trim', 345, 345, '0', 'Vijayawada Local', 'Manual', 360, 330, '03 Dec, 07:00 AM', 0, '/images/pork-cuts.jpg', 10),
  ('shop-demo-srilakshmi', 'mr-11', 'Beef', 'Buffalo Boneless', 'Lean carabeef cubes', 395, 390, '+₹5', 'Guntur Wholesale Yard', 'Manual', 410, 385, '03 Dec, 07:00 AM', 0, '/images/beef-cuts.jpg', 11);

INSERT OR IGNORE INTO customers (shop_id, id, name, mobile, category, orders, total_purchases, pending, last_purchase) VALUES
  ('shop-demo-srilakshmi', 'cust-1', 'Venkateswara Hotel', '98481 44556', 'Wholesale', 46, 284500, 6200, '03 Dec 2026'),
  ('shop-demo-srilakshmi', 'cust-2', 'Sai Caterers', '99890 33221', 'Wholesale', 18, 142000, 4850, '02 Dec 2026'),
  ('shop-demo-srilakshmi', 'cust-3', 'Balaji Mess', '98492 66110', 'Wholesale', 21, 96400, 2400, '01 Dec 2026'),
  ('shop-demo-srilakshmi', 'cust-4', 'Raju Retail', '97012 44880', 'Retail', 12, 18900, 1200, '01 Dec 2026'),
  ('shop-demo-srilakshmi', 'cust-5', 'Srinivas Rao', '98480 11223', 'Retail', 24, 14280, 0, '03 Dec 2026'),
  ('shop-demo-srilakshmi', 'cust-6', 'Padma Devi', '94401 77889', 'Retail', 15, 11450, 0, '02 Dec 2026');

INSERT OR IGNORE INTO suppliers (shop_id, id, name, contact, category, total_purchases, paid, payable, last_purchase, status) VALUES
  ('shop-demo-srilakshmi', 'sup-1', 'Srinivasa Poultry Farm', '98482 10203', 'Live Broiler & Poultry', 845000, 830792, 14208, '03 Dec 2026', 'Active'),
  ('shop-demo-srilakshmi', 'sup-2', 'Krishna Livestock Traders', '98660 88990', 'Live Goats & Buffalo', 612000, 583408, 28592, '02 Dec 2026', 'Active'),
  ('shop-demo-srilakshmi', 'sup-3', 'Godavari Coastal Fisheries', '94901 22331', 'Rohu, Seer Fish & Prawns', 383000, 383000, 0, '01 Dec 2026', 'Active');

INSERT OR IGNORE INTO transactions (shop_id, txn_id, invoice_id, customer, product, detail, type, method, bill_value, collected, datetime, date, status, branch, items_json, created_iso) VALUES
  ('shop-demo-srilakshmi', 'TXN-9042', 'INV-2026-1084', 'Walk-in Customer', 'Live Chicken (4.80 kg)', '2 Live Chickens (4.80 kg @ ₹200/kg)', 'Full payment', 'UPI', 960, 960, '03 Dec, 11:24 AM', '03 Dec 2026', 'Paid', 'Benz Circle (Main)', '[{"name":"Live Chicken","weight":4.8,"rate":200,"isLivestock":true,"units":2}]', datetime('now', '-2 hours')),
  ('shop-demo-srilakshmi', 'TXN-9041', 'INV-2026-1083', 'Venkateswara Hotel', 'Mutton & Boneless (13 kg)', 'Mutton Curry Cut (8.00 kg) + Chicken Boneless (5.00 kg)', 'Partial payment', 'Credit', 8140, 4000, '03 Dec, 10:15 AM', '03 Dec 2026', 'Partial', 'Benz Circle (Main)', '[{"name":"Mutton Curry Cut","weight":8.0,"rate":740,"isLivestock":false},{"name":"Chicken Boneless","weight":5.0,"rate":350,"isLivestock":false}]', datetime('now', '-3 hours')),
  ('shop-demo-srilakshmi', 'TXN-9040', 'INV-2026-1082', 'Srinivas Rao', 'Chicken Curry Cut (0.50 kg)', 'Chicken Curry Cut (0.50 kg @ ₹280/kg)', 'Full payment', 'Cash', 140, 140, '03 Dec, 09:42 AM', '03 Dec 2026', 'Paid', 'Benz Circle (Main)', '[{"name":"Chicken Curry Cut","weight":0.5,"rate":280,"isLivestock":false}]', datetime('now', '-4 hours')),
  ('shop-demo-srilakshmi', 'TXN-9039', 'INV-2026-1081', 'Sai Caterers', 'Seer Fish & Prawns (10 kg)', 'Seer Fish Steaks (6.00 kg) + Cleaned Prawns (4.00 kg)', 'Credit invoice', 'Bank', 6600, 0, '02 Dec, 06:20 PM', '02 Dec 2026', 'Pending', 'Patamata Wholesale Yard', '[{"name":"Seer Fish (Vanjaram Steaks)","weight":6.0,"rate":770,"isLivestock":false},{"name":"Cleaned Prawns (Jhinga)","weight":4.0,"rate":495,"isLivestock":false}]', datetime('now', '-1 day')),
  ('shop-demo-srilakshmi', 'TXN-9038', 'INV-2026-1080', 'Padma Devi', 'Mutton Curry Cut (1.50 kg)', 'Mutton Curry Cut (1.50 kg @ ₹780/kg)', 'Full payment', 'UPI', 1170, 1170, '02 Dec, 04:15 PM', '02 Dec 2026', 'Paid', 'Benz Circle (Main)', '[{"name":"Mutton Curry Cut","weight":1.5,"rate":780,"isLivestock":false}]', datetime('now', '-1 day'));

INSERT OR IGNORE INTO processing_history (shop_id, id, date, category, units, input_kg, output_kg, yield_pct, operator, status, branch) VALUES
  ('shop-demo-srilakshmi', 'PROC-2026-088', '03 Dec 2026', 'Chicken (Broiler)', 12, 28.4, 20.15, 71.0, 'Kiran', 'Completed', 'Benz Circle (Main)'),
  ('shop-demo-srilakshmi', 'PROC-2026-087', '02 Dec 2026', 'Goat (Osmanabadi)', 2, 46.0, 25.3, 55.0, 'Raju', 'Completed', 'Benz Circle (Main)');

INSERT OR IGNORE INTO notifications (shop_id, id, type, badge, tone, title, desc, action_label, action_path, read) VALUES
  ('shop-demo-srilakshmi', 'n-1', 'Livestock Deaths', 'Critical', 'danger', 'Livestock Death Requires Owner Review — CHK-2026-019', '1 broiler (2.10 kg) marked deceased by Kiran at 06:15 AM.', 'Review record', '/livestock', 0),
  ('shop-demo-srilakshmi', 'n-2', 'Low & Critical Stock', 'Low stock', 'warning', 'Chicken Boneless Below Reorder Threshold', '12.75 kg remaining vs 15.00 kg reorder level.', 'Process batch', '/processing', 0),
  ('shop-demo-srilakshmi', 'n-3', 'Low & Critical Stock', 'Low stock', 'warning', 'Mutton Bones / Nalli Below Reorder Threshold', '4.20 kg remaining vs 8.00 kg reorder level.', 'View inventory', '/cut-inventory', 0),
  ('shop-demo-srilakshmi', 'n-4', 'Pending Payments', 'Purchase', 'info', 'Pending Purchase Receipt — PO-2026-041', '40 live broilers from Srinivasa Poultry Farm due today.', 'Receive goods', '/purchase-orders', 0),
  ('shop-demo-srilakshmi', 'n-5', 'API & Sync', 'Price Sync', 'info', 'Chicken Prices API Synced (07:30 AM)', 'Vijayawada & Guntur reference rates ready for owner verification.', 'Verify rates', '/market-prices', 0);

INSERT OR IGNORE INTO permissions (shop_id, key, label, owner_allowed, admin_allowed, cashier_allowed, inventory_mgr_allowed, processor_allowed, sort_order) VALUES
  ('shop-demo-srilakshmi', 'pos', 'Create POS bills', 1, 1, 1, 0, 0, 1),
  ('shop-demo-srilakshmi', 'refunds', 'Cancel bills & issue refunds', 1, 1, 0, 0, 0, 2),
  ('shop-demo-srilakshmi', 'prices', 'Edit selling prices', 1, 1, 0, 0, 0, 3),
  ('shop-demo-srilakshmi', 'process', 'Process livestock batches', 1, 1, 0, 1, 1, 4),
  ('shop-demo-srilakshmi', 'reports', 'View financial reports', 1, 1, 0, 0, 0, 5);

INSERT OR IGNORE INTO activity_logs (shop_id, id, actor, action, time) VALUES
  ('shop-demo-srilakshmi', 'log-1', 'Ramesh Babu (Owner)', 'approved Mutton Curry Cut rate ₹780/kg', '03 Dec, 08:10 AM'),
  ('shop-demo-srilakshmi', 'log-2', 'Kiran (Processor)', 'completed batch PROC-2026-088 (71.0% yield)', '03 Dec, 07:45 AM'),
  ('shop-demo-srilakshmi', 'log-3', 'Suresh (Cashier)', 'issued invoice INV-2026-1084 (₹960 via UPI)', '03 Dec, 11:24 AM');

INSERT OR IGNORE INTO held_bills (shop_id, id, branch, label, customer_name, price_tier, items_json, discount, notes, created_by) VALUES
  ('shop-demo-srilakshmi', 'held-demo-1', 'Benz Circle (Main)', 'Counter Hold #1', 'Walk-in Customer', 'retail', '[{"id":"held-1","name":"Mutton Curry Cut","weight":1.5,"rate":780,"isLivestock":false,"units":0}]', 0, '', 'Suresh'),
  ('shop-demo-srilakshmi', 'held-demo-2', 'Benz Circle (Main)', 'Counter Hold #2', 'Walk-in Customer', 'retail', '[{"id":"held-2","name":"Chicken Boneless","weight":1.0,"rate":380,"isLivestock":false,"units":0}]', 0, '', 'Suresh');
