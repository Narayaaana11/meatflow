import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import BrandLogo from '../components/BrandLogo';
import CustomSelect from '../components/CustomSelect';
import { isCategoryEnabled, useMeatFlow } from '../context/MeatFlowContext';

const STEP_LABELS = ['1. Business', '2. Type', '3. Products', '4. Prices', '5. Operations', '6. Finish'];

const BUSINESS_TYPES = [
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
];

const PRODUCT_GROUPS = [
  {
    key: 'Chicken',
    title: 'Chicken & Poultry',
    image: '/images/chicken-curry-cut.jpg',
    items: [
      'Broiler',
      'Country chicken',
      'Live chicken',
      'Whole dressed',
      'Skinless chicken',
      'Curry cut',
      'Boneless',
      'Chicken breast',
      'Legs',
      'Wings & Liver',
      'Duck meat',
      'Quail (Bataer)',
      'Farm eggs (Tray)',
    ],
  },
  {
    key: 'Mutton',
    title: 'Mutton, Goat & Sheep',
    image: '/images/mutton-curry-cut.jpg',
    items: ['Live goat', 'Live sheep', 'Whole carcass', 'Mutton curry cut', 'Boneless mutton', 'Mutton keema', 'Mutton bones & liver'],
  },
  {
    key: 'Seafood',
    title: 'Fish & Seafood',
    image: '/images/fish-seafood.jpg',
    items: ['Rohu fish', 'Katla steaks', 'Seer fish (Vanjaram)', 'Cleaned prawns', 'Whole pomfret', 'Freshwater crab'],
  },
  {
    key: 'Pork',
    title: 'Pork',
    image: '/images/pork-cuts.jpg',
    items: ['Pork curry cut', 'Pork belly', 'Pork ribs', 'Pork boneless'],
  },
  {
    key: 'Beef',
    title: 'Beef / Buffalo',
    image: '/images/beef-cuts.jpg',
    items: ['Buffalo curry cut', 'Buffalo boneless', 'Buffalo tenderloin', 'Beef / Buffalo ribs'],
  },
];

const INITIAL_PRICE_ROWS = [
  // Chicken & Poultry
  { key: 'Chicken', categoryLabel: 'Chicken & Poultry', step3Item: 'Broiler', name: 'Live Broiler Chicken', matchNames: ['Live Broiler Chicken'], unit: '₹/kg', retail: 200, wholesale: 188, bulk: 178, image: '/images/live-chicken.jpg' },
  { key: 'Chicken', categoryLabel: 'Chicken & Poultry', step3Item: 'Live chicken', name: 'Live Farm Chicken', matchNames: ['Live Chicken'], unit: '₹/kg', retail: 215, wholesale: 200, bulk: 190, image: '/images/live-chicken.jpg' },
  { key: 'Chicken', categoryLabel: 'Chicken & Poultry', step3Item: 'Country chicken', name: 'Country Chicken (Natu Kodi)', matchNames: ['Country Chicken (Natu Kodi)'], unit: '₹/kg', retail: 480, wholesale: 450, bulk: 430, image: '/images/whole-chicken.jpg' },
  { key: 'Chicken', categoryLabel: 'Chicken & Poultry', step3Item: 'Whole dressed', name: 'Whole Dressed Chicken', matchNames: ['Whole Dressed Chicken'], unit: '₹/kg', retail: 240, wholesale: 220, bulk: 208, image: '/images/whole-chicken.jpg' },
  { key: 'Chicken', categoryLabel: 'Chicken & Poultry', step3Item: 'Skinless chicken', name: 'Skinless Chicken', matchNames: ['Skinless Chicken'], unit: '₹/kg', retail: 265, wholesale: 245, bulk: 232, image: '/images/whole-chicken.jpg' },
  { key: 'Chicken', categoryLabel: 'Chicken & Poultry', step3Item: 'Curry cut', name: 'Chicken Curry Cut', matchNames: ['Chicken Curry Cut'], unit: '₹/kg', retail: 280, wholesale: 260, bulk: 245, image: '/images/chicken-curry-cut.jpg' },
  { key: 'Chicken', categoryLabel: 'Chicken & Poultry', step3Item: 'Boneless', name: 'Chicken Boneless', matchNames: ['Chicken Boneless'], unit: '₹/kg', retail: 380, wholesale: 350, bulk: 335, image: '/images/chicken-boneless.jpg' },
  { key: 'Chicken', categoryLabel: 'Chicken & Poultry', step3Item: 'Chicken breast', name: 'Chicken Breast', matchNames: ['Chicken Breast'], unit: '₹/kg', retail: 340, wholesale: 315, bulk: 300, image: '/images/chicken-boneless.jpg' },
  { key: 'Chicken', categoryLabel: 'Chicken & Poultry', step3Item: 'Legs', name: 'Chicken Legs & Drumsticks', matchNames: ['Chicken Legs & Drumsticks'], unit: '₹/kg', retail: 290, wholesale: 270, bulk: 255, image: '/images/chicken-curry-cut.jpg' },
  { key: 'Chicken', categoryLabel: 'Chicken & Poultry', step3Item: 'Wings & Liver', name: 'Chicken Wings & Liver', matchNames: ['Chicken Wings', 'Chicken Liver'], unit: '₹/kg', retail: 210, wholesale: 190, bulk: 175, image: '/images/chicken-curry-cut.jpg' },
  { key: 'Chicken', categoryLabel: 'Chicken & Poultry', step3Item: 'Duck meat', name: 'Duck Meat (Curry Cut)', matchNames: ['Duck Meat (Curry Cut)'], unit: '₹/kg', retail: 390, wholesale: 360, bulk: 340, image: '/images/chicken-curry-cut.jpg' },
  { key: 'Chicken', categoryLabel: 'Chicken & Poultry', step3Item: 'Quail (Bataer)', name: 'Quail (Bataer Dressed)', matchNames: ['Quail (Bataer Dressed)'], unit: '₹/kg', retail: 520, wholesale: 480, bulk: 455, image: '/images/whole-chicken.jpg' },
  { key: 'Chicken', categoryLabel: 'Chicken & Poultry', step3Item: 'Farm eggs (Tray)', name: 'Farm Eggs (Tray of 30)', matchNames: ['Farm Eggs (Tray of 30)'], unit: '₹/tray', retail: 195, wholesale: 180, bulk: 172, image: '/images/farm-eggs.jpg' },

  // Mutton, Goat & Sheep
  { key: 'Mutton', categoryLabel: 'Mutton, Goat & Sheep', step3Item: 'Live goat', name: 'Live Goat (Osmanabadi)', matchNames: ['Live Goat'], unit: '₹/kg', retail: 460, wholesale: 440, bulk: 425, image: '/images/live-goat.jpg' },
  { key: 'Mutton', categoryLabel: 'Mutton, Goat & Sheep', step3Item: 'Live sheep', name: 'Live Sheep (Nellore)', matchNames: ['Live Sheep'], unit: '₹/kg', retail: 440, wholesale: 420, bulk: 405, image: '/images/live-goat.jpg' },
  { key: 'Mutton', categoryLabel: 'Mutton, Goat & Sheep', step3Item: 'Whole carcass', name: 'Whole Mutton Carcass', matchNames: ['Whole Mutton Carcass'], unit: '₹/kg', retail: 710, wholesale: 675, bulk: 650, image: '/images/mutton-curry-cut.jpg' },
  { key: 'Mutton', categoryLabel: 'Mutton, Goat & Sheep', step3Item: 'Mutton curry cut', name: 'Mutton Curry Cut', matchNames: ['Mutton Curry Cut'], unit: '₹/kg', retail: 780, wholesale: 740, bulk: 715, image: '/images/mutton-curry-cut.jpg' },
  { key: 'Mutton', categoryLabel: 'Mutton, Goat & Sheep', step3Item: 'Boneless mutton', name: 'Mutton Boneless', matchNames: ['Mutton Boneless'], unit: '₹/kg', retail: 960, wholesale: 910, bulk: 880, image: '/images/mutton-curry-cut.jpg' },
  { key: 'Mutton', categoryLabel: 'Mutton, Goat & Sheep', step3Item: 'Mutton keema', name: 'Mutton Keema (Minced)', matchNames: ['Mutton Keema (Minced)'], unit: '₹/kg', retail: 880, wholesale: 830, bulk: 800, image: '/images/mutton-curry-cut.jpg' },
  { key: 'Mutton', categoryLabel: 'Mutton, Goat & Sheep', step3Item: 'Mutton bones & liver', name: 'Mutton Bones / Nalli & Liver', matchNames: ['Mutton Bones / Nalli', 'Mutton Liver'], unit: '₹/kg', retail: 520, wholesale: 485, bulk: 460, image: '/images/mutton-curry-cut.jpg' },

  // Fish & Seafood
  { key: 'Seafood', categoryLabel: 'Fish & Seafood', step3Item: 'Rohu fish', name: 'Rohu Fish (Curry Cut)', matchNames: ['Rohu Fish (Curry Cut)'], unit: '₹/kg', retail: 240, wholesale: 215, bulk: 200, image: '/images/fish-seafood.jpg' },
  { key: 'Seafood', categoryLabel: 'Fish & Seafood', step3Item: 'Katla steaks', name: 'Katla Fish Steaks', matchNames: ['Katla Fish Steaks'], unit: '₹/kg', retail: 260, wholesale: 235, bulk: 220, image: '/images/fish-seafood.jpg' },
  { key: 'Seafood', categoryLabel: 'Fish & Seafood', step3Item: 'Seer fish (Vanjaram)', name: 'Seer Fish (Vanjaram Steaks)', matchNames: ['Seer Fish (Vanjaram Steaks)'], unit: '₹/kg', retail: 820, wholesale: 770, bulk: 740, image: '/images/fish-seafood.jpg' },
  { key: 'Seafood', categoryLabel: 'Fish & Seafood', step3Item: 'Cleaned prawns', name: 'Cleaned Prawns (Jhinga)', matchNames: ['Cleaned Prawns (Jhinga)'], unit: '₹/kg', retail: 540, wholesale: 495, bulk: 470, image: '/images/prawns.jpg' },
  { key: 'Seafood', categoryLabel: 'Fish & Seafood', step3Item: 'Whole pomfret', name: 'Whole White Pomfret', matchNames: ['Whole White Pomfret'], unit: '₹/kg', retail: 680, wholesale: 635, bulk: 605, image: '/images/fish-seafood.jpg' },
  { key: 'Seafood', categoryLabel: 'Fish & Seafood', step3Item: 'Freshwater crab', name: 'Freshwater Mud Crab', matchNames: ['Freshwater Mud Crab'], unit: '₹/kg', retail: 480, wholesale: 440, bulk: 415, image: '/images/prawns.jpg' },

  // Pork
  { key: 'Pork', categoryLabel: 'Pork', step3Item: 'Pork curry cut', name: 'Pork Curry Cut', matchNames: ['Pork Curry Cut'], unit: '₹/kg', retail: 360, wholesale: 330, bulk: 315, image: '/images/pork-cuts.jpg' },
  { key: 'Pork', categoryLabel: 'Pork', step3Item: 'Pork belly', name: 'Pork Belly (Skin-On)', matchNames: ['Pork Belly (Skin-On)'], unit: '₹/kg', retail: 420, wholesale: 390, bulk: 370, image: '/images/pork-cuts.jpg' },
  { key: 'Pork', categoryLabel: 'Pork', step3Item: 'Pork ribs', name: 'Pork Ribs', matchNames: ['Pork Ribs'], unit: '₹/kg', retail: 380, wholesale: 350, bulk: 330, image: '/images/pork-cuts.jpg' },
  { key: 'Pork', categoryLabel: 'Pork', step3Item: 'Pork boneless', name: 'Pork Boneless', matchNames: ['Pork Boneless'], unit: '₹/kg', retail: 440, wholesale: 410, bulk: 390, image: '/images/pork-cuts.jpg' },

  // Beef / Buffalo
  { key: 'Beef', categoryLabel: 'Beef / Buffalo', step3Item: 'Buffalo curry cut', name: 'Buffalo Curry Cut', matchNames: ['Buffalo Curry Cut'], unit: '₹/kg', retail: 340, wholesale: 315, bulk: 300, image: '/images/beef-cuts.jpg' },
  { key: 'Beef', categoryLabel: 'Beef / Buffalo', step3Item: 'Buffalo boneless', name: 'Buffalo Boneless', matchNames: ['Buffalo Boneless'], unit: '₹/kg', retail: 410, wholesale: 385, bulk: 365, image: '/images/beef-cuts.jpg' },
  { key: 'Beef', categoryLabel: 'Beef / Buffalo', step3Item: 'Buffalo tenderloin', name: 'Buffalo Tenderloin', matchNames: ['Buffalo Tenderloin'], unit: '₹/kg', retail: 460, wholesale: 430, bulk: 410, image: '/images/beef-cuts.jpg' },
  { key: 'Beef', categoryLabel: 'Beef / Buffalo', step3Item: 'Beef / Buffalo ribs', name: 'Beef / Buffalo Ribs', matchNames: ['Beef / Buffalo Ribs'], unit: '₹/kg', retail: 320, wholesale: 295, bulk: 280, image: '/images/beef-cuts.jpg' },
];

const OPERATION_MODES = [
  'Retail billing',
  'Wholesale billing',
  'Livestock sales',
  'Processing',
  'UPI',
  'Cash',
  'Credit billing',
];

export default function OnboardingPage() {
  const { completeOnboarding } = useMeatFlow();
  const navigate = useNavigate();

  const [currentStep, setCurrentStep] = useState(1);
  const [form, setForm] = useState({
    name: '',
    owner: '',
    mobile: '',
    email: '',
    address: '',
    state: 'Andhra Pradesh',
    district: '',
    city: '',
    pin: '',
    gstin: '',
    upiVpa: '',
    upiPayeeName: '',
    password: '',
  });
  const [selectedTypes, setSelectedTypes] = useState(['Chicken', 'Mutton', 'Retail meat']);
  const [selectedProducts, setSelectedProducts] = useState(
    PRODUCT_GROUPS.flatMap((g) => g.items)
  );
  const [customProductName, setCustomProductName] = useState('');
  const [customProductCategory, setCustomProductCategory] = useState('chicken');
  const [customProducts, setCustomProducts] = useState([]);
  const [prices, setPrices] = useState(INITIAL_PRICE_ROWS);
  const [priceCategoryTab, setPriceCategoryTab] = useState('All');
  const [operations, setOperations] = useState(['Retail billing', 'UPI', 'Cash']);
  const [errorMsg, setErrorMsg] = useState('');

  const visibleProductGroups = PRODUCT_GROUPS.filter((g) => isCategoryEnabled(selectedTypes, g.key));
  const activeGroupProducts = visibleProductGroups.flatMap((g) =>
    g.items.filter((item) => selectedProducts.includes(item))
  );
  const visiblePriceRows = prices.filter(
    (row) => row.isCustom || (isCategoryEnabled(selectedTypes, row.key) && selectedProducts.includes(row.step3Item))
  );
  const filteredPriceRows =
    priceCategoryTab === 'All'
      ? visiblePriceRows
      : visiblePriceRows.filter((row) => row.key === priceCategoryTab);

  const toggleItem = (list, setList, value) => {
    setList(list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);
  };

  const handleToggleBusinessType = (type) => {
    const nextTypes = selectedTypes.includes(type)
      ? selectedTypes.filter((t) => t !== type)
      : [...selectedTypes, type];
    setSelectedTypes(nextTypes);
    setPriceCategoryTab('All');

    // Keep Step 5 retail/wholesale defaults synced smoothly if toggled
    if (type === 'Wholesale meat') {
      setOperations((prev) =>
        nextTypes.includes(type)
          ? prev.includes('Wholesale billing')
            ? prev
            : [...prev, 'Wholesale billing']
          : prev.filter((op) => op !== 'Wholesale billing')
      );
    }
    if (type === 'Retail meat') {
      setOperations((prev) =>
        nextTypes.includes(type)
          ? prev.includes('Retail billing')
            ? prev
            : [...prev, 'Retail billing']
          : prev.filter((op) => op !== 'Retail billing')
      );
    }
  };

  const handleAddCustomProduct = () => {
    const label = customProductName.trim();
    if (!label) return;
    const catLabelMap = {
      chicken: 'Chicken',
      mutton: 'Mutton',
      seafood: 'Seafood',
      pork: 'Pork',
      beef: 'Beef',
      other: 'Custom Product',
    };
    if (!customProducts.some((c) => c.name.toLowerCase() === label.toLowerCase())) {
      const entry = {
        key: customProductCategory,
        categoryKey: customProductCategory,
        categoryLabel: catLabelMap[customProductCategory] || 'Custom Product',
        isCustom: true,
        name: label,
        matchNames: [label],
        unit: '₹/kg',
        retail: 320,
        wholesale: 295,
        bulk: 280,
        image: '/images/chicken-curry-cut.jpg',
      };
      setCustomProducts((prev) => [...prev, entry]);
      setPrices((prev) => [...prev, entry]);
    }
    setCustomProductName('');
  };

  const goNext = () => {
    if (
      currentStep === 1 &&
      (!form.name.trim() || !form.owner.trim() || !form.mobile.trim() || (form.password || '').trim().length < 4)
    ) {
      setErrorMsg('Please enter Shop name, Owner name, Mobile number, and a password (min 4 characters).');
      return;
    }
    if (currentStep === 2 && visibleProductGroups.length === 0) {
      setErrorMsg('Please select at least one meat or livestock category to continue.');
      return;
    }
    setErrorMsg('');
    setCurrentStep((s) => Math.min(6, s + 1));
  };

  const goPrev = () => {
    setErrorMsg('');
    setCurrentStep((s) => Math.max(1, s - 1));
  };

  const handleLaunch = async () => {
    setErrorMsg('');
    try {
      const { password, ...shopData } = form;
      await completeOnboarding({
        shopData,
        password,
        selectedTypes,
        selectedProducts: activeGroupProducts,
        customProducts,
        prices: visiblePriceRows,
        operations,
      });
      navigate('/dashboard');
    } catch (err) {
      setErrorMsg(err.message || 'Failed to create shop account');
    }
  };

  const activePaymentModes = operations.filter((o) => ['UPI', 'Cash', 'Credit billing'].includes(o));

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="h-[60px] bg-surface border-b border-border px-xl flex items-center justify-between sticky top-0 z-20">
        <BrandLogo className="w-8 h-8 shrink-0" showWordmark subtitle="Shop Setup · by IndentDev" />
        <Link to="/login" className="text-label-md font-label text-on-surface-muted hover:text-on-surface">
          Back to Sign in
        </Link>
      </header>

      <main className="flex-1 min-w-0 max-w-4xl w-full mx-auto p-md sm:p-xl flex flex-col gap-xl overflow-x-hidden">
        {/* 6-Step Progress Indicator */}
        <nav aria-label="Onboarding steps" className="bg-surface border border-border rounded p-lg">
          <ol className="grid grid-cols-3 sm:grid-cols-6 gap-sm text-center">
            {STEP_LABELS.map((label, idx) => {
              const stepNum = idx + 1;
              const isCurrent = currentStep === stepNum;
              const isDone = currentStep > stepNum;
              return (
                <li key={label}>
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        stepNum > 1 &&
                        (!form.name.trim() || !form.owner.trim() || !form.mobile.trim() || (form.password || '').trim().length < 4)
                      ) {
                        setErrorMsg('Please complete Step 1 (Shop name, Owner, Mobile, and 4+ char password) first.');
                        return;
                      }
                      if (stepNum > 2 && visibleProductGroups.length === 0) {
                        setErrorMsg('Please select at least one meat or livestock category first.');
                        return;
                      }
                      setErrorMsg('');
                      setCurrentStep(stepNum);
                    }}
                    className={`w-full py-xs px-sm rounded-xs text-label-sm font-label flex items-center justify-center gap-xs transition-colors ${
                      isCurrent
                        ? 'bg-primary text-on-primary'
                        : isDone
                        ? 'bg-primary-soft text-on-primary-soft'
                        : 'bg-surface-muted text-on-surface-muted hover:text-on-surface'
                    }`}
                  >
                    {isDone && <Check className="w-3 h-3 shrink-0" />}
                    <span>{label}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        {errorMsg && (
          <div className="p-md rounded-sm bg-danger-soft text-on-danger-soft text-body-sm font-medium">
            {errorMsg}
          </div>
        )}

        {/* Step 1: Business Information */}
        {currentStep === 1 && (
          <section className="bg-surface border border-border rounded p-xl flex flex-col gap-lg">
            <div>
              <h1 className="font-headline text-headline-lg text-on-surface">Step 1: Business information</h1>
              <p className="text-body-sm text-on-surface-muted">
                All details sync across invoices, thermal receipts, and Settings.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
              <label className="flex flex-col gap-xs">
                <span className="text-label-md text-on-surface">Shop name *</span>
                <input
                  type="text"
                  placeholder="e.g. Balaji Fresh Meats"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="px-md py-sm rounded-sm border border-border text-body-md"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="text-label-md text-on-surface">Owner name *</span>
                <input
                  type="text"
                  placeholder="Your full name"
                  value={form.owner}
                  onChange={(e) => setForm({ ...form, owner: e.target.value })}
                  className="px-md py-sm rounded-sm border border-border text-body-md"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="text-label-md text-on-surface">Mobile number *</span>
                <input
                  type="tel"
                  placeholder="e.g. 98480 12345"
                  value={form.mobile}
                  onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                  className="px-md py-sm rounded-sm border border-border text-body-md tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="text-label-md text-on-surface">Owner login password *</span>
                <input
                  type="password"
                  placeholder="Min 4 characters"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="px-md py-sm rounded-sm border border-border text-body-md"
                />
              </label>
              <label className="flex flex-col gap-xs sm:col-span-2">
                <span className="text-label-md text-on-surface">Email (optional)</span>
                <input
                  type="email"
                  placeholder="owner@yourshop.in"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="px-md py-sm rounded-sm border border-border text-body-md"
                />
              </label>
              <label className="sm:col-span-2 flex flex-col gap-xs">
                <span className="text-label-md text-on-surface">Shop address</span>
                <input
                  type="text"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="px-md py-sm rounded-sm border border-border text-body-md"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="text-label-md text-on-surface">State</span>
                <input
                  type="text"
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                  className="px-md py-sm rounded-sm border border-border text-body-md"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="text-label-md text-on-surface">District</span>
                <input
                  type="text"
                  value={form.district}
                  onChange={(e) => setForm({ ...form, district: e.target.value })}
                  className="px-md py-sm rounded-sm border border-border text-body-md"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="text-label-md text-on-surface">City</span>
                <input
                  type="text"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className="px-md py-sm rounded-sm border border-border text-body-md"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="text-label-md text-on-surface">PIN code</span>
                <input
                  type="text"
                  value={form.pin}
                  onChange={(e) => setForm({ ...form, pin: e.target.value })}
                  className="px-md py-sm rounded-sm border border-border text-body-md tabular-nums"
                />
              </label>
              <label className="sm:col-span-2 flex flex-col gap-xs">
                <span className="text-label-md text-on-surface">GST registration (optional)</span>
                <input
                  type="text"
                  value={form.gstin}
                  onChange={(e) => setForm({ ...form, gstin: e.target.value })}
                  placeholder="e.g. 37AABCS1429B1Z5"
                  className="px-md py-sm rounded-sm border border-border text-body-md font-mono"
                />
              </label>
            </div>
          </section>
        )}

        {/* Step 2: Business Type */}
        {currentStep === 2 && (
          <section className="bg-surface border border-border rounded p-xl flex flex-col gap-lg">
            <div>
              <h1 className="font-headline text-headline-lg text-on-surface">Step 2: Select business type</h1>
              <p className="text-body-sm text-on-surface-muted">
                Only selected meat, seafood, and livestock categories will appear in Steps 3–4, Smart POS, and Inventory.
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-md">
              {BUSINESS_TYPES.map((type) => {
                const checked = selectedTypes.includes(type);
                return (
                  <label
                    key={type}
                    className={`p-md rounded-sm border flex items-center gap-sm cursor-pointer ${
                      checked
                        ? 'border-primary bg-primary-soft text-on-primary-soft'
                        : 'border-border bg-surface text-on-surface'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => handleToggleBusinessType(type)}
                      className="rounded-xs text-primary"
                    />
                    <span className="text-label-md">{type}</span>
                  </label>
                );
              })}
            </div>
          </section>
        )}

        {/* Step 3: Products & Livestock (strictly filtered by Step 2 selections) */}
        {currentStep === 3 && (
          <section className="bg-surface border border-border rounded p-xl flex flex-col gap-lg">
            <div className="flex flex-wrap items-center justify-between gap-md">
              <div>
                <h1 className="font-headline text-headline-lg text-on-surface">
                  Step 3: Select products &amp; livestock
                </h1>
                <p className="text-body-sm text-on-surface-muted">
                  Showing products for your selected categories ({visibleProductGroups.map((g) => g.title).join(', ')}).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-xs">
                <CustomSelect
                  ariaLabel="Custom product category"
                  size="sm"
                  className="min-w-[125px]"
                  value={customProductCategory}
                  onChange={(val) => setCustomProductCategory(val)}
                  options={[
                    { value: 'chicken', label: 'Chicken' },
                    { value: 'mutton', label: 'Mutton' },
                    { value: 'seafood', label: 'Seafood' },
                    { value: 'pork', label: 'Pork' },
                    { value: 'beef', label: 'Beef' },
                    { value: 'other', label: 'Other' },
                  ]}
                />
                <input
                  type="text"
                  value={customProductName}
                  onChange={(e) => setCustomProductName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddCustomProduct())}
                  placeholder="Custom cut name..."
                  className="px-sm py-xs rounded-sm border border-border text-body-sm"
                />
                <button
                  type="button"
                  onClick={handleAddCustomProduct}
                  className="px-md py-xs rounded-sm border border-border text-label-md font-label text-primary hover:bg-primary-soft shrink-0"
                >
                  + Add custom product
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-lg">
              {visibleProductGroups.map((group) => (
                <div key={group.title} className="p-md rounded-sm bg-background border border-border flex flex-col gap-sm">
                  <div className="flex items-center gap-sm">
                    <img
                      src={group.image}
                      alt={group.title}
                      className="w-10 h-10 rounded-xs object-cover border border-border"
                    />
                    <h2 className="font-headline text-headline-sm text-on-surface">{group.title}</h2>
                  </div>
                  <div className="grid grid-cols-2 gap-xs text-body-sm">
                    {group.items.map((cut) => (
                      <label key={cut} className="flex items-center gap-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedProducts.includes(cut)}
                          onChange={() => toggleItem(selectedProducts, setSelectedProducts, cut)}
                          className="rounded-xs text-primary"
                        />
                        <span>{cut}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {customProducts.length > 0 && (
              <div className="p-md rounded-sm bg-primary-soft text-on-primary-soft text-body-sm">
                Added custom products: <strong>{customProducts.map((c) => c.name).join(', ')}</strong> — configure their prices in Step 4 and sell them in Smart POS.
              </div>
            )}
          </section>
        )}

        {/* Step 4: Configure Selling Prices (all enabled cuts/livestock + Retail/Wholesale/Bulk rates) */}
        {currentStep === 4 && (
          <section className="bg-surface border border-border rounded p-xl flex flex-col gap-lg">
            <div className="flex flex-wrap items-start justify-between gap-md">
              <div>
                <h1 className="font-headline text-headline-lg text-on-surface">
                  Step 4: Configure initial selling prices
                </h1>
                <p className="text-body-sm text-on-surface-muted">
                  Set Retail, Wholesale, and Bulk / Hotel rates for all {visiblePriceRows.length} enabled cuts &amp; livestock. Syncs directly to POS on launch.
                </p>
              </div>
              <div className="flex flex-wrap gap-xs">
                <button
                  type="button"
                  onClick={() => setPriceCategoryTab('All')}
                  className={`px-sm py-xs rounded-full text-label-sm font-label border ${
                    priceCategoryTab === 'All'
                      ? 'bg-primary text-on-primary border-primary'
                      : 'bg-background text-on-surface-muted border-border hover:text-on-surface'
                  }`}
                >
                  All ({visiblePriceRows.length})
                </button>
                {visibleProductGroups.map((g) => {
                  const count = visiblePriceRows.filter((r) => r.key === g.key).length;
                  if (count === 0) return null;
                  return (
                    <button
                      key={g.key}
                      type="button"
                      onClick={() => setPriceCategoryTab(g.key)}
                      className={`px-sm py-xs rounded-full text-label-sm font-label border ${
                        priceCategoryTab === g.key
                          ? 'bg-primary text-on-primary border-primary'
                          : 'bg-background text-on-surface-muted border-border hover:text-on-surface'
                      }`}
                    >
                      {g.key} ({count})
                    </button>
                  );
                })}
                {customProducts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setPriceCategoryTab('Custom')}
                    className={`px-sm py-xs rounded-full text-label-sm font-label border ${
                      priceCategoryTab === 'Custom'
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-background text-on-surface-muted border-border hover:text-on-surface'
                    }`}
                  >
                    Custom ({customProducts.length})
                  </button>
                )}
              </div>
            </div>
            <div className="overflow-x-auto max-h-[460px] overflow-y-auto border border-border rounded-sm">
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-muted border-b border-border sticky top-0 z-10">
                  <tr>
                    <th className="px-md py-sm text-label-md text-on-surface-muted">Product &amp; Category</th>
                    <th className="px-md py-sm text-label-md text-on-surface-muted text-right">Retail (₹)</th>
                    <th className="px-md py-sm text-label-md text-on-surface-muted text-right">Wholesale (₹)</th>
                    <th className="px-md py-sm text-label-md text-on-surface-muted text-right">Bulk / Hotel (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-body-sm">
                  {filteredPriceRows.map((row) => (
                    <tr key={row.name} className="hover:bg-background/60">
                      <td className="px-md py-sm">
                        <div className="flex items-center gap-sm">
                          <img
                            src={row.image}
                            alt={row.name}
                            className="w-9 h-9 rounded-xs object-cover border border-border shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="font-medium text-on-surface leading-tight">{row.name}</p>
                            <span className="text-label-sm text-on-surface-muted">
                              {row.categoryLabel || row.key} · {row.unit || '₹/kg'}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="px-md py-sm text-right">
                        <input
                          type="number"
                          value={row.retail}
                          onChange={(e) =>
                            setPrices((prev) =>
                              prev.map((p) => (p.name === row.name ? { ...p, retail: Number(e.target.value) } : p))
                            )
                          }
                          className="w-24 text-right px-sm py-xs border border-border rounded-xs tabular-nums bg-surface"
                        />
                      </td>
                      <td className="px-md py-sm text-right">
                        <input
                          type="number"
                          value={row.wholesale}
                          onChange={(e) =>
                            setPrices((prev) =>
                              prev.map((p) =>
                                p.name === row.name ? { ...p, wholesale: Number(e.target.value) } : p
                              )
                            )
                          }
                          className="w-24 text-right px-sm py-xs border border-border rounded-xs tabular-nums bg-surface"
                        />
                      </td>
                      <td className="px-md py-sm text-right">
                        <input
                          type="number"
                          value={row.bulk ?? Math.max(0, row.wholesale - 15)}
                          onChange={(e) =>
                            setPrices((prev) =>
                              prev.map((p) => (p.name === row.name ? { ...p, bulk: Number(e.target.value) } : p))
                            )
                          }
                          className="w-24 text-right px-sm py-xs border border-border rounded-xs tabular-nums bg-surface"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Step 5: Operations */}
        {currentStep === 5 && (
          <section className="bg-surface border border-border rounded p-xl flex flex-col gap-lg">
            <div>
              <h1 className="font-headline text-headline-lg text-on-surface">
                Step 5: Configure operations &amp; payments
              </h1>
              <p className="text-body-sm text-on-surface-muted">
                Enable billing modes and accepted payment methods for your counter.
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-md">
              {OPERATION_MODES.map((op) => (
                <label key={op} className="p-md rounded-sm border border-border flex items-center gap-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={operations.includes(op)}
                    onChange={() => toggleItem(operations, setOperations, op)}
                    className="rounded-xs text-primary"
                  />
                  <span className="text-body-sm">{op}</span>
                </label>
              ))}
            </div>

            <div className="p-md sm:p-lg rounded-sm bg-background border border-border flex flex-col gap-md">
              <div>
                <h2 className="font-headline text-headline-sm text-on-surface">
                  Merchant UPI ID (for Instant QR Payments)
                </h2>
                <p className="text-body-sm text-on-surface-muted mt-xs">
                  Add your shop&apos;s UPI VPA (e.g. <span className="font-mono">yourshop@okaxis</span> or{' '}
                  <span className="font-mono">9848000000@ybl</span>) so POS generates scannable payment QRs directly to your bank.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
                <label className="flex flex-col gap-xs">
                  <span className="text-label-md text-on-surface">UPI ID (VPA)</span>
                  <input
                    type="text"
                    value={form.upiVpa}
                    onChange={(e) => setForm({ ...form, upiVpa: e.target.value })}
                    placeholder="e.g. srilakshmifarms@okaxis"
                    className="px-md py-sm rounded-sm border border-border bg-surface font-mono text-mono-sm focus:border-primary focus:ring-1 focus:ring-primary"
                  />
                </label>
                <label className="flex flex-col gap-xs">
                  <span className="text-label-md text-on-surface">Payee Display Name (Optional)</span>
                  <input
                    type="text"
                    value={form.upiPayeeName}
                    onChange={(e) => setForm({ ...form, upiPayeeName: e.target.value })}
                    placeholder={form.name || 'Shop display name on UPI'}
                    className="px-md py-sm rounded-sm border border-border bg-surface text-body-sm focus:border-primary focus:ring-1 focus:ring-primary"
                  />
                </label>
              </div>
            </div>
          </section>
        )}

        {/* Step 6: Finish */}
        {currentStep === 6 && (
          <section className="bg-surface border border-border rounded p-xl flex flex-col gap-lg">
            <div className="flex items-center gap-md">
              <div className="w-10 h-10 rounded-full bg-success-soft text-on-success-soft flex items-center justify-center">
                <Check className="w-5 h-5" />
              </div>
              <div>
                <h1 className="font-headline text-headline-lg text-on-surface">
                  Step 6: Review &amp; launch MeatFlow
                </h1>
                <p className="text-body-sm text-on-surface-muted">
                  Your shop profile, selected categories, rates, and billing modes are ready to persist.
                </p>
              </div>
            </div>
            <div className="p-lg rounded-sm bg-background border border-border text-body-sm flex flex-col gap-sm">
              <p>
                <strong>Shop:</strong> {form.name} · {form.city}, {form.state} ({form.pin})
              </p>
              <p>
                <strong>Owner:</strong> {form.owner} · {form.mobile}
              </p>
              <p>
                <strong>Categories ({selectedTypes.length}):</strong> {selectedTypes.join(', ')}
              </p>
              <p>
                <strong>Active Products:</strong> {activeGroupProducts.length + customProducts.length} cuts &amp; live items
              </p>
              <p>
                <strong>Payment Modes:</strong>{' '}
                {activePaymentModes.length > 0 ? activePaymentModes.join(', ') : 'Cash, UPI'}
              </p>
              <p>
                <strong>Merchant UPI ID:</strong>{' '}
                {form.upiVpa.trim() ? (
                  <span className="font-mono">{form.upiVpa.trim()}</span>
                ) : (
                  <span className="text-on-surface-muted">Not set yet (can be added anytime in Settings)</span>
                )}
              </p>
            </div>
          </section>
        )}

        {/* Wizard Footer Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-sm">
          {currentStep === 1 ? (
            <Link
              to="/login"
              className="px-lg py-sm rounded-sm border border-border bg-surface text-on-surface text-label-lg font-label hover:bg-surface-muted"
            >
              Back to Sign in
            </Link>
          ) : (
            <button
              type="button"
              onClick={goPrev}
              className="inline-flex items-center gap-xs px-lg py-sm rounded-sm border border-border bg-surface text-on-surface text-label-lg font-label hover:bg-surface-muted"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Previous step</span>
            </button>
          )}

          {currentStep < 6 ? (
            <button
              type="button"
              onClick={goNext}
              className="inline-flex items-center gap-xs px-lg py-sm rounded-sm bg-primary text-on-primary text-label-lg font-label hover:bg-primary-dark"
            >
              <span>Next: {STEP_LABELS[currentStep]}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleLaunch}
              className="inline-flex items-center gap-xs px-lg py-sm rounded-sm bg-primary text-on-primary text-label-lg font-label hover:bg-primary-dark"
            >
              <Check className="w-4 h-4" />
              <span>Create Account &amp; Launch Dashboard</span>
            </button>
          )}
        </div>
      </main>
    </div>
  );
}
