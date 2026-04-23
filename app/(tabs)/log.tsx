import { useState, useCallback, useEffect } from 'react';
import { View, Text, TextInput, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { format } from 'date-fns';
import { useAuthStore } from '@/store/authStore';
import { useNutritionStore } from '@/store/nutritionStore';
import { searchFoods, getFoodByBarcode, calcMacrosForServing } from '@/lib/openfoods';
import { supabase } from '@/lib/supabase';
import { Colors } from '@/constants/colors';
import { MEAL_SLOT_LABELS, MEAL_SLOTS } from '@/constants/nutrition';
import type { Food, MealSlot } from '@/types';

export default function LogScreen() {
  const { slot: initialSlot } = useLocalSearchParams<{ slot?: MealSlot }>();
  const { session } = useAuthStore();
  const { addFoodEntry } = useNutritionStore();

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Food[]>([]);
  const [searching, setSearching] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<MealSlot>(initialSlot ?? 'breakfast');
  const [servingQty, setServingQty] = useState('1');
  const [selectedFood, setSelectedFood] = useState<Food | null>(null);

  const [permission, requestPermission] = useCameraPermissions();

  const handleSearch = useCallback(async (text: string) => {
    setQuery(text);
    if (text.length < 2) return setResults([]);
    setSearching(true);
    try {
      const foods = await searchFoods(text);
      setResults(foods);
    } catch {
      setResults([]);
    } finally {
      setSearching(false);
    }
  }, []);

  async function handleBarcodeScanned({ data }: { data: string }) {
    setScanning(false);
    const food = await getFoodByBarcode(data);
    if (!food) return Alert.alert('Not Found', 'This product was not found in the database.');

    // Upsert food into local DB
    await supabase.from('foods').upsert({
      id: food.id, name: food.name, brand: food.brand,
      serving_size_g: food.serving_size_g, serving_description: food.serving_description,
      calories_per_100g: food.calories_per_100g, protein_per_100g: food.protein_per_100g,
      carbs_per_100g: food.carbs_per_100g, fat_per_100g: food.fat_per_100g,
      fiber_per_100g: food.fiber_per_100g, alcohol_per_100g: food.alcohol_per_100g,
      barcode: food.barcode, source: food.source,
    });

    setSelectedFood(food);
    setResults([]);
  }

  async function handleLogFood(food: Food) {
    const userId = session?.user?.id;
    if (!userId) return;

    const qty = parseFloat(servingQty);
    const serving_g = food.serving_size_g * qty;
    const macros = calcMacrosForServing(food, serving_g);

    // Ensure food is in DB
    await supabase.from('foods').upsert({
      id: food.id, name: food.name, brand: food.brand,
      serving_size_g: food.serving_size_g, serving_description: food.serving_description,
      calories_per_100g: food.calories_per_100g, protein_per_100g: food.protein_per_100g,
      carbs_per_100g: food.carbs_per_100g, fat_per_100g: food.fat_per_100g,
      fiber_per_100g: food.fiber_per_100g, alcohol_per_100g: food.alcohol_per_100g,
      barcode: food.barcode, source: food.source,
    });

    await addFoodEntry({
      user_id: userId,
      food_id: food.id,
      food,
      meal_slot: selectedSlot,
      serving_qty: qty,
      serving_size_g: serving_g,
      logged_at: new Date().toISOString(),
      macros: {
        calories: macros.calories,
        protein_g: macros.protein_g,
        carbs_g: macros.carbs_g,
        fat_g: macros.fat_g,
        fiber_g: macros.fiber_g,
        alcohol_g: macros.alcohol_g,
      },
    });

    setSelectedFood(null);
    setQuery('');
    setResults([]);
    Alert.alert('Logged!', `${food.name} added to ${MEAL_SLOT_LABELS[selectedSlot]}`);
  }

  if (scanning) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <CameraView
          style={StyleSheet.absoluteFill}
          onBarcodeScanned={handleBarcodeScanned}
          barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'qr'] }}
        />
        <TouchableOpacity style={styles.cancelScan} onPress={() => setScanning(false)}>
          <Text style={styles.cancelScanText}>Cancel</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>Log Food</Text>
        <Text style={styles.date}>{format(new Date(), 'EEEE, MMM d')}</Text>
      </View>

      {/* Meal slot selector */}
      <FlatList
        horizontal
        data={MEAL_SLOTS}
        keyExtractor={(s) => s}
        style={styles.slotList}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}
        renderItem={({ item: slot }) => (
          <TouchableOpacity
            style={[styles.slotChip, selectedSlot === slot && styles.slotChipActive]}
            onPress={() => setSelectedSlot(slot as MealSlot)}
          >
            <Text style={[styles.slotChipText, selectedSlot === slot && styles.slotChipTextActive]}>
              {MEAL_SLOT_LABELS[slot]}
            </Text>
          </TouchableOpacity>
        )}
      />

      {/* Search bar */}
      <View style={styles.searchRow}>
        <View style={styles.searchBar}>
          <Ionicons name="search" size={18} color={Colors.textTertiary} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search food..."
            placeholderTextColor={Colors.textTertiary}
            value={query}
            onChangeText={handleSearch}
            returnKeyType="search"
          />
          {searching && <ActivityIndicator size="small" color={Colors.primary} />}
        </View>
        <TouchableOpacity
          style={styles.scanButton}
          onPress={async () => {
            if (!permission?.granted) await requestPermission();
            setScanning(true);
          }}
        >
          <Ionicons name="barcode-outline" size={22} color={Colors.primary} />
        </TouchableOpacity>
      </View>

      {/* Selected food confirmation */}
      {selectedFood && (
        <View style={styles.selectedCard}>
          <View style={{ flex: 1 }}>
            <Text style={styles.selectedName}>{selectedFood.name}</Text>
            {selectedFood.brand && <Text style={styles.selectedBrand}>{selectedFood.brand}</Text>}
            <View style={styles.servingRow}>
              <Text style={styles.servingLabel}>Servings:</Text>
              <TextInput
                style={styles.servingInput}
                value={servingQty}
                onChangeText={setServingQty}
                keyboardType="decimal-pad"
              />
              <Text style={styles.servingUnit}>× {selectedFood.serving_description}</Text>
            </View>
            <Text style={styles.macroPreview}>
              {calcMacrosForServing(selectedFood, selectedFood.serving_size_g * parseFloat(servingQty || '1')).calories} kcal ·{' '}
              P {calcMacrosForServing(selectedFood, selectedFood.serving_size_g * parseFloat(servingQty || '1')).protein_g}g ·{' '}
              C {calcMacrosForServing(selectedFood, selectedFood.serving_size_g * parseFloat(servingQty || '1')).carbs_g}g ·{' '}
              F {calcMacrosForServing(selectedFood, selectedFood.serving_size_g * parseFloat(servingQty || '1')).fat_g}g
            </Text>
          </View>
          <TouchableOpacity style={styles.logButton} onPress={() => handleLogFood(selectedFood)}>
            <Text style={styles.logButtonText}>Log</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Results */}
      <FlatList
        data={results}
        keyExtractor={(f) => f.id}
        contentContainerStyle={styles.resultsList}
        renderItem={({ item: food }) => (
          <TouchableOpacity style={styles.resultItem} onPress={() => { setSelectedFood(food); setResults([]); }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.resultName}>{food.name}</Text>
              {food.brand && <Text style={styles.resultBrand}>{food.brand}</Text>}
            </View>
            <Text style={styles.resultCalories}>{food.calories_per_100g} kcal/100g</Text>
          </TouchableOpacity>
        )}
        ListEmptyComponent={
          !searching && query.length >= 2 ? (
            <Text style={styles.empty}>No results for "{query}"</Text>
          ) : null
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 4 },
  title: { fontSize: 24, fontWeight: '800', color: Colors.textPrimary },
  date: { fontSize: 13, color: Colors.textSecondary },
  slotList: { marginVertical: 12 },
  slotChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 100, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border },
  slotChipActive: { backgroundColor: Colors.primaryDim, borderColor: Colors.primary },
  slotChipText: { fontSize: 13, color: Colors.textSecondary, fontWeight: '500' },
  slotChipTextActive: { color: Colors.primary, fontWeight: '700' },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, marginBottom: 12 },
  searchBar: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: Colors.surface, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, borderWidth: 1, borderColor: Colors.border },
  searchInput: { flex: 1, fontSize: 15, color: Colors.textPrimary },
  scanButton: { backgroundColor: Colors.surface, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: Colors.border },
  cancelScan: { position: 'absolute', bottom: 40, alignSelf: 'center', backgroundColor: Colors.surface, borderRadius: 12, paddingHorizontal: 32, paddingVertical: 16 },
  cancelScanText: { color: Colors.textPrimary, fontWeight: '700', fontSize: 16 },
  selectedCard: { flexDirection: 'row', alignItems: 'flex-start', backgroundColor: Colors.surfaceElevated, borderRadius: 14, margin: 20, marginTop: 0, padding: 16, gap: 12, borderWidth: 1, borderColor: Colors.primary + '40' },
  selectedName: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary },
  selectedBrand: { fontSize: 12, color: Colors.textTertiary },
  servingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  servingLabel: { fontSize: 13, color: Colors.textSecondary },
  servingInput: { backgroundColor: Colors.surface, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, fontSize: 15, color: Colors.textPrimary, borderWidth: 1, borderColor: Colors.border, width: 50, textAlign: 'center' },
  servingUnit: { fontSize: 13, color: Colors.textTertiary },
  macroPreview: { fontSize: 12, color: Colors.primary, marginTop: 4 },
  logButton: { backgroundColor: Colors.primary, borderRadius: 10, paddingHorizontal: 20, paddingVertical: 12, alignSelf: 'flex-end' },
  logButtonText: { color: '#000', fontWeight: '800', fontSize: 14 },
  resultsList: { paddingHorizontal: 20, gap: 2 },
  resultItem: { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.surface, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: Colors.border },
  resultName: { fontSize: 14, fontWeight: '600', color: Colors.textPrimary },
  resultBrand: { fontSize: 12, color: Colors.textTertiary },
  resultCalories: { fontSize: 13, color: Colors.textSecondary },
  empty: { textAlign: 'center', color: Colors.textTertiary, padding: 40, fontSize: 14 },
});
