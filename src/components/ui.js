import { useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { colors } from '../theme';
import { initials } from '../format';

export function Card({ style, children }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function SectionTitle({ children, right }) {
  return (
    <View style={s.sectionRow}>
      <Text style={s.section}>{children}</Text>
      {right}
    </View>
  );
}

export function Stat({ value, label, color = colors.ink, small }) {
  return (
    <View style={s.stat}>
      <Text style={[s.statValue, small && { fontSize: 18 }, { color }]}>{value}</Text>
      <Text style={s.statLabel}>{label}</Text>
    </View>
  );
}

export function Button({ title, onPress, icon, kind = 'primary', style, disabled, label }) {
  const bg = { primary: colors.forest, leaf: colors.leaf, ghost: 'transparent', danger: colors.coral, light: colors.mint, onDark: 'transparent' }[kind];
  const fg = kind === 'ghost' || kind === 'light' ? colors.forest : '#fff';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label || title}
      accessibilityState={{ disabled: !!disabled }}
      hitSlop={6}
      style={({ pressed }) => [
        s.btn,
        { backgroundColor: bg, opacity: disabled ? 0.4 : pressed ? 0.85 : 1 },
        kind === 'ghost' && { borderWidth: 1.5, borderColor: colors.line },
        kind === 'onDark' && { borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.45)' },
        style,
      ]}
    >
      {icon && <Ionicons name={icon} size={20} color={fg} style={title ? { marginRight: 8 } : null} />}
      {title ? <Text style={[s.btnText, { color: fg }]}>{title}</Text> : null}
    </Pressable>
  );
}

export function Chip({ label, active, onPress, icon, mci }) {
  const fg = active ? '#fff' : colors.forest;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!active }}
      style={[s.chip, active && { backgroundColor: colors.forest, borderColor: colors.forest }]}
    >
      {icon && (mci ? <MaterialCommunityIcons name={icon} size={16} color={fg} /> : <Ionicons name={icon} size={15} color={fg} />)}
      <Text style={[s.chipText, { color: fg }, icon && { marginLeft: 6 }]}>{label}</Text>
    </Pressable>
  );
}

/**
 * A button that has to be held for a moment, for actions that are easy to
 * hit by mistake with gloves or on the move (like ending an activity).
 */
export function HoldButton({ title, icon, onDone, color = colors.coral, style, ms = 900 }) {
  const prog = useRef(new Animated.Value(0)).current;
  const [holding, setHolding] = useState(false);
  const anim = useRef(null);
  const start = () => {
    setHolding(true);
    anim.current = Animated.timing(prog, { toValue: 1, duration: ms, useNativeDriver: false });
    anim.current.start(({ finished }) => {
      setHolding(false);
      prog.setValue(0);
      if (finished) onDone();
    });
  };
  const cancel = () => anim.current?.stop();
  const width = prog.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });
  return (
    <Pressable
      onPressIn={start}
      onPressOut={cancel}
      accessibilityRole="button"
      accessibilityLabel={`${title}. Mantén pulsado`}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={onDone}
      style={[s.btn, { backgroundColor: color, overflow: 'hidden' }, style]}
    >
      <Animated.View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width, backgroundColor: 'rgba(0,0,0,0.25)' }} />
      {icon && <Ionicons name={icon} size={20} color="#fff" style={{ marginRight: 8 }} />}
      <View>
        <Text style={[s.btnText, { color: '#fff' }]}>{title}</Text>
        <Text style={{ color: '#fff', fontSize: 11, opacity: 0.9 }}>{holding ? 'Sigue pulsando…' : 'Mantén pulsado'}</Text>
      </View>
    </Pressable>
  );
}

export function Badge({ label, color, soft }) {
  return (
    <View style={[s.badge, { backgroundColor: soft }]}>
      <View style={[s.dot, { backgroundColor: color }]} />
      <Text style={[s.badgeText, { color }]}>{label}</Text>
    </View>
  );
}

export function Progress({ value, color = colors.leaf, height = 8 }) {
  return (
    <View style={[s.track, { height }]}>
      <View style={{ width: `${Math.min(100, Math.max(0, value * 100))}%`, backgroundColor: color, height, borderRadius: height }} />
    </View>
  );
}

const AVATAR_COLORS = ['#2F9E62', '#2F6FD6', '#C2577A', '#E39B2D', '#6A4C9C', '#1E4D3A'];
export function Avatar({ name, size = 40 }) {
  const n = name || '?';
  const c = AVATAR_COLORS[[...n].reduce((a, ch) => a + ch.charCodeAt(0), 0) % AVATAR_COLORS.length];
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#fff', fontWeight: '700', fontSize: size * 0.38 }}>{initials(n)}</Text>
    </View>
  );
}

export function IconButton({ icon, label, onPress, style, color = colors.ink, size = 24 }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={10} style={style}>
      <Ionicons name={icon} size={size} color={color} />
    </Pressable>
  );
}

export function Screen({ title, subtitle, insetsTop, children, right }) {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={[s.header, { paddingTop: insetsTop + 10 }]}>
        <View style={{ flex: 1 }}>
          <Text style={s.title} accessibilityRole="header">{title}</Text>
          {subtitle ? <Text style={s.subtitle}>{subtitle}</Text> : null}
        </View>
        {right}
      </View>
      {children}
    </View>
  );
}

export const s = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, marginBottom: 8 },
  section: { fontSize: 13, fontWeight: '700', color: colors.muted, letterSpacing: 0.8, textTransform: 'uppercase' },
  stat: { flex: 1, alignItems: 'center' },
  statValue: { fontSize: 22, fontWeight: '800' },
  statLabel: { fontSize: 13, color: colors.muted, marginTop: 2, textAlign: 'center' },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 48, paddingVertical: 14, paddingHorizontal: 18, borderRadius: 14 },
  btnText: { fontSize: 16, fontWeight: '700' },
  chip: { flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1.5, borderColor: colors.line, backgroundColor: '#fff', marginRight: 8, marginBottom: 8 },
  chipText: { fontSize: 14, fontWeight: '600' },
  badge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, alignSelf: 'flex-start' },
  dot: { width: 8, height: 8, borderRadius: 4, marginRight: 6 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  track: { backgroundColor: '#ECEAE3', borderRadius: 999, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 20, paddingBottom: 12 },
  title: { fontSize: 28, fontWeight: '800', color: colors.ink },
  subtitle: { fontSize: 14, color: colors.muted, marginTop: 2 },
});
