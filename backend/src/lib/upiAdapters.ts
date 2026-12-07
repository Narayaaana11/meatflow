import type { D1Database } from '@cloudflare/workers-types';

export type UpiProviderId =
  | 'DIRECT_VPA'
  | 'BANK_DYNAMIC_WEBHOOK'
  | 'PHONEPE_DYNAMIC'
  | 'PAYTM_DYNAMIC'
  | 'RAZORPAY_QR';

export interface ShopUpiConfig {
  shopId: string;
  shopName: string;
  mobile: string;
  vpa: string;
  payeeName: string;
  provider: UpiProviderId;
  merchantId: string;
  apiKey: string;
  apiSecret: string;
  saltIndex: string;
  webhookSecret: string;
  env: 'SANDBOX' | 'PRODUCTION';
  uniquePaise: boolean;
  platformFeePerOrder: number;
}

export interface DynamicQrCreationResult {
  qrUri: string;
  providerRefId: string;
  providerRaw: Record<string, unknown>;
  usingFallbackVpa: boolean;
  sandboxSimulated: boolean;
}

export interface ProviderStatusResult {
  status: 'PENDING' | 'PAID' | 'FAILED';
  utrRef?: string;
  providerRaw?: Record<string, unknown>;
}

const enc = new TextEncoder();

export function maskSecret(secret?: string | null): string {
  const s = (secret || '').trim();
  if (!s) return '';
  if (s.length <= 4) return '••••';
  return `••••••${s.slice(-4)}`;
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(input));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function toBase64(input: string): string {
  const bytes = enc.encode(input);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function buildShopUpiConfig(row: Record<string, unknown>): ShopUpiConfig {
  const rawProvider = String(row.upi_provider || 'DIRECT_VPA').toUpperCase();
  const validProviders: UpiProviderId[] = [
    'DIRECT_VPA',
    'BANK_DYNAMIC_WEBHOOK',
    'PHONEPE_DYNAMIC',
    'PAYTM_DYNAMIC',
    'RAZORPAY_QR',
  ];
  const provider = validProviders.includes(rawProvider as UpiProviderId)
    ? (rawProvider as UpiProviderId)
    : 'DIRECT_VPA';
  return {
    shopId: String(row.id || ''),
    shopName: String(row.name || 'MeatFlow Shop'),
    mobile: String(row.mobile || '9848000000'),
    vpa: String(row.upi_vpa || '').trim(),
    payeeName: String(row.upi_payee_name || row.name || 'MeatFlow Shop').trim(),
    provider,
    merchantId: String(row.upi_merchant_id || '').trim(),
    apiKey: String(row.upi_api_key || '').trim(),
    apiSecret: String(row.upi_api_secret || '').trim(),
    saltIndex: String(row.upi_salt_index || '1').trim() || '1',
    webhookSecret: String(row.upi_webhook_secret || '').trim(),
    env: String(row.upi_env || 'SANDBOX').toUpperCase() === 'PRODUCTION' ? 'PRODUCTION' : 'SANDBOX',
    uniquePaise: Boolean(row.upi_unique_paise),
    platformFeePerOrder: Number(row.platform_fee_per_order || 0),
  };
}

export function computeUpiEconomics(
  amount: number,
  provider: UpiProviderId,
  platformFeePerOrder: number
) {
  // Standard Indian online payment gateway blended fee (~2% + 18% GST = 2.36%)
  const benchmarkGatewayFee = Number((amount * 0.0236).toFixed(2));
  const mdrFee = 0; // Standard bank-to-bank UPI P2M carries 0% MDR on direct merchant rails
  const estimatedSavings = Number(Math.max(0, benchmarkGatewayFee - mdrFee).toFixed(2));
  const platformCommission = Number(Math.max(0, platformFeePerOrder || 0).toFixed(2));
  return {
    provider,
    mdrFee,
    estimatedSavings,
    platformCommission,
    benchmarkGatewayFee,
  };
}

export async function allocatePayableAmount(
  db: D1Database,
  shopId: string,
  baseAmount: number,
  uniquePaiseEnabled: boolean
): Promise<{ baseAmount: number; payableAmount: number }> {
  const cleanBase = Number(Number(baseAmount).toFixed(2));
  if (!uniquePaiseEnabled) {
    return { baseAmount: cleanBase, payableAmount: cleanBase };
  }

  const pendingRows = await db
    .prepare("SELECT payable_amount FROM payment_intents WHERE shop_id = ? AND status = 'PENDING'")
    .bind(shopId)
    .all<{ payable_amount: number }>();

  const used = new Set(
    pendingRows.results.map((r) => Number(Number(r.payable_amount || 0).toFixed(2)))
  );

  for (let paise = 1; paise <= 99; paise += 1) {
    const candidate = Number((cleanBase + paise / 100).toFixed(2));
    if (!used.has(candidate)) {
      return { baseAmount: cleanBase, payableAmount: candidate };
    }
  }
  return { baseAmount: cleanBase, payableAmount: cleanBase };
}

function buildNpciUri(vpa: string, payeeName: string, amount: number, intentId: string): string {
  const amountFixed = Number(amount).toFixed(2);
  return `upi://pay?pa=${encodeURIComponent(vpa)}&pn=${encodeURIComponent(payeeName)}&am=${amountFixed}&cu=INR&tr=${encodeURIComponent(intentId)}&tn=${encodeURIComponent(`MeatFlow ${intentId}`)}`;
}

function isLiveApiConfigured(config: ShopUpiConfig): boolean {
  if (config.env !== 'PRODUCTION') return false;
  if (!config.apiSecret || config.apiSecret.startsWith('test_') || config.apiSecret.startsWith('TEST_')) {
    return false;
  }
  if (config.provider === 'RAZORPAY_QR') {
    return Boolean(config.apiKey && !config.apiKey.startsWith('rzp_test_'));
  }
  return Boolean(config.merchantId && !config.merchantId.startsWith('TEST_'));
}

export async function createDynamicQr(
  config: ShopUpiConfig,
  params: {
    intentId: string;
    payableAmount: number;
    customerName: string;
    expiresAt: string;
  }
): Promise<DynamicQrCreationResult> {
  const cleanMobile = (config.mobile || '9848000000').replace(/\s+/g, '');
  const fallbackVpa = `${cleanMobile}@upi`;
  const effectiveVpa = config.vpa || fallbackVpa;
  const usingFallbackVpa = !config.vpa;
  const baseUri = buildNpciUri(effectiveVpa, config.payeeName, params.payableAmount, params.intentId);

  if (config.provider === 'PHONEPE_DYNAMIC') {
    const payloadObj = {
      merchantId: config.merchantId || 'PGTESTPAYUAT',
      merchantTransactionId: params.intentId,
      merchantUserId: `MF_${config.shopId}`,
      amount: Math.round(params.payableAmount * 100),
      paymentInstrument: { type: 'UPI_QR' },
    };
    const b64Payload = toBase64(JSON.stringify(payloadObj));
    const salt = config.apiSecret || 'sandbox-salt';
    const xVerify = `${await sha256Hex(`${b64Payload}/pg/v1/pay${salt}`)}###${config.saltIndex}`;

    if (isLiveApiConfigured(config)) {
      const endpoint = 'https://api.phonepe.com/apis/hermes/pg/v1/pay';
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-VERIFY': xVerify,
        },
        body: JSON.stringify({ request: b64Payload }),
        signal: AbortSignal.timeout(6000),
      });
      if (!resp.ok) {
        const errText = await resp.text();
        throw new Error(`PhonePe Dynamic QR API error (${resp.status}): ${errText.slice(0, 180)}`);
      }
      const data = (await resp.json()) as Record<string, any>;
      const qrData = data?.data?.instrumentResponse?.qrData || data?.data?.instrumentResponse?.intentUrl;
      return {
        qrUri: String(qrData || baseUri),
        providerRefId: String(data?.data?.merchantTransactionId || params.intentId),
        providerRaw: data,
        usingFallbackVpa,
        sandboxSimulated: false,
      };
    }

    return {
      qrUri: baseUri,
      providerRefId: `PP_${params.intentId}`,
      providerRaw: { mode: 'SANDBOX_SIMULATED', xVerifyPreview: xVerify.slice(0, 16) + '...' },
      usingFallbackVpa,
      sandboxSimulated: true,
    };
  }

  if (config.provider === 'PAYTM_DYNAMIC') {
    const body = {
      mid: config.merchantId || 'PAYTM_TEST_MID',
      orderId: params.intentId,
      amount: params.payableAmount.toFixed(2),
      businessType: 'UPI_QR_CODE',
      posId: config.shopId,
    };
    const sig = await hmacSha256Hex(config.apiSecret || 'paytm-sandbox-key', JSON.stringify(body));

    if (isLiveApiConfigured(config)) {
      const resp = await fetch('https://securegw.paytm.in/paymentservices/qr/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          body,
          head: { clientId: 'C11', version: 'v1', signature: sig },
        }),
        signal: AbortSignal.timeout(6000),
      });
      if (!resp.ok) {
        const errText = await resp.text();
        throw new Error(`Paytm Dynamic QR API error (${resp.status}): ${errText.slice(0, 180)}`);
      }
      const data = (await resp.json()) as Record<string, any>;
      const qrData = data?.body?.qrData;
      return {
        qrUri: String(qrData || baseUri),
        providerRefId: String(data?.body?.qrCodeId || params.intentId),
        providerRaw: data,
        usingFallbackVpa,
        sandboxSimulated: false,
      };
    }

    return {
      qrUri: baseUri,
      providerRefId: `PTM_${params.intentId}`,
      providerRaw: { mode: 'SANDBOX_SIMULATED', signaturePreview: sig.slice(0, 16) + '...' },
      usingFallbackVpa,
      sandboxSimulated: true,
    };
  }

  if (config.provider === 'RAZORPAY_QR') {
    if (isLiveApiConfigured(config)) {
      const authHeader = `Basic ${toBase64(`${config.apiKey}:${config.apiSecret}`)}`;
      const closeBy = Math.floor(new Date(params.expiresAt).getTime() / 1000);
      const resp = await fetch('https://api.razorpay.com/v1/payments/qr_codes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: authHeader,
        },
        body: JSON.stringify({
          type: 'upi_qr',
          name: `${config.payeeName} ${params.intentId}`,
          usage: 'single_use',
          fixed_amount: true,
          payment_amount: Math.round(params.payableAmount * 100),
          description: `MeatFlow ${params.customerName}`,
          close_by: closeBy,
          notes: { intent_id: params.intentId, shop_id: config.shopId },
        }),
        signal: AbortSignal.timeout(6000),
      });
      if (!resp.ok) {
        const errText = await resp.text();
        throw new Error(`Razorpay QR API error (${resp.status}): ${errText.slice(0, 180)}`);
      }
      const data = (await resp.json()) as Record<string, any>;
      return {
        qrUri: baseUri,
        providerRefId: String(data?.id || params.intentId),
        providerRaw: { ...data, qrImageUrl: data?.image_content || data?.qr_code_url || null },
        usingFallbackVpa,
        sandboxSimulated: false,
      };
    }

    return {
      qrUri: baseUri,
      providerRefId: `qr_sandbox_${params.intentId}`,
      providerRaw: { mode: 'SANDBOX_SIMULATED', keyId: config.apiKey || 'rzp_test_sandbox' },
      usingFallbackVpa,
      sandboxSimulated: true,
    };
  }

  // DIRECT_VPA or BANK_DYNAMIC_WEBHOOK
  return {
    qrUri: baseUri,
    providerRefId: params.intentId,
    providerRaw: { mode: config.provider, vpa: effectiveVpa },
    usingFallbackVpa,
    sandboxSimulated: false,
  };
}

export async function checkProviderStatus(
  config: ShopUpiConfig,
  intentId: string,
  providerRefId: string
): Promise<ProviderStatusResult> {
  if (!isLiveApiConfigured(config)) {
    return { status: 'PENDING' };
  }

  try {
    if (config.provider === 'PHONEPE_DYNAMIC') {
      const path = `/pg/v1/status/${config.merchantId}/${intentId}`;
      const xVerify = `${await sha256Hex(`${path}${config.apiSecret}`)}###${config.saltIndex}`;
      const resp = await fetch(`https://api.phonepe.com/apis/hermes${path}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'X-VERIFY': xVerify,
          'X-MERCHANT-ID': config.merchantId,
        },
        signal: AbortSignal.timeout(5000),
      });
      if (!resp.ok) return { status: 'PENDING' };
      const data = (await resp.json()) as Record<string, any>;
      if (data?.code === 'PAYMENT_SUCCESS' || data?.data?.state === 'COMPLETED') {
        return {
          status: 'PAID',
          utrRef: String(data?.data?.paymentInstrument?.utr || data?.data?.transactionId || `PP${Date.now()}`),
          providerRaw: data,
        };
      }
      return { status: 'PENDING', providerRaw: data };
    }

    if (config.provider === 'RAZORPAY_QR' && providerRefId) {
      const authHeader = `Basic ${toBase64(`${config.apiKey}:${config.apiSecret}`)}`;
      const resp = await fetch(`https://api.razorpay.com/v1/payments/qr_codes/${providerRefId}/payments`, {
        method: 'GET',
        headers: { Authorization: authHeader },
        signal: AbortSignal.timeout(5000),
      });
      if (!resp.ok) return { status: 'PENDING' };
      const data = (await resp.json()) as Record<string, any>;
      const captured = (data?.items || []).find((p: any) => p.status === 'captured');
      if (captured) {
        return {
          status: 'PAID',
          utrRef: String(captured?.acquirer_data?.rrn || captured?.id || `RZP${Date.now()}`),
          providerRaw: captured,
        };
      }
      return { status: 'PENDING', providerRaw: data };
    }

    if (config.provider === 'PAYTM_DYNAMIC') {
      const body = { mid: config.merchantId, orderId: intentId };
      const sig = await hmacSha256Hex(config.apiSecret, JSON.stringify(body));
      const resp = await fetch('https://securegw.paytm.in/v3/order/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body, head: { signature: sig } }),
        signal: AbortSignal.timeout(5000),
      });
      if (!resp.ok) return { status: 'PENDING' };
      const data = (await resp.json()) as Record<string, any>;
      if (data?.body?.resultInfo?.resultStatus === 'TXN_SUCCESS') {
        return {
          status: 'PAID',
          utrRef: String(data?.body?.bankTxnId || data?.body?.txnId || `PTM${Date.now()}`),
          providerRaw: data,
        };
      }
      return { status: 'PENDING', providerRaw: data };
    }
  } catch {
    return { status: 'PENDING' };
  }

  return { status: 'PENDING' };
}

export async function verifyWebhookAuth(
  providerParam: string | undefined,
  config: ShopUpiConfig | null,
  globalWebhookSecret: string,
  headers: Headers,
  rawBody: string
): Promise<boolean> {
  const shopSecret = config?.webhookSecret || '';
  const activeSecret = shopSecret || globalWebhookSecret;
  const headerSecret = headers.get('x-upi-webhook-secret') || '';

  // Razorpay HMAC-SHA256 webhook signature
  const rzpSig = headers.get('x-razorpay-signature');
  if (providerParam === 'razorpay' && rzpSig && activeSecret) {
    const expected = await hmacSha256Hex(activeSecret, rawBody);
    return timingSafeEqualStr(expected, rzpSig);
  }

  // PhonePe X-VERIFY webhook header
  const phonePeVerify = headers.get('x-verify');
  if (providerParam === 'phonepe' && phonePeVerify && config?.apiSecret) {
    try {
      const parsed = JSON.parse(rawBody) as { response?: string };
      if (parsed.response) {
        const expected = `${await sha256Hex(`${parsed.response}${config.apiSecret}`)}###${config.saltIndex}`;
        return timingSafeEqualStr(expected, phonePeVerify);
      }
    } catch {
      return false;
    }
  }

  // Generic HMAC signature header X-UPI-Signature (HMAC-SHA256 of rawBody)
  const hmacHeader = headers.get('x-upi-signature');
  if (hmacHeader && activeSecret) {
    const expected = await hmacSha256Hex(activeSecret, rawBody);
    if (timingSafeEqualStr(expected, hmacHeader)) return true;
  }

  // If a secret is configured on the shop or environment, enforce header match
  if (activeSecret) {
    return timingSafeEqualStr(activeSecret, headerSecret);
  }

  // Fail closed when no webhook secret is configured
  return false;
}
