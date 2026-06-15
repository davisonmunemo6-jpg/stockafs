/**
 * End of day screen — summary + confirm. Closes today, carries over to tomorrow.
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
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { COLORS } from '@/src/lib/colors';
import { useAuth } from '@/src/lib/auth';
import {
  buildBalance,
  endOfDay,
  getOrCreateStockDay,
  listRebinsForDay,
  listSoftBinsForDay,
  todayISO,
} from '@/src/lib/db';
import { exportBalancePdf } from '@/src/lib/pdf';
import { dayLabel } from '@/src/lib/dateUtils';
import { toast } from '@/src/components/Toast';
import type { BalanceSnapshot } from '@/src/lib/types';

export default function EndOfDayScreen() {
  const router = useRouter();
  const { session } = useAuth();
  const [snapshot, setSnapshot] = useState<BalanceSnapshot | null>(null);
  const [deductedTotal, setDeductedTotal] = useState(0);
  const [softTotal, setSoftTotal] = useState(0);
  const [rebinTotal, setRebinTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    try {
      const day = await getOrCreateStockDay(todayISO());
      const [snap, soft, rb] = await Promise.all([
        buildBalance(day.id),
        listSoftBinsForDay(day.id),
        listRebinsForDay(day.id),
      ]);
      setSnapshot(snap);
      const ded = snap.grandTotalOpening - snap.grandTotalClosing;
      setDeductedTotal(Math.max(ded, 0));
      setSoftTotal(soft.reduce((a, s) => a + (s.qty || 0), 0));
      setRebinTotal(rb.reduce((a, r) => a + (r.qty || 0), 0));
    } catch (e: any) {
      toast(e?.message || 'Failed to load summary', 'error');
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    load().finally(() => setLoading(false));
  }, [load]);

  const handleConfirm = async () => {
    if (!snapshot) return;
    setSubmitting(true);
    try {
      await endOfDay(snapshot.stockDay.id, snapshot.stockDay.day_date, session?.user.id ?? null);
      toast('Day closed. Balances carried over to tomorrow.', 'success');
      try {
        await exportBalancePdf(snapshot, { viewMode: 'FULL', showSubRows: true });
      } catch {
        // ignore — user can re-export later
      }
      router.replace('/(tabs)/balance');
    } catch (e: any) {
      toast(e?.message || 'End of day failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.wrap} edges={['top']} testID="end-of-day-screen">
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} testID="eod-back">
          <Ionicons name="chevron-back" size={22} color={COLORS.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>END OF DAY</Text>
          <Text style={styles.subtitle}>{snapshot ? dayLabel(snapshot.stockDay.day_date) : ''}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {loading || !snapshot ? (
          <ActivityIndicator color={COLORS.primary} style={{ marginTop: 40 }} />
        ) : (
          <>
            <View style={styles.summaryCard}>
              <SummaryRow label="Total Opening Bins" value={snapshot.grandTotalOpening} color={COLORS.statOpening} />
              <SummaryRow label="Total Deducted Today" value={deductedTotal} color={COLORS.danger} />
              <SummaryRow label="Soft Bins Booked" value={softTotal} color={COLORS.warning} />
              <SummaryRow label="Rebins Booked" value={rebinTotal} color={COLORS.accent} />
              <View style={styles.divider} />
              <SummaryRow label="Closing Total" value={snapshot.grandTotalClosing} color={COLORS.statClosing} bold />
            </View>

            <View style={styles.note}>
              <Ionicons name="information-circle" size={18} color={COLORS.text} />
              <Text style={styles.noteText}>
                Confirming will close today and carry over all non-depleted balances as opening stock
                for tomorrow. A PDF of the daily balance will be generated.
              </Text>
            </View>

            {snapshot.stockDay.is_closed ? (
              <View style={styles.closedNote}>
                <Ionicons name="lock-closed" size={18} color={COLORS.text} />
                <Text style={styles.closedNoteText}>This day is already closed.</Text>
              </View>
            ) : (
              <TouchableOpacity
                style={[styles.submitBtn, submitting && styles.btnDisabled]}
                onPress={handleConfirm}
                disabled={submitting}
                testID="eod-confirm"
              >
                {submitting ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="checkmark-done-circle" size={20} color="#FFFFFF" />
                    <Text style={styles.submitText}>CONFIRM END OF DAY</Text>
                  </>
                )}
              </TouchableOpacity>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function SummaryRow({ label, value, color, bold }: { label: string; value: number; color: string; bold?: boolean }) {
  return (
    <View style={[styles.sumRow, bold && { marginTop: 4 }]}>
      <Text style={[styles.sumLabel, bold && { fontWeight: '900', color: COLORS.text }]}>{label}</Text>
      <Text style={[styles.sumValue, { color }, bold && { fontSize: 22 }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: COLORS.surface },
  header: { flexDirection: 'row', alignItems: 'center', padding: 16, paddingBottom: 4 },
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
  title: { fontSize: 18, fontWeight: '900', color: COLORS.text, letterSpacing: 0.6 },
  subtitle: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  scroll: { padding: 16, paddingBottom: 80 },
  summaryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sumRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  sumLabel: { fontSize: 13, color: COLORS.textMuted, fontWeight: '600' },
  sumValue: { fontSize: 18, fontWeight: '900' },
  divider: { height: 1, backgroundColor: COLORS.border, marginVertical: 8 },
  note: {
    marginTop: 18,
    flexDirection: 'row',
    gap: 10,
    backgroundColor: '#FEF9C3',
    padding: 12,
    borderRadius: 12,
  },
  noteText: { flex: 1, fontSize: 12, color: COLORS.text, lineHeight: 18 },
  closedNote: {
    marginTop: 18,
    flexDirection: 'row',
    gap: 10,
    backgroundColor: '#E0E7FF',
    padding: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  closedNoteText: { flex: 1, fontWeight: '800', color: COLORS.text, fontSize: 13 },
  submitBtn: {
    marginTop: 24,
    backgroundColor: '#1A237E',
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  btnDisabled: { opacity: 0.6 },
  submitText: { color: '#FFFFFF', fontWeight: '900', fontSize: 15, letterSpacing: 0.8 },
});
