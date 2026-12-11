import { Modal, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { BADGES, useStore, weekly } from '../store';
import { STATUS, colors, typeInfo } from '../theme';
import { fmtArea, fmtDist, fmtKg } from '../format';
import { Button, Progress } from './ui';

/** Shown right after saving: what changed on the map thanks to you. */
export default function Achievement({ onClose }) {
  const { state, dispatch } = useStore();
  const r = state.lastResult;
  if (!r) return null;
  const a = state.activities.find((x) => x.id === r.activityId);
  if (!a) return null;
  const week = weekly(state);
  const badges = BADGES.filter((b) => r.newBadges?.includes(b.key));
  const improved = r.before && r.after && r.before !== r.after && ['pending', 'partial', 'clean'].indexOf(r.after) > ['pending', 'partial', 'clean'].indexOf(r.before);
  const items = Object.values(a.items || {}).reduce((x, y) => x + y, 0);

  const headline = a.demo
    ? 'Actividad de demostración'
    : improved
    ? `${r.zoneName} ya está ${STATUS[r.after].label.toLowerCase()}`
    : r.isNew
    ? 'Has abierto una zona nueva'
    : a.cleaned?.areaM2
    ? '¡Gracias por limpiar!'
    : '¡Buena salida!';

  const share = () => {
    const parts = [`He hecho ${typeInfo(a.type).label.toLowerCase()} con ECO TRACK`];
    if (a.distanceM) parts.push(`${fmtDist(a.distanceM)} recorridos`);
    if (a.cleaned?.areaM2) parts.push(`${fmtArea(a.cleaned.areaM2)} limpiados`);
    if (a.wasteKg) parts.push(`${fmtKg(a.wasteKg)} de residuos recogidos`);
    Share.share({ message: `${parts.join(', ')}${r.zoneName ? ` en ${r.zoneName}` : ''}. 🌱` }).catch(() => {});
  };
  const close = () => { dispatch({ type: 'CLEAR_RESULT' }); onClose?.(); };

  return (
    <Modal visible animationType="fade" onRequestClose={close}>
      <ScrollView style={{ backgroundColor: colors.forest }} contentContainerStyle={st.wrap}>
        <View style={st.medal}>
          <MaterialCommunityIcons name={a.demo ? 'presentation' : improved ? 'map-check' : 'leaf'} size={46} color={colors.forest} />
        </View>
        <Text style={st.title} accessibilityRole="header">{headline}</Text>
        {a.demo && <Text style={st.sub}>No cuenta en el mapa ni en tus estadísticas.</Text>}
        {!a.demo && improved && (
          <View style={st.change}>
            <Text style={[st.pill, { backgroundColor: STATUS[r.before].soft, color: STATUS[r.before].color }]}>{STATUS[r.before].label}</Text>
            <Ionicons name="arrow-forward" size={20} color="#fff" style={{ marginHorizontal: 10 }} />
            <Text style={[st.pill, { backgroundColor: STATUS[r.after].soft, color: STATUS[r.after].color }]}>{STATUS[r.after].label}</Text>
          </View>
        )}
        {!a.demo && r.newM2 > 0 && <Text style={st.sub}>Has limpiado {fmtArea(r.newM2)} que nadie había cubierto todavía en {r.zoneName}.</Text>}

        <View style={st.stats}>
          <S v={fmtDist(a.distanceM)} l="Recorrido" />
          <S v={fmtArea(a.cleaned?.areaM2 || 0)} l="Limpiado" />
          <S v={items ? `${items}` : fmtKg(a.wasteKg || 0)} l={items ? 'Objetos' : 'Recogido'} />
        </View>

        {!a.demo && (
          <View style={st.box}>
            <Text style={st.boxTitle}>Esta semana: {week.thisWeek} de {week.goal} salidas</Text>
            <Progress value={week.thisWeek / week.goal} color={colors.amber} height={10} />
            <Text style={st.boxSub}>{week.streak ? `Racha de ${week.streak} ${week.streak === 1 ? 'semana' : 'semanas'} cumpliendo tu objetivo.` : week.thisWeek >= week.goal ? '¡Objetivo cumplido!' : `Te ${week.goal - week.thisWeek === 1 ? 'falta 1 salida' : `faltan ${week.goal - week.thisWeek} salidas`} para cumplir el objetivo.`}</Text>
          </View>
        )}

        {badges.length > 0 && (
          <View style={st.box}>
            <Text style={st.boxTitle}>Nueva insignia</Text>
            {badges.map((b) => (
              <View key={b.key} style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}>
                <View style={st.badgeIc}><MaterialCommunityIcons name={b.icon} size={22} color={colors.forest} /></View>
                <Text style={{ color: '#fff', fontSize: 16, fontWeight: '700', marginLeft: 10 }}>{b.label}</Text>
              </View>
            ))}
          </View>
        )}

        <Button title="Compartir" icon="share-social" kind="light" onPress={share} style={{ alignSelf: 'stretch', marginTop: 22 }} />
        <Button title="Seguir" kind="onDark" onPress={close} style={{ alignSelf: 'stretch', marginTop: 10 }} />
      </ScrollView>
    </Modal>
  );
}

function S({ v, l }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text style={{ color: '#fff', fontSize: 24, fontWeight: '800' }}>{v}</Text>
      <Text style={{ color: '#CFE6D9', fontSize: 13, marginTop: 2 }}>{l}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { padding: 24, paddingTop: 80, alignItems: 'center', minHeight: '100%' },
  medal: { width: 96, height: 96, borderRadius: 48, backgroundColor: '#E2F3E9', alignItems: 'center', justifyContent: 'center' },
  title: { color: '#fff', fontSize: 28, fontWeight: '800', textAlign: 'center', marginTop: 18 },
  sub: { color: '#D8EEE1', fontSize: 15, textAlign: 'center', marginTop: 8, lineHeight: 21 },
  change: { flexDirection: 'row', alignItems: 'center', marginTop: 14 },
  pill: { fontWeight: '800', fontSize: 15, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999, overflow: 'hidden' },
  stats: { flexDirection: 'row', alignSelf: 'stretch', marginTop: 26, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 18, paddingVertical: 16 },
  box: { alignSelf: 'stretch', backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 18, padding: 16, marginTop: 12 },
  boxTitle: { color: '#fff', fontWeight: '700', fontSize: 16, marginBottom: 10 },
  boxSub: { color: '#D8EEE1', fontSize: 13, marginTop: 8 },
  badgeIc: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#E2F3E9', alignItems: 'center', justifyContent: 'center' },
});
