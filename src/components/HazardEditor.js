import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { HAZARDS, colors } from '../theme';
import { Chip } from './ui';

/** Pick the kind of hazardous waste. It's never weighed or collected. */
export default function HazardEditor({ value, onChange }) {
  return (
    <View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {HAZARDS.map((h) => (
          <Chip key={h.key} label={h.label} icon={h.icon} mci active={value === h.key} onPress={() => onChange(value === h.key ? null : h.key)} />
        ))}
      </View>
      <View style={st.warn}>
        <Ionicons name="warning" size={18} color={colors.violet} />
        <Text style={st.warnText}>
          No lo toques ni lo muevas. Se marcará en el mapa con su ubicación exacta para avisar al servicio que corresponda. Si hay
          riesgo inmediato (fuego, vertido, una persona herida), llama al 112.
        </Text>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  warn: { flexDirection: 'row', backgroundColor: '#EFE8F7', borderRadius: 12, padding: 12, marginTop: 4 },
  warnText: { flex: 1, marginLeft: 8, color: colors.violet, fontSize: 13, lineHeight: 18 },
});
