import { useEffect, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import AppShell from '../components/AppShell';
import CustomSelect from '../components/CustomSelect';
import Pagination, { usePagination } from '../components/Pagination';
import { isCategoryEnabled, useMeatFlow } from '../context/MeatFlowContext';

export default function CutInventoryPage() {
  const {
    shop,
    catalog,
    cutInventory,
    recordStockAdjustment,
    createCatalogItem,
    updateCatalogItem,
    deleteCatalogItem,
    updateCutReorder,
    hasPermission,
  } = useMeatFlow();
  const [filter, setFilter] = useState('All Cuts');
  const [adjOpen, setAdjOpen] = useState(false);
  const [adjProduct, setAdjProduct] = useState(cutInventory[0]?.product || '');
  const [adjDelta, setAdjDelta] = useState(-0.5);
  const [adjReason, setAdjReason] = useState('');
  const [addSkuOpen, setAddSkuOpen] = useState(false);
  const [editingSku, setEditingSku] = useState(null);
  const [reorderTarget, setReorderTarget] = useState(null);
  const [reorderVal, setReorderVal] = useState(5);
  const [skuForm, setSkuForm] = useState({
    name: '',
    categoryKey: 'chicken',
    retail: 320,
    wholesale: 295,
    bulk: 280,
    stockKg: 10,
    reorder: 5,
    unit: '',
  });

  useEffect(() => {
    if (cutInventory.length > 0 && !cutInventory.some((c) => c.product === adjProduct)) {
      setAdjProduct(cutInventory[0].product);
    }
  }, [cutInventory, adjProduct]);

  const allCatalog = [
    ...(catalog.chicken || []),
    ...(catalog.mutton || []),
    ...(catalog.seafood || []),
    ...(catalog.pork || []),
    ...(catalog.beef || []),
    ...(catalog.other || []),
  ];

  const requireReason = shop.rules?.requireAdjustmentReason !== false;

  const enabledTabs = [
    'All Cuts',
    ...['Chicken', 'Mutton', 'Seafood', 'Pork', 'Beef', 'Other'].filter(
      (c) => c === 'Other' ? cutInventory.some((r) => r.category === 'Other') : isCategoryEnabled(shop.categories, c)
    ),
  ];
  const filtered = cutInventory.filter(
    (row) =>
      (row.category === 'Other' || isCategoryEnabled(shop.categories, row.category)) &&
      (filter === 'All Cuts' || row.category === filter)
  );
  const pager = usePagination(filtered, 15);

  const handleSaveAdjustment = async () => {
    if (!adjProduct || (requireReason && !adjReason.trim())) return;
    await recordStockAdjustment({
      product: adjProduct,
      deltaKg: Number(adjDelta) || 0,
      reason: adjReason.trim() || 'Manual stock adjustment',
    });
    setAdjReason('');
    setAdjOpen(false);
  };

  return (
    <AppShell
      title="Cut-Wise Inventory"
      headerRight={
        <div className="flex gap-sm">
          {hasPermission('prices') && (
            <button
              type="button"
              onClick={() => setAddSkuOpen(true)}
              className="px-md py-xs rounded-sm border border-border bg-surface text-label-md font-label hover:bg-surface-muted"
            >
              + Add Cut / SKU
            </button>
          )}
          <button
            type="button"
            onClick={() => setAdjOpen(true)}
            className="px-md py-xs rounded-sm bg-primary text-on-primary text-label-md font-label hover:bg-primary-dark"
          >
            Record stock adjustment
          </button>
        </div>
      }
    >
      <main className="flex-1 min-w-0 p-md sm:p-lg lg:p-xl max-w-[1440px] w-full mx-auto flex flex-col gap-xl overflow-x-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-md">
          <div>
            <h1 className="font-headline text-headline-lg text-on-surface">
              Cut-Wise Inventory &amp; Stock Ledger
            </h1>
            <p className="text-body-sm text-on-surface-muted">
              Every quantity is reconciled from opening stock, processing batches, purchases, sales, and wastage
            </p>
          </div>
          <div className="flex flex-wrap gap-xs p-xs rounded-sm bg-surface-muted border border-border">
            {enabledTabs.map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={
                  filter === tab
                    ? 'px-md py-xs rounded-xs bg-surface text-on-surface text-label-md font-label shadow-sm'
                    : 'px-md py-xs rounded-xs text-on-surface-muted text-label-md font-label hover:text-on-surface'
                }
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {/* Mobile Card View (< md) */}
        <div className="md:hidden flex flex-col gap-sm">
          {pager.paginatedItems.map((row) => {
            const isLow = row.available <= row.reorder;
            const catSku = allCatalog.find((ci) => ci.name.toLowerCase() === row.product.toLowerCase());
            return (
              <div key={row.id} className="bg-surface border border-border rounded p-md flex flex-col gap-sm">
                <div className="flex items-start justify-between gap-sm">
                  <div className="flex items-center gap-sm min-w-0">
                    {row.image && (
                      <img
                        src={row.image}
                        alt={row.product}
                        className="w-9 h-9 rounded-xs object-cover border border-border shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="font-medium text-on-surface truncate">{row.product}</p>
                      <p className="text-label-sm text-on-surface-muted tabular-nums">
                        Available: <strong className={isLow ? 'text-on-warning-soft' : 'text-on-surface'}>{row.available.toFixed(2)} kg</strong>
                      </p>
                    </div>
                  </div>
                  <span
                    className={`px-sm py-xs rounded-full text-label-sm shrink-0 ${
                      isLow ? 'bg-warning-soft text-on-warning-soft' : 'bg-success-soft text-on-success-soft'
                    }`}
                  >
                    {isLow ? 'Low stock' : 'Healthy'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-xs pt-xs border-t border-border text-label-sm tabular-nums">
                  <div>
                    <span className="text-on-surface-muted block">Processed</span>
                    <strong className="text-primary">+{row.processed.toFixed(2)} kg</strong>
                  </div>
                  <div>
                    <span className="text-on-surface-muted block">Sales</span>
                    <strong>{row.sales.toFixed(2)} kg</strong>
                  </div>
                  <div>
                    <span className="text-on-surface-muted block">Reorder</span>
                    <button
                      type="button"
                      onClick={() => {
                        setReorderTarget(row);
                        setReorderVal(row.reorder);
                      }}
                      className="font-medium underline decoration-dotted text-primary"
                    >
                      {row.reorder.toFixed(2)} kg
                    </button>
                  </div>
                </div>
                {hasPermission('prices') && catSku && (
                  <div className="flex items-center justify-end gap-xs pt-xs border-t border-border">
                    <button
                      type="button"
                      onClick={() =>
                        setEditingSku({
                          id: catSku.id,
                          name: catSku.name,
                          retail: catSku.retail,
                          wholesale: catSku.wholesale,
                          bulk: catSku.bulk ?? catSku.wholesale,
                          stockKg: catSku.stockKg,
                        })
                      }
                      className="px-sm py-xs rounded-xs border border-border text-label-sm font-label inline-flex items-center gap-xs"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteCatalogItem(catSku.id);
                      }}
                      className="px-sm py-xs rounded-xs border border-border text-danger text-label-sm font-label inline-flex items-center gap-xs"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="hidden md:block bg-surface border border-border rounded overflow-x-auto">
          <table className="w-full text-left border-collapse text-body-sm">
            <thead className="bg-surface-muted border-b border-border">
              <tr>
                <th className="px-md py-md text-label-md text-on-surface-muted">Product</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Opening</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Purchased</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Processed (+)</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Sales (-)</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Wastage</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Adjustments</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Available</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Reorder</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Status</th>
                {hasPermission('prices') && (
                  <th className="px-md py-md text-label-md text-on-surface-muted text-right">SKU</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-border tabular-nums">
              {pager.paginatedItems.map((row) => {
                const isLow = row.available <= row.reorder;
                const catSku = allCatalog.find((ci) => ci.name.toLowerCase() === row.product.toLowerCase());
                return (
                  <tr key={row.id} className="hover:bg-surface-muted">
                    <td className="px-md py-md font-medium">
                      <div className="flex items-center gap-sm">
                        {row.image && (
                          <img
                            src={row.image}
                            alt={row.product}
                            className="w-8 h-8 rounded-xs object-cover border border-border shrink-0"
                          />
                        )}
                        <span>{row.product}</span>
                      </div>
                    </td>
                    <td className="px-md py-md text-right">{row.opening.toFixed(2)} kg</td>
                    <td className="px-md py-md text-right">{row.purchased.toFixed(2)} kg</td>
                    <td className="px-md py-md text-right text-primary">+{row.processed.toFixed(2)} kg</td>
                    <td className="px-md py-md text-right">{row.sales.toFixed(2)} kg</td>
                    <td className="px-md py-md text-right">{row.wastage.toFixed(2)} kg</td>
                    <td className="px-md py-md text-right">{row.adjustments.toFixed(2)} kg</td>
                    <td
                      className={`px-md py-md text-right font-headline ${
                        isLow ? 'text-on-warning-soft' : 'text-on-surface'
                      }`}
                    >
                      {row.available.toFixed(2)} kg
                    </td>
                    <td className="px-md py-md text-right text-on-surface-muted">
                      <button
                        type="button"
                        onClick={() => {
                          setReorderTarget(row);
                          setReorderVal(row.reorder);
                        }}
                        className="hover:text-primary underline decoration-dotted"
                        title="Click to edit reorder level"
                      >
                        {row.reorder.toFixed(2)} kg
                      </button>
                    </td>
                    <td className="px-md py-md">
                      <span
                        className={`px-sm py-xs rounded-full text-label-sm ${
                          isLow
                            ? 'bg-warning-soft text-on-warning-soft'
                            : 'bg-success-soft text-on-success-soft'
                        }`}
                      >
                        {isLow ? 'Low stock' : 'Healthy'}
                      </span>
                    </td>
                    {hasPermission('prices') && (
                      <td className="px-md py-md text-right">
                        {catSku && (
                          <div className="inline-flex items-center gap-xs">
                            <button
                              type="button"
                              aria-label={`Edit ${row.product}`}
                              onClick={() =>
                                setEditingSku({
                                  id: catSku.id,
                                  name: catSku.name,
                                  retail: catSku.retail,
                                  wholesale: catSku.wholesale,
                                  bulk: catSku.bulk ?? catSku.wholesale,
                                  stockKg: catSku.stockKg,
                                })
                              }
                              className="p-xs rounded-xs text-on-surface-muted hover:text-primary hover:bg-surface-muted"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete ${row.product}`}
                              onClick={async () => {
                                await deleteCatalogItem(catSku.id);
                              }}
                              className="p-xs rounded-xs text-on-surface-muted hover:text-danger hover:bg-danger-soft"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Pagination
          page={pager.page}
          totalPages={pager.totalPages}
          totalItems={pager.totalItems}
          pageSize={pager.pageSize}
          onPageChange={pager.setPage}
          onPageSizeChange={pager.setPageSize}
        />
      </main>

      {/* Add Product / Cut SKU Modal */}
      {addSkuOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-on-background/50 p-md sm:p-lg">
          <div className="bg-surface border border-border rounded-md w-full max-w-md max-h-[90vh] overflow-y-auto p-lg sm:p-xl flex flex-col gap-md">
            <h2 className="font-headline text-headline-md text-on-surface">Add New Meat Cut / SKU</h2>
            <input
              type="text"
              placeholder="Cut name (e.g. Chicken Drumstick Boneless)"
              value={skuForm.name}
              onChange={(e) => setSkuForm({ ...skuForm, name: e.target.value })}
              className="px-md py-sm rounded-sm border border-border text-body-sm"
            />
            <CustomSelect
              value={skuForm.categoryKey}
              onChange={(val) => setSkuForm({ ...skuForm, categoryKey: val })}
              options={[
                { value: 'chicken', label: 'Chicken' },
                { value: 'mutton', label: 'Mutton' },
                { value: 'seafood', label: 'Seafood' },
                { value: 'pork', label: 'Pork' },
                { value: 'beef', label: 'Beef' },
                { value: 'other', label: 'Other' },
              ]}
            />
            <div className="grid grid-cols-2 gap-sm text-body-sm">
              <label className="flex flex-col gap-xs">
                <span className="text-label-md">Retail ₹/kg</span>
                <input
                  type="number"
                  value={skuForm.retail}
                  onChange={(e) => setSkuForm({ ...skuForm, retail: e.target.value })}
                  className="px-md py-sm rounded-sm border border-border tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="text-label-md">Wholesale ₹/kg</span>
                <input
                  type="number"
                  value={skuForm.wholesale}
                  onChange={(e) => setSkuForm({ ...skuForm, wholesale: e.target.value })}
                  className="px-md py-sm rounded-sm border border-border tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="text-label-md">Bulk ₹</span>
                <input
                  type="number"
                  value={skuForm.bulk}
                  onChange={(e) => setSkuForm({ ...skuForm, bulk: e.target.value })}
                  className="px-md py-sm rounded-sm border border-border tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="text-label-md">Unit</span>
                <CustomSelect
                  value={skuForm.unit}
                  onChange={(val) => setSkuForm({ ...skuForm, unit: val })}
                  options={[
                    { value: '', label: 'Weight (kg)' },
                    { value: 'tray', label: 'Tray' },
                  ]}
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="text-label-md">Opening Stock</span>
                <input
                  type="number"
                  step="0.5"
                  value={skuForm.stockKg}
                  onChange={(e) => setSkuForm({ ...skuForm, stockKg: e.target.value })}
                  className="px-md py-sm rounded-sm border border-border tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="text-label-md">Reorder Alert</span>
                <input
                  type="number"
                  step="0.5"
                  value={skuForm.reorder}
                  onChange={(e) => setSkuForm({ ...skuForm, reorder: e.target.value })}
                  className="px-md py-sm rounded-sm border border-border tabular-nums"
                />
              </label>
            </div>
            <div className="flex justify-end gap-sm pt-sm">
              <button
                type="button"
                onClick={() => setAddSkuOpen(false)}
                className="px-md py-sm rounded-sm border border-border text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!skuForm.name.trim()}
                onClick={async () => {
                  await createCatalogItem({
                    ...skuForm,
                    retail: Number(skuForm.retail) || 0,
                    wholesale: Number(skuForm.wholesale) || 0,
                    bulk: Number(skuForm.bulk) || 0,
                    stockKg: Number(skuForm.stockKg) || 0,
                    reorder: Number(skuForm.reorder) || 0,
                    unit: skuForm.unit || undefined,
                  });
                  setSkuForm({ ...skuForm, name: '' });
                  setAddSkuOpen(false);
                }}
                className="px-md py-sm rounded-sm bg-primary text-on-primary text-label-md disabled:opacity-50"
              >
                Save Cut SKU
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Stock Adjustment Modal */}
      {adjOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-on-background/50 p-md sm:p-lg">
          <div className="bg-surface border border-border rounded-md w-full max-w-md max-h-[90vh] overflow-y-auto p-lg sm:p-xl flex flex-col gap-md">
            <h2 className="font-headline text-headline-md text-on-surface">Record Stock Adjustment</h2>
            <label className="flex flex-col gap-xs">
              <span className="text-label-md text-on-surface">Product</span>
              <CustomSelect
                searchable
                searchPlaceholder="Search product..."
                value={adjProduct}
                onChange={(val) => setAdjProduct(val)}
                options={cutInventory.map((c) => ({ value: c.product, label: c.product }))}
              />
            </label>
            <label className="flex flex-col gap-xs">
              <span className="text-label-md text-on-surface">Adjustment (kg)</span>
              <input
                type="number"
                step="0.1"
                value={adjDelta}
                onChange={(e) => setAdjDelta(e.target.value)}
                className="px-md py-sm rounded-sm border border-border text-body-sm tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-xs">
              <span className="text-label-md text-on-surface">
                Reason {requireReason ? '(mandatory for audit)' : '(optional)'}
              </span>
              <input
                type="text"
                value={adjReason}
                onChange={(e) => setAdjReason(e.target.value)}
                placeholder="e.g. Chiller trim / spoilage"
                className="px-md py-sm rounded-sm border border-border text-body-sm"
              />
            </label>
            <div className="flex justify-end gap-sm pt-sm">
              <button
                type="button"
                onClick={() => setAdjOpen(false)}
                className="px-md py-sm rounded-sm border border-border text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!adjProduct || (requireReason && !adjReason.trim())}
                onClick={handleSaveAdjustment}
                className="px-md py-sm rounded-sm bg-primary text-on-primary text-label-md disabled:opacity-50"
              >
                Save adjustment
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit SKU Modal */}
      {editingSku && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-on-background/50 p-md sm:p-lg">
          <div className="bg-surface border border-border rounded-md w-full max-w-md max-h-[90vh] overflow-y-auto p-lg sm:p-xl flex flex-col gap-md">
            <h2 className="font-headline text-headline-md text-on-surface">Edit Cut SKU</h2>
            <input
              type="text"
              value={editingSku.name}
              onChange={(e) => setEditingSku({ ...editingSku, name: e.target.value })}
              className="px-md py-sm rounded-sm border border-border text-body-sm"
            />
            <div className="grid grid-cols-2 gap-sm text-body-sm">
              <label className="flex flex-col gap-xs">
                <span className="text-label-md">Retail ₹</span>
                <input
                  type="number"
                  value={editingSku.retail}
                  onChange={(e) => setEditingSku({ ...editingSku, retail: e.target.value })}
                  className="px-md py-sm rounded-sm border border-border tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="text-label-md">Wholesale ₹</span>
                <input
                  type="number"
                  value={editingSku.wholesale}
                  onChange={(e) => setEditingSku({ ...editingSku, wholesale: e.target.value })}
                  className="px-md py-sm rounded-sm border border-border tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="text-label-md">Bulk ₹</span>
                <input
                  type="number"
                  value={editingSku.bulk}
                  onChange={(e) => setEditingSku({ ...editingSku, bulk: e.target.value })}
                  className="px-md py-sm rounded-sm border border-border tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-xs">
                <span className="text-label-md">Stock on Hand</span>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={editingSku.stockKg}
                  onChange={(e) => setEditingSku({ ...editingSku, stockKg: e.target.value })}
                  className="px-md py-sm rounded-sm border border-border tabular-nums"
                />
              </label>
            </div>
            <div className="flex justify-end gap-sm pt-sm">
              <button
                type="button"
                onClick={() => setEditingSku(null)}
                className="px-md py-sm rounded-sm border border-border text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!editingSku.name.trim()}
                onClick={async () => {
                  await updateCatalogItem(editingSku.id, {
                    name: editingSku.name.trim(),
                    retail: Number(editingSku.retail) || 0,
                    wholesale: Number(editingSku.wholesale) || 0,
                    bulk: Number(editingSku.bulk) || 0,
                    stockKg: Math.max(0, Number(editingSku.stockKg) || 0),
                  });
                  setEditingSku(null);
                }}
                className="px-md py-sm rounded-sm bg-primary text-on-primary text-label-md disabled:opacity-50"
              >
                Update SKU
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reorder Threshold Modal */}
      {reorderTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-on-background/50 p-md sm:p-lg">
          <div className="bg-surface border border-border rounded-md w-full max-w-sm max-h-[90vh] overflow-y-auto p-lg sm:p-xl flex flex-col gap-md">
            <h2 className="font-headline text-headline-md text-on-surface">
              Reorder Alert · {reorderTarget.product}
            </h2>
            <label className="flex flex-col gap-xs">
              <span className="text-label-md text-on-surface">Threshold (kg)</span>
              <input
                type="number"
                step="0.5"
                min="0"
                value={reorderVal}
                onChange={(e) => setReorderVal(e.target.value)}
                className="px-md py-sm rounded-sm border border-border tabular-nums"
              />
            </label>
            <div className="flex justify-end gap-sm pt-sm">
              <button
                type="button"
                onClick={() => setReorderTarget(null)}
                className="px-md py-sm rounded-sm border border-border text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await updateCutReorder(reorderTarget.id, { reorder: Math.max(0, Number(reorderVal) || 0) });
                  setReorderTarget(null);
                }}
                className="px-md py-sm rounded-sm bg-primary text-on-primary text-label-md"
              >
                Save Threshold
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
