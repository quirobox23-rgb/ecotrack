import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { colors } from '../theme';
import { Button } from './ui';

const CARDS = [
  { icon: 'map-marker-radius', title: 'Tu entorno, en un mapa', text: 'Verde: limpio. Ámbar: a medias. Rojo: esperando a alguien. Toca una zona para ver quién la ha limpiado y qué dejó dicho.' },
  { icon: 'shoe-print', title: 'Sal como siempre', text: 'Camina, corre o pasea al perro. Si recoges algo, pulsa «Estoy limpiando»: guardamos aparte tu ruta y lo que de verdad limpias.' },
  { icon: 'bullhorn', title: 'Avisa de lo que veas', text: 'Usa el botón «Reportar» o mantén pulsado el mapa para marcar basura o un residuo peligroso. Así quien pase después sabe qué hay.' },
  { icon: 'crosshairs-gps', title: 'Tu ubicación', text: 'La usamos para dibujar tus rutas y el mapa de tu zona, solo mientras usas la app. El principio y el final de tus rutas no se muestran a nadie, para proteger dónde vives.', last: true },
];

/** First launch: what the app does, and why it asks for location before asking. */
export default function Onboarding({ onDone }) {
  const insets = useSafeAreaInsets();
  const [i, setI] = useState(0);
  const [busy, setBusy] = useState(false);
  const c = CARDS[i];
  return (
    <View style={[st.wrap, { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 24 }]}>
      <Text style={st.brand}>ECO TRACK</Text>
      <View style={st.card}>
        <View style={st.icon}><MaterialCommunityIcons name={c.icon} size={52} color={colors.forest} /></View>
        <Text style={st.title} accessibilityRole="header">{c.title}</Text>
        <Text style={st.text}>{c.text}</Text>
      </View>
      <View style={st.dots}>
        {CARDS.map((_, k) => <View key={k} style={[st.dot, k === i && st.dotOn]} />)}
      </View>
      {c.last ? (
        <Button
          title={busy ? 'Preparando tu mapa…' : 'Activar ubicación y empezar'}
          icon="navigate"
          kind="light"
          disabled={busy}
          onPress={async () => { setBusy(true); await onDone(); }}
          style={{ alignSelf: 'stretch' }}
        />
      ) : (
        <Button title="Siguiente" kind="light" onPress={() => setI(i + 1)} style={{ alignSelf: 'stretch' }} />
      )}
      {i > 0 && !busy && <Button title="Atrás" kind="onDark" onPress={() => setI(i - 1)} style={{ alignSelf: 'stretch', marginTop: 10 }} />}
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.forest, paddingHorizontal: 24, alignItems: 'center' },
  brand: { color: '#fff', fontSize: 20, fontWeight: '900', letterSpacing: 3 },
  card: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  icon: { width: 110, height: 110, borderRadius: 55, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center', marginBottom: 26 },
  title: { color: '#fff', fontSize: 28, fontWeight: '800', textAlign: 'center' },
  text: { color: '#D8EEE1', fontSize: 17, lineHeight: 25, textAlign: 'center', marginTop: 14 },
  dots: { flexDirection: 'row', gap: 8, marginBottom: 20 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.35)' },
  dotOn: { backgroundColor: '#fff', width: 22 },
});
