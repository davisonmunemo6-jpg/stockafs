/**
 * Business logic + Supabase queries for AFS StockTrack.
 * Handles loads, farms, stock days, soft bins/rebins, FIFO deduction,
 * end-of-day carry-over and balance assembly.
 */
import * as supa from './supabase';
import type {
  Farm,
  StockDay,
  Load,
  SoftBin,
  Rebin,
  TransactionAction,
  Profile,
  BalanceSnapshot,
  BalanceFarmGroup,
  BalanceLoadRow,
} from './types';

export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function addDaysISO(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

// ---------- Farms ----------

export async function listFarms(activeOnly = true): Promise<Farm[]> {
  const filter: Record<string, any> = {};
  if (activeOnly) filter.is_active = true;
  const rows = await supa.select<Farm>('farms', {
    filter,
    order: { column: 'name', ascending: true },
  });
  return rows;
}

export async function createFarm(name: string): Promise<Farm> {
  const rows = await supa.insert<Farm>('farms', { name, is_active: true });
  return rows[0];
}

export async function archiveFarm(id: string): Promise<void> {
  await supa.update<Farm>('farms', { is_active: false }, { id });
}

// ---------- Profile ----------

export async function getMyProfile(userId: string): Promise<Profile | null> {
  const rows = await supa.select<Profile>('profiles', { filter: { id: userId } });
  return rows[0] ?? null;
}

// ---------- Stock Day ----------

export async function getOrCreateStockDay(dayISO: string): Promise<StockDay> {
  const rows = await supa.select<StockDay>('stock_days', { filter: { day_date: dayISO } });
  if (rows[0]) return rows[0];
  const created = await supa.insert<StockDay>('stock_days', {
    day_date: dayISO,
    is_closed: false,
  });
  return created[0];
}

export async function getStockDay(dayISO: string): Promise<StockDay | null> {
  const rows = await supa.select<StockDay>('stock_days', { filter: { day_date: dayISO } });
  return rows[0] ?? null;
}

export async function listStockDays(limit = 200): Promise<StockDay[]> {
  return supa.select<StockDay>('stock_days', {
    order: { column: 'day_date', ascending: false },
    limit,
  });
}

// ---------- Loads ----------

export async function listLoadsForDay(stockDayId: string, includeDepleted = false): Promise<Load[]> {
  const filter: Record<string, any> = { stock_day_id: stockDayId };
  if (!includeDepleted) filter.is_depleted = false;
  return supa.select<Load>('loads', {
    filter,
    order: { column: 'date_received', ascending: true },
  });
}

async function nextLabelForFarmDay(farmId: string, stockDayId: string): Promise<string> {
  const loads = await supa.select<Load>('loads', {
    filter: { farm_id: farmId, stock_day_id: stockDayId },
  });
  const nonOs = loads.filter((l) => !l.is_os);
  return `L${nonOs.length + 1}`;
}

export interface AddLoadInput {
  farmId: string;
  product: string;
  qty: number;
  dateReceived?: string | null;
  fruitSizes?: string | null;
  stockDayId: string;
  stockDayDate: string;
  isOs?: boolean;
  createdBy?: string | null;
}

export async function addLoad(input: AddLoadInput): Promise<Load> {
  const date_received = input.dateReceived || input.stockDayDate;
  const isOs = input.isOs ?? false;
  const label = isOs ? 'OS' : await nextLabelForFarmDay(input.farmId, input.stockDayId);
  const rows = await supa.insert<Load>('loads', {
    stock_day_id: input.stockDayId,
    farm_id: input.farmId,
    label,
    product: input.product,
    date_received,
    opening_qty: input.qty,
    current_qty: input.qty,
    fruit_sizes: input.fruitSizes || null,
    is_os: isOs,
    is_depleted: false,
  });
  const load = rows[0];
  await logTransaction({
    load_id: load.id,
    stock_day_id: input.stockDayId,
    farm_id: input.farmId,
    action: 'ADD_LOAD',
    qty_change: input.qty,
    note: input.fruitSizes || null,
    performed_by: input.createdBy ?? null,
  });
  return load;
}

export async function updateLoadQty(
  loadId: string,
  newCurrentQty: number,
  stockDayId: string,
  action: TransactionAction,
  delta: number,
  farmId: string | null,
  note?: string,
  createdBy?: string | null
): Promise<Load> {
  const patch: Partial<Load> = {
    current_qty: newCurrentQty,
    updated_at: new Date().toISOString(),
  };
  if (newCurrentQty <= 0) patch.is_depleted = true;
  const rows = await supa.update<Load>('loads', patch, { id: loadId });
  const load = rows[0];
  await logTransaction({
    load_id: loadId,
    stock_day_id: stockDayId,
    farm_id: farmId,
    action,
    qty_change: delta,
    note: note || null,
    performed_by: createdBy ?? null,
  });
  if (newCurrentQty <= 0) {
    await logTransaction({
      load_id: loadId,
      stock_day_id: stockDayId,
      farm_id: farmId,
      action: 'DEPLETED',
      qty_change: 0,
      note: 'auto',
      performed_by: createdBy ?? null,
    });
  }
  return load;
}

export interface DeductPreviewStep {
  load: Load;
  takeQty: number;
  willDeplete: boolean;
}

export async function planDeduct(
  farmId: string,
  product: string | null,
  qty: number,
  stockDayId: string
): Promise<{ steps: DeductPreviewStep[]; remaining: number }> {
  const filter: Record<string, any> = {
    farm_id: farmId,
    stock_day_id: stockDayId,
    is_depleted: false,
  };
  if (product) filter.product = product;
  const loads = await supa.select<Load>('loads', {
    filter,
    order: { column: 'date_received', ascending: true },
  });
  const steps: DeductPreviewStep[] = [];
  let remaining = qty;
  for (const load of loads) {
    if (remaining <= 0) break;
    const take = Math.min(load.current_qty, remaining);
    if (take <= 0) continue;
    steps.push({ load, takeQty: take, willDeplete: load.current_qty - take <= 0 });
    remaining -= take;
  }
  return { steps, remaining };
}

export async function executeDeduct(
  steps: DeductPreviewStep[],
  stockDayId: string,
  note: string | null,
  createdBy: string | null
): Promise<void> {
  for (const step of steps) {
    const newQty = step.load.current_qty - step.takeQty;
    await updateLoadQty(
      step.load.id,
      newQty,
      stockDayId,
      'DEDUCT',
      step.takeQty,
      step.load.farm_id,
      note || 'FIFO',
      createdBy
    );
  }
}

// ---------- Soft bins / rebins ----------

export async function bookSoftBin(
  loadId: string,
  farmId: string,
  stockDayId: string,
  qty: number,
  note: string | null,
  createdBy: string | null
): Promise<SoftBin> {
  const rows = await supa.insert<SoftBin>('soft_bins', {
    load_id: loadId,
    farm_id: farmId,
    stock_day_id: stockDayId,
    qty,
    note,
  });
  await logTransaction({
    load_id: loadId,
    farm_id: farmId,
    stock_day_id: stockDayId,
    action: 'SOFT_BIN',
    qty_change: qty,
    note,
    performed_by: createdBy,
  });
  return rows[0];
}

export async function bookRebin(
  loadId: string,
  farmId: string,
  stockDayId: string,
  qty: number,
  note: string | null,
  createdBy: string | null
): Promise<Rebin> {
  const rows = await supa.insert<Rebin>('rebins', {
    load_id: loadId,
    farm_id: farmId,
    stock_day_id: stockDayId,
    qty,
    note,
  });
  await logTransaction({
    load_id: loadId,
    farm_id: farmId,
    stock_day_id: stockDayId,
    action: 'REBIN',
    qty_change: qty,
    note,
    performed_by: createdBy,
  });
  return rows[0];
}

export async function listSoftBinsForDay(stockDayId: string): Promise<SoftBin[]> {
  return supa.select<SoftBin>('soft_bins', { filter: { stock_day_id: stockDayId } });
}

export async function listRebinsForDay(stockDayId: string): Promise<Rebin[]> {
  return supa.select<Rebin>('rebins', { filter: { stock_day_id: stockDayId } });
}

// ---------- Transactions ----------

interface TxnInput {
  load_id: string;
  stock_day_id: string;
  farm_id?: string | null;
  action: TransactionAction;
  qty_change: number;
  note: string | null;
  performed_by: string | null;
}

export async function logTransaction(t: TxnInput): Promise<void> {
  try {
    await supa.insert('transactions', t);
  } catch (e) {
    console.warn('[txn] failed to log', e);
  }
}

export async function listRecentTransactions(stockDayId: string, limit = 10): Promise<any[]> {
  return supa.select<any>('transactions', {
    filter: { stock_day_id: stockDayId },
    order: { column: 'created_at', ascending: false },
    limit,
  });
}

// ---------- Balance assembly ----------

export async function buildBalance(stockDayId: string, includeDepleted = false): Promise<BalanceSnapshot> {
  const [stockDay, farms, loads, softBins, rebins] = await Promise.all([
    supa.select<StockDay>('stock_days', { filter: { id: stockDayId } }).then((r) => r[0]),
    listFarms(false),
    listLoadsForDay(stockDayId, includeDepleted),
    listSoftBinsForDay(stockDayId),
    listRebinsForDay(stockDayId),
  ]);

  const farmsById = new Map(farms.map((f) => [f.id, f]));
  const softByLoad = new Map<string, SoftBin[]>();
  for (const s of softBins) {
    const arr = softByLoad.get(s.load_id) || [];
    arr.push(s);
    softByLoad.set(s.load_id, arr);
  }
  const rebinByLoad = new Map<string, Rebin[]>();
  for (const r of rebins) {
    const arr = rebinByLoad.get(r.load_id) || [];
    arr.push(r);
    rebinByLoad.set(r.load_id, arr);
  }

  // Sort loads: OS first, then by label numeric
  const sortedLoads = [...loads].sort((a, b) => {
    if (a.is_os && !b.is_os) return -1;
    if (!a.is_os && b.is_os) return 1;
    const an = parseInt(a.label.replace(/\D/g, ''), 10) || 0;
    const bn = parseInt(b.label.replace(/\D/g, ''), 10) || 0;
    if (an !== bn) return an - bn;
    return a.date_received.localeCompare(b.date_received);
  });

  // Group by farm
  const byFarm = new Map<string, BalanceLoadRow[]>();
  for (const load of sortedLoads) {
    const rows = byFarm.get(load.farm_id) || [];
    rows.push({
      load,
      softBins: softByLoad.get(load.id) || [],
      rebins: rebinByLoad.get(load.id) || [],
    });
    byFarm.set(load.farm_id, rows);
  }

  const groups: BalanceFarmGroup[] = [];
  let grandOpening = 0;
  let grandClosing = 0;
  for (const [farmId, rows] of byFarm) {
    const farm = farmsById.get(farmId);
    if (!farm || rows.length === 0) continue;
    const totalOpening = rows.reduce((acc, r) => acc + r.load.opening_qty, 0);
    const totalClosing = rows.reduce((acc, r) => acc + r.load.current_qty, 0);
    groups.push({ farm, rows, totalOpening, totalClosing });
    grandOpening += totalOpening;
    grandClosing += totalClosing;
  }
  // Sort groups alphabetically by farm name
  groups.sort((a, b) => a.farm.name.localeCompare(b.farm.name));

  return {
    stockDay,
    groups,
    grandTotalOpening: grandOpening,
    grandTotalClosing: grandClosing,
  };
}

// ---------- End of day ----------

export async function endOfDay(stockDayId: string, stockDayDate: string, userId: string | null): Promise<StockDay> {
  // 1. Close today
  await supa.update<StockDay>(
    'stock_days',
    {
      is_closed: true,
      closed_at: new Date().toISOString(),
      closed_by: userId ?? null,
    },
    { id: stockDayId }
  );

  // 2. Create tomorrow
  const tomorrow = addDaysISO(stockDayDate, 1);
  const tomorrowDay = await getOrCreateStockDay(tomorrow);

  // 3. Carry over all non-depleted loads
  const todayLoads = await listLoadsForDay(stockDayId, false);
  for (const load of todayLoads) {
    if (load.current_qty <= 0 || load.is_depleted) continue;
    const carried = await supa.insert<Load>('loads', {
      stock_day_id: tomorrowDay.id,
      farm_id: load.farm_id,
      label: 'OS',
      product: load.product,
      date_received: load.date_received,
      opening_qty: load.current_qty,
      current_qty: load.current_qty,
      fruit_sizes: load.fruit_sizes,
      is_os: true,
      is_depleted: false,
    });
    await logTransaction({
      load_id: carried[0].id,
      stock_day_id: tomorrowDay.id,
      farm_id: load.farm_id,
      action: 'CARRYOVER',
      qty_change: load.current_qty,
      note: `from ${stockDayDate}`,
      performed_by: userId,
    });
  }
  return tomorrowDay;
}

// ---------- Carry forward / reset ----------

/**
 * Pulls all non-depleted loads from the most recent prior stock day and
 * inserts them as OS loads on the target stock day. Skips if the target
 * already has OS loads for the same farm+product+date_received (so this
 * is safe to run repeatedly).
 *
 * Returns the number of loads carried over.
 */
export async function carryForwardFromLatestDay(
  targetStockDayId: string,
  targetDate: string
): Promise<{ count: number; sourceDayDate: string | null }> {
  // Find the most recent stock_day strictly before targetDate.
  const allDays = await supa.select<StockDay>('stock_days', {
    order: { column: 'day_date', ascending: false },
    limit: 50,
  });
  const prior = allDays.find((d) => d.day_date < targetDate);
  if (!prior) return { count: 0, sourceDayDate: null };

  const sourceLoads = await listLoadsForDay(prior.id, false);
  if (sourceLoads.length === 0) return { count: 0, sourceDayDate: prior.day_date };

  // Existing OS loads on target to avoid duplicates
  const existing = await listLoadsForDay(targetStockDayId, true);
  const existingKey = new Set(
    existing
      .filter((l) => l.is_os)
      .map((l) => `${l.farm_id}|${l.product}|${l.date_received}`)
  );

  let count = 0;
  for (const load of sourceLoads) {
    if (load.current_qty <= 0) continue;
    const key = `${load.farm_id}|${load.product}|${load.date_received}`;
    if (existingKey.has(key)) continue;
    const inserted = await supa.insert<Load>('loads', {
      stock_day_id: targetStockDayId,
      farm_id: load.farm_id,
      label: 'OS',
      product: load.product,
      date_received: load.date_received,
      opening_qty: load.current_qty,
      current_qty: load.current_qty,
      fruit_sizes: load.fruit_sizes,
      is_os: true,
      is_depleted: false,
    });
    await logTransaction({
      load_id: inserted[0].id,
      stock_day_id: targetStockDayId,
      farm_id: load.farm_id,
      action: 'CARRYOVER',
      qty_change: load.current_qty,
      note: `pulled from ${prior.day_date}`,
      performed_by: null,
    });
    count += 1;
  }
  return { count, sourceDayDate: prior.day_date };
}

/** Hard-delete all loads (and their soft_bins/rebins) for a stock day. */
export async function clearLoadsForDay(stockDayId: string): Promise<void> {
  await supa.remove('soft_bins', { stock_day_id: stockDayId });
  await supa.remove('rebins', { stock_day_id: stockDayId });
  await supa.remove('transactions', { stock_day_id: stockDayId });
  await supa.remove('loads', { stock_day_id: stockDayId });
}

// ---------- Farm matching helper for AI commands ----------

export function matchFarmName(input: string | null, farms: Farm[]): Farm | null {
  if (!input) return null;
  const norm = input.trim().toLowerCase();
  // exact
  let f = farms.find((x) => x.name.toLowerCase() === norm);
  if (f) return f;
  // contains
  f = farms.find((x) => x.name.toLowerCase().includes(norm) || norm.includes(x.name.toLowerCase()));
  return f ?? null;
}
