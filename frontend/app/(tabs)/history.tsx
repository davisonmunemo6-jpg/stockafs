/**
 * History list — past stock days grouped by month.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { COLORS } from '@/src/lib/colors';
import { dayLabel, monthLabel } from '@/src/lib/dateUtils';
import { buildBalance, listStockDays } from '@/src/lib/db';
import type { StockDay } from '@/src/lib/types';
import { toast } from '@/src/components/Toast';

interface DayWithTotals {
  day: StockDay;
  opening: number;
  closing: number;
}

interface Section {
  type: 'header' | 'day';
  key: string;
  monthLabel?: string;
  day?: DayWithTotals;
}

export default function HistoryScreen() {
  const router = useRouter();
  const [data, setData] = useState<DayWithTotals[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const days = await listStockDays(60);
      const withTotals = await Promise.all(
        days.map(async (d) => {
          try {
            const snap = await buildBalance(d.id);
            return { day: d, opening: snap.grandTotalOpening, closing: snap.grandTotalClosing };
          } catch {
            return { day: d, opening: 0, closing: 0 };
          }
        })
      );
      setData(withTotals);
    } catch (e: any) {
      toast(e?.message || 'Failed to load history', 'error');
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    load().finally(() => setLoading(false));
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const sections: Section[] = useMemo(() => {
    const out: Section[] = [];
    let currentMonth = '';
    for (const item of data) {
      const m = monthLabel(item.day.day_date);
      if (m !== currentMonth) {
        currentMonth = m;
        out.push({ type: 'header', key: `h-${m}`, monthLabel: m });
      }
      out.push({ type: 'day', key: `d-${item.day.id}`, day: item });
    }
    return out;
  }, [data]);

  const renderItem = ({ item }: { item: Section }) => {
    if (item.type === 'header') {
      return (
        <View style={styles.monthHeader}>
          <Text style={styles.monthText}>{item.monthLabel}</Text>
        </View>
      );
    }
    const d = item.day!;
    const diff = d.closing - d.opening;
    return (
      <TouchableOpacity
        style={styles.row}
        onPress={() => router.push(`/history/${d.day.day_date}`)}
        testID={`history-day-${d.day.day_date}`}
      >
        <View style={{ flex: 1 }}>
          <Text style={styles.dayLabel}>{dayLabel(d.day.day_date)}</Text>
          <View style={styles.metaRow}>
            <View style={[styles.badge, d.day.is_closed ? styles.badgeClosed : styles.badgeOpen]}>
              <Text style={styles.badgeText}>{d.day.is_closed ? 'CLOSED' : 'OPEN'}</Text>
            </View>
            <Text style={styles.meta}>
              Op {d.opening} → Cl {d.closing}
            </Text>
            <Text style={[styles.diff, diff < 0 ? { color: COLORS.danger } : { color: COLORS.textMuted }]}>
              {diff > 0 ? '+' : ''}
              {diff}
            </Text>
          </View>
        </View>
        <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.wrap} edges={['top']} testID="history-screen">
      <View style={styles.header}>
        <Text style={styles.title}>HISTORY</Text>
        <Text style={styles.subtitle}>Browse and export past stock days.</Text>
      </View>
      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={COLORS.primary} />
        </View>
      ) : (
        <FlatList
          data={sections}
          keyExtractor={(s) => s.key}
          renderItem={renderItem}
          contentContainerStyle={{ paddingBottom: 60 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={async () => {
                setRefreshing(true);
                await load();
                setRefreshing(false);
              }}
            />
          }
          ListEmptyComponent={
            <Text style={styles.empty}>No history yet. Start by adding a load.</Text>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: COLORS.surface },
  header: { padding: 16, paddingBottom: 6 },
  title: { fontSize: 18, fontWeight: '900', color: COLORS.text, letterSpacing: 0.6 },
  subtitle: { fontSize: 12, color: COLORS.textMuted, marginTop: 4 },
  monthHeader: {
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 6,
  },
  monthText: {
    fontSize: 10,
    fontWeight: '900',
    color: COLORS.textMuted,
    letterSpacing: 1.3,
  },
  row: {
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    marginHorizontal: 16,
    marginVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  dayLabel: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  metaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6, gap: 10 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  badgeOpen: { backgroundColor: '#FEF3C7' },
  badgeClosed: { backgroundColor: '#DCFCE7' },
  badgeText: { fontSize: 10, fontWeight: '900', letterSpacing: 0.5, color: COLORS.text },
  meta: { fontSize: 11, color: COLORS.textMuted },
  diff: { fontSize: 12, fontWeight: '800' },
  empty: { padding: 24, textAlign: 'center', color: COLORS.textMuted },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
