/**
 * Settings — manage farms (admin) and toggles + sign out.
 */
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';

import { COLORS } from '@/src/lib/colors';
import { useAuth } from '@/src/lib/auth';
import {
  archiveFarm,
  carryForwardFromLatestDay,
  clearLoadsForDay,
  createFarm,
  getOrCreateStockDay,
  listFarms,
  todayISO,
} from '@/src/lib/db';
import { storage } from '@/src/utils/storage';
import { toast } from '@/src/components/Toast';
import type { Farm } from '@/src/lib/types';

const PREF_KEY = 'afs.prefs.v1';

interface Prefs {
  includeSubInTotals: boolean;
  showSizesByDefault: boolean;
}
const DEFAULT_PREFS: Prefs = { includeSubInTotals: false, showSizesByDefault: false };

export default function SettingsScreen() {
  const { profile, session, signOut, isAdmin } = useAuth();
  const [farms, setFarms] = useState<Farm[]>([]);
  const [loading, setLoading] = useState(true);
  const [newFarmOpen, setNewFarmOpen] = useState(false);
  const [newFarmName, setNewFarmName] = useState('');
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);

  const load = useCallback(async () => {
    try {
      const list = await listFarms(false);
      setFarms(list);
      const stored = await storage.getItem<string>(PREF_KEY, '');
      if (stored) {
        try {
          setPrefs({ ...DEFAULT_PREFS, ...JSON.parse(stored) });
        } catch {}
      }
    } catch (e: any) {
      toast(e?.message || 'Failed to load settings', 'error');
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

  const savePrefs = async (next: Prefs) => {
    setPrefs(next);
    await storage.setItem(PREF_KEY, JSON.stringify(next));
  };

  const handleAddFarm = async () => {
    const name = newFarmName.trim();
    if (!name) return;
    try {
      await createFarm(name);
      toast(`Added "${name}"`, 'success');
      setNewFarmName('');
      setNewFarmOpen(false);
      await load();
    } catch (e: any) {
      toast(e?.message || 'Failed', 'error');
    }
  };

  const handleArchive = async (f: Farm) => {
    try {
      await archiveFarm(f.id);
      toast(`Archived "${f.name}"`, 'info');
      await load();
    } catch (e: any) {
      toast(e?.message || 'Failed', 'error');
    }
  };

  const [busy, setBusy] = useState(false);

  const handleCarryForward = async () => {
    setBusy(true);
    try {
      const day = await getOrCreateStockDay(todayISO());
      const res = await carryForwardFromLatestDay(day.id, day.day_date);
      if (res.count === 0) toast('No prior open balances found.', 'info');
      else toast(`Carried ${res.count} loads from ${res.sourceDayDate}.`, 'success');
    } catch (e: any) {
      toast(e?.message || 'Failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleResetToday = async () => {
    setBusy(true);
    try {
      const day = await getOrCreateStockDay(todayISO());
      await clearLoadsForDay(day.id);
      toast("Cleared today's loads.", 'success');
    } catch (e: any) {
      toast(e?.message || 'Failed to reset', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.wrap} edges={['top']} testID="settings-screen">
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.title}>SETTINGS</Text>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>ACCOUNT</Text>
          <Text style={styles.muted}>{session?.user.email}</Text>
          <Text style={styles.muted}>
            Role: <Text style={{ fontWeight: '800', color: COLORS.text }}>{profile?.role?.toUpperCase() || '—'}</Text>
          </Text>
          {profile?.email ? <Text style={styles.muted}>Profile: {profile.email}</Text> : null}
          <TouchableOpacity style={styles.signOutBtn} onPress={() => signOut()} testID="signout-button">
            <Ionicons name="log-out-outline" size={16} color="#FFFFFF" />
            <Text style={styles.signOutText}>SIGN OUT</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>TODAY&apos;S BALANCE</Text>
          <Text style={styles.muted}>
            Sync today&apos;s opening stock from the latest day in your database, or wipe today and start fresh.
          </Text>
          <TouchableOpacity
            style={[styles.carryBtn, busy && { opacity: 0.6 }]}
            onPress={handleCarryForward}
            disabled={busy}
            testID="settings-carry-forward"
          >
            <Ionicons name="cloud-download-outline" size={16} color="#FFFFFF" />
            <Text style={styles.carryBtnText}>CARRY FORWARD OPEN BALANCES</Text>
          </TouchableOpacity>
          {isAdmin ? (
            <TouchableOpacity
              style={[styles.resetBtn, busy && { opacity: 0.6 }]}
              onPress={handleResetToday}
              disabled={busy}
              testID="settings-reset-today"
            >
              <Ionicons name="trash" size={16} color="#B91C1C" />
              <Text style={styles.resetBtnText}>RESET TODAY (DELETE ALL OF TODAY&apos;S LOADS)</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>DISPLAY</Text>
          <ToggleRow
            label="Show fruit sizes by default"
            value={prefs.showSizesByDefault}
            onChange={(v) => savePrefs({ ...prefs, showSizesByDefault: v })}
            testID="toggle-sizes"
          />
          <ToggleRow
            label="Include soft bins / rebins in totals"
            value={prefs.includeSubInTotals}
            onChange={(v) => savePrefs({ ...prefs, includeSubInTotals: v })}
            testID="toggle-include-sub"
          />
        </View>

        <View style={styles.card}>
          <View style={styles.farmHeaderRow}>
            <Text style={styles.cardTitle}>FARMS</Text>
            {isAdmin ? (
              <TouchableOpacity onPress={() => setNewFarmOpen(true)} style={styles.addBtn} testID="add-farm-button">
                <Ionicons name="add" size={18} color={COLORS.primary} />
                <Text style={styles.addBtnText}>Add</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          {loading ? (
            <ActivityIndicator color={COLORS.primary} style={{ marginTop: 12 }} />
          ) : (
            <FlatList
              data={farms}
              keyExtractor={(f) => f.id}
              scrollEnabled={false}
              renderItem={({ item }) => (
                <View style={styles.farmRow}>
                  <View
                    style={[
                      styles.statusDot,
                      { backgroundColor: item.is_active ? COLORS.primary : COLORS.borderDark },
                    ]}
                  />
                  <Text style={[styles.farmName, !item.is_active && { color: COLORS.textMuted }]}>
                    {item.name}
                  </Text>
                  {isAdmin && item.is_active ? (
                    <TouchableOpacity
                      onPress={() => handleArchive(item)}
                      style={styles.farmAction}
                      testID={`archive-farm-${item.id}`}
                    >
                      <Ionicons name="archive-outline" size={16} color={COLORS.textMuted} />
                    </TouchableOpacity>
                  ) : null}
                </View>
              )}
              ListEmptyComponent={<Text style={styles.muted}>No farms yet.</Text>}
            />
          )}
        </View>
      </ScrollView>

      <Modal visible={newFarmOpen} transparent animationType="fade" onRequestClose={() => setNewFarmOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.dialog}>
            <Text style={styles.dialogTitle}>NEW FARM</Text>
            <TextInput
              value={newFarmName}
              onChangeText={setNewFarmName}
              placeholder="Farm name"
              placeholderTextColor="#94A3B8"
              style={styles.dialogInput}
              autoFocus
              testID="settings-new-farm-input"
            />
            <View style={styles.dialogActions}>
              <TouchableOpacity onPress={() => setNewFarmOpen(false)} style={styles.dialogBtn}>
                <Text style={styles.dialogBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleAddFarm}
                style={[styles.dialogBtn, { backgroundColor: COLORS.primary }]}
                testID="settings-new-farm-save"
              >
                <Text style={[styles.dialogBtnText, { color: '#FFFFFF' }]}>Add</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function ToggleRow({
  label,
  value,
  onChange,
  testID,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
  testID?: string;
}) {
  return (
    <TouchableOpacity style={styles.toggleRow} onPress={() => onChange(!value)} testID={testID}>
      <Text style={styles.toggleLabel}>{label}</Text>
      <View style={[styles.toggle, value && { backgroundColor: COLORS.primary }]}>
        <View style={[styles.toggleThumb, value && { transform: [{ translateX: 16 }] }]} />
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: COLORS.surface },
  scroll: { padding: 16, paddingBottom: 60 },
  title: { fontSize: 18, fontWeight: '900', color: COLORS.text, marginBottom: 16, letterSpacing: 0.6 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 12,
  },
  cardTitle: { fontSize: 11, fontWeight: '900', color: COLORS.textMuted, letterSpacing: 1.2, marginBottom: 10 },
  muted: { color: COLORS.textMuted, fontSize: 13, marginBottom: 4 },
  signOutBtn: {
    marginTop: 12,
    backgroundColor: '#B91C1C',
    paddingVertical: 10,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 16,
  },
  signOutText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12, letterSpacing: 0.8 },
  carryBtn: {
    marginTop: 12,
    backgroundColor: COLORS.primary,
    paddingVertical: 12,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  carryBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12, letterSpacing: 0.6 },
  resetBtn: {
    marginTop: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingVertical: 12,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  resetBtnText: { color: '#B91C1C', fontWeight: '800', fontSize: 11, letterSpacing: 0.4, textAlign: 'center' },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  toggleLabel: { flex: 1, fontSize: 13, color: COLORS.text, fontWeight: '600' },
  toggle: {
    width: 40,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#CBD5E1',
    padding: 2,
    justifyContent: 'center',
  },
  toggleThumb: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
  },
  farmHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  addBtnText: { color: COLORS.primary, fontWeight: '800', fontSize: 12 },
  farmRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  statusDot: { width: 8, height: 8, borderRadius: 4, marginRight: 10 },
  farmName: { flex: 1, fontSize: 14, color: COLORS.text, fontWeight: '600' },
  farmAction: { padding: 6 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center' },
  dialog: { backgroundColor: '#FFFFFF', margin: 24, borderRadius: 16, padding: 20 },
  dialogTitle: { fontSize: 14, fontWeight: '900', letterSpacing: 0.8, color: COLORS.text, marginBottom: 12 },
  dialogInput: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, padding: 12, fontSize: 15 },
  dialogActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 14 },
  dialogBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, backgroundColor: '#F1F5F9' },
  dialogBtnText: { fontWeight: '700', color: COLORS.text },
});
