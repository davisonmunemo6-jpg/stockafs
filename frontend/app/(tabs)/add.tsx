/**
 * Add Load form — farm, product, date, qty, optional fruit sizes.
 */
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  Modal,
  FlatList,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';

import { COLORS, PRODUCTS } from '@/src/lib/colors';
import { useAuth } from '@/src/lib/auth';
import {
  addLoad,
  createFarm,
  getOrCreateStockDay,
  listFarms,
  todayISO,
} from '@/src/lib/db';
import { toast } from '@/src/components/Toast';
import type { Farm } from '@/src/lib/types';

export default function AddScreen() {
  const router = useRouter();
  const { session } = useAuth();
  const [farms, setFarms] = useState<Farm[]>([]);
  const [farmId, setFarmId] = useState<string | null>(null);
  const [product, setProduct] = useState<string>('Oranges');
  const [dateReceived, setDateReceived] = useState<string>(todayISO());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [qty, setQty] = useState('');
  const [fruitSizes, setFruitSizes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [farmPickerOpen, setFarmPickerOpen] = useState(false);
  const [newFarmModalOpen, setNewFarmModalOpen] = useState(false);
  const [newFarmName, setNewFarmName] = useState('');

  const loadFarms = useCallback(async () => {
    try {
      const list = await listFarms(true);
      setFarms(list);
      if (list[0] && !farmId) setFarmId(list[0].id);
    } catch (e: any) {
      toast(e?.message || 'Failed to load farms', 'error');
    }
  }, [farmId]);

  useEffect(() => {
    loadFarms();
  }, [loadFarms]);

  useFocusEffect(
    useCallback(() => {
      loadFarms();
    }, [loadFarms])
  );

  const currentFarm = farms.find((f) => f.id === farmId);

  const handleSubmit = async () => {
    if (!farmId) {
      toast('Pick a farm', 'error');
      return;
    }
    const n = parseInt(qty, 10);
    if (!n || n <= 0) {
      toast('Enter a positive quantity', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const day = await getOrCreateStockDay(todayISO());
      await addLoad({
        farmId,
        product,
        qty: n,
        dateReceived,
        fruitSizes: fruitSizes.trim() || null,
        stockDayId: day.id,
        stockDayDate: day.day_date,
        createdBy: session?.user.id ?? null,
      });
      toast(`Added ${n} bins to ${currentFarm?.name}`, 'success');
      setQty('');
      setFruitSizes('');
      router.push('/(tabs)/balance');
    } catch (e: any) {
      toast(e?.message || 'Failed to add load', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateFarm = async () => {
    const name = newFarmName.trim();
    if (!name) return;
    try {
      const farm = await createFarm(name);
      setFarms((f) => [...f, farm].sort((a, b) => a.name.localeCompare(b.name)));
      setFarmId(farm.id);
      setNewFarmName('');
      setNewFarmModalOpen(false);
      toast(`Farm "${name}" added`, 'success');
    } catch (e: any) {
      toast(e?.message || 'Failed to add farm', 'error');
    }
  };

  return (
    <SafeAreaView style={styles.wrap} edges={['top']} testID="add-load-screen">
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>ADD LOAD</Text>
          <Text style={styles.subtitle}>Record a new fruit bin load received today.</Text>

          <Text style={styles.label}>FARM</Text>
          <TouchableOpacity
            style={styles.selectBtn}
            onPress={() => setFarmPickerOpen(true)}
            testID="farm-select"
          >
            <Text style={styles.selectText}>{currentFarm?.name ?? 'Select a farm'}</Text>
            <Ionicons name="chevron-down" size={18} color={COLORS.textMuted} />
          </TouchableOpacity>

          <Text style={styles.label}>PRODUCT</Text>
          <View style={styles.productRow}>
            {PRODUCTS.map((p) => (
              <TouchableOpacity
                key={p}
                onPress={() => setProduct(p)}
                style={[styles.productBtn, product === p && styles.productBtnActive]}
                testID={`product-${p.toLowerCase()}`}
              >
                <Text style={[styles.productText, product === p && styles.productTextActive]}>
                  {p}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.label}>DATE RECEIVED</Text>
          <TouchableOpacity
            style={styles.selectBtn}
            onPress={() => setShowDatePicker(true)}
            testID="date-received-select"
          >
            <Text style={styles.selectText}>{dateReceived}</Text>
            <Ionicons name="calendar" size={18} color={COLORS.textMuted} />
          </TouchableOpacity>
          {showDatePicker && (
            <DateTimePicker
              value={new Date(dateReceived)}
              mode="date"
              display={Platform.OS === 'ios' ? 'inline' : 'default'}
              onChange={(_, d) => {
                setShowDatePicker(Platform.OS === 'ios');
                if (d) {
                  setDateReceived(
                    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
                  );
                }
              }}
            />
          )}

          <Text style={styles.label}>QUANTITY (BINS)</Text>
          <TextInput
            value={qty}
            onChangeText={setQty}
            style={styles.numInput}
            keyboardType="number-pad"
            placeholder="e.g. 78"
            placeholderTextColor="#94A3B8"
            testID="qty-input"
          />

          <Text style={styles.label}>FRUIT SIZES (OPTIONAL)</Text>
          <TextInput
            value={fruitSizes}
            onChangeText={setFruitSizes}
            style={styles.textInput}
            placeholder="e.g. T40=6 | T48=19"
            placeholderTextColor="#94A3B8"
            testID="fruit-sizes-input"
          />

          <TouchableOpacity
            style={[styles.submitBtn, submitting && styles.btnDisabled]}
            onPress={handleSubmit}
            disabled={submitting}
            testID="add-load-submit"
          >
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Ionicons name="checkmark-circle" size={20} color="#FFFFFF" />
                <Text style={styles.submitText}>SAVE LOAD</Text>
              </>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Farm picker modal */}
      <Modal visible={farmPickerOpen} transparent animationType="slide" onRequestClose={() => setFarmPickerOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>SELECT FARM</Text>
              <TouchableOpacity onPress={() => setFarmPickerOpen(false)} testID="farm-picker-close">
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
                  testID={`farm-option-${item.id}`}
                >
                  <Text style={styles.farmRowText}>{item.name}</Text>
                  {item.id === farmId ? (
                    <Ionicons name="checkmark-circle" size={20} color={COLORS.primary} />
                  ) : null}
                </TouchableOpacity>
              )}
              ListFooterComponent={
                <TouchableOpacity
                  style={[styles.farmRow, styles.addFarmRow]}
                  onPress={() => {
                    setFarmPickerOpen(false);
                    setNewFarmModalOpen(true);
                  }}
                  testID="add-new-farm-button"
                >
                  <Ionicons name="add-circle" size={20} color={COLORS.primary} />
                  <Text style={[styles.farmRowText, { color: COLORS.primary, marginLeft: 8 }]}>
                    Add new farm
                  </Text>
                </TouchableOpacity>
              }
            />
          </View>
        </View>
      </Modal>

      {/* New farm modal */}
      <Modal visible={newFarmModalOpen} transparent animationType="fade" onRequestClose={() => setNewFarmModalOpen(false)}>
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
              testID="new-farm-name-input"
            />
            <View style={styles.dialogActions}>
              <TouchableOpacity onPress={() => setNewFarmModalOpen(false)} style={styles.dialogBtn}>
                <Text style={styles.dialogBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleCreateFarm}
                style={[styles.dialogBtn, styles.dialogBtnPrimary]}
                testID="new-farm-save"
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

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: COLORS.surface },
  scroll: { padding: 16, paddingBottom: 60 },
  title: { fontSize: 18, fontWeight: '900', color: COLORS.text, letterSpacing: 0.6 },
  subtitle: { fontSize: 12, color: COLORS.textMuted, marginTop: 4 },
  label: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.textMuted,
    marginTop: 20,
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
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  productBtnActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  productText: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  productTextActive: { color: '#FFFFFF' },
  numInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 18,
    paddingHorizontal: 16,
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
    paddingHorizontal: 16,
    fontSize: 14,
    color: COLORS.text,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  submitBtn: {
    marginTop: 28,
    backgroundColor: COLORS.primary,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  btnDisabled: { opacity: 0.7 },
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
  addFarmRow: { justifyContent: 'flex-start' },
  farmRowText: { fontSize: 15, color: COLORS.text, fontWeight: '600' },
  dialog: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    margin: 24,
    padding: 20,
  },
  dialogTitle: { fontSize: 14, fontWeight: '900', letterSpacing: 0.8, color: COLORS.text, marginBottom: 12 },
  dialogInput: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 12,
    fontSize: 15,
    color: COLORS.text,
  },
  dialogActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 14 },
  dialogBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, backgroundColor: '#F1F5F9' },
  dialogBtnPrimary: { backgroundColor: COLORS.primary },
  dialogBtnText: { fontWeight: '700', color: COLORS.text },
});
