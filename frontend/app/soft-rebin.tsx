/**
 * Book Soft Bins or Rebins on a specific load.
 */
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { COLORS } from '@/src/lib/colors';
import { useAuth } from '@/src/lib/auth';
import {
  bookRebin,
  bookSoftBin,
  getOrCreateStockDay,
  listFarms,
  listLoadsForDay,
  todayISO,
} from '@/src/lib/db';
import { shortDate } from '@/src/lib/dateUtils';
import { toast } from '@/src/components/Toast';
import type { Farm, Load } from '@/src/lib/types';

type Kind = 'SOFT' | 'REBIN';

export default function SoftRebinScreen() {
  const router = useRouter();
  const { session } = useAuth();
  const [farms, setFarms] = useState<Farm[]>([]);
  const [farmId, setFarmId] = useState<string | null>(null);
  const [loads, setLoads] = useState<Load[]>([]);
  const [loadId, setLoadId] = useState<string | null>(null);
  const [kind, setKind] = useState<Kind>('SOFT');
  const [qty, setQty] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [farmPickerOpen, setFarmPickerOpen] = useState(false);
  const [loadPickerOpen, setLoadPickerOpen] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const list = await listFarms(true);
        setFarms(list);
        if (list[0]) setFarmId(list[0].id);
      } catch (e: any) {
        toast(e?.message || 'Load failed', 'error');
      }
    })();
  }, []);

  const loadLoads = useCallback(async () => {
    if (!farmId) return;
    try {
      const day = await getOrCreateStockDay(todayISO());
      const all = await listLoadsForDay(day.id, false);
      const filtered = all.filter((l) => l.farm_id === farmId);
      setLoads(filtered);
      if (filtered[0]) setLoadId(filtered[0].id);
      else setLoadId(null);
    } catch (e: any) {
      toast(e?.message || 'Load fetch failed', 'error');
    }
  }, [farmId]);

  useEffect(() => {
    loadLoads();
  }, [loadLoads]);

  const farm = farms.find((f) => f.id === farmId);
  const target = loads.find((l) => l.id === loadId);

  const handleSubmit = async () => {
    if (!target || !qty) {
      toast('Pick a load and enter qty', 'error');
      return;
    }
    const n = parseInt(qty, 10);
    if (!n || n <= 0) {
      toast('Enter positive qty', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const day = await getOrCreateStockDay(todayISO());
      if (kind === 'SOFT') {
        await bookSoftBin(target.id, target.farm_id, day.id, n, note.trim() || null, session?.user.id ?? null);
      } else {
        await bookRebin(target.id, target.farm_id, day.id, n, note.trim() || null, session?.user.id ?? null);
      }
      toast(`Booked ${n} ${kind === 'SOFT' ? 'soft bins' : 'rebins'} on ${farm?.name} ${target.label}`, 'success');
      router.replace('/(tabs)/balance');
    } catch (e: any) {
      toast(e?.message || 'Booking failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.wrap} edges={['top']} testID="soft-rebin-screen">
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} testID="soft-rebin-back">
          <Ionicons name="chevron-back" size={22} color={COLORS.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>BOOK SOFT / REBIN</Text>
          <Text style={styles.subtitle}>Informational — does not change closing qty.</Text>
        </View>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.kindRow}>
            <TouchableOpacity
              onPress={() => setKind('SOFT')}
              style={[styles.kindBtn, kind === 'SOFT' && { backgroundColor: COLORS.subSoftBg, borderColor: COLORS.subSoftText }]}
              testID="kind-soft"
            >
              <Text style={[styles.kindText, kind === 'SOFT' && { color: COLORS.subSoftText }]}>SOFT BIN</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setKind('REBIN')}
              style={[styles.kindBtn, kind === 'REBIN' && { backgroundColor: COLORS.subRbnBg, borderColor: COLORS.subRbnText }]}
              testID="kind-rebin"
            >
              <Text style={[styles.kindText, kind === 'REBIN' && { color: COLORS.subRbnText }]}>REBIN</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.label}>FARM</Text>
          <TouchableOpacity
            style={styles.selectBtn}
            onPress={() => setFarmPickerOpen(true)}
            testID="sr-farm-select"
          >
            <Text style={styles.selectText}>{farm?.name ?? 'Select farm'}</Text>
            <Ionicons name="chevron-down" size={18} color={COLORS.textMuted} />
          </TouchableOpacity>

          <Text style={styles.label}>LOAD</Text>
          <TouchableOpacity
            style={styles.selectBtn}
            onPress={() => loads.length && setLoadPickerOpen(true)}
            disabled={loads.length === 0}
            testID="sr-load-select"
          >
            <Text style={styles.selectText}>
              {target ? `${target.label} • ${target.product} • ${shortDate(target.date_received)}` : 'No loads for this farm'}
            </Text>
            <Ionicons name="chevron-down" size={18} color={COLORS.textMuted} />
          </TouchableOpacity>

          <Text style={styles.label}>QUANTITY</Text>
          <TextInput
            value={qty}
            onChangeText={setQty}
            style={styles.numInput}
            keyboardType="number-pad"
            placeholder="0"
            placeholderTextColor="#94A3B8"
            testID="sr-qty-input"
          />

          <Text style={styles.label}>NOTE (OPTIONAL)</Text>
          <TextInput
            value={note}
            onChangeText={setNote}
            style={styles.textInput}
            placeholder="Why was this booked?"
            placeholderTextColor="#94A3B8"
            testID="sr-note-input"
          />

          <TouchableOpacity
            style={[styles.submitBtn, submitting && styles.btnDisabled]}
            onPress={handleSubmit}
            disabled={submitting || !target}
            testID="sr-submit"
          >
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Ionicons name="layers" size={20} color="#FFFFFF" />
                <Text style={styles.submitText}>BOOK {kind}</Text>
              </>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal visible={farmPickerOpen} transparent animationType="slide" onRequestClose={() => setFarmPickerOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>SELECT FARM</Text>
              <TouchableOpacity onPress={() => setFarmPickerOpen(false)}>
                <Ionicons name="close" size={22} color={COLORS.text} />
              </TouchableOpacity>
            </View>
            <FlatList
              data={farms}
              keyExtractor={(f) => f.id}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.row}
                  onPress={() => {
                    setFarmId(item.id);
                    setFarmPickerOpen(false);
                  }}
                  testID={`sr-farm-option-${item.id}`}
                >
                  <Text style={styles.rowText}>{item.name}</Text>
                  {item.id === farmId ? <Ionicons name="checkmark-circle" size={20} color={COLORS.primary} /> : null}
                </TouchableOpacity>
              )}
            />
          </View>
        </View>
      </Modal>

      <Modal visible={loadPickerOpen} transparent animationType="slide" onRequestClose={() => setLoadPickerOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>SELECT LOAD</Text>
              <TouchableOpacity onPress={() => setLoadPickerOpen(false)}>
                <Ionicons name="close" size={22} color={COLORS.text} />
              </TouchableOpacity>
            </View>
            <FlatList
              data={loads}
              keyExtractor={(l) => l.id}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.row}
                  onPress={() => {
                    setLoadId(item.id);
                    setLoadPickerOpen(false);
                  }}
                  testID={`sr-load-option-${item.id}`}
                >
                  <Text style={styles.rowText}>
                    {item.label} • {item.product} • {shortDate(item.date_received)} • {item.current_qty} bins
                  </Text>
                  {item.id === loadId ? <Ionicons name="checkmark-circle" size={20} color={COLORS.primary} /> : null}
                </TouchableOpacity>
              )}
            />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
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
  subtitle: { fontSize: 12, color: COLORS.textMuted },
  scroll: { padding: 16, paddingBottom: 80 },
  kindRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  kindBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.border,
  },
  kindText: { fontSize: 13, fontWeight: '900', letterSpacing: 0.8, color: COLORS.textMuted },
  label: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.textMuted,
    marginTop: 16,
    marginBottom: 8,
    letterSpacing: 1.2,
  },
  selectBtn: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  selectText: { fontSize: 14, fontWeight: '600', color: COLORS.text },
  numInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 16,
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.text,
    borderWidth: 1,
    borderColor: COLORS.border,
    textAlign: 'center',
  },
  textInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    fontSize: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  submitBtn: {
    marginTop: 24,
    backgroundColor: COLORS.accent,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  btnDisabled: { opacity: 0.6 },
  submitText: { color: '#FFFFFF', fontWeight: '900', fontSize: 15, letterSpacing: 0.8 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '70%',
    paddingBottom: 30,
  },
  sheetHeader: {
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    alignItems: 'center',
  },
  sheetTitle: { fontSize: 14, fontWeight: '900', letterSpacing: 0.8, color: COLORS.text },
  row: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  rowText: { fontSize: 14, color: COLORS.text, fontWeight: '600', flex: 1, marginRight: 8 },
});
