import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronDown, ChevronRight, X } from 'lucide-react';
import AppShell from '../components/AppShell';
import CustomSelect from '../components/CustomSelect';
import Pagination, { usePagination } from '../components/Pagination';
import { formatINR, formatTodayIST, useMeatFlow } from '../context/MeatFlowContext';

export default function LivestockPage() {
  const {
    livestock,
    addLivestock,
    markLivestockDead,
    approveMortalityAudit,
    isAdmin,
    selectedAnimalIds,
    setSelectedAnimalIds,
    suppliers,
  } = useMeatFlow();

  const [filter, setFilter] = useState('all');
  const [viewMode, setViewMode] = useState('grouped');
  const [expandedGroups, setExpandedGroups] = useState({});
  const [batchPickCounts, setBatchPickCounts] = useState({});
  const [drawerAnimal, setDrawerAnimal] = useState(null);
  const [addOpen, setAddOpen] = useState(false);
  const navigate = useNavigate();

  const [newAnimal, setNewAnimal] = useState({
    category: 'Chicken',
    breed: 'Broiler',
    weight: 2.45,
    rate: 148,
    supplier: suppliers[0]?.name || '',
  });

  useEffect(() => {
    if (!newAnimal.supplier && suppliers[0]?.name) {
      setNewAnimal((prev) => ({ ...prev, supplier: suppliers[0].name }));
    }
  }, [suppliers, newAnimal.supplier]);

  const available = livestock.filter((a) => a.status === 'Available');
  const chickens = available.filter((a) => a.category === 'Chicken');
  const goats = available.filter((a) => a.category === 'Goat');
  const sheep = available.filter((a) => a.category === 'Sheep');
  const dead = livestock.filter((a) => a.status === 'Dead');

  const totalWeight = available.reduce((acc, a) => acc + a.weight, 0);
  const totalValue = available.reduce((acc, a) => acc + a.weight * a.rate, 0);

  const filtered = livestock.filter((a) => {
    if (filter === 'all') return a.status !== 'Processed';
    if (filter === 'Dead') return a.status === 'Dead';
    return a.category === filter && a.status !== 'Processed';
  });

  const livestockPager = usePagination(filtered, 15);

  const groupedBatches = useMemo(() => {
    const map = new Map();
    for (const a of filtered) {
      const key = `${a.category}||${a.breed}||${a.rate}||${a.supplier}||${a.status}||${a.date || ''}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          category: a.category,
          breed: a.breed,
          rate: Number(a.rate || 0),
          supplier: a.supplier,
          status: a.status,
          date: a.date,
          image: a.image,
          items: [],
          totalWeight: 0,
          totalValue: 0,
        });
      }
      const g = map.get(key);
      g.items.push(a);
      g.totalWeight += Number(a.weight || 0);
      g.totalValue += Number(a.weight || 0) * Number(a.rate || 0);
    }
    return Array.from(map.values());
  }, [filtered]);

  const toggleGroupExpand = (key) => {
    setExpandedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleGroupSelect = (group) => {
    if (group.status !== 'Available') return;
    const ids = group.items.map((a) => a.id);
    const allSelected = ids.length > 0 && ids.every((id) => selectedAnimalIds.includes(id));
    setSelectedAnimalIds((prev) =>
      allSelected ? prev.filter((id) => !ids.includes(id)) : Array.from(new Set([...prev, ...ids]))
    );
  };

  const processNFromGroup = (group, countRaw) => {
    if (group.status !== 'Available') return;
    const count = Math.min(group.items.length, Math.max(1, Number(countRaw) || group.items.length));
    const chosenIds = group.items.slice(0, count).map((a) => a.id);
    setSelectedAnimalIds(chosenIds);
    navigate('/processing');
  };

  const toggleSelect = (id) => {
    setSelectedAnimalIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleAll = () => {
    const visibleIds = filtered.filter((a) => a.status === 'Available').map((a) => a.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedAnimalIds.includes(id));
    setSelectedAnimalIds(allSelected ? [] : visibleIds);
  };

  return (
    <AppShell
      title="Live Livestock"
      headerRight={
        <Link
          to="/processing"
          className="px-md py-xs rounded-sm bg-primary text-on-primary text-label-md font-label hover:bg-primary-dark"
        >
          Send to processing
        </Link>
      }
    >
      <main className="flex-1 min-w-0 p-md sm:p-lg lg:p-xl max-w-[1440px] w-full mx-auto flex flex-col gap-xl overflow-x-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-md">
          <div>
            <h1 className="font-headline text-headline-lg text-on-surface">Live Livestock Management</h1>
            <p className="text-body-sm text-on-surface-muted">
              Track live animals by unit count and individual weight before sale or processing
            </p>
          </div>
          <div className="flex flex-wrap gap-sm">
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="px-md py-sm rounded-sm border border-border bg-surface text-label-md font-label text-on-surface hover:bg-surface-muted"
            >
              + Add livestock
            </button>
            <Link
              to="/purchase-orders"
              className="px-md py-sm rounded-sm border border-border bg-surface text-label-md font-label text-on-surface hover:bg-surface-muted"
            >
              Record purchase
            </Link>
            <button
              type="button"
              onClick={() => navigate('/processing')}
              className="px-md py-sm rounded-sm bg-primary text-on-primary text-label-md font-label hover:bg-primary-dark"
            >
              Process selected
            </button>
          </div>
        </div>

        {/* 6 Summary Metrics */}
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-md">
          <div className="bg-surface border border-border rounded p-lg">
            <span className="text-label-md text-on-surface-muted">Total chickens</span>
            <p className="font-display text-display-sm text-on-surface tabular-nums mt-xs">
              {chickens.length}
            </p>
            <span className="text-label-sm text-primary tabular-nums">
              {chickens.reduce((a, b) => a + b.weight, 0).toFixed(2)} kg
            </span>
          </div>
          <div className="bg-surface border border-border rounded p-lg">
            <span className="text-label-md text-on-surface-muted">Total goats</span>
            <p className="font-display text-display-sm text-on-surface tabular-nums mt-xs">
              {goats.length}
            </p>
            <span className="text-label-sm text-primary tabular-nums">
              {goats.reduce((a, b) => a + b.weight, 0).toFixed(2)} kg
            </span>
          </div>
          <div className="bg-surface border border-border rounded p-lg">
            <span className="text-label-md text-on-surface-muted">Total sheep</span>
            <p className="font-display text-display-sm text-on-surface tabular-nums mt-xs">
              {sheep.length}
            </p>
            <span className="text-label-sm text-primary tabular-nums">
              {sheep.reduce((a, b) => a + Number(b.weight || 0), 0).toFixed(2)} kg
            </span>
          </div>
          <div className="bg-surface border border-border rounded p-lg">
            <span className="text-label-md text-on-surface-muted">Total live weight</span>
            <p className="font-display text-display-sm text-on-surface tabular-nums mt-xs">
              {totalWeight.toFixed(1)} kg
            </p>
            <span className="text-label-sm text-on-surface-muted">{available.length} animals</span>
          </div>
          <div className="bg-surface border border-border rounded p-lg">
            <span className="text-label-md text-on-surface-muted">Purchase value</span>
            <p className="font-display text-display-sm text-on-surface tabular-nums mt-xs">
              {formatINR(totalValue)}
            </p>
            <span className="text-label-sm text-on-surface-muted">At cost</span>
          </div>
          <div className="bg-surface border border-border rounded p-lg">
            <span className="text-label-md text-on-surface-muted">Dead livestock</span>
            <p className="font-display text-display-sm text-danger tabular-nums mt-xs">{dead.length}</p>
            <span className="text-label-sm text-on-danger-soft">Review required</span>
          </div>
        </section>

        {/* Filter Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-md">
          <div className="flex flex-wrap gap-xs p-xs rounded-sm bg-surface-muted border border-border">
            {[
              { id: 'all', label: `All (${filtered.length})` },
              { id: 'Chicken', label: 'Chicken' },
              { id: 'Goat', label: 'Goat' },
              { id: 'Sheep', label: 'Sheep' },
              { id: 'Duck', label: 'Duck' },
              { id: 'Dead', label: `Dead (${dead.length})`, danger: true },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilter(t.id)}
                className={
                  filter === t.id
                    ? 'px-md py-xs rounded-xs bg-surface text-on-surface text-label-md font-label shadow-sm'
                    : `px-md py-xs rounded-xs text-label-md font-label ${
                        t.danger ? 'text-on-danger-soft' : 'text-on-surface-muted hover:text-on-surface'
                      }`
                }
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-sm">
            <div className="inline-flex rounded-sm border border-border bg-surface p-xs gap-xs">
              <button
                type="button"
                onClick={() => setViewMode('grouped')}
                className={
                  viewMode === 'grouped'
                    ? 'px-sm py-xs rounded-xs bg-primary-soft text-on-primary-soft text-label-sm font-label'
                    : 'px-sm py-xs rounded-xs text-on-surface-muted text-label-sm font-label'
                }
              >
                Grouped ({groupedBatches.length})
              </button>
              <button
                type="button"
                onClick={() => setViewMode('units')}
                className={
                  viewMode === 'units'
                    ? 'px-sm py-xs rounded-xs bg-primary-soft text-on-primary-soft text-label-sm font-label'
                    : 'px-sm py-xs rounded-xs text-on-surface-muted text-label-sm font-label'
                }
              >
                All Units ({filtered.length})
              </button>
            </div>
            <span className="text-label-md text-primary tabular-nums">
              {selectedAnimalIds.length} selected for batch action
            </span>
          </div>
        </div>

        {/* Grouped Batch View */}
        {viewMode === 'grouped' ? (
          <>
            {/* Mobile Grouped Cards */}
            <div className="md:hidden flex flex-col gap-sm">
              {groupedBatches.length === 0 ? (
                <div className="bg-surface border border-border rounded p-xl text-center text-body-sm text-on-surface-muted">
                  No livestock in this view. Click <strong>+ Add livestock</strong> or receive a Purchase Order.
                </div>
              ) : (
                groupedBatches.map((g) => {
                  const isDead = g.status === 'Dead';
                  const isExpanded = Boolean(expandedGroups[g.key]);
                  const selectedInGroup = g.items.filter((a) => selectedAnimalIds.includes(a.id)).length;
                  const pickVal = batchPickCounts[g.key] ?? g.items.length;
                  return (
                    <div key={g.key} className="bg-surface border border-border rounded p-md flex flex-col gap-sm">
                      <div className="flex items-start justify-between gap-sm">
                        <div className="flex items-center gap-sm min-w-0">
                          {g.image && (
                            <img src={g.image} alt={g.category} className="w-10 h-10 rounded-xs object-cover border border-border shrink-0" />
                          )}
                          <div className="min-w-0">
                            <p className="font-medium text-on-surface truncate">
                              {g.category} · {g.breed}
                            </p>
                            <p className="text-label-sm text-on-surface-muted truncate">
                              {g.supplier} · {g.items.length} unit(s)
                            </p>
                          </div>
                        </div>
                        <span
                          className={`px-sm py-xs rounded-full text-label-sm shrink-0 ${
                            isDead ? 'bg-danger-soft text-on-danger-soft' : 'bg-success-soft text-on-success-soft'
                          }`}
                        >
                          {isDead ? 'Deceased' : g.status}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-xs pt-xs border-t border-border text-label-sm tabular-nums">
                        <div>
                          <span className="text-on-surface-muted block">Total Wt</span>
                          <strong>{g.totalWeight.toFixed(2)} kg</strong>
                        </div>
                        <div>
                          <span className="text-on-surface-muted block">Rate</span>
                          <strong>₹{g.rate}/kg</strong>
                        </div>
                        <div>
                          <span className="text-on-surface-muted block">Value</span>
                          <strong>{formatINR(g.totalValue)}</strong>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-xs pt-xs border-t border-border">
                        {!isDead && (
                          <>
                            <input
                              type="number"
                              min="1"
                              max={g.items.length}
                              value={pickVal}
                              onChange={(e) => setBatchPickCounts((p) => ({ ...p, [g.key]: e.target.value }))}
                              className="w-16 px-xs py-xs rounded-xs border border-border text-label-sm text-right tabular-nums"
                            />
                            <button
                              type="button"
                              onClick={() => processNFromGroup(g, pickVal)}
                              className="flex-1 py-xs px-sm rounded-xs bg-primary text-on-primary text-label-sm font-label"
                            >
                              Process ({Math.min(g.items.length, Math.max(1, Number(pickVal) || g.items.length))})
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => toggleGroupExpand(g.key)}
                          className="py-xs px-sm rounded-xs border border-border text-label-sm font-label text-on-surface-muted"
                        >
                          {isExpanded ? 'Hide Units' : `Units (${g.items.length})`}
                        </button>
                      </div>
                      {selectedInGroup > 0 && (
                        <span className="text-label-sm text-primary">{selectedInGroup} selected</span>
                      )}
                      {isExpanded && (
                        <div className="pt-xs border-t border-border flex flex-col gap-xs max-h-60 overflow-y-auto">
                          {g.items.slice(0, 50).map((a) => (
                            <div
                              key={a.id}
                              onClick={() => setDrawerAnimal(a)}
                              className="flex items-center justify-between p-xs rounded-xs bg-background border border-border text-label-sm cursor-pointer"
                            >
                              <span className="font-mono text-primary">{a.shortId || a.id}</span>
                              <span className="tabular-nums">{a.weight.toFixed(2)} kg</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Desktop Grouped Table */}
            <div className="hidden md:block bg-surface border border-border rounded overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-muted border-b border-border">
                  <tr>
                    <th className="px-md py-md w-10">
                      <input
                        type="checkbox"
                        aria-label="Select all"
                        onChange={toggleAll}
                        checked={
                          filtered.filter((a) => a.status === 'Available').length > 0 &&
                          filtered
                            .filter((a) => a.status === 'Available')
                            .every((a) => selectedAnimalIds.includes(a.id))
                        }
                        className="rounded-xs text-primary"
                      />
                    </th>
                    <th className="px-md py-md text-label-md text-on-surface-muted">Batch / Lot</th>
                    <th className="px-md py-md text-label-md text-on-surface-muted text-right">Units</th>
                    <th className="px-md py-md text-label-md text-on-surface-muted text-right">Total Weight</th>
                    <th className="px-md py-md text-label-md text-on-surface-muted text-right">Rate</th>
                    <th className="px-md py-md text-label-md text-on-surface-muted text-right">Total Value</th>
                    <th className="px-md py-md text-label-md text-on-surface-muted">Supplier</th>
                    <th className="px-md py-md text-label-md text-on-surface-muted">Status</th>
                    <th className="px-md py-md text-label-md text-on-surface-muted text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-body-sm">
                  {groupedBatches.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-lg py-xl text-center text-body-sm text-on-surface-muted">
                        No livestock in this view. Click <strong>+ Add livestock</strong> or receive a Purchase Order.
                      </td>
                    </tr>
                  ) : (
                    groupedBatches.map((g) => {
                      const isDead = g.status === 'Dead';
                      const isExpanded = Boolean(expandedGroups[g.key]);
                      const ids = g.items.map((a) => a.id);
                      const allGroupSelected = !isDead && ids.length > 0 && ids.every((id) => selectedAnimalIds.includes(id));
                      const avgWt = g.items.length > 0 ? g.totalWeight / g.items.length : 0;
                      const pickVal = batchPickCounts[g.key] ?? g.items.length;
                      return (
                        <Fragment key={g.key}>
                          <tr className={`hover:bg-surface-muted ${allGroupSelected ? 'bg-primary-soft/40' : ''}`}>
                            <td className="px-md py-md">
                              <input
                                type="checkbox"
                                checked={allGroupSelected}
                                disabled={isDead}
                                onChange={() => toggleGroupSelect(g)}
                                className="rounded-xs text-primary"
                              />
                            </td>
                            <td className="px-md py-md">
                              <div className="flex items-center gap-sm">
                                {g.image && (
                                  <img
                                    src={g.image}
                                    alt={g.category}
                                    className="w-8 h-8 rounded-xs object-cover border border-border shrink-0"
                                  />
                                )}
                                <div>
                                  <p className="font-medium text-on-surface">
                                    {g.category} · {g.breed}
                                  </p>
                                  <span className="text-label-sm text-on-surface-muted font-mono">
                                    {g.items[0]?.shortId || g.items[0]?.id}
                                    {g.items.length > 1 ? ` .. ${g.items[g.items.length - 1]?.shortId || g.items[g.items.length - 1]?.id}` : ''}
                                  </span>
                                </div>
                              </div>
                            </td>
                            <td className="px-md py-md text-right tabular-nums font-medium">{g.items.length}</td>
                            <td className="px-md py-md text-right tabular-nums">
                              <span className="font-medium">{g.totalWeight.toFixed(2)} kg</span>
                              <span className="block text-label-sm text-on-surface-muted">{avgWt.toFixed(2)} kg avg</span>
                            </td>
                            <td className="px-md py-md text-right tabular-nums">₹{g.rate}/kg</td>
                            <td className="px-md py-md text-right tabular-nums font-medium">{formatINR(g.totalValue)}</td>
                            <td className="px-md py-md">{g.supplier}</td>
                            <td className="px-md py-md">
                              <span
                                className={`px-sm py-xs rounded-full text-label-sm ${
                                  isDead ? 'bg-danger-soft text-on-danger-soft' : 'bg-success-soft text-on-success-soft'
                                }`}
                              >
                                {isDead ? 'Deceased' : g.status}
                              </span>
                            </td>
                            <td className="px-md py-md text-right">
                              <div className="inline-flex items-center justify-end gap-xs">
                                {!isDead && (
                                  <>
                                    <input
                                      type="number"
                                      min="1"
                                      max={g.items.length}
                                      aria-label={`Units to process from ${g.breed}`}
                                      value={pickVal}
                                      onChange={(e) => setBatchPickCounts((p) => ({ ...p, [g.key]: e.target.value }))}
                                      className="w-16 px-xs py-xs rounded-xs border border-border bg-surface text-label-sm text-right tabular-nums"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => processNFromGroup(g, pickVal)}
                                      className="px-sm py-xs rounded-xs bg-primary text-on-primary text-label-sm font-label hover:bg-primary-dark whitespace-nowrap"
                                    >
                                      Process
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  onClick={() => toggleGroupExpand(g.key)}
                                  className="px-sm py-xs rounded-xs border border-border bg-surface text-label-sm font-label text-on-surface-muted hover:text-on-surface inline-flex items-center gap-xs whitespace-nowrap"
                                >
                                  {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                                  <span>{isExpanded ? 'Hide' : `Units (${g.items.length})`}</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr key={`${g.key}-exp`} className="bg-background">
                              <td colSpan={9} className="p-md">
                                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-xs max-h-64 overflow-y-auto">
                                  {g.items.map((a) => {
                                    const isSel = selectedAnimalIds.includes(a.id);
                                    return (
                                      <div
                                        key={a.id}
                                        onClick={() => setDrawerAnimal(a)}
                                        className={`p-xs rounded-xs border text-label-sm flex items-center justify-between gap-xs cursor-pointer ${
                                          isSel ? 'border-primary bg-primary-soft/40' : 'border-border bg-surface hover:border-primary'
                                        }`}
                                      >
                                        <label className="flex items-center gap-xs min-w-0" onClick={(e) => e.stopPropagation()}>
                                          <input
                                            type="checkbox"
                                            checked={isSel}
                                            disabled={isDead}
                                            onChange={() => toggleSelect(a.id)}
                                            className="rounded-xs text-primary"
                                          />
                                          <span className="font-mono text-primary truncate">{a.shortId || a.id}</span>
                                        </label>
                                        <span className="tabular-nums text-on-surface-muted shrink-0">{a.weight.toFixed(2)}kg</span>
                                      </div>
                                    );
                                  })}
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </>
        ) : (
        /* Individual Units Table */
        <div className="bg-surface border border-border rounded overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-surface-muted border-b border-border">
              <tr>
                <th className="px-md py-md w-10">
                  <input
                    type="checkbox"
                    aria-label="Select all"
                    onChange={toggleAll}
                    checked={
                      filtered.filter((a) => a.status === 'Available').length > 0 &&
                      filtered
                        .filter((a) => a.status === 'Available')
                        .every((a) => selectedAnimalIds.includes(a.id))
                    }
                    className="rounded-xs text-primary"
                  />
                </th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Animal ID</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Category</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Breed / Type</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Weight</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Purchase Rate</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Value</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Supplier</th>
                <th className="px-md py-md text-label-md text-on-surface-muted">Status</th>
                <th className="px-md py-md text-label-md text-on-surface-muted text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-body-sm">
              {livestockPager.paginatedItems.map((a) => {
                const isSelected = selectedAnimalIds.includes(a.id);
                const isDead = a.status === 'Dead';
                return (
                  <tr
                    key={a.id}
                    onClick={() => setDrawerAnimal(a)}
                    className={`cursor-pointer hover:bg-surface-muted ${
                      isSelected ? 'bg-primary-soft/40' : ''
                    }`}
                  >
                    <td className="px-md py-md" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={isDead}
                        onChange={() => toggleSelect(a.id)}
                        className="rounded-xs text-primary"
                      />
                    </td>
                    <td
                      className={`px-md py-md font-mono text-mono-sm ${
                        isDead ? 'text-danger' : 'text-primary'
                      }`}
                    >
                      <div className="flex items-center gap-sm">
                        {a.image && (
                          <img
                            src={a.image}
                            alt={a.category}
                            className="w-7 h-7 rounded-xs object-cover border border-border shrink-0"
                          />
                        )}
                        <span>{a.id}</span>
                      </div>
                    </td>
                    <td className="px-md py-md">{a.category}</td>
                    <td className="px-md py-md text-on-surface-muted">{a.breed}</td>
                    <td className="px-md py-md text-right tabular-nums">{a.weight.toFixed(2)} kg</td>
                    <td className="px-md py-md text-right tabular-nums">₹{a.rate}/kg</td>
                    <td className="px-md py-md text-right tabular-nums font-medium">
                      {formatINR(a.weight * a.rate)}
                    </td>
                    <td className="px-md py-md">{a.supplier}</td>
                    <td className="px-md py-md">
                      <span
                        className={`px-sm py-xs rounded-full text-label-sm ${
                          isDead
                            ? 'bg-danger-soft text-on-danger-soft'
                            : 'bg-success-soft text-on-success-soft'
                        }`}
                      >
                        {isDead ? 'Deceased' : a.status}
                      </span>
                    </td>
                    <td
                      className={`px-md py-md text-right font-label ${
                        isDead ? 'text-danger' : 'text-primary'
                      }`}
                    >
                      {isDead ? 'Review' : 'Inspect'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="p-sm border-t border-border">
            <Pagination
              page={livestockPager.page}
              totalPages={livestockPager.totalPages}
              totalItems={livestockPager.totalItems}
              pageSize={livestockPager.pageSize}
              onPageChange={livestockPager.setPage}
              onPageSizeChange={livestockPager.setPageSize}
            />
          </div>
        </div>
        )}
      </main>

      {/* Livestock Details Drawer */}
      {drawerAnimal && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-on-background/40"
          onClick={(e) => e.target === e.currentTarget && setDrawerAnimal(null)}
        >
          <div className="w-full max-w-md bg-surface h-full overflow-y-auto border-l border-border p-lg sm:p-xl flex flex-col justify-between gap-lg">
            <div className="flex flex-col gap-lg">
              <div className="flex items-start justify-between border-b border-border pb-md">
                <div>
                  <span className="font-mono text-mono-sm text-primary">{drawerAnimal.id}</span>
                  <h2 className="font-headline text-headline-md text-on-surface mt-xs">
                    {drawerAnimal.category} · {drawerAnimal.breed}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerAnimal(null)}
                  className="p-xs rounded-sm text-on-surface-muted hover:bg-surface-muted"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-md text-body-sm">
                <div className="p-md rounded-sm bg-background border border-border">
                  <span className="text-label-sm text-on-surface-muted">Current Weight</span>
                  <p className="font-headline text-headline-sm text-on-surface tabular-nums mt-xs">
                    {drawerAnimal.weight.toFixed(2)} kg
                  </p>
                </div>
                <div className="p-md rounded-sm bg-background border border-border">
                  <span className="text-label-sm text-on-surface-muted">Status</span>
                  <p
                    className={`font-headline text-headline-sm mt-xs ${
                      drawerAnimal.status === 'Dead' ? 'text-danger' : 'text-success'
                    }`}
                  >
                    {drawerAnimal.status}
                  </p>
                </div>
              </div>
              <div className="text-body-sm flex flex-col gap-xs">
                <span className="text-label-md text-on-surface">Supplier &amp; Purchase</span>
                <p className="text-on-surface-muted">
                  {drawerAnimal.supplier} · {drawerAnimal.date}
                </p>
              </div>
              <div className="text-body-sm flex flex-col gap-xs">
                <span className="text-label-md text-on-surface">Activity History</span>
                <ul className="divide-y divide-border border border-border rounded-sm">
                  <li className="p-sm flex justify-between">
                    <span>Received &amp; weighed</span>
                    <span className="text-on-surface-muted tabular-nums">{drawerAnimal.date}</span>
                  </li>
                  <li className="p-sm flex justify-between">
                    <span>Audit status</span>
                    <span className="text-on-surface-muted">{drawerAnimal.status}</span>
                  </li>
                </ul>
              </div>
            </div>
            {drawerAnimal.status === 'Dead' ? (
              <div className="pt-lg border-t border-border">
                {isAdmin ? (
                  <button
                    type="button"
                    onClick={async () => {
                      await approveMortalityAudit(drawerAnimal.id);
                      setDrawerAnimal(null);
                    }}
                    className="w-full py-sm px-md rounded-sm bg-primary text-center text-label-md font-label text-on-primary hover:bg-primary-dark"
                  >
                    Approve &amp; Close Mortality Audit
                  </button>
                ) : (
                  <p className="text-body-sm text-on-warning-soft text-center">
                    Pending Owner / Admin mortality audit approval.
                  </p>
                )}
              </div>
            ) : (
              <div className="flex flex-col gap-sm pt-lg border-t border-border">
                <div className="grid grid-cols-2 gap-sm">
                  <Link
                    to="/pos"
                    className="py-sm px-md rounded-sm border border-border text-center text-label-md font-label text-on-surface hover:bg-surface-muted"
                  >
                    Sell alive
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedAnimalIds([drawerAnimal.id]);
                      setDrawerAnimal(null);
                      navigate('/processing');
                    }}
                    className="py-sm px-md rounded-sm bg-primary text-center text-label-md font-label text-on-primary hover:bg-primary-dark"
                  >
                    Send to processing
                  </button>
                </div>
                {drawerAnimal.status === 'Available' && (
                  <button
                    type="button"
                    onClick={async () => {
                      await markLivestockDead(drawerAnimal.id);
                      setDrawerAnimal(null);
                    }}
                    className="w-full py-xs px-md rounded-sm bg-danger-soft text-on-danger-soft border border-danger text-label-sm font-label"
                  >
                    Report Mortality (Mark Deceased)
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add Livestock Modal */}
      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-on-background/50 p-md sm:p-lg">
          <div className="bg-surface border border-border rounded-md w-full max-w-md max-h-[90vh] overflow-y-auto p-lg sm:p-xl flex flex-col gap-md">
            <h2 className="font-headline text-headline-md text-on-surface">Add Livestock Unit</h2>
            <label className="flex flex-col gap-xs text-body-sm">
              <span className="text-label-md text-on-surface">Category</span>
              <CustomSelect
                value={newAnimal.category}
                onChange={(val) => setNewAnimal({ ...newAnimal, category: val })}
                options={['Chicken', 'Goat', 'Sheep', 'Duck']}
              />
            </label>
            <label className="flex flex-col gap-xs text-body-sm">
              <span className="text-label-md text-on-surface">Breed / Type</span>
              <input
                type="text"
                value={newAnimal.breed}
                onChange={(e) => setNewAnimal({ ...newAnimal, breed: e.target.value })}
                className="px-md py-sm rounded-sm border border-border"
              />
            </label>
            <div className="grid grid-cols-2 gap-sm">
              <label className="flex flex-col gap-xs text-body-sm">
                <span className="text-label-md text-on-surface">Weight (kg)</span>
                <input
                  type="number"
                  step="0.05"
                  value={newAnimal.weight}
                  onChange={(e) => setNewAnimal({ ...newAnimal, weight: e.target.value })}
                  className="px-md py-sm rounded-sm border border-border tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-xs text-body-sm">
                <span className="text-label-md text-on-surface">Rate (₹/kg)</span>
                <input
                  type="number"
                  value={newAnimal.rate}
                  onChange={(e) => setNewAnimal({ ...newAnimal, rate: e.target.value })}
                  className="px-md py-sm rounded-sm border border-border tabular-nums"
                />
              </label>
            </div>
            <label className="flex flex-col gap-xs text-body-sm">
              <span className="text-label-md text-on-surface">Supplier</span>
              {suppliers.length > 0 ? (
                <CustomSelect
                  searchable
                  searchPlaceholder="Search supplier..."
                  value={newAnimal.supplier}
                  onChange={(val) => setNewAnimal({ ...newAnimal, supplier: val })}
                  options={suppliers.map((s) => ({ value: s.name, label: s.name }))}
                />
              ) : (
                <input
                  type="text"
                  placeholder="Enter supplier / farm name"
                  value={newAnimal.supplier}
                  onChange={(e) => setNewAnimal({ ...newAnimal, supplier: e.target.value })}
                  className="px-md py-sm rounded-sm border border-border"
                />
              )}
            </label>
            <div className="flex justify-end gap-sm pt-sm">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="px-md py-sm rounded-sm border border-border text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!newAnimal.supplier.trim() || !(Number(newAnimal.weight) > 0)}
                onClick={async () => {
                  const prefix =
                    newAnimal.category === 'Chicken'
                      ? 'CHK'
                      : newAnimal.category === 'Goat'
                      ? 'GOT'
                      : newAnimal.category === 'Duck'
                      ? 'DCK'
                      : 'SHP';
                  const year = new Date().getFullYear();
                  const fullPrefix = `${prefix}-${year}-`;
                  let maxSeq = 0;
                  for (const item of livestock) {
                    const idStr = String(item.shortId || item.id || '');
                    if (idStr.startsWith(fullPrefix)) {
                      const n = Number.parseInt(idStr.slice(fullPrefix.length), 10);
                      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
                    }
                  }
                  const seq = String(maxSeq + 1).padStart(3, '0');
                  await addLivestock({
                    id: `${fullPrefix}${seq}`,
                    shortId: `${fullPrefix}${seq}`,
                    ...newAnimal,
                    weight: Number(newAnimal.weight) || 0,
                    rate: Number(newAnimal.rate) || 0,
                    supplier: newAnimal.supplier.trim(),
                    image:
                      newAnimal.category === 'Goat'
                        ? '/images/live-goat.jpg'
                        : newAnimal.category === 'Sheep'
                        ? '/images/live-sheep.jpg'
                        : '/images/live-chicken.jpg',
                    status: 'Available',
                    date: formatTodayIST(),
                  });
                  setAddOpen(false);
                }}
                className="px-md py-sm rounded-sm bg-primary text-on-primary text-label-md disabled:opacity-50"
              >
                Save Animal
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
