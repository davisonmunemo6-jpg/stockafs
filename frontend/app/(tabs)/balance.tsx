/**
 * Stock Balance page — live balance table with view toggle, eye toggle, PDF export.
 */
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { COLORS } from '@/src/lib/colors';
import { weekdayTitle } from '@/src/lib/dateUtils';
import { buildBalance, getOrCreateStockDay, todayISO } from '@/src/lib/db';
import { exportBalancePdf } from '@/src/lib/pdf';
import { BalanceTable } from '@/src/components/BalanceTable';
import { subscribeToStockDay } from '@/src/lib/realtime';
import { toast } from '@/src/components/Toast';
import type { BalanceSnapshot, ViewMode } from '@/src/lib/types';

export default function BalanceScreen() {
  const params = useLocalSearchParams<{ view?: string; export?: string }>();
  const [viewMode, setViewMode] = useState<ViewMode>(
    (params.view as ViewMode) || 'FULL'
  );
  const [showSubRows, setShowSubRows] = useState(true);
  const [snapshot, setSnapshot] = useState<BalanceSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const day = await getOrCreateStockDay(todayISO());
      const snap = await buildBalance(day.id);
      setSnapshot(snap);
    } catch (e: any) {
      toast(e?.message || 'Failed to load balance', 'error');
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

  // Realtime: auto-refresh when anything for this stock day changes
  useEffect(() => {
    if (!snapshot?.stockDay?.id) return;
    const unsub = subscribeToStockDay({
      stockDayId: snapshot.stockDay.id,
      onChange: () => load(),
    });
    return unsub;
  }, [snapshot?.stockDay?.id, load]);

  // Handle AI "export pdf" deep param
  useEffect(() => {
    if (params.export && snapshot) {
      handleExport();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.export, snapshot]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const handleExport = async () => {
    if (!snapshot) return;
    try {
      await exportBalancePdf(snapshot, { viewMode, showSubRows });
    } catch (e: any) {
      toast(e?.message || 'PDF export failed', 'error');
    }
  };

  return (
    <SafeAreaView style={styles.wrap} edges={['top']} testID="balance-screen">
      <View style={styles.header}>
        <Text style={styles.title}>STOCK BALANCE</Text>
        <Text style={styles.subtitle}>
          {snapshot ? weekdayTitle(snapshot.stockDay.day_date) : ''}
        </Text>
      </View>

      <View style={styles.controlsRow}>
        <View style={styles.segment}>
          {(['CLOSING', 'FULL', 'DETAIL'] as ViewMode[]).map((m) => (
            <TouchableOpacity
              key={m}
              onPress={() => setViewMode(m)}
              style={[styles.segBtn, viewMode === m && styles.segBtnActive]}
              testID={`view-mode-${m}`}
            >
              <Text style={[styles.segText, viewMode === m && styles.segTextActive]}>{m}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity
          onPress={() => setShowSubRows((v) => !v)}
          style={styles.iconBtn}
          testID="toggle-subrows"
        >
          <Ionicons
            name={showSubRows ? 'eye' : 'eye-off'}
            size={20}
            color={showSubRows ? COLORS.primary : COLORS.textMuted}
          />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={handleExport}
          style={styles.iconBtn}
          testID="export-pdf-button"
          disabled={!snapshot}
        >
          <Ionicons name="document-text-outline" size={20} color={COLORS.text} />
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          {snapshot ? (
            <BalanceTable snapshot={snapshot} viewMode={viewMode} showSubRows={showSubRows} testID="balance-table" />
          ) : null}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: COLORS.surface },
  header: { padding: 16, paddingBottom: 6 },
  title: {
    fontSize: 12,
    fontWeight: '900',
    color: COLORS.primary,
    letterSpacing: 1.4,
  },
  subtitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text,
    marginTop: 4,
    letterSpacing: 0.4,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginTop: 6,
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
  scrollContent: { padding: 12, paddingBottom: 40 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
