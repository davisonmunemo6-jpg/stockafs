/**
 * The AFS daily balance table.
 * Pixel-faithful to the user-specified colour matrix and column layout.
 * Used live on the Balance tab and read-only on history detail.
 */
import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { COLORS } from '@/src/lib/colors';
import { shortDate } from '@/src/lib/dateUtils';
import type { BalanceSnapshot, ViewMode } from '@/src/lib/types';

interface Props {
  snapshot: BalanceSnapshot;
  viewMode: ViewMode;
  showSubRows: boolean;
  testID?: string;
}

// Column flex weights — tuned to render legibly at phone widths
const COL = {
  load: 0.7,
  product: 1.6,
  date: 1.05,
  opening: 0.75,
  closing: 0.75,
  sizes: 1.4,
};

export function BalanceTable({ snapshot, viewMode, showSubRows, testID }: Props) {
  const showOpening = viewMode !== 'CLOSING';
  const showDetail = viewMode === 'DETAIL';

  const headerCols = useMemo(() => {
    const cols: { key: string; label: string; flex: number; bg: string; color: string }[] = [
      { key: 'load', label: 'LOAD', flex: COL.load, bg: COLORS.headerLpdBg, color: COLORS.headerLpdText },
      { key: 'product', label: 'PRODUCT', flex: COL.product, bg: COLORS.headerLpdBg, color: COLORS.headerLpdText },
      { key: 'date', label: 'DATE', flex: COL.date, bg: COLORS.headerLpdBg, color: COLORS.headerLpdText },
    ];
    if (showOpening) {
      cols.push({
        key: 'opening',
        label: 'OPENING',
        flex: COL.opening,
        bg: COLORS.headerOpeningBg,
        color: COLORS.headerOpeningText,
      });
    }
    cols.push({
      key: 'closing',
      label: 'CLOSING',
      flex: COL.closing,
      bg: COLORS.headerClosingBg,
      color: COLORS.headerClosingText,
    });
    if (showDetail) {
      cols.push({
        key: 'sizes',
        label: 'SIZES',
        flex: COL.sizes,
        bg: COLORS.headerLpdBg,
        color: COLORS.headerLpdText,
      });
    }
    return cols;
  }, [showOpening, showDetail]);

  const extraColsCount = (showOpening ? 1 : 0) + 1 + (showDetail ? 1 : 0);

  return (
    <ScrollView horizontal style={styles.scroller} contentContainerStyle={{ minWidth: '100%' }} testID={testID}>
      <View style={styles.tableWrap}>
        {/* Column header row */}
        <View style={styles.row}>
          {headerCols.map((c) => (
            <View
              key={c.key}
              style={[
                styles.cell,
                styles.headerCell,
                { flex: c.flex, backgroundColor: c.bg },
              ]}
            >
              <Text style={[styles.headerText, { color: c.color }]}>{c.label}</Text>
            </View>
          ))}
        </View>

        {snapshot.groups.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Text style={styles.emptyText}>No loads recorded for this day.</Text>
          </View>
        ) : null}

        {snapshot.groups.map((g) => (
          <React.Fragment key={g.farm.id}>
            {/* Farm header row */}
            <View style={[styles.row, { backgroundColor: COLORS.farmHeaderBg }]}>
              <View style={[styles.cell, styles.farmHeaderCell]}>
                <Text style={styles.farmHeaderText}>{g.farm.name}</Text>
              </View>
            </View>

            {g.rows.map((r, idx) => {
              const altBg = idx % 2 === 0 ? COLORS.rowAlt1 : COLORS.rowAlt2;
              const changed = r.load.current_qty !== r.load.opening_qty;
              return (
                <React.Fragment key={r.load.id}>
                  <View style={[styles.row, { backgroundColor: altBg }]} testID={`balance-load-row-${r.load.id}`}>
                    <View style={[styles.cell, { flex: COL.load }]}>
                      <Text style={styles.dataText}>{r.load.label}</Text>
                    </View>
                    <View style={[styles.cell, { flex: COL.product }]}>
                      <Text style={styles.dataText} numberOfLines={1}>
                        {r.load.product}
                      </Text>
                    </View>
                    <View style={[styles.cell, { flex: COL.date }]}>
                      <Text style={styles.dataText}>{shortDate(r.load.date_received)}</Text>
                    </View>
                    {showOpening ? (
                      <View
                        style={[
                          styles.cell,
                          { flex: COL.opening, backgroundColor: COLORS.cellOpeningBg },
                        ]}
                      >
                        <Text style={[styles.dataNum, { color: COLORS.cellOpeningText }]}>
                          {r.load.opening_qty}
                        </Text>
                      </View>
                    ) : null}
                    <View
                      style={[
                        styles.cell,
                        {
                          flex: COL.closing,
                          backgroundColor: changed ? COLORS.cellClosingChangedBg : COLORS.cellClosingBg,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.dataNum,
                          {
                            color: changed ? COLORS.cellClosingChangedText : COLORS.cellClosingText,
                            fontWeight: changed ? '800' : '600',
                          },
                        ]}
                      >
                        {r.load.current_qty}
                      </Text>
                    </View>
                    {showDetail ? (
                      <View style={[styles.cell, { flex: COL.sizes }]}>
                        <Text style={styles.dataText} numberOfLines={1}>
                          {r.load.fruit_sizes || '—'}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  {/* Soft / Rebin sub-rows */}
                  {showSubRows
                    ? r.rebins.map((rb) => (
                        <View
                          key={`rb-${rb.id}`}
                          style={[styles.row, { backgroundColor: COLORS.subRbnBg }]}
                          testID={`balance-rebin-${rb.id}`}
                        >
                          <View style={[styles.cell, { flex: COL.load }]}>
                            <Text style={[styles.subText, { color: COLORS.subRbnText }]}>↳ RBN</Text>
                          </View>
                          <View style={[styles.cell, { flex: COL.product }]}>
                            <Text style={[styles.subText, { color: COLORS.subRbnText }]}>Rebin</Text>
                          </View>
                          <View style={[styles.cell, { flex: COL.date }]}>
                            <Text style={[styles.subText, { color: COLORS.subRbnText }]}>
                              {shortDate(rb.created_at?.slice(0, 10))}
                            </Text>
                          </View>
                          {showOpening ? (
                            <View style={[styles.cell, { flex: COL.opening }]}>
                              <Text style={[styles.subText, { color: COLORS.subRbnText }]}>—</Text>
                            </View>
                          ) : null}
                          <View style={[styles.cell, { flex: COL.closing }]}>
                            <Text style={[styles.subText, styles.subNum, { color: COLORS.subRbnText }]}>
                              {rb.qty}
                            </Text>
                          </View>
                          {showDetail ? (
                            <View style={[styles.cell, { flex: COL.sizes }]}>
                              <Text style={[styles.subText, { color: COLORS.subRbnText }]} numberOfLines={1}>
                                {rb.note || ''}
                              </Text>
                            </View>
                          ) : null}
                        </View>
                      ))
                    : null}
                  {showSubRows
                    ? r.softBins.map((sb) => (
                        <View
                          key={`sb-${sb.id}`}
                          style={[styles.row, { backgroundColor: COLORS.subSoftBg }]}
                          testID={`balance-softbin-${sb.id}`}
                        >
                          <View style={[styles.cell, { flex: COL.load }]}>
                            <Text style={[styles.subText, { color: COLORS.subSoftText }]}>↳ SOFT</Text>
                          </View>
                          <View style={[styles.cell, { flex: COL.product }]}>
                            <Text style={[styles.subText, { color: COLORS.subSoftText }]}>Soft Bins</Text>
                          </View>
                          <View style={[styles.cell, { flex: COL.date }]}>
                            <Text style={[styles.subText, { color: COLORS.subSoftText }]}>
                              {shortDate(sb.created_at?.slice(0, 10))}
                            </Text>
                          </View>
                          {showOpening ? (
                            <View style={[styles.cell, { flex: COL.opening }]}>
                              <Text style={[styles.subText, { color: COLORS.subSoftText }]}>—</Text>
                            </View>
                          ) : null}
                          <View style={[styles.cell, { flex: COL.closing }]}>
                            <Text style={[styles.subText, styles.subNum, { color: COLORS.subSoftText }]}>
                              {sb.qty}
                            </Text>
                          </View>
                          {showDetail ? (
                            <View style={[styles.cell, { flex: COL.sizes }]}>
                              <Text style={[styles.subText, { color: COLORS.subSoftText }]} numberOfLines={1}>
                                {sb.note || ''}
                              </Text>
                            </View>
                          ) : null}
                        </View>
                      ))
                    : null}
                </React.Fragment>
              );
            })}

            {/* Farm total */}
            <View style={[styles.row, { backgroundColor: COLORS.farmTotalBg }]}>
              <View style={[styles.cell, { flex: COL.load + COL.product + COL.date }]}>
                <Text style={styles.farmTotalText}>{g.farm.name.toUpperCase()} TOTAL</Text>
              </View>
              {showOpening ? (
                <View style={[styles.cell, { flex: COL.opening, backgroundColor: COLORS.farmTotalOpeningBg }]}>
                  <Text style={styles.totalNum}>{g.totalOpening}</Text>
                </View>
              ) : null}
              <View style={[styles.cell, { flex: COL.closing, backgroundColor: COLORS.farmTotalClosingBg }]}>
                <Text style={styles.totalNum}>{g.totalClosing}</Text>
              </View>
              {showDetail ? <View style={[styles.cell, { flex: COL.sizes }]} /> : null}
            </View>
          </React.Fragment>
        ))}

        {/* Grand total */}
        {snapshot.groups.length > 0 ? (
          <View style={[styles.row, { backgroundColor: COLORS.grandTotalBg }]} testID="balance-grand-total">
            <View style={[styles.cell, { flex: COL.load + COL.product + COL.date }]}>
              <Text style={styles.grandTotalText}>GRAND TOTAL</Text>
            </View>
            {showOpening ? (
              <View style={[styles.cell, { flex: COL.opening, backgroundColor: COLORS.grandTotalOpeningBg }]}>
                <Text style={styles.totalNum}>{snapshot.grandTotalOpening}</Text>
              </View>
            ) : null}
            <View style={[styles.cell, { flex: COL.closing, backgroundColor: COLORS.grandTotalClosingBg }]}>
              <Text style={styles.totalNum}>{snapshot.grandTotalClosing}</Text>
            </View>
            {showDetail ? <View style={[styles.cell, { flex: COL.sizes }]} /> : null}
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroller: {
    width: '100%',
  },
  tableWrap: {
    flex: 1,
    minWidth: '100%',
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 8,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  cell: {
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderColor: 'rgba(0,0,0,0.06)',
    borderRightWidth: 1,
    borderBottomWidth: 1,
    justifyContent: 'center',
  },
  headerCell: {
    paddingVertical: 10,
  },
  headerText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
    textAlign: 'center',
  },
  farmHeaderCell: {
    flex: 1,
    paddingVertical: 8,
  },
  farmHeaderText: {
    color: COLORS.farmHeaderText,
    fontWeight: '800',
    fontSize: 13,
    letterSpacing: 0.4,
    textAlign: 'center',
  },
  dataText: {
    fontSize: 12,
    color: '#212121',
    fontWeight: '500',
  },
  dataNum: {
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  subText: {
    fontSize: 11,
    fontStyle: 'italic',
    paddingLeft: 4,
  },
  subNum: {
    paddingLeft: 8,
    fontWeight: '700',
  },
  farmTotalText: {
    color: COLORS.farmTotalText,
    fontWeight: '800',
    fontSize: 12,
    letterSpacing: 0.3,
    textAlign: 'right',
    paddingRight: 8,
  },
  grandTotalText: {
    color: COLORS.grandTotalText,
    fontWeight: '900',
    fontSize: 13,
    letterSpacing: 0.5,
    textAlign: 'right',
    paddingRight: 8,
  },
  totalNum: {
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: 13,
    textAlign: 'center',
  },
  emptyWrap: {
    padding: 24,
    alignItems: 'center',
    backgroundColor: COLORS.rowAlt1,
  },
  emptyText: {
    color: COLORS.textMuted,
    fontSize: 13,
  },
});
