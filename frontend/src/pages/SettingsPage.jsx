import { useEffect, useState } from 'react';
import AppShell from '../components/AppShell';
import BrandLogo from '../components/BrandLogo';
import { useMeatFlow } from '../context/MeatFlowContext';

export default function SettingsPage() {
  const { shop, setShop, resetDemoData, testUpiConnection, showToast } = useMeatFlow();
  const [newBranch, setNewBranch] = useState('');
  const [form, setForm] = useState({
    name: shop.name,
    owner: shop.owner || '',
    mobile: shop.mobile || '',
    address: shop.address || '',
    city: shop.city || '',
    state: shop.state || '',
    gstin: shop.gstin,
    language: shop.language,
    receiptWidth: shop.receiptWidth,
    upiVpa: shop.upiVpa || '',
    upiPayeeName: shop.upiPayeeName || '',
    autoPrintUpi: shop.autoPrintUpi !== false,
    upiProvider: shop.upiProvider || 'DIRECT_VPA',
    upiMerchantId: shop.upiMerchantId || '',
    upiApiKey: shop.upiApiKey || '',
    upiApiSecret: '',
    upiSaltIndex: shop.upiSaltIndex || '1',
    upiWebhookSecret: '',
    upiEnv: shop.upiEnv || 'SANDBOX',
    upiUniquePaise: Boolean(shop.upiUniquePaise),
    platformFeePerOrder: shop.platformFeePerOrder ?? 0,
    rules: { ...shop.rules },
  });
  const [saved, setSaved] = useState(false);
  const [upiTestResult, setUpiTestResult] = useState(null);
  const [testingUpi, setTestingUpi] = useState(false);

  useEffect(() => {
    setForm((prev) => ({
      ...prev,
      name: shop.name || '',
      owner: shop.owner || '',
      mobile: shop.mobile || '',
      address: shop.address || '',
      city: shop.city || '',
      state: shop.state || '',
      gstin: shop.gstin || '',
      language: shop.language || 'English (India)',
      receiptWidth: shop.receiptWidth || '80mm Thermal Printer',
      upiVpa: shop.upiVpa || '',
      upiPayeeName: shop.upiPayeeName || '',
      autoPrintUpi: shop.autoPrintUpi !== false,
      upiProvider: shop.upiProvider || 'DIRECT_VPA',
      upiMerchantId: shop.upiMerchantId || '',
      upiApiKey: shop.upiApiKey || '',
      upiSaltIndex: shop.upiSaltIndex || '1',
      upiEnv: shop.upiEnv || 'SANDBOX',
      upiUniquePaise: Boolean(shop.upiUniquePaise),
      platformFeePerOrder: shop.platformFeePerOrder ?? 0,
      rules: { ...shop.rules },
    }));
  }, [shop]);

  const handleSave = async () => {
    setSaved(false);
    await setShop((prev) => ({
      ...prev,
      name: form.name,
      owner: form.owner,
      mobile: form.mobile,
      address: form.address,
      city: form.city,
      state: form.state,
      gstin: form.gstin,
      language: form.language,
      receiptWidth: form.receiptWidth,
      upiVpa: form.upiVpa,
      upiPayeeName: form.upiPayeeName,
      autoPrintUpi: form.autoPrintUpi,
      upiProvider: form.upiProvider,
      upiMerchantId: form.upiMerchantId,
      upiApiKey: form.upiApiKey,
      ...(form.upiApiSecret ? { upiApiSecret: form.upiApiSecret } : {}),
      upiSaltIndex: form.upiSaltIndex,
      ...(form.upiWebhookSecret ? { upiWebhookSecret: form.upiWebhookSecret } : {}),
      upiEnv: form.upiEnv,
      upiUniquePaise: form.upiUniquePaise,
      platformFeePerOrder: Number(form.platformFeePerOrder) || 0,
      rules: form.rules,
    }));
    setForm((prev) => ({ ...prev, upiApiSecret: '', upiWebhookSecret: '' }));
    setSaved(true);
    showToast('Shop & Merchant UPI API settings saved');
  };

  return (
    <AppShell
      title="Settings"
      headerRight={
        <div className="flex items-center gap-sm">
          {shop.isDemo && (
            <button
              type="button"
              onClick={resetDemoData}
              className="px-md py-xs rounded-sm border border-border bg-surface text-on-surface-muted text-label-md font-label hover:bg-surface-muted"
            >
              Reset demo data
            </button>
          )}
          <button
            type="button"
            onClick={handleSave}
            className="px-md py-xs rounded-sm bg-primary text-on-primary text-label-md font-label hover:bg-primary-dark"
          >
            Save changes
          </button>
        </div>
      }
    >
      <main className="flex-1 min-w-0 p-md sm:p-lg lg:p-xl max-w-[1440px] w-full mx-auto flex flex-col gap-xl overflow-x-hidden">
        <div className="flex items-center justify-between">
          <h1 className="font-headline text-headline-lg text-on-surface">Shop &amp; System Settings</h1>
          {saved && <span className="text-body-sm text-success font-medium">Settings saved.</span>}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-lg">
          <section className="bg-surface border border-border rounded p-xl flex flex-col gap-md">
            <h2 className="font-headline text-headline-md text-on-surface">Business Profile</h2>
            <label className="flex flex-col gap-xs">
              <span className="text-label-md text-on-surface">Shop Name</span>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="px-md py-sm rounded-sm border border-border text-body-sm"
              />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-sm">
              <label className="flex flex-col gap-xs">
                <span className="text-label-md text-on-surface">Owner / Proprietor Name</span>
                <input
                  type="text"
                  value={form.owner}
                  onChange={(e) => setForm({ ...form, owner: e.target.value })}
                  className="px-md py-sm rounded-sm border border-border text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="text-label-md text-on-surface">Shop Mobile / WhatsApp</span>
                <input
                  type="text"
                  value={form.mobile}
                  onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                  className="px-md py-sm rounded-sm border border-border font-mono text-mono-sm"
                />
              </label>
            </div>
            <label className="flex flex-col gap-xs">
              <span className="text-label-md text-on-surface">Address</span>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="px-md py-sm rounded-sm border border-border text-body-sm"
              />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-sm">
              <label className="flex flex-col gap-xs">
                <span className="text-label-md text-on-surface">City / Town</span>
                <input
                  type="text"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className="px-md py-sm rounded-sm border border-border text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="text-label-md text-on-surface">State</span>
                <input
                  type="text"
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                  className="px-md py-sm rounded-sm border border-border text-body-sm"
                />
              </label>
            </div>
            <label className="flex flex-col gap-xs">
              <span className="text-label-md text-on-surface">GSTIN (Optional)</span>
              <input
                type="text"
                value={form.gstin}
                onChange={(e) => setForm({ ...form, gstin: e.target.value })}
                className="px-md py-sm rounded-sm border border-border font-mono text-mono-sm"
              />
            </label>
            <div className="pt-sm border-t border-border flex flex-col gap-sm">
              <div className="flex items-center justify-between gap-sm">
                <h3 className="font-headline text-headline-sm text-on-surface">
                  Merchant Dynamic UPI API
                </h3>
                <span className="px-xs py-0.5 rounded-full bg-info-soft text-on-info-soft text-label-sm font-label">
                  {form.upiEnv}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-sm">
                <label className="flex flex-col gap-xs">
                  <span className="text-label-md text-on-surface">Dynamic UPI Provider</span>
                  <select
                    value={form.upiProvider}
                    onChange={(e) => setForm({ ...form, upiProvider: e.target.value })}
                    className="px-md py-sm rounded-sm border border-border text-body-sm"
                  >
                    <option value="DIRECT_VPA">Direct Merchant VPA (QR Only / Manual)</option>
                    <option value="BANK_DYNAMIC_WEBHOOK">Bank Current Account / SMS Webhook (0% MDR)</option>
                    <option value="PHONEPE_DYNAMIC">PhonePe Business Dynamic QR API</option>
                    <option value="PAYTM_DYNAMIC">Paytm Business Dynamic QR API</option>
                    <option value="RAZORPAY_QR">Razorpay UPI QR API</option>
                  </select>
                </label>

                <label className="flex flex-col gap-xs">
                  <span className="text-label-md text-on-surface">Environment Mode</span>
                  <select
                    value={form.upiEnv}
                    onChange={(e) => setForm({ ...form, upiEnv: e.target.value })}
                    className="px-md py-sm rounded-sm border border-border text-body-sm"
                  >
                    <option value="SANDBOX">Sandbox (Local / Safe Simulation)</option>
                    <option value="PRODUCTION">Production (Live Bank / PSP API)</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-sm">
                <label className="flex flex-col gap-xs">
                  <span className="text-label-md text-on-surface">Merchant UPI ID (VPA)</span>
                  <input
                    type="text"
                    placeholder="e.g. munishachicken@okaxis"
                    value={form.upiVpa}
                    onChange={(e) => setForm({ ...form, upiVpa: e.target.value })}
                    className="px-md py-sm rounded-sm border border-border font-mono text-mono-sm"
                  />
                </label>
                <label className="flex flex-col gap-xs">
                  <span className="text-label-md text-on-surface">UPI Payee Display Name</span>
                  <input
                    type="text"
                    placeholder={shop.name}
                    value={form.upiPayeeName}
                    onChange={(e) => setForm({ ...form, upiPayeeName: e.target.value })}
                    className="px-md py-sm rounded-sm border border-border text-body-sm"
                  />
                </label>
              </div>

              {form.upiProvider !== 'DIRECT_VPA' && (
                <div className="p-md rounded-sm bg-background border border-border flex flex-col gap-sm">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-sm">
                    <label className="flex flex-col gap-xs">
                      <span className="text-label-sm text-on-surface">Merchant ID (MID)</span>
                      <input
                        type="text"
                        placeholder="Merchant ID from PSP / Bank"
                        value={form.upiMerchantId}
                        onChange={(e) => setForm({ ...form, upiMerchantId: e.target.value })}
                        className="px-sm py-xs rounded-xs border border-border font-mono text-mono-sm bg-surface"
                      />
                    </label>
                    <label className="flex flex-col gap-xs">
                      <span className="text-label-sm text-on-surface">API Key / Key ID</span>
                      <input
                        type="text"
                        placeholder="e.g. rzp_live_... or Client Key"
                        value={form.upiApiKey}
                        onChange={(e) => setForm({ ...form, upiApiKey: e.target.value })}
                        className="px-sm py-xs rounded-xs border border-border font-mono text-mono-sm bg-surface"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-sm">
                    <label className="flex flex-col gap-xs">
                      <span className="text-label-sm text-on-surface">
                        API Secret / Salt {shop.hasUpiApiSecret ? '(Configured ✓)' : ''}
                      </span>
                      <input
                        type="password"
                        placeholder={shop.hasUpiApiSecret ? 'Leave blank to keep existing' : 'Enter secret / salt'}
                        value={form.upiApiSecret}
                        onChange={(e) => setForm({ ...form, upiApiSecret: e.target.value })}
                        className="px-sm py-xs rounded-xs border border-border font-mono text-mono-sm bg-surface"
                      />
                    </label>
                    <label className="flex flex-col gap-xs">
                      <span className="text-label-sm text-on-surface">Salt Index</span>
                      <input
                        type="text"
                        placeholder="1"
                        value={form.upiSaltIndex}
                        onChange={(e) => setForm({ ...form, upiSaltIndex: e.target.value })}
                        className="px-sm py-xs rounded-xs border border-border font-mono text-mono-sm bg-surface"
                      />
                    </label>
                    <label className="flex flex-col gap-xs">
                      <span className="text-label-sm text-on-surface">
                        Webhook Secret {shop.hasUpiWebhookSecret ? '(Configured ✓)' : ''}
                      </span>
                      <input
                        type="password"
                        placeholder={shop.hasUpiWebhookSecret ? 'Leave blank to keep existing' : 'Optional webhook secret'}
                        value={form.upiWebhookSecret}
                        onChange={(e) => setForm({ ...form, upiWebhookSecret: e.target.value })}
                        className="px-sm py-xs rounded-xs border border-border font-mono text-mono-sm bg-surface"
                      />
                    </label>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-sm">
                <label className="flex flex-col gap-xs">
                  <span className="text-label-md text-on-surface">Platform / SaaS Fee per Order (₹)</span>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={form.platformFeePerOrder}
                    onChange={(e) => setForm({ ...form, platformFeePerOrder: e.target.value })}
                    className="px-md py-sm rounded-sm border border-border text-body-sm tabular-nums"
                  />
                </label>
                <div className="flex flex-col justify-end gap-xs">
                  <button
                    type="button"
                    disabled={testingUpi}
                    onClick={async () => {
                      setTestingUpi(true);
                      setUpiTestResult(null);
                      try {
                        await handleSave();
                        const res = await testUpiConnection();
                        setUpiTestResult(res);
                        showToast('Dynamic UPI API test succeeded');
                      } catch (err) {
                        setUpiTestResult({ ok: false, error: err?.message || 'Test failed' });
                      } finally {
                        setTestingUpi(false);
                      }
                    }}
                    className="px-md py-sm rounded-sm border border-primary text-primary hover:bg-primary-soft text-label-md font-label disabled:opacity-50"
                  >
                    {testingUpi ? 'Testing Dynamic QR...' : 'Save & Test Dynamic UPI API'}
                  </button>
                </div>
              </div>

              <label className="flex items-center justify-between text-body-sm cursor-pointer pt-xs">
                <span>Auto-print QR Slip &amp; Paid Bill on UPI Checkout</span>
                <input
                  type="checkbox"
                  checked={form.autoPrintUpi}
                  onChange={(e) => setForm({ ...form, autoPrintUpi: e.target.checked })}
                  className="rounded-xs text-primary"
                />
              </label>

              <label className="flex items-center justify-between text-body-sm cursor-pointer">
                <span>
                  Enable Unique-Paise Disambiguation (+₹0.01..₹0.09 for SMS/Notification Webhooks)
                </span>
                <input
                  type="checkbox"
                  checked={form.upiUniquePaise}
                  onChange={(e) => setForm({ ...form, upiUniquePaise: e.target.checked })}
                  className="rounded-xs text-primary"
                />
              </label>

              {upiTestResult && (
                <div
                  className={`p-sm rounded-xs border text-label-sm ${
                    upiTestResult.ok
                      ? 'bg-success-soft text-on-success-soft border-success/40'
                      : 'bg-danger-soft text-on-danger-soft border-danger/40'
                  }`}
                >
                  {upiTestResult.ok ? (
                    <div className="flex flex-col gap-0.5">
                      <span>
                        <strong>Connected ({upiTestResult.provider} · {upiTestResult.env})</strong>
                        {upiTestResult.sandboxSimulated ? ' [Sandbox Simulation]' : ''}
                      </span>
                      <span className="font-mono text-mono-sm break-all">
                        Webhook Endpoint: {window.location.origin}
                        {upiTestResult.webhookPath}
                      </span>
                    </div>
                  ) : (
                    <span>Test failed: {upiTestResult.error}</span>
                  )}
                </div>
              )}
            </div>
          </section>

          <section className="bg-surface border border-border rounded p-xl flex flex-col gap-md">
            <h2 className="font-headline text-headline-md text-on-surface">Language &amp; Regional</h2>
            <label className="flex flex-col gap-xs">
              <span className="text-label-md text-on-surface">Interface Language</span>
              <select
                value={form.language}
                onChange={(e) => setForm({ ...form, language: e.target.value })}
                className="px-md py-sm rounded-sm border border-border text-body-sm"
              >
                <option>English (India)</option>
                <option>Telugu (తెలుగు — Coming Soon)</option>
              </select>
            </label>
            <label className="flex flex-col gap-xs">
              <span className="text-label-md text-on-surface">Currency &amp; Weight Units</span>
              <input
                type="text"
                readOnly
                value="INR (₹) · Kilograms (kg) & Grams (g)"
                className="px-md py-sm rounded-sm border border-border bg-surface-muted text-body-sm"
              />
            </label>
            <label className="flex flex-col gap-xs">
              <span className="text-label-md text-on-surface">Thermal Receipt Width</span>
              <select
                value={form.receiptWidth}
                onChange={(e) => setForm({ ...form, receiptWidth: e.target.value })}
                className="px-md py-sm rounded-sm border border-border text-body-sm"
              >
                <option>80mm Thermal Printer</option>
                <option>58mm Compact Thermal</option>
              </select>
            </label>
          </section>

          <section className="bg-surface border border-border rounded p-xl flex flex-col gap-md">
            <h2 className="font-headline text-headline-md text-on-surface">
              Inventory &amp; Processing Rules
            </h2>
            <label className="flex items-center justify-between text-body-sm cursor-pointer">
              <span>Require reason on manual stock adjustment</span>
              <input
                type="checkbox"
                checked={form.rules.requireAdjustmentReason}
                onChange={(e) =>
                  setForm({
                    ...form,
                    rules: { ...form.rules, requireAdjustmentReason: e.target.checked },
                  })
                }
                className="rounded-xs text-primary"
              />
            </label>
            <label className="flex items-center justify-between text-body-sm cursor-pointer">
              <span>Warn on processing weight reconciliation mismatch</span>
              <input
                type="checkbox"
                checked={form.rules.warnWeightMismatch}
                onChange={(e) =>
                  setForm({
                    ...form,
                    rules: { ...form.rules, warnWeightMismatch: e.target.checked },
                  })
                }
                className="rounded-xs text-primary"
              />
            </label>
            <label className="flex items-center justify-between text-body-sm cursor-pointer">
              <span>Never overwrite shop selling prices from market feed</span>
              <input
                type="checkbox"
                checked={form.rules.protectShopPrices}
                onChange={(e) =>
                  setForm({
                    ...form,
                    rules: { ...form.rules, protectShopPrices: e.target.checked },
                  })
                }
                className="rounded-xs text-primary"
              />
            </label>
          </section>

          <section className="bg-surface border border-border rounded p-xl flex flex-col gap-md">
            <h2 className="font-headline text-headline-md text-on-surface">
              Product &amp; Livestock Categories
            </h2>
            <p className="text-body-sm text-on-surface-muted">
              Add or edit livestock types, meat cuts, and custom products anytime.
            </p>
            <div className="flex flex-wrap gap-xs">
              {[
                { key: 'Chicken', label: 'Chicken & Poultry' },
                { key: 'Mutton', label: 'Mutton, Goat & Sheep' },
                { key: 'Fish & Seafood', label: 'Fish & Seafood' },
                { key: 'Pork', label: 'Pork' },
                { key: 'Beef / Buffalo', label: 'Beef / Buffalo' },
              ].map((cat) => {
                const active = (shop.categories || []).includes(cat.key);
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() =>
                      setShop((prev) => ({
                        ...prev,
                        categories: active
                          ? prev.categories.filter((c) => c !== cat.key)
                          : [...prev.categories, cat.key],
                      }))
                    }
                    className={`px-sm py-xs rounded-full text-label-sm border transition-colors ${
                      active
                        ? 'bg-primary-soft text-on-primary-soft border-primary/30'
                        : 'bg-surface-muted text-on-surface-muted border-border'
                    }`}
                  >
                    {active ? '✓ ' : '+ '}
                    {cat.label}
                  </button>
                );
              })}
            </div>
            <div className="pt-md border-t border-border flex flex-col gap-sm">
              <span className="text-label-md text-on-surface">Shop Branches ({(shop.branches || []).length})</span>
              <div className="flex flex-wrap gap-xs">
                {(shop.branches || []).map((b) => (
                  <span
                    key={b}
                    className={`inline-flex items-center gap-xs px-sm py-xs rounded-full text-label-sm border ${
                      shop.branch === b
                        ? 'bg-primary-soft text-on-primary-soft border-primary/30'
                        : 'bg-surface-muted text-on-surface-muted border-border'
                    }`}
                  >
                    <span>{b}</span>
                    {(shop.branches || []).length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setShop((prev) => {
                            const next = (prev.branches || []).filter((x) => x !== b);
                            return { ...prev, branches: next, branch: prev.branch === b ? next[0] : prev.branch };
                          })
                        }
                        className="text-danger hover:underline ml-xs"
                        aria-label={`Remove branch ${b}`}
                      >
                        ×
                      </button>
                    )}
                  </span>
                ))}
              </div>
              <div className="flex gap-xs">
                <input
                  type="text"
                  placeholder="Add branch (e.g. Guntur Road Counter)"
                  value={newBranch}
                  onChange={(e) => setNewBranch(e.target.value)}
                  className="flex-1 px-md py-xs rounded-sm border border-border text-body-sm"
                />
                <button
                  type="button"
                  onClick={() => {
                    const name = newBranch.trim();
                    if (!name || (shop.branches || []).includes(name)) return;
                    setShop((prev) => ({ ...prev, branches: [...(prev.branches || []), name] }));
                    setNewBranch('');
                    showToast(`Added branch "${name}"`);
                  }}
                  className="px-md py-xs rounded-sm bg-primary text-on-primary text-label-sm font-label"
                >
                  + Add Branch
                </button>
              </div>
            </div>
            <div className="pt-md border-t border-border flex flex-wrap items-center justify-between gap-md">
              <BrandLogo className="w-10 h-10 shrink-0" showWordmark subtitle="All-Meat ERP + POS · by IndentDev" />
              <div className="flex flex-wrap gap-sm">
                <a
                  href="/logo.svg"
                  download="meatflow-logo.svg"
                  className="px-md py-xs rounded-sm border border-border text-label-md font-label text-on-surface hover:bg-surface-muted"
                >
                  Download SVG Logo
                </a>
                <a
                  href="/icons/icon-512.png"
                  download="meatflow-app-icon-512.png"
                  className="px-md py-xs rounded-sm border border-border text-label-md font-label text-on-surface hover:bg-surface-muted"
                >
                  Download App Icon (PNG)
                </a>
              </div>
            </div>
          </section>
        </div>
      </main>
    </AppShell>
  );
}
