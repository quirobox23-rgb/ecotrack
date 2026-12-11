import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useStore, useTotals, weekly } from '../store';
import { BADGES, earnedBadges, nextBadge } from '../badges';
import { colors, WASTE } from '../theme';
import { Avatar, Button, Card, Chip, Progress, Screen, SectionTitle, Stat } from '../components/ui';
import { fmtArea, fmtDist, fmtDur, fmtKg } from '../format';
import { activitiesCsv, mapGeoJson } from '../exportData';
import { shareText } from '../files';

export default function ProfileScreen() {
  const { state, dispatch, resetDemo } = useStore();
  const { mine, collective } = useTotals();
  const insets = useSafeAreaInsets();
  const [name, setName] = useState(state.user.name);
  const maxWaste = Math.max(1, ...Object.values(mine.byWaste));
  const week = weekly(state);
  const earned = earnedBadges(state);
  const next = nextBadge(state);
  const prefs = state.prefs;
  const setPrefs = (p) => dispatch({ type: 'SET_PREFS', prefs: p });

  const exportCsv = () => shareText('ecotrack-actividades.csv', activitiesCsv(state), 'text/csv').catch(() => Alert.alert('No se pudo exportar'));
  const exportGeo = () => shareText('ecotrack-mapa.geojson', mapGeoJson(state), 'application/geo+json').catch(() => Alert.alert('No se pudo exportar'));

  return (
    <Screen title="Perfil" subtitle="Tus datos y los del barrio" insetsTop={insets.top}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 4, paddingBottom: 40 }}>
        <Card style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Avatar name={name} size={60} />
          <View style={{ flex: 1, marginLeft: 14 }}>
            <TextInput
              value={name}
              onChangeText={setName}
              onEndEditing={() => dispatch({ type: 'UPDATE_USER', user: { name: name.trim() || 'Tú' } })}
              style={st.name}
              placeholder="Tu nombre"
              accessibilityLabel="Tu nombre"
            />
            <Text style={st.meta}>{state.following.length} siguiendo · {state.joinedGroups.length} grupos</Text>
          </View>
          <Ionicons name="create-outline" size={20} color={colors.muted} />
        </Card>

        <Card style={{ backgroundColor: colors.amberSoft }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <MaterialCommunityIcons name="fire" size={30} color={week.streak ? colors.amber : colors.muted} />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={st.big}>{week.streak ? `Racha de ${week.streak} ${week.streak === 1 ? 'semana' : 'semanas'}` : 'Empieza tu racha'}</Text>
              <Text style={st.meta}>Esta semana: {week.thisWeek} de {week.goal} salidas</Text>
            </View>
          </View>
          <View style={{ marginTop: 10 }}><Progress value={week.thisWeek / week.goal} color={colors.amber} height={10} /></View>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10, flexWrap: 'wrap' }}>
            <Text style={[st.meta, { marginRight: 8, marginTop: 0, marginBottom: 8 }]}>Objetivo semanal:</Text>
            {[1, 2, 3, 5].map((n) => <Chip key={n} label={`${n}`} active={week.goal === n} onPress={() => setPrefs({ weeklyGoal: n })} />)}
          </View>
        </Card>

        <SectionTitle>Mis estadísticas</SectionTitle>
        <View style={st.grid}>
          <Tile icon="map-marker-path" label="Actividades" value={mine.count} />
          <Tile icon="shoe-print" label="Recorrido" value={fmtDist(mine.distanceM)} color={colors.route} />
          <Tile icon="broom" label="Superficie limpiada" value={fmtArea(mine.cleanedM2)} color={colors.leaf} />
          <Tile icon="delete-variant" label={mine.items ? `Residuos · ${mine.items} objetos` : 'Residuos'} value={fmtKg(mine.wasteKg)} />
        </View>
        <Text style={st.meta}>Tiempo en movimiento: {fmtDur(mine.durationS)}</Text>

        {Object.keys(mine.byWaste).length > 0 && (
          <>
            <SectionTitle>Qué has recogido</SectionTitle>
            <Card>
              {WASTE.filter((w) => mine.byWaste[w.key]).map((w) => (
                <View key={w.key} style={{ marginBottom: 10 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                    <Text style={{ color: colors.ink }}>{w.label}</Text>
                    <Text style={{ fontWeight: '700', color: colors.ink }}>{fmtKg(mine.byWaste[w.key])}</Text>
                  </View>
                  <Progress value={mine.byWaste[w.key] / maxWaste} color={colors.leaf} height={6} />
                </View>
              ))}
            </Card>
          </>
        )}

        <SectionTitle>Insignias · {earned.length} de {BADGES.length}</SectionTitle>
        <Card>
          {earned.length > 0 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              {earned.map((b) => (
                <View key={b.key} style={{ alignItems: 'center', width: 72 }}>
                  <View style={st.badge}><MaterialCommunityIcons name={b.icon} size={26} color={colors.forest} /></View>
                  <Text style={st.badgeText}>{b.label}</Text>
                </View>
              ))}
            </View>
          ) : (
            <Text style={st.meta}>Tu primera salida ya te da una insignia.</Text>
          )}
          {next && (
            <View style={st.next}>
              <MaterialCommunityIcons name={next.icon} size={22} color={colors.forest} />
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={{ fontWeight: '700', color: colors.ink }}>Próxima: {next.label}</Text>
                <View style={{ marginTop: 6 }}><Progress value={next.ratio} height={6} /></View>
              </View>
            </View>
          )}
        </Card>

        <SectionTitle>Estadísticas colectivas</SectionTitle>
        <Card>
          <View style={{ flexDirection: 'row' }}>
            <Stat value={collective.clean} label="Zonas limpias" color={colors.leaf} small />
            <Stat value={collective.partial} label="A medias" color={colors.amber} small />
            <Stat value={collective.openPoints} label="Avisos abiertos" color={colors.violet} small />
          </View>
          <View style={{ flexDirection: 'row', marginTop: 16 }}>
            <Stat value={fmtArea(collective.cleanedM2)} label="Superficie limpiada" small />
            <Stat value={fmtKg(collective.wasteKg)} label="Recogidos" small />
            <Stat value={collective.participants} label="Participantes" small />
          </View>
        </Card>

        <SectionTitle>Privacidad</SectionTitle>
        <Card>
          <Text style={st.label}>Ocultar el principio y el final de mis rutas</Text>
          <Text style={st.meta}>Así nadie puede saber dónde vives por tus rutas.</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 }}>
            {[0, 200, 500].map((m) => <Chip key={m} label={m ? `${m} m` : 'No ocultar'} active={prefs.privacyTrimM === m} onPress={() => setPrefs({ privacyTrimM: m })} />)}
          </View>
          <Text style={st.meta}>Las fotos se guardan sin la ubicación que llevan dentro.</Text>
        </Card>

        <SectionTitle>Datos abiertos</SectionTitle>
        <Card>
          <Text style={st.meta}>Descarga tus limpiezas para una asociación o tu ayuntamiento. Sin rutas exactas: solo la zona aproximada.</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
            <Button title="CSV" icon="download" kind="light" onPress={exportCsv} style={{ flex: 1 }} />
            <Button title="Mapa (GeoJSON)" icon="map" kind="light" onPress={exportGeo} style={{ flex: 1 }} />
          </View>
        </Card>

        <SectionTitle>Presentaciones</SectionTitle>
        <Card style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Text style={st.label}>Modo presentación</Text>
            <Text style={st.meta}>Muestra «Modo demo» al empezar una actividad, para enseñar la app sin moverte.</Text>
          </View>
          <Switch value={prefs.presentation} onValueChange={(v) => setPrefs({ presentation: v })} trackColor={{ true: colors.leaf }} accessibilityLabel="Modo presentación" />
        </Card>

        <Button
          title="Reiniciar datos de prueba"
          icon="refresh"
          kind="ghost"
          style={{ marginTop: 12 }}
          onPress={() =>
            Alert.alert('¿Reiniciar?', 'Se borran tus actividades y se vuelve a crear el mapa de ejemplo alrededor de tu ubicación.', [
              { text: 'Cancelar', style: 'cancel' },
              { text: 'Reiniciar', style: 'destructive', onPress: resetDemo },
            ])
          }
        />
      </ScrollView>
    </Screen>
  );
}

function Tile({ icon, label, value, color = colors.forest }) {
  return (
    <Card style={st.tile}>
      <MaterialCommunityIcons name={icon} size={22} color={color} />
      <Text style={[st.tileValue, { color: colors.ink }]}>{value}</Text>
      <Text style={st.meta}>{label}</Text>
    </Card>
  );
}

const st = StyleSheet.create({
  name: { fontSize: 22, fontWeight: '800', color: colors.ink, padding: 0 },
  big: { fontSize: 18, fontWeight: '800', color: colors.ink },
  label: { fontSize: 16, fontWeight: '700', color: colors.ink },
  meta: { fontSize: 13, color: colors.muted, marginTop: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  tile: { width: '48.5%' },
  tileValue: { fontSize: 22, fontWeight: '800', marginTop: 8 },
  badge: { width: 54, height: 54, borderRadius: 27, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontSize: 11, color: colors.ink, textAlign: 'center', marginTop: 6 },
  next: { flexDirection: 'row', alignItems: 'center', marginTop: 14, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
});
