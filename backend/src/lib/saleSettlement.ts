import { formatDateIST, formatNowIST } from './datetime';
import { nextSequentialCode, normalizeCustomerMatchName, uid } from './sequences';

export interface SaleItemInput {
  name: string;
  weight: number;
  rate: number;
  units?: number;
  unit?: string;
  isLivestock?: boolean;
}

export interface SettleSaleParams {
  db: D1Database;
  shopId: string;
  actorName: string;
  actorRole: string;
  branch: string;
  invoiceId: string;
  customerName: string;
  items: SaleItemInput[];
  grandTotal: number;
  amountReceived: number;
  paymentMode: string;
  discount?: number;
  notes?: string;
  animalIds?: string[];
  skipStockDeduction?: boolean;
  linkedOrderId?: string | null;
  heldBillId?: string | null;
  paymentIntentId?: string | null;
  createCutterToken?: boolean;
}

export interface SettleSaleResult {
  txnId: string;
  invoiceId: string;
  status: string;
  branch: string;
  token: {
    id: string;
    tokenCode: string;
    pickupSecret: string;
    pickupQrPayload: string;
    cutterStatus: string;
  } | null;
  statements: D1PreparedStatement[];
}

export async function prepareSaleSettlement(params: SettleSaleParams): Promise<SettleSaleResult> {
  const {
    db,
    shopId,
    actorName,
    actorRole,
    branch,
    invoiceId,
    customerName,
    items,
    grandTotal,
    amountReceived,
    paymentMode,
    discount = 0,
    notes = '',
    animalIds = [],
    skipStockDeduction = false,
    linkedOrderId = null,
    heldBillId = null,
    paymentIntentId = null,
    createCutterToken = true,
  } = params;

  const pending = Math.max(0, grandTotal - amountReceived);
  const status = pending === 0 ? 'Paid' : amountReceived > 0 ? 'Partial' : 'Pending';
  const summaryProduct =
    items.length === 1
      ? `${items[0].name} (${items[0].weight.toFixed(2)} kg)`
      : `${items[0].name} + ${items.length - 1} more`;

  const [txnId, tokenCode] = await Promise.all([
    nextSequentialCode(db, 'transactions', 'txn_id', shopId, 'TXN-', 1001),
    createCutterToken
      ? nextSequentialCode(db, 'cutter_tokens', 'token_code', shopId, 'TOK-', 1, 3)
      : Promise.resolve(''),
  ]);
  const nowShort = formatNowIST();
  const dateLong = formatDateIST();
  const createdIso = new Date().toISOString();
  const detail = items
    .map((i) => `${i.name} (${i.weight.toFixed(2)} ${i.unit === 'tray' ? 'trays' : 'kg'} @ ₹${i.rate}/${i.unit === 'tray' ? 'tray' : 'kg'})`)
    .join(' + ');
  const txnType = pending === 0 ? 'Full payment' : amountReceived > 0 ? 'Partial payment' : 'Credit invoice';

  const stmts: D1PreparedStatement[] = [];

  stmts.push(
    db
      .prepare(
        `INSERT INTO transactions (
          shop_id, txn_id, invoice_id, customer, product, detail, type, method,
          bill_value, collected, datetime, date, status, branch, discount, notes, items_json, animal_ids_json, created_iso
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        shopId,
        txnId,
        invoiceId,
        customerName,
        summaryProduct,
        detail,
        txnType,
        paymentMode,
        grandTotal,
        amountReceived,
        nowShort,
        dateLong,
        status,
        branch,
        discount,
        notes,
        JSON.stringify(items),
        JSON.stringify(animalIds),
        createdIso
      )
  );

  if (!skipStockDeduction) {
    const [cutRows, catRows] = await Promise.all([
      db.prepare('SELECT id, product, sales, available, reorder FROM cut_inventory WHERE shop_id = ?').bind(shopId).all(),
      db.prepare('SELECT id, name, stock_kg, unit FROM catalog_items WHERE shop_id = ?').bind(shopId).all(),
    ]);

    items.forEach((item) => {
      stmts.push(
        db
          .prepare(
            `INSERT INTO stock_ledger (shop_id, id, datetime, ref, product, type, category, change, balance, user_name, notes, branch)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            shopId,
            uid('led'),
            nowShort,
            invoiceId,
            item.name,
            item.isLivestock ? 'Live Sale' : 'POS Sale',
            'Sales (-)',
            item.isLivestock
              ? `-${item.units ?? 1} units (-${item.weight.toFixed(2)} kg)`
              : item.unit === 'tray'
              ? `-${Math.round(item.units ?? item.weight)} trays`
              : `-${item.weight.toFixed(2)} kg`,
            'Updated',
            `${actorName} (${actorRole})`,
            `POS ${paymentMode} sale`,
            branch
          )
      );
    });

    const reorderByName = new Map<string, number>();
    for (const row of cutRows.results as Array<{
      id: string;
      product: string;
      sales: number;
      available: number;
      reorder: number;
    }>) {
      const key = row.product.trim().toLowerCase();
      reorderByName.set(key, Number(row.reorder ?? 5));
      const sold = items
        .filter((i) => !i.isLivestock && i.name.trim().toLowerCase() === key)
        .reduce((acc, i) => acc + Number(i.weight || 0), 0);
      if (!sold) continue;
      stmts.push(
        db
          .prepare(
            `UPDATE cut_inventory
             SET sales = ROUND(sales + ?, 2),
                 available = MAX(0, ROUND(available - ?, 2))
             WHERE shop_id = ? AND id = ?`
          )
          .bind(sold, sold, shopId, row.id)
      );
    }

    for (const cItem of catRows.results as Array<{ id: string; name: string; stock_kg: number; unit: string | null }>) {
      const key = cItem.name.trim().toLowerCase();
      const sold = items
        .filter((i) => !i.isLivestock && i.name.trim().toLowerCase() === key)
        .reduce((acc, i) => acc + (cItem.unit === 'tray' ? Number(i.units ?? i.weight ?? 0) : Number(i.weight || 0)), 0);
      if (!sold) continue;
      const nextKg = Math.max(0, +(Number(cItem.stock_kg) - sold).toFixed(2));
      const reorderLimit = reorderByName.get(key) ?? (cItem.unit === 'tray' ? 3 : 5);
      const unitLabel = cItem.unit === 'tray' ? `${Math.round(nextKg)} trays` : `${nextKg.toFixed(2)} kg`;
      stmts.push(
        db
          .prepare(
            `UPDATE catalog_items
             SET stock_kg = MAX(0, ROUND(stock_kg - ?, 2)),
                 unit_label = ?,
                 low = CASE WHEN MAX(0, ROUND(stock_kg - ?, 2)) <= ? THEN 1 ELSE 0 END
             WHERE shop_id = ? AND id = ?`
          )
          .bind(sold, unitLabel, sold, reorderLimit, shopId, cItem.id)
      );
    }

    if (animalIds.length > 0) {
      for (const animalId of animalIds) {
        stmts.push(
          db.prepare("UPDATE livestock SET status = 'Sold' WHERE shop_id = ? AND id = ?").bind(shopId, animalId)
        );
      }
    }
  }

  const normalizedCust = normalizeCustomerMatchName(customerName);
  const custRes = await db
    .prepare('SELECT id, name FROM customers WHERE shop_id = ?')
    .bind(shopId)
    .all<{ id: string; name: string }>();

  for (const cust of custRes.results) {
    if (cust.name.trim().toLowerCase() !== normalizedCust) continue;
    stmts.push(
      db
        .prepare(
          `UPDATE customers
           SET orders = orders + 1,
               total_purchases = ROUND(total_purchases + ?, 2),
               pending = ROUND(pending + ?, 2),
               last_purchase = ?
           WHERE shop_id = ? AND id = ?`
        )
        .bind(grandTotal, pending, dateLong, shopId, cust.id)
    );
  }

  if (linkedOrderId) {
    stmts.push(
      db
        .prepare("UPDATE customer_orders SET status = 'Completed', balance = ? WHERE shop_id = ? AND id = ?")
        .bind(pending, shopId, linkedOrderId)
    );
  }

  if (heldBillId) {
    stmts.push(db.prepare('DELETE FROM held_bills WHERE shop_id = ? AND id = ?').bind(shopId, heldBillId));
  }

  let tokenResult: SettleSaleResult['token'] = null;
  if (createCutterToken) {
    const tokenId = `tok-${crypto.randomUUID().slice(0, 8)}`;
    const pickupSecret = crypto.randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase();
    const pickupQrPayload = `MEATFLOW:PICKUP:${tokenId}:${tokenCode}:${pickupSecret}`;

    stmts.push(
      db
        .prepare(
          `INSERT INTO cutter_tokens (
            shop_id, id, branch, token_code, pickup_secret, invoice_id, txn_id,
            payment_intent_id, customer_name, items_json, total_amount, payment_mode, cutter_status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'QUEUED')`
        )
        .bind(
          shopId,
          tokenId,
          branch,
          tokenCode,
          pickupSecret,
          invoiceId,
          txnId,
          paymentIntentId,
          customerName,
          JSON.stringify(items),
          grandTotal,
          paymentMode
        )
    );

    tokenResult = {
      id: tokenId,
      tokenCode,
      pickupSecret,
      pickupQrPayload,
      cutterStatus: 'QUEUED',
    };
  }

  stmts.push(
    db
      .prepare('INSERT INTO activity_logs (shop_id, id, actor, action, time) VALUES (?, ?, ?, ?, ?)')
      .bind(
        shopId,
        uid('log'),
        `${actorName} (${actorRole})`,
        `issued invoice ${invoiceId}${tokenResult ? ` (${tokenResult.tokenCode})` : ''} (₹${Math.round(grandTotal).toLocaleString('en-IN')} via ${paymentMode}) [${branch}]`,
        nowShort
      )
  );

  return {
    txnId,
    invoiceId,
    status,
    branch,
    token: tokenResult,
    statements: stmts,
  };
}
