import QRCode from 'qrcode';

export async function generateQrDataUrl(text, width = 240) {
  if (!text) return '';
  try {
    return await QRCode.toDataURL(String(text), {
      width,
      margin: 1,
      errorCorrectionLevel: 'M',
    });
  } catch {
    return '';
  }
}

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatMoney(amount) {
  const num = Number(amount || 0);
  if (Math.abs(num % 1) < 0.005) {
    return `₹${Math.round(num).toLocaleString('en-IN')}`;
  }
  return `₹${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatNowIST() {
  return new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
}

const MEATFLOW_LOGO_SVG = `<svg width="28" height="28" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <rect x="0.75" y="0.75" width="34.5" height="34.5" rx="8.5" fill="#111111" stroke="#111111" stroke-width="1.5"/>
  <path d="M21 10.1C20.5 8.1 22.1 7.1 23.1 8.3C23.7 7 25.4 7.3 25.4 8.7C26.4 8.1 27.5 9.1 26.8 10.6C25.4 9.9 22.9 9.8 21 10.1Z" fill="#FFFFFF"/>
  <path d="M27.3 12.2L30.6 13.5L27.3 14.9Z" fill="#FFFFFF"/>
  <path d="M9.6 12.2C12.3 14.8 14.3 17.2 16.9 17.2C19.6 17.2 21.1 14.4 22.4 11.9C23.3 10.3 25.8 10.4 26.6 12.2C27.2 13.6 27.1 17.4 27.0 20.1C26.9 21.8 26.1 23.4 25.1 24.5C21.2 24.1 18.6 21.6 15.1 20.6C12.9 20.0 10.8 20.3 9.2 20.9C8.0 18.1 8.2 14.6 9.6 12.2Z" fill="#FFFFFF"/>
  <path d="M5.6 26.6C8.8 20.3 14.5 21.0 19.6 23.9C23.9 26.3 27.8 26.3 30.8 23.4C28.4 27.8 23.4 28.9 18.2 26.4C13.7 24.2 9.4 23.6 5.6 26.6Z" fill="#FFFFFF"/>
</svg>`;

const MEATFLOW_LOGO_SMALL_SVG = `<svg width="16" height="16" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <rect x="0.75" y="0.75" width="34.5" height="34.5" rx="8.5" fill="#111111" stroke="#111111" stroke-width="1.5"/>
  <path d="M21 10.1C20.5 8.1 22.1 7.1 23.1 8.3C23.7 7 25.4 7.3 25.4 8.7C26.4 8.1 27.5 9.1 26.8 10.6C25.4 9.9 22.9 9.8 21 10.1Z" fill="#FFFFFF"/>
  <path d="M27.3 12.2L30.6 13.5L27.3 14.9Z" fill="#FFFFFF"/>
  <path d="M9.6 12.2C12.3 14.8 14.3 17.2 16.9 17.2C19.6 17.2 21.1 14.4 22.4 11.9C23.3 10.3 25.8 10.4 26.6 12.2C27.2 13.6 27.1 17.4 27.0 20.1C26.9 21.8 26.1 23.4 25.1 24.5C21.2 24.1 18.6 21.6 15.1 20.6C12.9 20.0 10.8 20.3 9.2 20.9C8.0 18.1 8.2 14.6 9.6 12.2Z" fill="#FFFFFF"/>
  <path d="M5.6 26.6C8.8 20.3 14.5 21.0 19.6 23.9C23.9 26.3 27.8 26.3 30.8 23.4C28.4 27.8 23.4 28.9 18.2 26.4C13.7 24.2 9.4 23.6 5.6 26.6Z" fill="#FFFFFF"/>
</svg>`;

function sharedThermalCss(widthMm, is58) {
  const bodyFont = is58 ? '10.5px' : '11.5px';
  const titleFont = is58 ? '13.5px' : '15.5px';
  const subFont = is58 ? '9.5px' : '10.5px';
  return `
    * { box-sizing: border-box; }
    @page { size: ${widthMm} auto; margin: 2.5mm; }
    html, body {
      margin: 0;
      padding: 0;
      color: #111111;
      font-family: 'Segoe UI', 'Roboto', Arial, sans-serif;
      font-size: ${bodyFont};
      line-height: 1.35;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    @media screen {
      body {
        background: #f3f4f6;
        padding: 16px 8px;
        display: flex;
        justify-content: center;
      }
      .ticket {
        background: #ffffff;
        width: ${widthMm};
        padding: 10px;
        border: 1px solid #d1d5db;
        border-radius: 6px;
        box-shadow: 0 8px 24px rgba(0,0,0,0.09);
      }
    }
    @media print {
      .ticket {
        width: ${widthMm};
        margin: 0 auto;
        padding: 1mm 0;
      }
    }
    .mono { font-family: 'Consolas', 'Courier New', monospace; }
    .num { font-variant-numeric: tabular-nums; }
    .header { text-align: center; padding-bottom: 6px; border-bottom: 1.5px solid #111111; }
    .brand-row { display: flex; align-items: center; justify-content: center; gap: 6px; margin-bottom: 3px; }
    .shop-name { font-size: ${titleFont}; font-weight: 800; letter-spacing: 0.3px; text-transform: uppercase; margin: 0; }
    .shop-sub { font-size: ${subFont}; color: #374151; margin: 1px 0; }
    .pill-banner {
      background: #111111;
      color: #ffffff;
      text-align: center;
      font-weight: 800;
      font-size: ${is58 ? '9.5px' : '10.5px'};
      letter-spacing: 0.7px;
      text-transform: uppercase;
      padding: 4px 6px;
      border-radius: 3px;
      margin: 7px 0 6px;
    }
    .dash { border: 0; border-top: 1px dashed #4b5563; margin: 6px 0; }
    .solid { border: 0; border-top: 1.5px solid #111111; margin: 6px 0; }
    .meta-grid { width: 100%; border-collapse: collapse; font-size: ${subFont}; margin: 4px 0; }
    .meta-grid td { padding: 1.5px 0; vertical-align: top; }
    .meta-grid td.r { text-align: right; font-weight: 600; }
    .footer { text-align: center; font-size: ${subFont}; color: #374151; margin-top: 6px; padding-top: 5px; border-top: 1px dashed #6b7280; }
    .meatflow-brand-footer {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      margin-top: 4px;
      padding-top: 4px;
      border-top: 1px dotted #9ca3af;
      font-size: ${is58 ? '9px' : '10px'};
      color: #111111;
    }
  `;
}

function openThermalPrintWindow(html) {
  const win = window.open('', '_blank', 'width=400,height=680');
  if (win) {
    win.document.open();
    win.document.write(html);
    win.document.close();
    return true;
  }

  // Fallback for async auto-print (e.g. 2s UPI poll) when popups are blocked: print via hidden iframe
  try {
    const existing = document.getElementById('meatflow-thermal-print-frame');
    if (existing) existing.remove();
    const iframe = document.createElement('iframe');
    iframe.id = 'meatflow-thermal-print-frame';
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow?.document;
    if (!doc) return false;
    doc.open();
    doc.write(html);
    doc.close();
    window.setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        // ignore
      }
    }, 250);
    return true;
  } catch {
    return false;
  }
}

export async function printPrePaymentQrSlip({ shop, intent, qrDataUrl }) {
  const is58 = (shop?.receiptWidth || '').includes('58mm');
  const widthMm = is58 ? '58mm' : '80mm';
  const imgSrc = qrDataUrl || (await generateQrDataUrl(intent?.upiUri, 260));
  const rawPayable = Number(intent?.payableAmount || intent?.amount || 0);
  const amountFormatted = formatMoney(rawPayable);
  const qrPx = is58 ? '140px' : '176px';
  const nowStr = formatNowIST();
  const itemCount = Array.isArray(intent?.items) ? intent.items.length : 0;

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>UPI Payment Slip · ${esc(intent?.id || '')}</title>
  <style>
    ${sharedThermalCss(widthMm, is58)}
    .amount-card {
      border: 2px solid #111111;
      border-radius: 5px;
      padding: 6px 8px;
      text-align: center;
      margin: 6px 0;
      background: #f9fafb;
    }
    .amount-label {
      font-size: ${is58 ? '9px' : '9.5px'};
      font-weight: 700;
      letter-spacing: 0.6px;
      text-transform: uppercase;
      color: #374151;
    }
    .amount-value {
      font-size: ${is58 ? '21px' : '25px'};
      font-weight: 900;
      letter-spacing: -0.3px;
      margin: 2px 0 0;
    }
    .qr-frame {
      margin: 7px auto;
      padding: 7px;
      border: 1.5px solid #111111;
      border-radius: 6px;
      display: inline-block;
      background: #ffffff;
    }
    .qr-frame img {
      display: block;
      width: ${qrPx};
      height: ${qrPx};
    }
    .vpa-box {
      font-size: ${is58 ? '9.5px' : '10px'};
      background: #f3f4f6;
      border: 1px solid #d1d5db;
      border-radius: 3px;
      padding: 3px 6px;
      display: inline-block;
      margin-top: 2px;
      word-break: break-all;
    }
    .apps-row {
      font-size: ${is58 ? '8.5px' : '9.5px'};
      font-weight: 700;
      letter-spacing: 0.3px;
      color: #374151;
      margin-top: 5px;
    }
    .notice-box {
      border: 1px dashed #111111;
      border-radius: 4px;
      padding: 5px 6px;
      margin-top: 7px;
      font-size: ${is58 ? '9px' : '10px'};
      text-align: center;
      background: #fafafa;
    }
  </style>
</head>
<body>
  <div class="ticket">
    <div class="header">
      <div class="brand-row">
        ${MEATFLOW_LOGO_SVG}
        <h1 class="shop-name">${esc(shop?.name || 'MeatFlow Shop')}</h1>
      </div>
      <p class="shop-sub">${esc(shop?.branch || 'Main Counter')}${shop?.mobile ? ` · ${esc(shop.mobile)}` : ''}</p>
      <p class="shop-sub num">${esc(nowStr)}</p>
    </div>

    <div class="pill-banner">Scan &amp; Pay · UPI QR Slip</div>

    <table class="meta-grid">
      <tr>
        <td>Payment Ref</td>
        <td class="r mono">${esc(intent?.id || '—')}</td>
      </tr>
      <tr>
        <td>Customer</td>
        <td class="r">${esc(intent?.customerName || 'Walk-in Customer')}</td>
      </tr>
      ${itemCount > 0 ? `<tr><td>Order Items</td><td class="r num">${itemCount} item(s)</td></tr>` : ''}
      <tr>
        <td>Status</td>
        <td class="r">AWAITING UPI CREDIT</td>
      </tr>
    </table>

    <div class="amount-card">
      <div class="amount-label">Exact Payable Amount</div>
      <div class="amount-value num">${esc(amountFormatted)}</div>
    </div>

    <div style="text-align:center;">
      ${imgSrc ? `<div class="qr-frame"><img src="${imgSrc}" alt="Scan UPI QR" /></div>` : ''}
      <div>
        <span class="vpa-box mono">UPI: <strong>${esc(intent?.upiVpa || '')}</strong></span>
      </div>
      <div class="apps-row">GPay · PhonePe · Paytm · BHIM · Any UPI App</div>
    </div>

    <div class="notice-box">
      <strong>Step 1 of 2 — Payment Only</strong><br />
      Once amount is credited, your <strong>Paid Order Bill</strong> prints automatically.
    </div>

    <div class="footer">
      <div>${esc(shop?.name || 'MeatFlow')}</div>
      <div class="meatflow-brand-footer">
        ${MEATFLOW_LOGO_SMALL_SVG}
        <span><strong>MEATFLOW</strong> · by IndentDev · <span class="mono">6301253789</span></span>
      </div>
    </div>
  </div>
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`;

  return openThermalPrintWindow(html);
}

export function buildReceiptText({
  shop,
  invoiceId,
  customerName,
  items = [],
  discount = 0,
  grandTotal,
  amountReceived,
  pending,
  paymentMode,
  utrRef,
}) {
  const lines = [
    `*${shop?.name || 'MeatFlow Shop'}*`,
    `Branch: ${shop?.branch || 'Main Counter'}`,
    shop?.gstin ? `GSTIN: ${shop.gstin}` : null,
    `Invoice: #${invoiceId}`,
    `Customer: ${customerName}`,
    `Date: ${formatNowIST()}`,
    '-------------------------',
    ...items.map(
      (i) =>
        `${i.name} (${Number(i.weight).toFixed(2)} kg x ₹${i.rate}) = ₹${Math.round(
          Number(i.weight) * Number(i.rate)
        )}`
    ),
    '-------------------------',
    discount > 0 ? `Discount: -₹${Math.round(discount)}` : null,
    `*Total: ₹${Math.round(grandTotal).toLocaleString('en-IN')}*`,
    `Paid (${paymentMode}): ₹${Math.round(amountReceived).toLocaleString('en-IN')}`,
    utrRef ? `UPI UTR: ${utrRef}` : null,
    pending > 0 ? `Balance Due: ₹${Math.round(pending).toLocaleString('en-IN')}` : null,
    'Thank you for shopping with us!',
    'MEATFLOW · by IndentDev · 6301253789',
  ].filter(Boolean);

  return lines.join('\n');
}

export async function printThermalReceipt({
  shop,
  invoiceId,
  utrRef,
  customerName,
  items = [],
  discount = 0,
  grandTotal,
  amountReceived,
  pending,
  paymentMode,
}) {
  const is58 = (shop?.receiptWidth || '').includes('58mm');
  const widthMm = is58 ? '58mm' : '80mm';
  const isFullyPaid = Number(pending || 0) <= 0;
  const nowStr = formatNowIST();

  const totalWeightKg = items.reduce((acc, i) => acc + Number(i.weight || 0), 0);
  const rawSubtotal = items.reduce(
    (acc, i) => acc + Math.round(Number(i.weight || 0) * Number(i.rate || 0)),
    0
  );

  const rowsHtml = items
    .map((i) => {
      const w = Number(i.weight || 0);
      const r = Number(i.rate || 0);
      const lineAmt = Math.round(w * r);
      const unitInfo = i.isLivestock
        ? `${i.units || 1} unit(s) · ${w.toFixed(2)} kg @ ₹${r}/kg`
        : `${w.toFixed(2)} kg × ₹${r}/kg`;
      return `
        <tr>
          <td class="item-col">
            <div class="item-name">${esc(i.name)}</div>
            <div class="item-sub num">${esc(unitInfo)}</div>
          </td>
          <td class="amt-col num">${esc(formatMoney(lineAmt))}</td>
        </tr>`;
    })
    .join('');

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Order Bill #${esc(invoiceId)}</title>
  <style>
    ${sharedThermalCss(widthMm, is58)}
    .token-card {
      border: 2px solid #111111;
      border-radius: 5px;
      margin: 7px 0;
      overflow: hidden;
      text-align: center;
    }
    .token-top {
      background: #111111;
      color: #ffffff;
      font-size: ${is58 ? '8.5px' : '9.5px'};
      font-weight: 800;
      letter-spacing: 0.7px;
      text-transform: uppercase;
      padding: 3px 6px;
    }
    .token-body {
      padding: 6px;
      background: #ffffff;
    }
    .token-code {
      font-size: ${is58 ? '22px' : '26px'};
      font-weight: 900;
      letter-spacing: 1px;
      line-height: 1.1;
      margin: 1px 0 3px;
    }
    .status-stamp {
      display: inline-block;
      border: 1.5px solid #111111;
      border-radius: 3px;
      padding: 1px 7px;
      font-size: ${is58 ? '9px' : '10px'};
      font-weight: 800;
      letter-spacing: 0.4px;
      text-transform: uppercase;
    }
    .items-table { width: 100%; border-collapse: collapse; margin: 4px 0; }
    .items-table th {
      font-size: ${is58 ? '9px' : '9.5px'};
      text-transform: uppercase;
      letter-spacing: 0.4px;
      border-bottom: 1px solid #111111;
      padding: 3px 0;
      text-align: left;
      color: #374151;
    }
    .items-table th.r { text-align: right; }
    .items-table td { padding: 4px 0; border-bottom: 1px dotted #d1d5db; vertical-align: top; }
    .items-table tr:last-child td { border-bottom: none; }
    .item-name { font-weight: 700; font-size: ${is58 ? '10.5px' : '11.5px'}; }
    .item-sub { font-size: ${is58 ? '9px' : '10px'}; color: #4b5563; }
    .amt-col { text-align: right; font-weight: 700; white-space: nowrap; padding-left: 6px; }
    .weight-strip {
      display: flex;
      justify-content: space-between;
      font-size: ${is58 ? '9px' : '10px'};
      color: #374151;
      background: #f3f4f6;
      padding: 3px 5px;
      border-radius: 3px;
      margin: 3px 0 5px;
    }
    .totals-table { width: 100%; border-collapse: collapse; font-size: ${is58 ? '10.5px' : '11px'}; }
    .totals-table td { padding: 2px 0; }
    .totals-table td.r { text-align: right; }
    .grand-row td {
      padding-top: 4px;
      padding-bottom: 4px;
      border-top: 1.5px solid #111111;
      border-bottom: 1.5px solid #111111;
      font-size: ${is58 ? '13px' : '14.5px'};
      font-weight: 900;
    }
    .cut-line {
      text-align: center;
      font-size: 9px;
      letter-spacing: 0.8px;
      color: #4b5563;
      margin: 8px 0 6px;
      border-top: 1.5px dashed #111111;
      padding-top: 5px;
      font-weight: 700;
    }
    .pickup-stub {
      border: 1.5px solid #111111;
      border-radius: 5px;
      padding: 6px;
      text-align: center;
      background: #fafafa;
    }
    .pickup-stub img {
      display: block;
      width: ${is58 ? '115px' : '138px'};
      height: ${is58 ? '115px' : '138px'};
      margin: 5px auto;
      background: #ffffff;
      padding: 3px;
      border: 1px solid #d1d5db;
    }
  </style>
</head>
<body>
  <div class="ticket">
    <div class="header">
      <div class="brand-row">
        ${MEATFLOW_LOGO_SVG}
        <h1 class="shop-name">${esc(shop?.name || 'MeatFlow Shop')}</h1>
      </div>
      ${shop?.address ? `<p class="shop-sub">${esc(shop.address)}</p>` : ''}
      <p class="shop-sub">${esc(shop?.branch || 'Main Counter')}${shop?.mobile ? ` · ${esc(shop.mobile)}` : ''}</p>
      ${shop?.gstin ? `<p class="shop-sub mono">GSTIN: ${esc(shop.gstin)}</p>` : ''}
    </div>

    <div class="pill-banner">${isFullyPaid ? `Paid Order Bill · ${esc(paymentMode)}` : `Order Bill · ${esc(paymentMode)}`}</div>

    <table class="meta-grid">
      <tr>
        <td>Invoice No</td>
        <td class="r mono">#${esc(invoiceId)}</td>
      </tr>
      <tr>
        <td>Date &amp; Time</td>
        <td class="r num">${esc(nowStr)}</td>
      </tr>
      <tr>
        <td>Customer</td>
        <td class="r">${esc(customerName || 'Walk-in Customer')}</td>
      </tr>
      ${utrRef ? `<tr><td>UPI / UTR Ref</td><td class="r mono">${esc(utrRef)}</td></tr>` : ''}
    </table>

    <hr class="solid" />

    <table class="items-table">
      <thead>
        <tr>
          <th>Cut / Description</th>
          <th class="r">Total</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>

    <div class="weight-strip num">
      <span>Items: <strong>${items.length}</strong></span>
      <span>Net Weight: <strong>${totalWeightKg.toFixed(2)} kg</strong></span>
    </div>

    <table class="totals-table num">
      ${
        discount > 0
          ? `<tr><td>Subtotal</td><td class="r">${esc(formatMoney(rawSubtotal))}</td></tr>
             <tr><td>Discount</td><td class="r">-${esc(formatMoney(discount))}</td></tr>`
          : ''
      }
      <tr class="grand-row">
        <td>GRAND TOTAL</td>
        <td class="r">${esc(formatMoney(grandTotal))}</td>
      </tr>
      <tr>
        <td>Paid (${esc(paymentMode)})</td>
        <td class="r"><strong>${esc(formatMoney(amountReceived))}</strong></td>
      </tr>
      ${
        pending > 0
          ? `<tr><td>Balance Due</td><td class="r"><strong>${esc(formatMoney(pending))}</strong></td></tr>`
          : ''
      }
    </table>

    <div class="footer">
      <div><strong>Fresh Cuts · Exact Weight · Hygienic Packing</strong></div>
      <div>Thank you for shopping with ${esc(shop?.name || 'MeatFlow')}!</div>
      <div class="meatflow-brand-footer">
        ${MEATFLOW_LOGO_SMALL_SVG}
        <span><strong>MEATFLOW</strong> · by IndentDev · <span class="mono">6301253789</span></span>
      </div>
    </div>
  </div>
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`;

  return openThermalPrintWindow(html);
}

export function shareReceiptWhatsApp(receipt) {
  const text = buildReceiptText(receipt);
  const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
  window.open(url, '_blank', 'noopener,noreferrer');
}
