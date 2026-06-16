/**
 * Home / Dashboard — day/date header, 3 stat cards, quick actions, recent activity.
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
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { COLORS } from '@/src/lib/colors';
import { useAuth } from '@/src/lib/auth';
import { dayLabel } from '@/src/lib/dateUtils';
import {
  buildBalance,
  carryForwardFromLatestDay,
  getOrCreateStockDay,
  listRecentTransactions,
  todayISO,
} from '@/src/lib/db';
import { subscribeToStockDay } from '@/src/lib/realtime';
import type { BalanceSnapshot } from '@/src/lib/types';
import { toast } from '@/src/components/Toast';

export default function HomeScreen() {
  const { profile, signOut, session } = useAuth();
  const router = useRouter();
  const [snapshot, setSnapshot] = useState<BalanceSnapshot | null>(null);
  const [activity, setActivity] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [carrying, setCarrying] = useState(false);

  const today = todayISO();

  const load = useCallback(async () => {
    try {
      const day = await getOrCreateStockDay(today);
      const [snap, txns] = await Promise.all([
        buildBalance(day.id),
        listRecentTransactions(day.id, 5),
      ]);
      setSnapshot(snap);
      setActivity(txns);
    } catch (e: any) {
      toast(e?.message || 'Failed to load dashboard', 'error');
    }
  }, [today]);

  useEffect(() => {
    setLoading(true);
    load().finally(() => setLoading(false));
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  // Realtime: re-fetch on any DB change affecting today
  useEffect(() => {
    if (!snapshot?.stockDay?.id) return;
    const unsub = subscribeToStockDay({
      stockDayId: snapshot.stockDay.id,
      onChange: () => load(),
    });
    return unsub;
  }, [snapshot?.stockDay?.id, load]);

  const handleCarryForward = useCallback(async () => {
    if (!snapshot) return;
    setCarrying(true);
    try {
      const res = await carryForwardFromLatestDay(snapshot.stockDay.id, snapshot.stockDay.day_date);
      if (res.count === 0) {
        toast('No prior open loads to carry forward.', 'info');
      } else {
        toast(`Carried ${res.count} loads from ${res.sourceDayDate} as today's opening stock.`, 'success');
        await load();
      }
    } catch (e: any) {
      toast(e?.message || 'Carry forward failed', 'error');
    } finally {
      setCarrying(false);
    }
  }, [snapshot, load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const loadsInToday =
    snapshot?.groups.reduce(
      (acc, g) => acc + g.rows.filter((r) => !r.load.is_os).length,
      0
    ) ?? 0;

  return (
    <SafeAreaView style={styles.wrap} edges={['top']} testID="home-screen">
      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={styles.scroll}
      >
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.brandTiny}>ALLIES FRUIT SUPPLY</Text>
            <Text style={styles.dateText} testID="home-day-label">{dayLabel(today)}</Text>
            {profile ? (
              <Text style={styles.role}>
                {session?.user.email} • {profile.role?.toUpperCase()}
              </Text>
            ) : (
              <Text style={styles.role}>{session?.user.email}</Text>
            )}
          </View>
          <TouchableOpacity
            style={styles.logoutBtn}
            onPress={() => signOut()}
            testID="home-signout-button"
          >
            <Ionicons name="log-out-outline" size={20} color={COLORS.text} />
          </TouchableOpacity>
        </View>

        {loading ? (
          <View style={{ marginTop: 40 }}>
            <ActivityIndicator color={COLORS.primary} />
          </View>
        ) : (
          <>
            {snapshot && snapshot.groups.length === 0 ? (
              <TouchableOpacity
                style={styles.banner}
                onPress={handleCarryForward}
                disabled={carrying}
                testID="home-carry-forward-banner"
              >
                <Ionicons name="cloud-download-outline" size={22} color={COLORS.primary} />
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={styles.bannerTitle}>Pull yesterday&apos;s stock into today</Text>
                  <Text style={styles.bannerSubtitle}>
                    Today&apos;s balance is empty. Tap to carry forward open balances from the latest day.
                  </Text>
                </View>
                {carrying ? (
                  <ActivityIndicator color={COLORS.primary} />
                ) : (
                  <Ionicons name="arrow-forward-circle" size={26} color={COLORS.primary} />
                )}
              </TouchableOpacity>
            ) : null}

            <View style={styles.statsRow}>
              <StatCard
                label="Total Opening Bins"
                value={snapshot?.grandTotalOpening ?? 0}
                color={COLORS.statOpening}
                testID="stat-opening"
              />
              <StatCard
                label="Total Closing Bins"
                value={snapshot?.grandTotalClosing ?? 0}
                color={COLORS.statClosing}
                testID="stat-closing"
              />
              <StatCard
                label="Loads In Today"
                value={loadsInToday}
                color={COLORS.statLoads}
                testID="stat-loads"
              />
            </View>

            <Text style={styles.sectionTitle}>QUICK ACTIONS</Text>
            <View style={styles.actionsCol}>
              <ActionBtn
                icon="add-circle"
                label="Add Load"
                color={COLORS.primary}
                onPress={() => router.push('/(tabs)/add')}
                testID="quick-add-load"
              />
              <ActionBtn
                icon="remove-circle"
                label="Deduct Bins"
                color="#C2410C"
                onPress={() => router.push('/deduct')}
                testID="quick-deduct"
              />
              <ActionBtn
                icon="layers"
                label="Book Soft / Rebin"
                color={COLORS.accent}
                onPress={() => router.push('/soft-rebin')}
                testID="quick-soft-rebin"
              />
              <ActionBtn
                icon="checkmark-done-circle"
                label="End of Day"
                color="#1A237E"
                onPress={() => router.push('/end-of-day')}
                testID="quick-end-day"
              />
            </View>

            <Text style={styles.sectionTitle}>RECENT ACTIVITY</Text>
            <View style={styles.activityCard}>
              {activity.length === 0 ? (
                <Text style={styles.empty}>No activity yet today.</Text>
              ) : (
                activity.map((t) => (
                  <View key={t.id} style={styles.activityRow}>
                    <View style={[styles.dot, { backgroundColor: typeColor(t.action) }]} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.activityType}>{(t.action || '').replace('_', ' ')}</Text>
                      {t.note ? <Text style={styles.activityNote}>{t.note}</Text> : null}
                    </View>
                    <Text style={styles.activityQty}>{t.qty_change || 0}</Text>
                  </View>
                ))
              )}
            </View>
          </>
        )}
        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

function StatCard({
  label,
  value,
  color,
  testID,
}: {
  label: string;
  value: number;
  color: string;
  testID?: string;
}) {
  return (
    <View style={[styles.statCard, { borderColor: color }]} testID={testID}>
      <Text style={[styles.statValue, { color }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function ActionBtn({
  icon,
  label,
  color,
  onPress,
  testID,
}: {
  icon: any;
  label: string;
  color: string;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <TouchableOpacity style={styles.actionBtn} onPress={onPress} testID={testID}>
      <View style={[styles.actionIconWrap, { backgroundColor: color + '15' }]}>
        <Ionicons name={icon} size={22} color={color} />
      </View>
      <Text style={styles.actionLabel}>{label}</Text>
      <Ionicons name="chevron-forward" size={16} color={COLORS.textMuted} />
    </TouchableOpacity>
  );
}

function typeColor(type: string): string {
  switch (type) {
    case 'ADD_LOAD':
      return '#16A34A';
    case 'DEDUCT':
      return '#DC2626';
    case 'SOFT_BIN':
      return '#E65100';
    case 'REBIN':
      return '#6A1B9A';
    case 'CARRYOVER':
      return '#1565C0';
    case 'DEPLETED':
      return '#475569';
    default:
      return '#64748B';
  }
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: COLORS.surface },
  scroll: { padding: 16, paddingBottom: 60 },
  headerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  brandTiny: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.primary,
    letterSpacing: 1,
  },
  dateText: {
    fontSize: 18,
    fontWeight: '900',
    color: COLORS.text,
    marginTop: 2,
    letterSpacing: 0.4,
  },
  role: { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },
  logoutBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsRow: { flexDirection: 'row', gap: 10 },
  statCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
  },
  statValue: { fontSize: 24, fontWeight: '900' },
  statLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textMuted,
    marginTop: 4,
    textAlign: 'center',
    letterSpacing: 0.3,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 1.2,
    marginTop: 22,
    marginBottom: 10,
  },
  actionsCol: { gap: 8 },
  actionBtn: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  actionIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  actionLabel: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  activityCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  dot: { width: 8, height: 8, borderRadius: 4, marginRight: 12 },
  activityType: { fontSize: 12, fontWeight: '800', color: COLORS.text },
  activityNote: { fontSize: 11, color: COLORS.textMuted, marginTop: 1 },
  activityQty: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  empty: { color: COLORS.textMuted, textAlign: 'center', padding: 14, fontSize: 13 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
  },
  bannerTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.text,
    letterSpacing: 0.3,
  },
  bannerSubtitle: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 2,
    lineHeight: 14,
  },
});
