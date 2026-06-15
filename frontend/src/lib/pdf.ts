/**
 * Generates and shares a PDF of a balance snapshot, matching the table layout.
 */
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { COLORS } from './colors';
import { shortDate, weekdayTitle } from './dateUtils';
import type { BalanceSnapshot, ViewMode } from './types';

function esc(s: string | null | undefined): string {
  if (s === null || s === undefined) return '';
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function balanceToHtml(
  snapshot: BalanceSnapshot,
  opts: { viewMode: ViewMode; showSubRows: boolean }
): string {
  const showOpening = opts.viewMode !== 'CLOSING';
  const showDetail = opts.viewMode === 'DETAIL';
  const extraCols = (showOpening ? 1 : 0) + 1 + (showDetail ? 1 : 0);
  const totalCols = 3 + extraCols;

  const headerCells: string[] = [
    `<th style="background:${COLORS.headerLpdBg};color:${COLORS.headerLpdText}">LOAD</th>`,
    `<th style="background:${COLORS.headerLpdBg};color:${COLORS.headerLpdText}">PRODUCT</th>`,
    `<th style="background:${COLORS.headerLpdBg};color:${COLORS.headerLpdText}">DATE</th>`,
  ];
  if (showOpening) {
    headerCells.push(
      `<th style="background:${COLORS.headerOpeningBg};color:${COLORS.headerOpeningText}">OPENING</th>`
    );
  }
  headerCells.push(
    `<th style="background:${COLORS.headerClosingBg};color:${COLORS.headerClosingText}">CLOSING</th>`
  );
  if (showDetail) {
    headerCells.push(
      `<th style="background:${COLORS.headerLpdBg};color:${COLORS.headerLpdText}">SIZES</th>`
    );
  }

  let body = '';
  for (const g of snapshot.groups) {
    body += `<tr><td colspan="${totalCols}" style="background:${COLORS.farmHeaderBg};color:${COLORS.farmHeaderText};font-weight:800;text-align:center;letter-spacing:0.4px">${esc(
      g.farm.name
    )}</td></tr>`;
    g.rows.forEach((r, idx) => {
      const altBg = idx % 2 === 0 ? COLORS.rowAlt1 : COLORS.rowAlt2;
      const changed = r.load.current_qty !== r.load.opening_qty;
      const closingBg = changed ? COLORS.cellClosingChangedBg : COLORS.cellClosingBg;
      const closingText = changed ? COLORS.cellClosingChangedText : COLORS.cellClosingText;
      let tr = `<tr style="background:${altBg}">`;
      tr += `<td>${esc(r.load.label)}</td>`;
      tr += `<td>${esc(r.load.product)}</td>`;
      tr += `<td>${esc(shortDate(r.load.date_received))}</td>`;
      if (showOpening) {
        tr += `<td style="background:${COLORS.cellOpeningBg};color:${COLORS.cellOpeningText};text-align:center;font-weight:700">${r.load.opening_qty}</td>`;
      }
      tr += `<td style="background:${closingBg};color:${closingText};text-align:center;font-weight:${
        changed ? 800 : 700
      }">${r.load.current_qty}</td>`;
      if (showDetail) {
        tr += `<td>${esc(r.load.fruit_sizes || '')}</td>`;
      }
      tr += '</tr>';
      body += tr;
      if (opts.showSubRows) {
        for (const rb of r.rebins) {
          body += `<tr style="background:${COLORS.subRbnBg};color:${COLORS.subRbnText};font-style:italic;font-size:11px">`;
          body += `<td>↳ RBN</td><td>Rebin</td><td>${esc(shortDate(rb.created_at?.slice(0, 10)))}</td>`;
          if (showOpening) body += `<td style="text-align:center">—</td>`;
          body += `<td style="text-align:center;padding-left:14px;font-weight:700">${rb.qty}</td>`;
          if (showDetail) body += `<td>${esc(rb.note || '')}</td>`;
          body += '</tr>';
        }
        for (const sb of r.softBins) {
          body += `<tr style="background:${COLORS.subSoftBg};color:${COLORS.subSoftText};font-style:italic;font-size:11px">`;
          body += `<td>↳ SOFT</td><td>Soft Bins</td><td>${esc(shortDate(sb.created_at?.slice(0, 10)))}</td>`;
          if (showOpening) body += `<td style="text-align:center">—</td>`;
          body += `<td style="text-align:center;padding-left:14px;font-weight:700">${sb.qty}</td>`;
          if (showDetail) body += `<td>${esc(sb.note || '')}</td>`;
          body += '</tr>';
        }
      }
    });
    body += `<tr style="background:${COLORS.farmTotalBg};color:${COLORS.farmTotalText};font-weight:800">`;
    body += `<td colspan="3" style="text-align:right;padding-right:10px">${esc(g.farm.name.toUpperCase())} TOTAL</td>`;
    if (showOpening) {
      body += `<td style="background:${COLORS.farmTotalOpeningBg};text-align:center">${g.totalOpening}</td>`;
    }
    body += `<td style="background:${COLORS.farmTotalClosingBg};text-align:center">${g.totalClosing}</td>`;
    if (showDetail) body += `<td></td>`;
    body += '</tr>';
  }

  body += `<tr style="background:${COLORS.grandTotalBg};color:${COLORS.grandTotalText};font-weight:900">`;
  body += `<td colspan="3" style="text-align:right;padding-right:10px">GRAND TOTAL</td>`;
  if (showOpening) {
    body += `<td style="background:${COLORS.grandTotalOpeningBg};text-align:center">${snapshot.grandTotalOpening}</td>`;
  }
  body += `<td style="background:${COLORS.grandTotalClosingBg};text-align:center">${snapshot.grandTotalClosing}</td>`;
  if (showDetail) body += `<td></td>`;
  body += '</tr>';

  return `<!DOCTYPE html><html><head><meta charset="utf-8"/>
  <style>
    @page { size: A4 portrait; margin: 15mm; }
    body { font-family: Arial, sans-serif; color: #212121; }
    h1 { margin: 0; font-size: 18px; letter-spacing: 1px; }
    h2 { margin: 4px 0 0 0; font-size: 14px; color: #475569; font-weight: 600; }
    h3 { margin: 12px 0 6px 0; font-size: 14px; }
    .header { border-bottom: 2px solid #1F3864; padding-bottom: 6px; margin-bottom: 10px; }
    .footer { margin-top: 10px; border-top: 1px solid #E2E8F0; padding-top: 6px; color: #64748B; font-size: 11px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { padding: 6px 8px; border: 1px solid rgba(0,0,0,0.08); }
    th { font-size: 11px; letter-spacing: 0.5px; }
  </style></head><body>
  <div class="header">
    <h1>ALLIES FRUIT SUPPLY (AFS)</h1>
    <h2>DAILY STOCK BALANCE REPORT</h2>
  </div>
  <h3 style="text-align:center">${esc(weekdayTitle(snapshot.stockDay.day_date))}</h3>
  <table>
    <thead><tr>${headerCells.join('')}</tr></thead>
    <tbody>${body}</tbody>
  </table>
  <div class="footer">Allies Fruit Supply (AFS) — Internal Stock Record</div>
  </body></html>`;
}

export async function exportBalancePdf(
  snapshot: BalanceSnapshot,
  opts: { viewMode: ViewMode; showSubRows: boolean }
): Promise<void> {
  const html = balanceToHtml(snapshot, opts);
  const { uri } = await Print.printToFileAsync({ html });
  if (Platform.OS === 'web') {
    // On web printToFileAsync isn't supported, but expo-print exposes printAsync instead
    await Print.printAsync({ html });
    return;
  }
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'AFS Daily Balance' });
  }
}
