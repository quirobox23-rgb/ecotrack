import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { colors } from '../theme';
import { Button } from './ui';

const TIPS = [
  { icon: 'hand-back-right-outline', text: 'Usa guantes resistentes y, si puedes, unas pinzas para recoger.' },
  { icon: 'needle', text: 'Nunca cojas jeringuillas ni cristales grandes con la mano. Márcalos como peligrosos.' },
  { icon: 'wall', text: 'No toques placas que parezcan fibrocemento (uralita): pueden tener amianto.' },
  { icon: 'flask-outline', text: 'No abras bidones ni envases con líquidos desconocidos.' },
  { icon: 'car-side', text: 'En cunetas y carreteras, ponte visible y no cruces sin mirar.' },
  { icon: 'phone-alert', text: 'Si hay fuego, un vertido o alguien herido, llama al 112.' },
];

/** Shown the first time someone starts cleaning or reports a clean-up. */
export default function SafetyGuide({ visible, onAccept }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onAccept}>
      <View style={st.backdrop}>
        <View style={st.card}>
          <ScrollView>
            <Text style={st.title} accessibilityRole="header">Antes de limpiar</Text>
            <Text style={st.sub}>Tu seguridad va primero. Lo que no sea seguro, déjalo marcado en el mapa.</Text>
            {TIPS.map((t) => (
              <View key={t.icon} style={st.row}>
                <View style={st.icon}><MaterialCommunityIcons name={t.icon} size={22} color={colors.forest} /></View>
                <Text style={st.text}>{t.text}</Text>
              </View>
            ))}
          </ScrollView>
          <Button title="Entendido" icon="checkmark" onPress={onAccept} style={{ marginTop: 14 }} />
        </View>
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 20 },
  card: { backgroundColor: '#fff', borderRadius: 22, padding: 20, maxHeight: '88%' },
  title: { fontSize: 22, fontWeight: '800', color: colors.ink },
  sub: { fontSize: 14, color: colors.muted, marginTop: 4, marginBottom: 10 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 7 },
  icon: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  text: { flex: 1, fontSize: 15, color: colors.ink, lineHeight: 20 },
});
