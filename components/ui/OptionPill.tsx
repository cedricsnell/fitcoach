import { TouchableOpacity, Text, StyleSheet } from 'react-native';
import { Colors } from '@/constants/colors';

interface Props {
  label: string;
  selected: boolean;
  onPress: () => void;
}

export function OptionPill({ label, selected, onPress }: Props) {
  return (
    <TouchableOpacity style={[styles.pill, selected && styles.pillSelected]} onPress={onPress}>
      <Text style={[styles.label, selected && styles.labelSelected]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  pill: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 100,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  pillSelected: { borderColor: Colors.primary, backgroundColor: Colors.primaryDim },
  label: { fontSize: 15, color: Colors.textSecondary, fontWeight: '500' },
  labelSelected: { color: Colors.primary, fontWeight: '700' },
});
