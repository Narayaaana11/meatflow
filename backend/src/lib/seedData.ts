export const DEMO_SHOP_ID = 'shop-demo-srilakshmi';
export const DEMO_PASSWORD_SALT = '0123456789abcdef0123456789abcdef';
export const DEMO_PASSWORD_HASH = '1b17a633aad756e896209dc4f787b982676e7c1e468d343ae52780535ba201a4';

export const INITIAL_SHOP = {
  name: 'Sri Lakshmi Chicken & Mutton',
  owner: 'Ramesh Babu',
  mobile: '98480 22334',
  email: 'owner@srilakshmimeats.in',
  address: '42-1-18, Benz Circle Main Road',
  state: 'Andhra Pradesh',
  district: 'NTR District',
  city: 'Vijayawada',
  pin: '520010',
  gstin: '37AABCS1429B1Z5',
  branch: 'Benz Circle (Main)',
  branches: ['Benz Circle (Main)', 'Patamata Wholesale Yard'],
  language: 'English (India)',
  receiptWidth: '80mm Thermal Printer',
  rules: {
    requireAdjustmentReason: true,
    warnWeightMismatch: true,
    protectShopPrices: true,
  },
  categories: [
    'Poultry',
    'Chicken',
    'Mutton',
    'Goat',
    'Sheep',
    'Fish & Seafood',
    'Pork',
    'Beef / Buffalo',
    'Wholesale meat',
    'Retail meat',
  ],
  operations: [
    'Retail billing',
    'Wholesale billing',
    'Livestock sales',
    'Processing',
    'UPI',
    'Cash',
    'Credit billing',
  ],
};

export const DEMO_USERS = [
  {
    id: 'usr-demo-owner',
    name: 'Ramesh Babu',
    mobile: '98480 22334',
    email: 'owner@srilakshmimeats.in',
    role: 'Owner',
  },
  {
    id: 'usr-demo-cashier',
    name: 'Suresh',
    mobile: '98480 55110',
    email: 'cashier@srilakshmimeats.in',
    role: 'Cashier',
  },
  {
    id: 'usr-demo-processor',
    name: 'Kiran',
    mobile: '98480 77442',
    email: 'processor@srilakshmimeats.in',
    role: 'Processor',
  },
];

export const INITIAL_CATALOG: Record<string, Array<{
  id: string;
  name: string;
  retail: number;
  wholesale: number;
  bulk?: number;
  stockKg: number;
  unitLabel: string;
  unit?: string;
  low: boolean;
  image: string;
}>> = {
  chicken: [
    { id: 'c1', name: 'Chicken Curry Cut', retail: 280, wholesale: 260, stockKg: 24.5, unitLabel: '24.50 kg', low: false, image: '/images/chicken-curry-cut.jpg' },
    { id: 'c2', name: 'Chicken Boneless', retail: 380, wholesale: 350, stockKg: 12.75, unitLabel: '12.75 kg', low: true, image: '/images/chicken-boneless.jpg' },
    { id: 'c3', name: 'Whole Dressed Chicken', retail: 240, wholesale: 220, stockKg: 18.2, unitLabel: '18.20 kg', low: false, image: '/images/whole-chicken.jpg' },
    { id: 'c4', name: 'Skinless Chicken', retail: 265, wholesale: 245, stockKg: 14.0, unitLabel: '14.00 kg', low: false, image: '/images/whole-chicken.jpg' },
    { id: 'c5', name: 'Chicken Breast', retail: 340, wholesale: 315, stockKg: 9.4, unitLabel: '9.40 kg', low: false, image: '/images/chicken-boneless.jpg' },
    { id: 'c6', name: 'Chicken Legs & Drumsticks', retail: 290, wholesale: 270, stockKg: 8.4, unitLabel: '8.40 kg', low: false, image: '/images/chicken-curry-cut.jpg' },
    { id: 'c7', name: 'Chicken Wings', retail: 220, wholesale: 200, stockKg: 5.1, unitLabel: '5.10 kg', low: false, image: '/images/chicken-curry-cut.jpg' },
    { id: 'c8', name: 'Chicken Liver', retail: 160, wholesale: 140, stockKg: 3.8, unitLabel: '3.80 kg', low: false, image: '/images/chicken-curry-cut.jpg' },
  ],
  mutton: [
    { id: 'm1', name: 'Mutton Curry Cut', retail: 780, wholesale: 740, stockKg: 32.8, unitLabel: '32.80 kg', low: false, image: '/images/mutton-curry-cut.jpg' },
    { id: 'm2', name: 'Mutton Boneless', retail: 960, wholesale: 910, stockKg: 8.4, unitLabel: '8.40 kg', low: false, image: '/images/mutton-curry-cut.jpg' },
    { id: 'm3', name: 'Mutton Bones / Nalli', retail: 420, wholesale: 390, stockKg: 4.2, unitLabel: '4.20 kg', low: true, image: '/images/mutton-curry-cut.jpg' },
    { id: 'm4', name: 'Mutton Keema (Minced)', retail: 880, wholesale: 830, stockKg: 5.6, unitLabel: '5.60 kg', low: false, image: '/images/mutton-curry-cut.jpg' },
    { id: 'm5', name: 'Mutton Liver', retail: 620, wholesale: 580, stockKg: 3.1, unitLabel: '3.10 kg', low: false, image: '/images/mutton-curry-cut.jpg' },
  ],
  seafood: [
    { id: 'f1', name: 'Rohu Fish (Curry Cut)', retail: 240, wholesale: 215, stockKg: 19.5, unitLabel: '19.50 kg', low: false, image: '/images/fish-seafood.jpg' },
    { id: 'f2', name: 'Seer Fish (Vanjaram Steaks)', retail: 820, wholesale: 770, stockKg: 11.2, unitLabel: '11.20 kg', low: false, image: '/images/fish-seafood.jpg' },
    { id: 'f3', name: 'Katla Fish Steaks', retail: 260, wholesale: 235, stockKg: 14.0, unitLabel: '14.00 kg', low: false, image: '/images/fish-seafood.jpg' },
    { id: 'f4', name: 'Cleaned Prawns (Jhinga)', retail: 540, wholesale: 495, stockKg: 8.6, unitLabel: '8.60 kg', low: false, image: '/images/prawns.jpg' },
  ],
  pork: [
    { id: 'p1', name: 'Pork Curry Cut', retail: 360, wholesale: 330, stockKg: 16.4, unitLabel: '16.40 kg', low: false, image: '/images/pork-cuts.jpg' },
    { id: 'p2', name: 'Pork Belly (Skin-On)', retail: 420, wholesale: 390, stockKg: 9.8, unitLabel: '9.80 kg', low: false, image: '/images/pork-cuts.jpg' },
    { id: 'p3', name: 'Pork Ribs', retail: 380, wholesale: 350, stockKg: 7.5, unitLabel: '7.50 kg', low: false, image: '/images/pork-cuts.jpg' },
    { id: 'p4', name: 'Pork Boneless', retail: 440, wholesale: 410, stockKg: 6.2, unitLabel: '6.20 kg', low: false, image: '/images/pork-cuts.jpg' },
  ],
  beef: [
    { id: 'b1', name: 'Buffalo Curry Cut', retail: 340, wholesale: 315, stockKg: 21.0, unitLabel: '21.00 kg', low: false, image: '/images/beef-cuts.jpg' },
    { id: 'b2', name: 'Buffalo Boneless', retail: 410, wholesale: 385, stockKg: 15.4, unitLabel: '15.40 kg', low: false, image: '/images/beef-cuts.jpg' },
    { id: 'b3', name: 'Buffalo Tenderloin', retail: 460, wholesale: 430, stockKg: 8.2, unitLabel: '8.20 kg', low: false, image: '/images/beef-cuts.jpg' },
    { id: 'b4', name: 'Beef / Buffalo Ribs', retail: 320, wholesale: 295, stockKg: 10.5, unitLabel: '10.50 kg', low: false, image: '/images/beef-cuts.jpg' },
  ],
  other: [
    { id: 'o1', name: 'Country Chicken (Natu Kodi)', retail: 480, wholesale: 450, stockKg: 11.2, unitLabel: '11.20 kg', low: false, image: '/images/whole-chicken.jpg' },
    { id: 'o2', name: 'Duck Meat (Curry Cut)', retail: 390, wholesale: 360, stockKg: 6.5, unitLabel: '6.50 kg', low: false, image: '/images/chicken-curry-cut.jpg' },
    { id: 'o3', name: 'Quail (Bataer Dressed)', retail: 520, wholesale: 480, stockKg: 4.2, unitLabel: '4.20 kg', low: false, image: '/images/whole-chicken.jpg' },
    { id: 'o4', name: 'Farm Eggs (Tray of 30)', retail: 195, wholesale: 180, stockKg: 24, unitLabel: '24 trays', unit: 'tray', low: false, image: '/images/farm-eggs.jpg' },
  ],
};

export const INITIAL_LIVESTOCK = [
  { id: 'CHK-2026-014', shortId: 'CHK-014', category: 'Chicken', breed: 'Broiler', weight: 2.3, rate: 148, supplier: 'Srinivasa Poultry Farm', status: 'Available', date: '02 Dec 2026', image: '/images/live-chicken.jpg' },
  { id: 'CHK-2026-015', shortId: 'CHK-015', category: 'Chicken', breed: 'Broiler', weight: 2.5, rate: 148, supplier: 'Srinivasa Poultry Farm', status: 'Available', date: '02 Dec 2026', image: '/images/live-chicken.jpg' },
  { id: 'CHK-2026-016', shortId: 'CHK-016', category: 'Chicken', breed: 'Broiler', weight: 2.4, rate: 148, supplier: 'Srinivasa Poultry Farm', status: 'Available', date: '02 Dec 2026', image: '/images/live-chicken.jpg' },
  { id: 'CHK-2026-017', shortId: 'CHK-017', category: 'Chicken', breed: 'Broiler', weight: 2.65, rate: 148, supplier: 'Srinivasa Poultry Farm', status: 'Available', date: '02 Dec 2026', image: '/images/live-chicken.jpg' },
  { id: 'GOT-2026-003', shortId: 'GOT-003', category: 'Goat', breed: 'Osmanabadi', weight: 23.4, rate: 390, supplier: 'Krishna Livestock Traders', status: 'Available', date: '02 Dec 2026', image: '/images/live-goat.jpg' },
  { id: 'GOT-2026-004', shortId: 'GOT-004', category: 'Goat', breed: 'Osmanabadi', weight: 22.8, rate: 390, supplier: 'Krishna Livestock Traders', status: 'Available', date: '02 Dec 2026', image: '/images/live-goat.jpg' },
  { id: 'SHP-2026-002', shortId: 'SHP-002', category: 'Sheep', breed: 'Nellore Jodipi', weight: 22.0, rate: 370, supplier: 'Guntur Mandi Livestock', status: 'Available', date: '01 Dec 2026', image: '/images/live-goat.jpg' },
  { id: 'DCK-2026-001', shortId: 'DCK-001', category: 'Duck', breed: 'Kuttanad', weight: 2.15, rate: 260, supplier: 'Srinivasa Poultry Farm', status: 'Available', date: '02 Dec 2026', image: '/images/live-chicken.jpg' },
  { id: 'CHK-2026-019', shortId: 'CHK-019', category: 'Chicken', breed: 'Broiler', weight: 2.1, rate: 148, supplier: 'Srinivasa Poultry Farm', status: 'Dead', date: '03 Dec 2026', image: '/images/live-chicken.jpg' },
];

export const INITIAL_CUT_INVENTORY = [
  { id: 'cut-1', product: 'Chicken Curry Cut', category: 'Chicken', opening: 15.0, purchased: 8.0, processed: 20.0, sales: 18.0, wastage: 0.5, adjustments: 0.0, available: 24.5, reorder: 12.0, image: '/images/chicken-curry-cut.jpg' },
  { id: 'cut-2', product: 'Chicken Boneless', category: 'Chicken', opening: 9.0, purchased: 0.0, processed: 11.25, sales: 7.2, wastage: 0.3, adjustments: 0.0, available: 12.75, reorder: 15.0, image: '/images/chicken-boneless.jpg' },
  { id: 'cut-3', product: 'Whole Dressed Chicken', category: 'Chicken', opening: 12.0, purchased: 10.0, processed: 6.2, sales: 10.0, wastage: 0.0, adjustments: 0.0, available: 18.2, reorder: 10.0, image: '/images/whole-chicken.jpg' },
  { id: 'cut-4', product: 'Mutton Curry Cut', category: 'Mutton', opening: 18.5, purchased: 0.0, processed: 25.3, sales: 10.5, wastage: 0.5, adjustments: 0.0, available: 32.8, reorder: 15.0, image: '/images/mutton-curry-cut.jpg' },
  { id: 'cut-5', product: 'Mutton Bones / Nalli', category: 'Mutton', opening: 5.0, purchased: 0.0, processed: 3.2, sales: 4.0, wastage: 0.0, adjustments: 0.0, available: 4.2, reorder: 8.0, image: '/images/mutton-curry-cut.jpg' },
  { id: 'cut-6', product: 'Rohu Fish (Curry Cut)', category: 'Seafood', opening: 10.0, purchased: 18.0, processed: 0.0, sales: 8.2, wastage: 0.3, adjustments: 0.0, available: 19.5, reorder: 10.0, image: '/images/fish-seafood.jpg' },
  { id: 'cut-7', product: 'Cleaned Prawns (Jhinga)', category: 'Seafood', opening: 4.0, purchased: 9.0, processed: 0.0, sales: 4.4, wastage: 0.0, adjustments: 0.0, available: 8.6, reorder: 6.0, image: '/images/prawns.jpg' },
  { id: 'cut-8', product: 'Pork Curry Cut', category: 'Pork', opening: 8.0, purchased: 12.0, processed: 0.0, sales: 3.6, wastage: 0.0, adjustments: 0.0, available: 16.4, reorder: 8.0, image: '/images/pork-cuts.jpg' },
  { id: 'cut-9', product: 'Buffalo Boneless', category: 'Beef', opening: 11.0, purchased: 14.0, processed: 0.0, sales: 9.6, wastage: 0.0, adjustments: 0.0, available: 15.4, reorder: 10.0, image: '/images/beef-cuts.jpg' },
];

export const INITIAL_CUSTOMER_ORDERS = [
  { id: 'ORD-2026-214', customer: 'Sai Caterers (Bulk)', type: 'Advance & Bulk', items: 'Chicken Curry Cut (25.00 kg), Mutton Curry Cut (10.00 kg)', summary: 'Chicken & Mutton (35.00 kg)', total: 13900, advance: 5000, balance: 8900, schedule: '03 Dec, 05:00 PM', status: 'Ready' },
  { id: 'ORD-2026-213', customer: 'Venkateswara Hotel', type: 'Delivery', items: 'Chicken Boneless (12.00 kg)', summary: 'Chicken Boneless (12.00 kg)', total: 4200, advance: 0, balance: 4200, schedule: '04 Dec, 07:30 AM', status: 'Preparing' },
  { id: 'ORD-2026-212', customer: 'Balaji Function Hall', type: 'Advance & Bulk', items: 'Mutton Curry Cut (30.00 kg)', summary: 'Mutton Curry Cut (30.00 kg)', total: 22200, advance: 10000, balance: 12200, schedule: '05 Dec, 06:00 AM', status: 'Confirmed' },
  { id: 'ORD-2026-211', customer: 'Annapurna Mess', type: 'Pickup', items: 'Rohu Fish (Curry Cut) (18.00 kg)', summary: 'Rohu Fish (18.00 kg)', total: 3870, advance: 1500, balance: 2370, schedule: '04 Dec, 08:00 AM', status: 'Confirmed' },
  { id: 'ORD-2026-210', customer: 'Srinivas Rao', type: 'Pickup', items: 'Cleaned Prawns (Jhinga) (4.00 kg)', summary: 'Cleaned Prawns (4.00 kg)', total: 2160, advance: 1000, balance: 1160, schedule: '03 Dec, 06:30 PM', status: 'Ready' },
  { id: 'ORD-2026-209', customer: 'Kanakadurga Catering', type: 'Delivery', items: 'Buffalo Boneless (25.00 kg)', summary: 'Buffalo Boneless (25.00 kg)', total: 9625, advance: 4000, balance: 5625, schedule: '06 Dec, 05:30 AM', status: 'Preparing' },
];

export const INITIAL_PURCHASE_ORDERS = [
  { id: 'PO-2026-041', supplier: 'Srinivasa Poultry Farm', product: 'Live Broiler Chicken', units: 40, expectedWt: 96.0, receivedWt: 0.0, rate: 148, value: 14208, delivery: '03 Dec 2026', status: 'Pending', terms: 'Pay on Delivery' },
  { id: 'PO-2026-040', supplier: 'Krishna Livestock Traders', product: 'Live Goat (Osmanabadi)', units: 6, expectedWt: 140.0, receivedWt: 92.4, rate: 390, value: 54600, delivery: '02 Dec 2026', status: 'Partial', terms: '7 Days Credit' },
  { id: 'PO-2026-039', supplier: 'Godavari Coastal Fisheries', product: 'Rohu & Seer Fish Lot', units: 24, expectedWt: 55.0, receivedWt: 54.6, rate: 185, value: 10101, delivery: '01 Dec 2026', status: 'Completed', terms: 'Advance Paid' },
];

export const INITIAL_LEDGER = [
  { id: 'led-1', datetime: '03 Dec, 11:24 AM', ref: 'INV-2026-1084', product: 'Live Chicken', type: 'Live Sale', category: 'Sales (-)', change: '-2 units (-4.80 kg)', balance: '20 units (48.50 kg)', user: 'Suresh (Cashier)', notes: 'POS counter sale' },
  { id: 'led-2', datetime: '03 Dec, 09:42 AM', ref: 'INV-2026-1082', product: 'Chicken Curry Cut', type: 'POS Sale', category: 'Sales (-)', change: '-0.50 kg', balance: '24.50 kg', user: 'Suresh (Cashier)', notes: 'Retail counter bill' },
  { id: 'led-3', datetime: '03 Dec, 07:45 AM', ref: 'PROC-2026-088', product: 'Chicken Curry Cut', type: 'Processing (+)', category: 'Processing (+)', change: '+14.00 kg', balance: '25.00 kg', user: 'Kiran (Processor)', notes: 'From 12 broilers (71.0% yield)' },
  { id: 'led-4', datetime: '03 Dec, 06:15 AM', ref: 'CHK-2026-019', product: 'Live Chicken', type: 'Mortality', category: 'Adjustments', change: '-1 unit (-2.10 kg)', balance: '22 units (53.30 kg)', user: 'Kiran (Processor)', notes: 'Pending owner review' },
  { id: 'led-5', datetime: '02 Dec, 06:30 PM', ref: 'ADJ-2026-019', product: 'Chicken Boneless', type: 'Adjustment', category: 'Adjustments', change: '-0.30 kg', balance: '12.75 kg', user: 'Ramesh Babu', notes: 'Chiller trim & moisture loss' },
];

export const INITIAL_MARKET_RATES = [
  { id: 'mr-1', category: 'Chicken', product: 'Live Broiler Chicken', sub: 'AP Poultry Feed', marketRef: 198, prevRef: 194, delta: '+₹4', source: 'Vijayawada · AP Poultry', dataStatus: 'Demo Ref', shopRetail: 200, shopWholesale: 188, syncedAt: '03 Dec, 07:30 AM', isChickenApi: true, image: '/images/live-chicken.jpg' },
  { id: 'mr-2', category: 'Chicken', product: 'Whole Dressed Chicken', sub: 'Skin-on dressed', marketRef: 235, prevRef: 230, delta: '+₹5', source: 'Vijayawada · AP Poultry', dataStatus: 'Demo Ref', shopRetail: 240, shopWholesale: 220, syncedAt: '03 Dec, 07:30 AM', isChickenApi: true, image: '/images/whole-chicken.jpg' },
  { id: 'mr-3', category: 'Chicken', product: 'Chicken Curry Cut', sub: 'Skinless pieces', marketRef: 275, prevRef: 270, delta: '+₹5', source: 'Guntur Market · Local', dataStatus: 'Demo Ref', shopRetail: 280, shopWholesale: 260, syncedAt: '03 Dec, 07:30 AM', isChickenApi: true, image: '/images/chicken-curry-cut.jpg' },
  { id: 'mr-4', category: 'Chicken', product: 'Chicken Boneless', sub: 'Breast & thigh', marketRef: 370, prevRef: 360, delta: '+₹10', source: 'Vijayawada · Local', dataStatus: 'Demo Ref', shopRetail: 380, shopWholesale: 350, syncedAt: '03 Dec, 07:30 AM', isChickenApi: true, image: '/images/chicken-boneless.jpg' },
  { id: 'mr-5', category: 'Chicken', product: 'Country Chicken (Natu Kodi)', sub: 'Live / dressed avg', marketRef: 420, prevRef: 420, delta: '0', source: 'Vijayawada · Local', dataStatus: 'Demo Ref', shopRetail: 480, shopWholesale: 450, syncedAt: '03 Dec, 07:30 AM', isChickenApi: true, image: '/images/whole-chicken.jpg' },
  { id: 'mr-6', category: 'Mutton', product: 'Live Goat', sub: 'Osmanabadi live', marketRef: 455, prevRef: 455, delta: '0', source: 'Kankipadu Mandi', dataStatus: 'Manual', shopRetail: 460, shopWholesale: 440, syncedAt: '03 Dec, 06:45 AM', isChickenApi: false, image: '/images/live-goat.jpg' },
  { id: 'mr-7', category: 'Mutton', product: 'Mutton Curry Cut', sub: 'Bone-in curry cut', marketRef: 770, prevRef: 770, delta: '0', source: 'Vijayawada Avg', dataStatus: 'Manual', shopRetail: 780, shopWholesale: 740, syncedAt: '03 Dec, 06:45 AM', isChickenApi: false, image: '/images/mutton-curry-cut.jpg' },
  { id: 'mr-8', category: 'Seafood', product: 'Rohu Fish (Curry Cut)', sub: 'Freshwater steaks', marketRef: 230, prevRef: 225, delta: '+₹5', source: 'Bhavanipuram Fish Market', dataStatus: 'Manual', shopRetail: 240, shopWholesale: 215, syncedAt: '03 Dec, 06:30 AM', isChickenApi: false, image: '/images/fish-seafood.jpg' },
  { id: 'mr-9', category: 'Seafood', product: 'Cleaned Prawns (Jhinga)', sub: 'Deveined tail-on', marketRef: 520, prevRef: 510, delta: '+₹10', source: 'Machilipatnam Coastal', dataStatus: 'Manual', shopRetail: 540, shopWholesale: 495, syncedAt: '03 Dec, 06:30 AM', isChickenApi: false, image: '/images/prawns.jpg' },
  { id: 'mr-10', category: 'Pork', product: 'Pork Curry Cut', sub: 'Shoulder & leg trim', marketRef: 345, prevRef: 345, delta: '0', source: 'Vijayawada Local', dataStatus: 'Manual', shopRetail: 360, shopWholesale: 330, syncedAt: '03 Dec, 07:00 AM', isChickenApi: false, image: '/images/pork-cuts.jpg' },
  { id: 'mr-11', category: 'Beef', product: 'Buffalo Boneless', sub: 'Lean carabeef cubes', marketRef: 395, prevRef: 390, delta: '+₹5', source: 'Guntur Wholesale Yard', dataStatus: 'Manual', shopRetail: 410, shopWholesale: 385, syncedAt: '03 Dec, 07:00 AM', isChickenApi: false, image: '/images/beef-cuts.jpg' },
];

export const INITIAL_CUSTOMERS = [
  { id: 'cust-1', name: 'Venkateswara Hotel', mobile: '98481 44556', category: 'Wholesale', orders: 46, totalPurchases: 284500, pending: 6200, lastPurchase: '03 Dec 2026' },
  { id: 'cust-2', name: 'Sai Caterers', mobile: '99890 33221', category: 'Wholesale', orders: 18, totalPurchases: 142000, pending: 4850, lastPurchase: '02 Dec 2026' },
  { id: 'cust-3', name: 'Balaji Mess', mobile: '98492 66110', category: 'Wholesale', orders: 21, totalPurchases: 96400, pending: 2400, lastPurchase: '01 Dec 2026' },
  { id: 'cust-4', name: 'Raju Retail', mobile: '97012 44880', category: 'Retail', orders: 12, totalPurchases: 18900, pending: 1200, lastPurchase: '01 Dec 2026' },
  { id: 'cust-5', name: 'Srinivas Rao', mobile: '98480 11223', category: 'Retail', orders: 24, totalPurchases: 14280, pending: 0, lastPurchase: '03 Dec 2026' },
  { id: 'cust-6', name: 'Padma Devi', mobile: '94401 77889', category: 'Retail', orders: 15, totalPurchases: 11450, pending: 0, lastPurchase: '02 Dec 2026' },
];

export const INITIAL_SUPPLIERS = [
  { id: 'sup-1', name: 'Srinivasa Poultry Farm', contact: '98482 10203', category: 'Live Broiler & Poultry', totalPurchases: 845000, paid: 830792, payable: 14208, lastPurchase: '03 Dec 2026', status: 'Active' },
  { id: 'sup-2', name: 'Krishna Livestock Traders', contact: '98660 88990', category: 'Live Goats & Buffalo', totalPurchases: 612000, paid: 583408, payable: 28592, lastPurchase: '02 Dec 2026', status: 'Active' },
  { id: 'sup-3', name: 'Godavari Coastal Fisheries', contact: '94901 22331', category: 'Rohu, Seer Fish & Prawns', totalPurchases: 383000, paid: 383000, payable: 0, lastPurchase: '01 Dec 2026', status: 'Active' },
];

export const INITIAL_TRANSACTIONS = [
  {
    txnId: 'TXN-9042',
    invoiceId: 'INV-2026-1084',
    customer: 'Walk-in Customer',
    product: 'Live Chicken (4.80 kg)',
    detail: '2 Live Chickens (4.80 kg @ ₹200/kg)',
    type: 'Full payment',
    method: 'UPI',
    billValue: 960,
    collected: 960,
    datetime: '03 Dec, 11:24 AM',
    date: '03 Dec 2026',
    status: 'Paid',
    branch: 'Benz Circle (Main)',
    discount: 0,
    notes: '',
    items: [{ name: 'Live Chicken', weight: 4.8, rate: 200, isLivestock: true, units: 2 }],
  },
  {
    txnId: 'TXN-9041',
    invoiceId: 'INV-2026-1083',
    customer: 'Venkateswara Hotel',
    product: 'Mutton & Boneless (13 kg)',
    detail: 'Mutton Curry Cut (8.00 kg) + Chicken Boneless (5.00 kg)',
    type: 'Partial payment',
    method: 'Credit',
    billValue: 8140,
    collected: 4000,
    datetime: '03 Dec, 10:15 AM',
    date: '03 Dec 2026',
    status: 'Partial',
    branch: 'Benz Circle (Main)',
    discount: 0,
    notes: '',
    items: [
      { name: 'Mutton Curry Cut', weight: 8.0, rate: 740, isLivestock: false },
      { name: 'Chicken Boneless', weight: 5.0, rate: 350, isLivestock: false },
    ],
  },
  {
    txnId: 'TXN-9040',
    invoiceId: 'INV-2026-1082',
    customer: 'Srinivas Rao',
    product: 'Chicken Curry Cut (0.50 kg)',
    detail: 'Chicken Curry Cut (0.50 kg @ ₹280/kg)',
    type: 'Full payment',
    method: 'Cash',
    billValue: 140,
    collected: 140,
    datetime: '03 Dec, 09:42 AM',
    date: '03 Dec 2026',
    status: 'Paid',
    branch: 'Benz Circle (Main)',
    discount: 0,
    notes: '',
    items: [{ name: 'Chicken Curry Cut', weight: 0.5, rate: 280, isLivestock: false }],
  },
  {
    txnId: 'TXN-9039',
    invoiceId: 'INV-2026-1081',
    customer: 'Sai Caterers',
    product: 'Seer Fish & Prawns (10 kg)',
    detail: 'Seer Fish Steaks (6.00 kg) + Cleaned Prawns (4.00 kg)',
    type: 'Credit invoice',
    method: 'Bank',
    billValue: 6600,
    collected: 0,
    datetime: '02 Dec, 06:20 PM',
    date: '02 Dec 2026',
    status: 'Pending',
    branch: 'Patamata Wholesale Yard',
    discount: 0,
    notes: '',
    items: [
      { name: 'Seer Fish (Vanjaram Steaks)', weight: 6.0, rate: 770, isLivestock: false },
      { name: 'Cleaned Prawns (Jhinga)', weight: 4.0, rate: 495, isLivestock: false },
    ],
  },
  {
    txnId: 'TXN-9038',
    invoiceId: 'INV-2026-1080',
    customer: 'Padma Devi',
    product: 'Mutton Curry Cut (1.50 kg)',
    detail: 'Mutton Curry Cut (1.50 kg @ ₹780/kg)',
    type: 'Full payment',
    method: 'UPI',
    billValue: 1170,
    collected: 1170,
    datetime: '02 Dec, 04:15 PM',
    date: '02 Dec 2026',
    status: 'Paid',
    branch: 'Benz Circle (Main)',
    discount: 0,
    notes: '',
    items: [{ name: 'Mutton Curry Cut', weight: 1.5, rate: 780, isLivestock: false }],
  },
];

export const INITIAL_HELD_BILLS = [
  {
    id: 'held-demo-1',
    branch: 'Benz Circle (Main)',
    label: 'Counter Hold #1',
    customerName: 'Walk-in Customer',
    priceTier: 'retail',
    items: [{ id: 'held-1', name: 'Mutton Curry Cut', weight: 1.5, rate: 780, isLivestock: false, units: 0 }],
    discount: 0,
    notes: '',
    createdBy: 'Suresh',
  },
  {
    id: 'held-demo-2',
    branch: 'Benz Circle (Main)',
    label: 'Counter Hold #2',
    customerName: 'Walk-in Customer',
    priceTier: 'retail',
    items: [{ id: 'held-2', name: 'Chicken Boneless', weight: 1.0, rate: 380, isLivestock: false, units: 0 }],
    discount: 0,
    notes: '',
    createdBy: 'Suresh',
  },
];

export const INITIAL_PROCESSING_HISTORY = [
  { id: 'PROC-2026-088', date: '03 Dec 2026', category: 'Chicken (Broiler)', units: 12, inputKg: 28.4, outputKg: 20.15, yieldPct: 71.0, operator: 'Kiran', status: 'Completed' },
  { id: 'PROC-2026-087', date: '02 Dec 2026', category: 'Goat (Osmanabadi)', units: 2, inputKg: 46.0, outputKg: 25.3, yieldPct: 55.0, operator: 'Raju', status: 'Completed' },
];

export const INITIAL_NOTIFICATIONS = [
  { id: 'n-1', type: 'Livestock Deaths', badge: 'Critical', tone: 'danger', title: 'Livestock Death Requires Owner Review — CHK-2026-019', desc: '1 broiler (2.10 kg) marked deceased by Kiran at 06:15 AM.', actionLabel: 'Review record', actionPath: '/livestock', read: false },
  { id: 'n-2', type: 'Low & Critical Stock', badge: 'Low stock', tone: 'warning', title: 'Chicken Boneless Below Reorder Threshold', desc: '12.75 kg remaining vs 15.00 kg reorder level.', actionLabel: 'Process batch', actionPath: '/processing', read: false },
  { id: 'n-3', type: 'Low & Critical Stock', badge: 'Low stock', tone: 'warning', title: 'Mutton Bones / Nalli Below Reorder Threshold', desc: '4.20 kg remaining vs 8.00 kg reorder level.', actionLabel: 'View inventory', actionPath: '/cut-inventory', read: false },
  { id: 'n-4', type: 'Pending Payments', badge: 'Purchase', tone: 'info', title: 'Pending Purchase Receipt — PO-2026-041', desc: '40 live broilers from Srinivasa Poultry Farm due today.', actionLabel: 'Receive goods', actionPath: '/purchase-orders', read: false },
  { id: 'n-5', type: 'API & Sync', badge: 'Price Sync', tone: 'info', title: 'Chicken Prices API Synced (07:30 AM)', desc: 'Vijayawada & Guntur reference rates ready for owner verification.', actionLabel: 'Verify rates', actionPath: '/market-prices', read: false },
];

export const INITIAL_PERMISSIONS = [
  { key: 'pos', label: 'Create POS bills', Owner: true, Admin: true, Cashier: true, 'Inventory Mgr': false, Processor: false },
  { key: 'refunds', label: 'Cancel bills & issue refunds', Owner: true, Admin: true, Cashier: false, 'Inventory Mgr': false, Processor: false },
  { key: 'prices', label: 'Edit selling prices', Owner: true, Admin: true, Cashier: false, 'Inventory Mgr': false, Processor: false },
  { key: 'process', label: 'Process livestock batches', Owner: true, Admin: true, Cashier: false, 'Inventory Mgr': true, Processor: true },
  { key: 'reports', label: 'View financial reports', Owner: true, Admin: true, Cashier: false, 'Inventory Mgr': false, Processor: false },
];

export const INITIAL_ACTIVITY_LOGS = [
  { id: 'log-1', actor: 'Ramesh Babu (Owner)', action: 'approved Mutton Curry Cut rate ₹780/kg', time: '03 Dec, 08:10 AM' },
  { id: 'log-2', actor: 'Kiran (Processor)', action: 'completed batch PROC-2026-088 (71.0% yield)', time: '03 Dec, 07:45 AM' },
  { id: 'log-3', actor: 'Suresh (Cashier)', action: 'issued invoice INV-2026-1084 (₹960 via UPI)', time: '03 Dec, 11:24 AM' },
];
