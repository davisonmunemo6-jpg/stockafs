/**
 * Deduct screen — pick farm + product + qty, see FIFO preview, confirm.
 */
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  FlatList,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { COLORS, PRODUCTS } from '@/src/lib/colors';
import { useAuth } from '@/src/lib/auth';
import {
  executeDeduct,
  getOrCreateStockDay,
  listFarms,
  planDeduct,
  todayISO,
  type DeductPreviewStep,
} from '@/src/lib/db';
import { shortDate } from '@/src/lib/dateUtils';
import { toast } from '@/src/components/Toast';
import type { Farm } from '@/src/lib/types';

export default function DeductScreen() {
  const router = useRouter();
  const { session } = useAuth();
  const [farms, setFarms] = useState<Farm[]>([]);
  const [farmId, setFarmId] = useState<string | null>(null);
  const [product, setProduct] = useState<string | null>(null);
  const [qty, setQty] = useState('');
  const [steps, setSteps] = useState<DeductPreviewStep[]>([]);
  const [remaining, setRemaining] = useState(0);
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [farmPickerOpen, setFarmPickerOpen] = useState(false);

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

  const farm = farms.find((f) => f.id === farmId);

  const buildPlan = useCallback(async () => {
    if (!farmId || !qty) {
      setSteps([]);
      return;
    }
    const n = parseInt(qty, 10);
    if (!n || n <= 0) {
      setSteps([]);
      return;
    }
    setLoadingPlan(true);
    try {
      const day = await getOrCreateStockDay(todayISO());
      const plan = await planDeduct(farmId, product, n, day.id);
      setSteps(plan.steps);
      setRemaining(plan.remaining);
    } catch (e: any) {
      toast(e?.message || 'Plan failed', 'error');
    } finally {
      setLoadingPlan(false);
    }
  }, [farmId, product, qty]);

  useEffect(() => {
    const t = setTimeout(buildPlan, 300);
    return () => clearTimeout(t);
  }, [buildPlan]);

  const handleConfirm = async () => {
    if (steps.length === 0) return;
    setSubmitting(true);
    try {
      const day = await getOrCreateStockDay(todayISO());
      await executeDeduct(steps, day.id, 'FIFO', session?.user.id ?? null);
      const took = steps.reduce((acc, s) => acc + s.takeQty, 0);
      toast(`Deducted ${took} bins from ${farm?.name}`, 'success');
      router.replace('/(tabs)/balance');
    } catch (e: any) {
      toast(e?.message || 'Deduct failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.wrap} edges={['top']} testID="deduct-screen">
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} testID="deduct-back">
          <Ionicons name="chevron-back" size={22} color={COLORS.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>DEDUCT BINS</Text>
          <Text style={styles.subtitle}>FIFO — oldest load first.</Text>
        </View>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Text style={styles.label}>FARM</Text>
          <TouchableOpacity
            style={styles.selectBtn}
            onPress={() => setFarmPickerOpen(true)}
            testID="deduct-farm-select"
          >
            <Text style={styles.selectText}>{farm?.name ?? 'Select farm'}</Text>
            <Ionicons name="chevron-down" size={18} color={COLORS.textMuted} />
          </TouchableOpacity>

          <Text style={styles.label}>PRODUCT</Text>
          <View style={styles.productRow}>
            <TouchableOpacity
              onPress={() => setProduct(null)}
              style={[styles.productBtn, !product && styles.productBtnActive]}
              testID="product-any"
            >
              <Text style={[styles.productText, !product && styles.productTextActive]}>Any</Text>
            </TouchableOpacity>
            {PRODUCTS.map((p) => (
              <TouchableOpacity
                key={p}
                onPress={() => setProduct(p)}
                style={[styles.productBtn, product === p && styles.productBtnActive]}
                testID={`deduct-product-${p.toLowerCase()}`}
              >
                <Text style={[styles.productText, product === p && styles.productTextActive]}>
                  {p}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.label}>QUANTITY TO DEDUCT</Text>
          <TextInput
            value={qty}
            onChangeText={setQty}
            style={styles.numInput}
            keyboardType="number-pad"
            placeholder="0"
            placeholderTextColor="#94A3B8"
            testID="deduct-qty-input"
          />

          <Text style={styles.label}>FIFO PREVIEW</Text>
          {loadingPlan ? (
            <ActivityIndicator color={COLORS.primary} style={{ marginTop: 12 }} />
          ) : steps.length === 0 ? (
            <Text style={styles.empty}>
              {qty ? 'No matching loads found.' : 'Enter quantity to see preview.'}
            </Text>
          ) : (
            <View style={styles.previewCard}>
              {steps.map((s, idx) => (
                <View
                  key={s.load.id}
                  style={[styles.previewRow, idx % 2 ? { backgroundColor: COLORS.rowAlt2 } : { backgroundColor: COLORS.rowAlt1 }]}
                >
                  <Text style={styles.previewLabel}>{s.load.label}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.previewMain}>
                      {s.load.product} • {shortDate(s.load.date_received)}
                    </Text>
                    <Text style={styles.previewMeta}>
                      Take {s.takeQty} of {s.load.current_qty}
                      {s.willDeplete ? ' • will deplete' : ''}
                    </Text>
                  </View>
                  <Text style={styles.previewAfter}>→ {s.load.current_qty - s.takeQty}</Text>
                </View>
              ))}
              {remaining > 0 ? (
                <Text style={styles.shortfall}>
                  ⚠ Short by {remaining} bins — insufficient stock for full deduction.
                </Text>
              ) : null}
            </View>
          )}

          <TouchableOpacity
            style={[styles.submitBtn, (submitting || steps.length === 0) && styles.btnDisabled]}
            onPress={handleConfirm}
            disabled={submitting || steps.length === 0}
            testID="deduct-confirm"
          >
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Ionicons name="remove-circle" size={20} color="#FFFFFF" />
                <Text style={styles.submitText}>CONFIRM DEDUCTION</Text>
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
                  style={styles.farmRow}
                  onPress={() => {
                    setFarmId(item.id);
                    setFarmPickerOpen(false);
                  }}
                  testID={`deduct-farm-option-${item.id}`}
                >
                  <Text style={styles.farmRowText}>{item.name}</Text>
                  {item.id === farmId ? (
                    <Ionicons name="checkmark-circle" size={20} color={COLORS.primary} />
                  ) : null}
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
  selectText: { fontSize: 15, fontWeight: '600', color: COLORS.text },
  productRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  productBtn: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  productBtnActive: { backgroundColor: COLORS.accent, borderColor: COLORS.accent },
  productText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  productTextActive: { color: '#FFFFFF' },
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
  empty: {
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderRadius: 12,
    color: COLORS.textMuted,
    textAlign: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    fontSize: 13,
  },
  previewCard: { borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: COLORS.border },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    gap: 10,
  },
  previewLabel: {
    width: 32,
    fontWeight: '900',
    color: COLORS.text,
    fontSize: 12,
    backgroundColor: '#FFFFFF',
    paddingVertical: 4,
    borderRadius: 6,
    textAlign: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  previewMain: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  previewMeta: { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },
  previewAfter: { fontWeight: '900', color: COLORS.cellClosingText, fontSize: 14 },
  shortfall: {
    padding: 10,
    color: COLORS.danger,
    fontWeight: '700',
    fontSize: 12,
    backgroundColor: '#FEF2F2',
    textAlign: 'center',
  },
  submitBtn: {
    marginTop: 24,
    backgroundColor: '#C2410C',
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  btnDisabled: { opacity: 0.5 },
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
  farmRow: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  farmRowText: { fontSize: 15, color: COLORS.text, fontWeight: '600' },
});
