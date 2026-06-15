/**
 * History detail — read-only balance table for a specific past day.
 */
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { COLORS } from '@/src/lib/colors';
import { weekdayTitle } from '@/src/lib/dateUtils';
import { buildBalance, getStockDay } from '@/src/lib/db';
import { exportBalancePdf } from '@/src/lib/pdf';
import { BalanceTable } from '@/src/components/BalanceTable';
import { toast } from '@/src/components/Toast';
import type { BalanceSnapshot, ViewMode } from '@/src/lib/types';

export default function HistoryDetailScreen() {
  const router = useRouter();
  const { date } = useLocalSearchParams<{ date: string }>();
  const [snapshot, setSnapshot] = useState<BalanceSnapshot | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('FULL');
  const [showSubRows, setShowSubRows] = useState(true);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!date) return;
    try {
      const day = await getStockDay(date as string);
      if (!day) {
        toast('Day not found', 'error');
        return;
      }
      const snap = await buildBalance(day.id, true);
      setSnapshot(snap);
    } catch (e: any) {
      toast(e?.message || 'Failed to load history', 'error');
    }
  }, [date]);

  useEffect(() => {
    setLoading(true);
    load().finally(() => setLoading(false));
  }, [load]);

  const handleExport = async () => {
    if (!snapshot) return;
    try {
      await exportBalancePdf(snapshot, { viewMode, showSubRows });
    } catch (e: any) {
      toast(e?.message || 'Export failed', 'error');
    }
  };

  return (
    <SafeAreaView style={styles.wrap} edges={['top']} testID="history-detail-screen">
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} testID="history-detail-back">
          <Ionicons name="chevron-back" size={22} color={COLORS.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>READ-ONLY VIEW</Text>
          <Text style={styles.subtitle}>{snapshot ? weekdayTitle(snapshot.stockDay.day_date) : date}</Text>
        </View>
        <TouchableOpacity onPress={handleExport} style={styles.iconBtn} disabled={!snapshot} testID="history-export-pdf">
          <Ionicons name="document-text-outline" size={20} color={COLORS.text} />
        </TouchableOpacity>
      </View>

      <View style={styles.controlsRow}>
        <View style={styles.segment}>
          {(['CLOSING', 'FULL', 'DETAIL'] as ViewMode[]).map((m) => (
            <TouchableOpacity
              key={m}
              onPress={() => setViewMode(m)}
              style={[styles.segBtn, viewMode === m && styles.segBtnActive]}
              testID={`history-view-mode-${m}`}
            >
              <Text style={[styles.segText, viewMode === m && styles.segTextActive]}>{m}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <TouchableOpacity onPress={() => setShowSubRows((v) => !v)} style={styles.iconBtn} testID="history-toggle-sub">
          <Ionicons name={showSubRows ? 'eye' : 'eye-off'} size={20} color={showSubRows ? COLORS.primary : COLORS.textMuted} />
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={COLORS.primary} size="large" />
        </View>
      ) : (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.scrollContent}>
          {snapshot ? (
            <BalanceTable snapshot={snapshot} viewMode={viewMode} showSubRows={showSubRows} testID="history-balance-table" />
          ) : null}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: COLORS.surface },
  header: { flexDirection: 'row', alignItems: 'center', padding: 16, paddingBottom: 6 },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 11, fontWeight: '800', color: COLORS.textMuted, letterSpacing: 1.2 },
  subtitle: { fontSize: 14, fontWeight: '800', color: COLORS.text, marginTop: 2, letterSpacing: 0.3 },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 8,
    gap: 8,
  },
  segment: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 2,
    flex: 1,
  },
  segBtn: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 999 },
  segBtnActive: { backgroundColor: COLORS.primary },
  segText: { fontSize: 11, fontWeight: '800', color: COLORS.textMuted, letterSpacing: 0.5 },
  segTextActive: { color: '#FFFFFF' },
  scrollContent: { padding: 12, paddingBottom: 40 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
