import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  apiRequest,
  getStoredTokens,
  setAuthFailureHandler,
  setStoredTokens,
} from '../api/client';
import { generateQrDataUrl, printThermalReceipt } from '../lib/printReceipt';

const MeatFlowContext = createContext(null);

export function formatINR(value) {
  return `₹${Math.round(value || 0).toLocaleString('en-IN')}`;
}

export function formatTodayIST() {
  return new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
}

export function isCategoryEnabled(categories = [], key) {
  if (!categories || categories.length === 0) return true;
  if (key === 'Chicken') return categories.includes('Chicken') || categories.includes('Poultry');
  if (key === 'Mutton') {
    return categories.includes('Mutton') || categories.includes('Goat') || categories.includes('Sheep');
  }
  if (key === 'Seafood') return categories.includes('Fish & Seafood');
  if (key === 'Pork') return categories.includes('Pork');
  if (key === 'Beef') return categories.includes('Beef / Buffalo');
  return true;
}

function getDefaultState() {
  return {
    shop: {
      name: 'MeatFlow',
      owner: '',
      mobile: '',
      email: '',
      address: '',
      state: 'Andhra Pradesh',
      district: '',
      city: '',
      pin: '',
      gstin: '',
      branch: 'Main Counter',
      branches: ['Main Counter'],
      language: 'English (India)',
      receiptWidth: '80mm Thermal Printer',
      upiVpa: '',
      upiPayeeName: '',
      autoPrintUpi: true,
      upiProvider: 'DIRECT_VPA',
      upiMerchantId: '',
      upiApiKey: '',
      hasUpiApiSecret: false,
      hasUpiWebhookSecret: false,
      upiSaltIndex: '1',
      upiEnv: 'SANDBOX',
      upiUniquePaise: false,
      platformFeePerOrder: 0,
      rules: {
        requireAdjustmentReason: true,
        warnWeightMismatch: true,
        protectShopPrices: true,
      },
      categories: ['Chicken', 'Mutton', 'Retail meat'],
      operations: ['Retail billing', 'UPI', 'Cash'],
      isDemo: false,
    },
    currentUser: null,
    catalog: { chicken: [], mutton: [], seafood: [], pork: [], beef: [], other: [] },
    livestock: [],
    cutInventory: [],
    customerOrders: [],
    purchaseOrders: [],
    ledger: [],
    marketRates: [],
    customers: [],
    suppliers: [],
    transactions: [],
    processingHistory: [],
    notifications: [],
    permissions: [],
    activityLogs: [],
    staffMembers: [],
    heldBills: [],
    cutterTokens: [],
    upiEconomics: {
      upiOrdersCount: 0,
      totalUpiCollected: 0,
      totalMdrFee: 0,
      totalGatewaySavings: 0,
      totalPlatformCommission: 0,
    },
    chickenApiDismissed: true,
  };
}

export function MeatFlowProvider({ children }) {
  const [state, setState] = useState(getDefaultState);
  const [hasShops, setHasShops] = useState(false);
  const [previewLoaded, setPreviewLoaded] = useState(false);
  const [analytics, setAnalytics] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(() => Boolean(getStoredTokens()?.accessToken));
  const [isBootstrapping, setIsBootstrapping] = useState(() => Boolean(getStoredTokens()?.accessToken));
  const [toast, setToast] = useState(null);
  const [selectedAnimalIds, setSelectedAnimalIds] = useState([]);
  const [posPreload, setPosPreload] = useState(null);
  const [pendingUpiBills, setPendingUpiBills] = useState([]);
  const [expiredUpiBills, setExpiredUpiBills] = useState([]);
  const [recentPaidBills, setRecentPaidBills] = useState([]);
  const stateRef = useRef(state);
  stateRef.current = state;
  const analyticsQueryRef = useRef({ range: 'all', branch: 'All' });
  const pendingUpiBillsRef = useRef(pendingUpiBills);
  pendingUpiBillsRef.current = pendingUpiBills;
  const autoPrintedUpiIdsRef = useRef(new Set());

  const showToast = useCallback((message) => {
    setToast(message);
    window.clearTimeout(window.__mfToastTimer);
    window.__mfToastTimer = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const checkPermission = useCallback((user, permsTable, key) => {
    const role = user?.role === 'POS Cashier' ? 'Cashier' : user?.role;
    if (role === 'Owner') return true;
    const row = (permsTable || []).find((p) => p.key === key);
    if (row) return Boolean(row[role]);
    if (user?.permissions && typeof user.permissions[key] === 'boolean') {
      return user.permissions[key];
    }
    return false;
  }, []);

  const hasPermission = useCallback(
    (key) => checkPermission(stateRef.current.currentUser, stateRef.current.permissions, key),
    [checkPermission]
  );

  const isAdmin = ['Owner', 'Admin'].includes(state.currentUser?.role);

  const fetchAnalytics = useCallback(async ({ range, branch } = {}) => {
    if (!getStoredTokens()?.accessToken) return null;
    const nextQuery = {
      range: range ?? analyticsQueryRef.current.range ?? 'all',
      branch: branch ?? analyticsQueryRef.current.branch ?? 'All',
    };
    analyticsQueryRef.current = nextQuery;
    try {
      const qs = new URLSearchParams({
        range: nextQuery.range,
        ...(nextQuery.branch ? { branch: nextQuery.branch } : {}),
      }).toString();
      const data = await apiRequest(`/api/v1/analytics?${qs}`);
      setAnalytics(data);
      return data;
    } catch {
      return null;
    }
  }, []);

  const applyBootstrap = useCallback(
    (payload) => {
      if (!payload) return;
      setState((prev) => ({
        ...prev,
        ...payload,
        shop: payload.shop ?? prev.shop,
        currentUser: payload.currentUser ?? prev.currentUser,
      }));
    },
    []
  );

  const loadBootstrap = useCallback(async () => {
    setIsBootstrapping(true);
    try {
      const data = await apiRequest('/api/v1/bootstrap');
      applyBootstrap(data);
      setHasShops(true);
      setIsAuthenticated(true);
      if (checkPermission(data.currentUser, data.permissions, 'reports')) {
        fetchAnalytics({ range: 'all', branch: 'All' });
      } else {
        setAnalytics(null);
      }
      if (checkPermission(data.currentUser, data.permissions, 'pos')) {
        refreshPendingUpiBills();
      }
      return data;
    } catch {
      setIsAuthenticated(false);
      setStoredTokens(null);
      return null;
    } finally {
      setIsBootstrapping(false);
      setPreviewLoaded(true);
    }
  }, [applyBootstrap, checkPermission, fetchAnalytics]);

  useEffect(() => {
    setAuthFailureHandler(() => {
      setIsAuthenticated(false);
      setIsBootstrapping(false);
      setAnalytics(null);
    });

    if (getStoredTokens()?.accessToken) {
      loadBootstrap();
    } else {
      apiRequest('/api/v1/public/demo-preview', { skipAuth: true })
        .then((preview) => {
          setHasShops(Boolean(preview?.hasShops));
          if (preview?.hasShops) {
            applyBootstrap(preview);
          }
        })
        .catch(() => {})
        .finally(() => setPreviewLoaded(true));
    }
  }, [applyBootstrap, loadBootstrap]);

  const loginWithPassword = async ({ identifier, password, demoRole, remember = true }) => {
    const res = await apiRequest('/api/v1/auth/login', {
      method: 'POST',
      skipAuth: true,
      body: {
        ...(identifier ? { identifier } : {}),
        ...(password ? { password } : {}),
        ...(demoRole ? { demoRole } : {}),
        platform: 'web',
        deviceName: navigator.userAgent.slice(0, 80),
      },
    });
    setStoredTokens({ accessToken: res.accessToken, refreshToken: res.refreshToken }, remember);
    setIsAuthenticated(true);
    await loadBootstrap();
    return res;
  };

  const sendOtp = async (mobile) => {
    return apiRequest('/api/v1/auth/otp/send', {
      method: 'POST',
      skipAuth: true,
      body: { mobile },
    });
  };

  const verifyOtp = async ({ mobile, otp, demoRole, remember = true }) => {
    const res = await apiRequest('/api/v1/auth/otp/verify', {
      method: 'POST',
      skipAuth: true,
      body: {
        mobile,
        otp,
        ...(demoRole ? { demoRole } : {}),
        platform: 'web',
        deviceName: navigator.userAgent.slice(0, 80),
      },
    });
    setStoredTokens({ accessToken: res.accessToken, refreshToken: res.refreshToken }, remember);
    setIsAuthenticated(true);
    await loadBootstrap();
    return res;
  };

  const logout = async () => {
    const tokens = getStoredTokens();
    try {
      await apiRequest('/api/v1/auth/logout', {
        method: 'POST',
        skipAuth: true,
        body: { refreshToken: tokens?.refreshToken },
      });
    } catch {
      // ignore logout network errors
    }
    setStoredTokens(null);
    setIsAuthenticated(false);
    setAnalytics(null);
    setSelectedAnimalIds([]);
    setPosPreload(null);
    setPendingUpiBills([]);
    setExpiredUpiBills([]);
    setRecentPaidBills([]);
    setState(getDefaultState());
    apiRequest('/api/v1/public/demo-preview', { skipAuth: true })
      .then((preview) => {
        setHasShops(Boolean(preview?.hasShops));
        if (preview?.hasShops) applyBootstrap(preview);
      })
      .catch(() => {});
  };

  const runMutation = async (fn, fallbackToast, refreshStats = false) => {
    try {
      const res = await fn();
      if (res?.bootstrap) {
        applyBootstrap(res.bootstrap);
      }
      if (refreshStats && hasPermission('reports')) {
        fetchAnalytics();
      }
      return res;
    } catch (err) {
      showToast(err.message || fallbackToast || 'Action failed');
      throw err;
    }
  };

  const setShop = async (updater) => {
    const prevShop = stateRef.current.shop;
    const nextShop = typeof updater === 'function' ? updater(prevShop) : updater;
    setState((prev) => ({ ...prev, shop: nextShop }));
    if (!getStoredTokens()?.accessToken) return nextShop;
    try {
      const res = await apiRequest('/api/v1/shop', {
        method: 'PATCH',
        body: {
          name: nextShop.name,
          owner: nextShop.owner,
          mobile: nextShop.mobile,
          email: nextShop.email,
          address: nextShop.address,
          state: nextShop.state,
          district: nextShop.district,
          city: nextShop.city,
          pin: nextShop.pin,
          gstin: nextShop.gstin,
          language: nextShop.language,
          receiptWidth: nextShop.receiptWidth,
          upiVpa: nextShop.upiVpa,
          upiPayeeName: nextShop.upiPayeeName,
          autoPrintUpi: nextShop.autoPrintUpi,
          upiProvider: nextShop.upiProvider,
          upiMerchantId: nextShop.upiMerchantId,
          upiApiKey: nextShop.upiApiKey,
          upiApiSecret: nextShop.upiApiSecret,
          upiSaltIndex: nextShop.upiSaltIndex,
          upiWebhookSecret: nextShop.upiWebhookSecret,
          upiEnv: nextShop.upiEnv,
          upiUniquePaise: nextShop.upiUniquePaise,
          platformFeePerOrder:
            nextShop.platformFeePerOrder !== undefined
              ? Number(nextShop.platformFeePerOrder)
              : undefined,
          clearUpiSecrets: nextShop.clearUpiSecrets,
          branch: nextShop.branch,
          branches: nextShop.branches,
          rules: nextShop.rules,
          categories: nextShop.categories,
          operations: nextShop.operations,
        },
      });
      if (res?.shop) {
        setState((prev) => ({ ...prev, shop: res.shop }));
        return res.shop;
      }
      return nextShop;
    } catch (err) {
      setState((prev) => ({ ...prev, shop: prevShop }));
      showToast(err.message || 'Failed to save shop settings');
      throw err;
    }
  };

  const switchBranch = async (branch) => {
    const res = await runMutation(
      () =>
        apiRequest('/api/v1/shop/branch', {
          method: 'PATCH',
          body: { branch },
        }),
      'Failed to switch branch'
    );
    if (res?.shop) {
      setState((prev) => ({ ...prev, shop: res.shop }));
      if (hasPermission('reports')) {
        fetchAnalytics();
      }
      showToast(`Switched active counter branch to ${branch}`);
    }
  };

  const setCurrentUser = (user) => {
    setState((prev) => ({ ...prev, currentUser: user }));
  };

  const setChickenApiDismissed = async (val) => {
    setState((prev) => ({ ...prev, chickenApiDismissed: val }));
    if (!getStoredTokens()?.accessToken) return;
    await apiRequest('/api/v1/shop', {
      method: 'PATCH',
      body: { chickenApiDismissed: val },
    }).catch(() => {});
  };

  const resetDemoData = async () => {
    const data = await runMutation(
      () => apiRequest('/api/v1/shop/reset-demo', { method: 'POST' }),
      'Failed to reset demo data',
      true
    );
    applyBootstrap(data);
    showToast('Demo data restored to defaults');
  };

  const updateMarketRates = async (updatedRows) => {
    await runMutation(
      () =>
        apiRequest('/api/v1/market-rates', {
          method: 'PUT',
          body: {
            rates: updatedRows.map((r) => ({
              id: r.id,
              product: r.product,
              marketRef: r.marketRef,
              shopRetail: r.shopRetail,
              shopWholesale: r.shopWholesale,
              source: r.source,
              dataStatus: r.dataStatus,
              delta: r.delta,
              syncedAt: r.syncedAt,
            })),
          },
        }),
      'Failed to update market rates'
    );
    showToast('Shop selling prices updated across POS & Catalog');
  };

  const syncMarketRates = async (district) => {
    const res = await runMutation(
      () =>
        apiRequest('/api/v1/market-rates/sync', {
          method: 'POST',
          body: district ? { district } : {},
        }),
      'Failed to sync market rates'
    );
    const liveInfo = res?.sourcesSucceeded ? `${res.sourcesSucceeded}/${res.sourcesQueried} live sources` : 'Baseline';
    showToast(`Synced ${res?.source || district || 'Local'} (${liveInfo})`);
    return res;
  };

  const applyPaperRates = async (payload) => {
    const res = await runMutation(
      () =>
        apiRequest('/api/v1/market-rates/paper-rate', {
          method: 'POST',
          body: payload,
        }),
      'Failed to recalculate paper rates'
    );
    showToast(`Recalculated ${res?.recalculatedCount ?? 0} cuts from morning paper rate`);
    return res;
  };

  const saveYieldConfig = async (payload) => {
    const res = await runMutation(
      () =>
        apiRequest('/api/v1/market-rates/yield-config', {
          method: 'PUT',
          body: payload,
        }),
      'Failed to save yield & automation config'
    );
    showToast('Saved yield formulas & auto-sync settings');
    return res;
  };

  const approvePosRates = async (payload) => {
    const res = await runMutation(
      () =>
        apiRequest('/api/v1/market-rates/approve-pos', {
          method: 'POST',
          body: payload || {},
        }),
      'Failed to push rates to POS'
    );
    showToast(`Approved & pushed ${res?.approvedCount ?? 0} rates to POS & Catalog`);
    return res;
  };

  const completeOnboarding = async ({
    shopData,
    password,
    selectedTypes,
    selectedProducts,
    customProducts,
    prices,
    operations,
  }) => {
    const res = await apiRequest('/api/v1/onboarding', {
      method: 'POST',
      skipAuth: true,
      body: {
        shopData,
        password: password || 'meatflow2026',
        selectedTypes,
        selectedProducts,
        customProducts: customProducts.map((cp) => ({
          name: cp.name,
          categoryKey: cp.categoryKey || 'other',
          retail: Number(cp.retail),
          wholesale: Number(cp.wholesale),
        })),
        prices: prices.map((p) => ({
          key: p.key,
          name: p.name,
          matchNames: p.matchNames,
          retail: Number(p.retail),
          wholesale: Number(p.wholesale),
          bulk: p.bulk !== undefined ? Number(p.bulk) : undefined,
          image: p.image,
        })),
        operations,
        platform: 'web',
      },
    });
    setStoredTokens({ accessToken: res.accessToken, refreshToken: res.refreshToken });
    setIsAuthenticated(true);
    await loadBootstrap();
    showToast(`Shop "${shopData.name}" configured end-to-end!`);
    return res;
  };

  const completePosSale = async (payload) => {
    return runMutation(
      () =>
        apiRequest('/api/v1/pos/sales', {
          method: 'POST',
          idempotent: true,
          body: { branch: stateRef.current.shop.branch, ...payload },
        }),
      'Failed to record POS sale',
      true
    );
  };

  const listUpiQrIntents = useCallback(async () => {
    return apiRequest('/api/v1/payments/upi-qr');
  }, []);

  const refreshPendingUpiBills = useCallback(async () => {
    if (!getStoredTokens()?.accessToken) return [];
    try {
      const res = await listUpiQrIntents();
      const rows = res?.pending || [];
      const expiredRows = res?.expired || [];
      const paidRows = res?.paid || [];
      setPendingUpiBills((prev) => {
        const prevMap = new Map(prev.map((b) => [b.intent.id, b]));
        return rows.map((intent) => {
          const existing = prevMap.get(intent.id);
          return (
            existing || {
              intent,
              upiUri: intent.upiUri,
              qrDataUrl: '',
              usingFallbackVpa: false,
              items: intent.items || [],
              discount: intent.discount || 0,
              notes: intent.notes || '',
              customerName: intent.customerName || 'Walk-in Customer',
              grandTotal: intent.amount || 0,
            }
          );
        });
      });
      setExpiredUpiBills(
        expiredRows.map((intent) => ({
          intent,
          upiUri: intent.upiUri,
          qrDataUrl: '',
          usingFallbackVpa: false,
          items: intent.items || [],
          discount: intent.discount || 0,
          notes: intent.notes || '',
          customerName: intent.customerName || 'Walk-in Customer',
          grandTotal: intent.amount || 0,
        }))
      );
      setRecentPaidBills((prev) => {
        const prevMap = new Map(prev.map((b) => [b.intentId, b]));
        const activeShop = stateRef.current.shop;
        const merged = [...prev];
        for (const intent of paidRows) {
          if (prevMap.has(intent.id)) continue;
          merged.push({
            shop: activeShop,
            intentId: intent.id,
            invoiceId: intent.invoiceId || '',
            utrRef: intent.utrRef || '',
            customerName: intent.customerName || 'Walk-in Customer',
            items: intent.items || [],
            discount: intent.discount || 0,
            total: intent.amount || 0,
            grandTotal: intent.amount || 0,
            paid: intent.amount || 0,
            amountReceived: intent.amount || 0,
            pending: 0,
            mode: 'UPI',
            paymentMode: 'UPI',
            channel: 'upi-auto',
            paidAt: intent.paidAt || intent.createdAt,
          });
        }
        return merged.slice(0, 15);
      });
      return rows;
    } catch {
      return [];
    }
  }, [listUpiQrIntents]);

  const testUpiConnection = async () => {
    return apiRequest('/api/v1/payments/upi-qr/test-connection', {
      method: 'POST',
      body: {},
    });
  };

  const fetchUpiLedger = useCallback(async () => {
    return apiRequest('/api/v1/payments/upi-ledger');
  }, []);

  const createUpiQrIntent = async (payload) => {
    return apiRequest('/api/v1/payments/upi-qr', {
      method: 'POST',
      body: { branch: stateRef.current.shop.branch, ...payload },
    });
  };

  const checkUpiQrStatus = useCallback(
    async (intentId) => {
      const res = await apiRequest(`/api/v1/payments/upi-qr/${intentId}/status`);
      if (res?.bootstrap) {
        applyBootstrap(res.bootstrap);
        if (hasPermission('reports')) {
          fetchAnalytics();
        }
      }
      return res;
    },
    [applyBootstrap, fetchAnalytics, hasPermission]
  );

  const finalizePaidUpiBill = useCallback(
    async (paidRes, billSnapshot) => {
      const intentId = paidRes?.intent?.id || billSnapshot?.intent?.id;
      if (!intentId || autoPrintedUpiIdsRef.current.has(intentId)) return;
      autoPrintedUpiIdsRef.current.add(intentId);

      const invId = paidRes?.intent?.invoiceId || '';
      const paidAmount = paidRes?.intent?.amount ?? billSnapshot?.grandTotal ?? 0;
      const utrRef = paidRes?.intent?.utrRef || '';

      const activeShop = stateRef.current.shop;
      const receiptSnapshot = {
        shop: activeShop,
        intentId,
        invoiceId: invId,
        utrRef,
        customerName: billSnapshot?.customerName || 'Walk-in Customer',
        items: billSnapshot?.items || [],
        discount: billSnapshot?.discount || 0,
        total: paidAmount,
        grandTotal: paidAmount,
        paid: paidAmount,
        amountReceived: paidAmount,
        pending: 0,
        mode: 'UPI',
        paymentMode: 'UPI',
        channel: 'upi-auto',
      };

      setPendingUpiBills((prev) => prev.filter((b) => b.intent.id !== intentId));
      setExpiredUpiBills((prev) => prev.filter((b) => b.intent.id !== intentId));
      setRecentPaidBills((prev) => [receiptSnapshot, ...prev.filter((b) => b.intentId !== intentId)].slice(0, 15));

      if (billSnapshot?.linkedOrderId) {
        apiRequest(`/api/v1/customer-orders/${billSnapshot.linkedOrderId}/status`, {
          method: 'PATCH',
          body: { status: 'Completed' },
        })
          .then((orderRes) => {
            if (orderRes?.bootstrap) applyBootstrap(orderRes.bootstrap);
          })
          .catch(() => {});
      }

      if (activeShop.autoPrintUpi !== false) {
        await printThermalReceipt(receiptSnapshot);
      }
      showToast(
        `UPI Paid (${receiptSnapshot.customerName})! Auto-printed bill #${invId || intentId}.`
      );
    },
    [showToast]
  );

  useEffect(() => {
    if (isAuthenticated && !isBootstrapping && state.currentUser && hasPermission('pos')) {
      refreshPendingUpiBills();
    }
  }, [isAuthenticated, isBootstrapping, state.currentUser, hasPermission, refreshPendingUpiBills]);

  const hasPendingUpiBills = pendingUpiBills.length > 0;
  useEffect(() => {
    if (!isAuthenticated || !hasPendingUpiBills) return undefined;
    let cancelled = false;
    let inFlight = false;
    const pollAll = async () => {
      if (cancelled || inFlight || document.visibilityState === 'hidden') return;
      const bills = pendingUpiBillsRef.current;
      if (bills.length === 0) return;
      inFlight = true;
      try {
        let shouldRefreshExpired = false;
        const results = await Promise.allSettled(
          bills.map(async (bill) => ({ bill, res: await checkUpiQrStatus(bill.intent.id) }))
        );
        if (cancelled) return;
        for (const item of results) {
          if (item.status !== 'fulfilled') continue;
          const { bill, res } = item.value;
          if (!res) continue;
          if (res.status === 'PAID') {
            await finalizePaidUpiBill(res, bill);
          } else if (res.status === 'EXPIRED' || res.status === 'CANCELLED') {
            setPendingUpiBills((prev) => prev.filter((b) => b.intent.id !== bill.intent.id));
            if (res.status === 'EXPIRED') {
              shouldRefreshExpired = true;
            }
          }
        }
        if (shouldRefreshExpired && !cancelled) {
          await refreshPendingUpiBills();
        }
      } finally {
        inFlight = false;
      }
    };
    const timer = window.setInterval(pollAll, 2000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') pollAll();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [isAuthenticated, hasPendingUpiBills, checkUpiQrStatus, finalizePaidUpiBill, refreshPendingUpiBills]);

  const simulateUpiQrPaid = async (intentId, utrRef) => {
    const res = await runMutation(
      () =>
        apiRequest(`/api/v1/payments/upi-qr/${intentId}/simulate-paid`, {
          method: 'POST',
          body: utrRef ? { utrRef } : {},
        }),
      'Failed to confirm UPI payment',
      true
    );
    return res;
  };

  const reopenUpiQrIntent = async (intentId) => {
    const res = await runMutation(
      () =>
        apiRequest(`/api/v1/payments/upi-qr/${intentId}/reopen`, {
          method: 'POST',
          body: {},
        }),
      'Failed to reopen UPI QR'
    );
    await refreshPendingUpiBills();
    return res;
  };

  const cancelUpiQrIntent = async (intentId) => {
    const res = await runMutation(
      () =>
        apiRequest(`/api/v1/payments/upi-qr/${intentId}/cancel`, {
          method: 'POST',
          body: {},
        }),
      'Failed to cancel UPI QR'
    );
    setPendingUpiBills((prev) => prev.filter((b) => b.intent.id !== intentId));
    setExpiredUpiBills((prev) => prev.filter((b) => b.intent.id !== intentId));
    return res;
  };

  const updateCutterTokenStatus = async (tokenId, status) => {
    const res = await runMutation(
      () =>
        apiRequest(`/api/v1/cutter/tokens/${tokenId}/status`, {
          method: 'PATCH',
          body: { status },
        }),
      'Failed to update cutter token status'
    );
    showToast(`Token updated to ${status}`);
    return res;
  };

  const verifyExchangeCutterToken = async ({ qrPayload, tokenCode }) => {
    const res = await runMutation(
      () =>
        apiRequest('/api/v1/cutter/tokens/verify-exchange', {
          method: 'POST',
          body: {
            ...(qrPayload ? { qrPayload } : {}),
            ...(tokenCode ? { tokenCode } : {}),
          },
        }),
      'QR pickup verification failed'
    );
    return res;
  };

  const saveHeldBill = async (payload) => {
    const res = await runMutation(
      () =>
        apiRequest('/api/v1/pos/held-bills', {
          method: 'POST',
          body: { branch: stateRef.current.shop.branch, ...payload },
        }),
      'Failed to hold bill'
    );
    showToast('Current bill saved to counter holds');
    return res;
  };

  const deleteHeldBill = async (id) => {
    return runMutation(
      () => apiRequest(`/api/v1/pos/held-bills/${id}`, { method: 'DELETE' }),
      'Failed to remove held bill'
    );
  };

  const recordStockAdjustment = async ({ product, deltaKg, reason }) => {
    await runMutation(
      () =>
        apiRequest('/api/v1/inventory/adjustments', {
          method: 'POST',
          idempotent: true,
          body: { product, deltaKg, reason },
        }),
      'Failed to save stock adjustment',
      true
    );
    showToast(`Stock adjustment saved for ${product}`);
  };

  const createCatalogItem = async (payload) => {
    await runMutation(
      () => apiRequest('/api/v1/catalog', { method: 'POST', body: payload }),
      'Failed to add product SKU',
      true
    );
    showToast(`Added ${payload.name} to catalog & cut inventory`);
  };

  const updateCatalogItem = async (id, payload) => {
    await runMutation(
      () => apiRequest(`/api/v1/catalog/${id}`, { method: 'PATCH', body: payload }),
      'Failed to update catalog item',
      true
    );
    showToast('Catalog SKU updated');
  };

  const deleteCatalogItem = async (id) => {
    await runMutation(
      () => apiRequest(`/api/v1/catalog/${id}`, { method: 'DELETE' }),
      'Failed to delete catalog item',
      true
    );
    showToast('Removed catalog SKU');
  };

  const updateCutReorder = async (id, payload) => {
    await runMutation(
      () => apiRequest(`/api/v1/cut-inventory/${id}`, { method: 'PATCH', body: payload }),
      'Failed to update cut threshold'
    );
    showToast('Reorder threshold updated');
  };

  const confirmProcessingBatch = async (payload) => {
    await runMutation(
      () =>
        apiRequest('/api/v1/processing/batches', {
          method: 'POST',
          idempotent: true,
          body: payload,
        }),
      'Failed to confirm processing batch',
      true
    );
    showToast(`Batch ${payload.batchId} confirmed & Cut Inventory updated`);
  };

  const receivePurchaseOrder = async ({ poId, receivedUnits, receivedWt, damagedUnits = 0, notes = '' }) => {
    await runMutation(
      () =>
        apiRequest(`/api/v1/purchase-orders/${poId}/receive`, {
          method: 'POST',
          idempotent: true,
          body: { receivedUnits, receivedWt, damagedUnits, notes },
        }),
      'Failed to confirm goods receipt',
      true
    );
    showToast(`Goods receipt confirmed for ${poId}`);
  };

  const createPurchaseOrder = async (newPo) => {
    await runMutation(
      () =>
        apiRequest('/api/v1/purchase-orders', {
          method: 'POST',
          body: { branch: stateRef.current.shop.branch, ...newPo },
        }),
      'Failed to create purchase order',
      true
    );
    showToast('Purchase order created');
  };

  const createCustomerOrder = async (newOrder) => {
    await runMutation(
      () =>
        apiRequest('/api/v1/customer-orders', {
          method: 'POST',
          body: { branch: stateRef.current.shop.branch, ...newOrder },
        }),
      'Failed to create customer order'
    );
    showToast('Customer order created');
  };

  const updateCustomerOrderStatus = async (orderId, status) => {
    await runMutation(
      () =>
        apiRequest(`/api/v1/customer-orders/${orderId}/status`, {
          method: 'PATCH',
          body: { status },
        }),
      'Failed to update order status'
    );
    showToast(`Order ${orderId} marked ${status}`);
  };

  const addLivestock = async (animal) => {
    await runMutation(
      () =>
        apiRequest('/api/v1/livestock', {
          method: 'POST',
          body: animal,
        }),
      'Failed to add livestock',
      true
    );
    showToast(`Added ${animal.id} (${animal.weight.toFixed(2)} kg)`);
  };

  const markLivestockDead = async (animalId) => {
    await runMutation(
      () => apiRequest(`/api/v1/livestock/${animalId}/mark-dead`, { method: 'POST' }),
      'Failed to record livestock mortality',
      true
    );
    showToast(`Logged mortality alert for ${animalId}`);
  };

  const approveMortalityAudit = async (animalId) => {
    await runMutation(
      () =>
        apiRequest(`/api/v1/livestock/${animalId}/mortality-audit`, {
          method: 'POST',
        }),
      'Failed to close mortality audit'
    );
    showToast(`Mortality audit closed for ${animalId}`);
  };

  const addCustomer = async (cust) => {
    await runMutation(
      () =>
        apiRequest('/api/v1/customers', {
          method: 'POST',
          body: cust,
        }),
      'Failed to add customer'
    );
    showToast(`Customer ${cust.name} added`);
  };

  const collectCustomerPayment = async (customerId, amount, method = 'UPI') => {
    await runMutation(
      () =>
        apiRequest(`/api/v1/customers/${customerId}/collect-payment`, {
          method: 'POST',
          idempotent: true,
          body: { amount, method },
        }),
      'Failed to collect payment',
      true
    );
    showToast(`Collected ${formatINR(amount)} credit payment`);
  };

  const addSupplier = async (sup) => {
    await runMutation(
      () =>
        apiRequest('/api/v1/suppliers', {
          method: 'POST',
          body: sup,
        }),
      'Failed to add supplier'
    );
    showToast(`Supplier ${sup.name} added`);
  };

  const paySupplier = async (supplierId, amount) => {
    await runMutation(
      () =>
        apiRequest(`/api/v1/suppliers/${supplierId}/pay`, {
          method: 'POST',
          body: { amount },
        }),
      'Failed to pay supplier'
    );
    showToast(`Recorded supplier payment of ${formatINR(amount)}`);
  };

  const settleTransaction = async (txnId) => {
    await runMutation(
      () =>
        apiRequest(`/api/v1/transactions/${txnId}/settle`, {
          method: 'POST',
        }),
      'Failed to settle transaction',
      true
    );
    showToast(`Marked ${txnId} as settled`);
  };

  const refundTransaction = async (txnId) => {
    await runMutation(
      () =>
        apiRequest(`/api/v1/transactions/${txnId}/refund`, {
          method: 'POST',
        }),
      'Failed to refund transaction',
      true
    );
    showToast(`Issued refund & restored stock for ${txnId}`);
  };

  const markAllNotificationsRead = async () => {
    await runMutation(
      () =>
        apiRequest('/api/v1/notifications/read-all', {
          method: 'POST',
        }),
      'Failed to mark notifications read'
    );
    showToast('All alerts marked as read');
  };

  const togglePermission = async (key, role) => {
    if (role === 'Owner') return;
    await runMutation(
      () =>
        apiRequest(`/api/v1/permissions/${key}`, {
          method: 'PATCH',
          body: { role },
        }),
      'Failed to update permission'
    );
  };

  const inviteStaffMember = async ({ name, mobile, email = '', role, password = 'meatflow2026' }) => {
    await runMutation(
      () =>
        apiRequest('/api/v1/staff/invite', {
          method: 'POST',
          body: { name, mobile, email, role, password },
        }),
      'Failed to invite staff member'
    );
    showToast(`Invited ${name} as ${role}`);
  };

  const updateStaffMember = async (staffId, payload) => {
    await runMutation(
      () =>
        apiRequest(`/api/v1/staff/${staffId}`, {
          method: 'PATCH',
          body: payload,
        }),
      'Failed to update staff account'
    );
    showToast('Staff account updated');
  };

  const unreadAlertsCount = state.notifications.filter((n) => !n.read).length;

  return (
    <MeatFlowContext.Provider
      value={{
        ...state,
        hasShops,
        previewLoaded,
        analytics,
        fetchAnalytics,
        hasPermission,
        isAdmin,
        isAuthenticated,
        isBootstrapping,
        unreadAlertsCount,
        toast,
        showToast,
        setShop,
        switchBranch,
        setCurrentUser,
        setChickenApiDismissed,
        resetDemoData,
        selectedAnimalIds,
        setSelectedAnimalIds,
        posPreload,
        setPosPreload,
        loginWithPassword,
        sendOtp,
        verifyOtp,
        logout,
        loadBootstrap,
        completeOnboarding,
        completePosSale,
        listUpiQrIntents,
        pendingUpiBills,
        setPendingUpiBills,
        expiredUpiBills,
        setExpiredUpiBills,
        recentPaidBills,
        setRecentPaidBills,
        refreshPendingUpiBills,
        reopenUpiQrIntent,
        finalizePaidUpiBill,
        testUpiConnection,
        fetchUpiLedger,
        createUpiQrIntent,
        checkUpiQrStatus,
        simulateUpiQrPaid,
        cancelUpiQrIntent,
        updateCutterTokenStatus,
        verifyExchangeCutterToken,
        saveHeldBill,
        deleteHeldBill,
        recordStockAdjustment,
        createCatalogItem,
        updateCatalogItem,
        deleteCatalogItem,
        updateCutReorder,
        confirmProcessingBatch,
        receivePurchaseOrder,
        createPurchaseOrder,
        createCustomerOrder,
        updateCustomerOrderStatus,
        addLivestock,
        markLivestockDead,
        approveMortalityAudit,
        addCustomer,
        collectCustomerPayment,
        addSupplier,
        paySupplier,
        settleTransaction,
        refundTransaction,
        markAllNotificationsRead,
        togglePermission,
        inviteStaffMember,
        updateStaffMember,
        updateMarketRates,
        syncMarketRates,
        applyPaperRates,
        saveYieldConfig,
        approvePosRates,
      }}
    >
      {children}
    </MeatFlowContext.Provider>
  );
}

export function useMeatFlow() {
  const ctx = useContext(MeatFlowContext);
  if (!ctx) throw new Error('useMeatFlow must be used inside MeatFlowProvider');
  return ctx;
}
