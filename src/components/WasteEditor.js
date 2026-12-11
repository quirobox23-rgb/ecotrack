import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { WASTE, colors } from '../theme';
import { fmtKg } from '../format';
import { Chip } from './ui';

const STEP = 0.5;

function Stepper({ value, onMinus, onPlus, label, fmt }) {
  return (
    <View style={st.stepper}>
      <Pressable hitSlop={6} onPress={onMinus} accessibilityRole="button" accessibilityLabel={`Quitar ${label}`} style={[st.step, !value && { opacity: 0.35 }]}>
        <Ionicons name="remove" size={22} color={colors.forest} />
      </Pressable>
      <Text style={[st.value, value > 0 && { color: colors.ink }]} accessibilityLabel={`${label}: ${value ? fmt(value) : 'nada'}`}>
        {value ? fmt(value) : '—'}
      </Text>
      <Pressable hitSlop={6} onPress={onPlus} accessibilityRole="button" accessibilityLabel={`Añadir ${label}`} style={st.step}>
        <Ionicons name="add" size={22} color={colors.forest} />
      </Pressable>
    </View>
  );
}

/**
 * What was collected: weight per category (measured or estimated) and,
 * optionally, a count of common items, which makes the data comparable
 * between places.
 * value = { waste: {cat: kg}, items: {item: n}, kgMethod: 'estimated'|'scale' }
 */
export default function WasteEditor({ value, onChange }) {
  const { waste = {}, items = {}, kgMethod = 'estimated' } = value;
  const [open, setOpen] = useState(null);
  const setKg = (k, d) => {
    const v = Math.max(0, Math.round(((waste[k] || 0) + d) * 10) / 10);
    const next = { ...waste, [k]: v };
    if (!v) delete next[k];
    onChange({ ...value, waste: next });
  };
  const setCount = (k, d) => {
    const v = Math.max(0, (items[k] || 0) + d);
    const next = { ...items, [k]: v };
    if (!v) delete next[k];
    onChange({ ...value, items: next });
  };
  const totalKg = Object.values(waste).reduce((a, b) => a + b, 0);
  const totalItems = Object.values(items).reduce((a, b) => a + b, 0);

  return (
    <View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 4 }}>
        <Chip label="Peso estimado" active={kgMethod === 'estimated'} onPress={() => onChange({ ...value, kgMethod: 'estimated' })} />
        <Chip label="Pesado en báscula" icon="scale-balance" mci active={kgMethod === 'scale'} onPress={() => onChange({ ...value, kgMethod: 'scale' })} />
      </View>
      {WASTE.map((w) => {
        const counted = w.items.reduce((s, i) => s + (items[i.key] || 0), 0);
        const isOpen = open === w.key;
        return (
          <View key={w.key} style={st.block}>
            <View style={st.row}>
              <Pressable
                style={st.left}
                disabled={!w.items.length}
                onPress={() => setOpen(isOpen ? null : w.key)}
                accessibilityRole="button"
                accessibilityLabel={`${w.label}${w.items.length ? '. Contar objetos' : ''}`}
                accessibilityState={{ expanded: isOpen }}
              >
                <View style={st.icon}><MaterialCommunityIcons name={w.icon} size={20} color={colors.forest} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={st.label}>{w.label}</Text>
                  {w.items.length > 0 && (
                    <Text style={st.sub}>{counted ? `${counted} objetos contados` : 'Toca para contar objetos'}</Text>
                  )}
                </View>
              </Pressable>
              <Stepper value={waste[w.key] || 0} label={`peso de ${w.label}`} fmt={fmtKg} onMinus={() => setKg(w.key, -STEP)} onPlus={() => setKg(w.key, STEP)} />
            </View>
            {isOpen &&
              w.items.map((i) => (
                <View key={i.key} style={st.itemRow}>
                  <Text style={st.itemLabel}>{i.label}</Text>
                  <Stepper value={items[i.key] || 0} label={i.label} fmt={(n) => `${n}`} onMinus={() => setCount(i.key, -1)} onPlus={() => setCount(i.key, 1)} />
                </View>
              ))}
          </View>
        );
      })}
      <Text style={st.total}>
        Total: {fmtKg(totalKg)}{kgMethod === 'scale' ? ' (báscula)' : ' (estimado)'}{totalItems ? ` · ${totalItems} objetos` : ''}
      </Text>
    </View>
  );
}

const st = StyleSheet.create({
  block: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line, paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 52 },
  left: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  icon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginRight: 10, backgroundColor: colors.mint },
  label: { fontSize: 15, color: colors.ink, fontWeight: '600' },
  sub: { fontSize: 12, color: colors.muted, marginTop: 1 },
  stepper: { flexDirection: 'row', alignItems: 'center' },
  step: { width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  value: { width: 58, textAlign: 'center', fontWeight: '700', color: colors.muted, fontSize: 15 },
  itemRow: { flexDirection: 'row', alignItems: 'center', paddingLeft: 46, minHeight: 50 },
  itemLabel: { flex: 1, fontSize: 14, color: colors.ink },
  total: { textAlign: 'right', marginTop: 10, fontWeight: '700', color: colors.forest },
});
