/**
 * Executes a parsed AI command against Supabase.
 * Centralizes the FE-side logic for ADD_LOAD / DEDUCT / SOFT_BIN / REBIN / etc.
 */
import { toast } from '@/src/components/Toast';
import {
  addLoad,
  bookRebin,
  bookSoftBin,
  executeDeduct,
  getOrCreateStockDay,
  listFarms,
  listLoadsForDay,
  matchFarmName,
  planDeduct,
  todayISO,
} from './db';
import type { AiCommandResult, Load } from './types';

export interface ExecuteContext {
  userId: string | null;
  onRefresh?: () => void;
  navigate?: (path: string, params?: Record<string, any>) => void;
}

export async function executeAiAction(result: AiCommandResult, ctx: ExecuteContext): Promise<void> {
  if (result.action === 'UNKNOWN') {
    toast(result.message || "Sorry, I didn't catch that.", 'error');
    return;
  }
  if (result.action === 'QUERY' || result.action === 'GET_BALANCE') {
    toast(result.message || 'OK', 'info');
    if (ctx.navigate) ctx.navigate('/balance', { view: result.view_mode ?? undefined });
    return;
  }
  if (result.action === 'EXPORT_PDF') {
    toast(result.message || 'Generating PDF…', 'info');
    if (ctx.navigate) ctx.navigate('/balance', { export: '1' });
    return;
  }
  if (result.action === 'END_DAY') {
    toast(result.message || 'End of day', 'info');
    if (ctx.navigate) ctx.navigate('/end-of-day');
    return;
  }

  const today = todayISO();
  const stockDay = await getOrCreateStockDay(today);
  const farms = await listFarms(false);

  // Resolve farm
  const farm = matchFarmName(result.farm, farms);
  if (['ADD_LOAD', 'DEDUCT', 'SOFT_BIN', 'REBIN'].includes(result.action) && !farm) {
    toast(`Farm "${result.farm}" not recognized. Please add it first.`, 'error');
    return;
  }

  if (result.action === 'ADD_LOAD') {
    if (!farm || !result.qty) {
      toast('Need farm + quantity to add a load.', 'error');
      return;
    }
    await addLoad({
      farmId: farm.id,
      product: result.product || 'Other',
      qty: result.qty,
      dateReceived: result.date_received,
      fruitSizes: result.fruit_sizes,
      stockDayId: stockDay.id,
      stockDayDate: stockDay.day_date,
      isOs: false,
      createdBy: ctx.userId,
    });
    toast(result.message || `Added ${result.qty} bins to ${farm.name}`, 'success');
    ctx.onRefresh?.();
    return;
  }

  if (result.action === 'DEDUCT') {
    if (!farm) {
      toast('Need a farm to deduct from.', 'error');
      return;
    }
    // Handle "left with X" — set current_qty directly
    if (!result.qty && result.note && /set current_qty/i.test(result.note)) {
      const targetMatch = result.note.match(/(\d+)/);
      if (!targetMatch) {
        toast('Could not parse target qty.', 'error');
        return;
      }
      const target = parseInt(targetMatch[1], 10);
      const loads = await listLoadsForDay(stockDay.id, false);
      const matching = loads.filter(
        (l) => l.farm_id === farm.id && (!result.product || l.product === result.product)
      );
      const currentTotal = matching.reduce((acc, l) => acc + l.current_qty, 0);
      const delta = currentTotal - target;
      if (delta <= 0) {
        toast('Current total is already at or below target.', 'info');
        return;
      }
      const plan = await planDeduct(farm.id, result.product, delta, stockDay.id);
      await executeDeduct(plan.steps, stockDay.id, `set to ${target}`, ctx.userId);
      toast(result.message || `Updated ${farm.name} to ${target} bins`, 'success');
      ctx.onRefresh?.();
      return;
    }
    if (!result.qty) {
      toast('Need a quantity to deduct.', 'error');
      return;
    }
    const plan = await planDeduct(farm.id, result.product, result.qty, stockDay.id);
    if (plan.steps.length === 0) {
      toast('No matching loads to deduct from.', 'error');
      return;
    }
    await executeDeduct(plan.steps, stockDay.id, result.note || 'FIFO', ctx.userId);
    const remaining = plan.remaining;
    if (remaining > 0) {
      toast(`Deducted ${result.qty - remaining}, ${remaining} short (insufficient stock).`, 'info');
    } else {
      toast(result.message || `Deducted ${result.qty} bins from ${farm.name}`, 'success');
    }
    ctx.onRefresh?.();
    return;
  }

  if (result.action === 'SOFT_BIN' || result.action === 'REBIN') {
    if (!farm || !result.qty) {
      toast('Need farm + qty + load label.', 'error');
      return;
    }
    const loads = await listLoadsForDay(stockDay.id, false);
    let target: Load | undefined;
    if (result.parent_load_label) {
      target = loads.find(
        (l) =>
          l.farm_id === farm.id &&
          l.label.toUpperCase() === result.parent_load_label!.toUpperCase()
      );
    }
    if (!target) {
      // Fallback: first load for that farm (and product if specified)
      target = loads.find(
        (l) => l.farm_id === farm.id && (!result.product || l.product === result.product)
      );
    }
    if (!target) {
      toast(`No load found for ${farm.name} ${result.parent_load_label || ''}`, 'error');
      return;
    }
    if (result.action === 'SOFT_BIN') {
      await bookSoftBin(target.id, target.farm_id, stockDay.id, result.qty, result.note, ctx.userId);
      toast(result.message || `Booked ${result.qty} soft bins on ${farm.name} ${target.label}`, 'success');
    } else {
      await bookRebin(target.id, target.farm_id, stockDay.id, result.qty, result.note, ctx.userId);
      toast(result.message || `Booked ${result.qty} rebins on ${farm.name} ${target.label}`, 'success');
    }
    ctx.onRefresh?.();
  }
}
