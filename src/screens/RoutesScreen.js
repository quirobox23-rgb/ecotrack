import { useState } from 'react';
import { FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import MapView, { Polygon, Polyline } from '../map';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useStore, useTotals } from '../store';
import { VERIFICATION, colors, envInfo, hazardInfo, itemInfo, typeInfo, wasteInfo } from '../theme';
import { Button, Card, Chip, IconButton, Screen, SectionTitle, Stat } from '../components/ui';
import { PhotoView } from '../components/PhotoPair';
import { fmtArea, fmtDate, fmtDist, fmtDur, fmtKg } from '../format';
import { regionFor, splitAtGaps, trimEnds } from '../geo';

export default function RoutesScreen({ onStart }) {
  const { state } = useStore();
  const { mine } = useTotals();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(null);
  const act = state.activities.find((a) => a.id === open);

  return (
    <Screen title="Mis rutas" subtitle="Historial de actividades" insetsTop={insets.top}>
      <FlatList
        data={state.activities}
        keyExtractor={(a) => a.id}
        contentContainerStyle={{ padding: 16, paddingTop: 4 }}
        ListHeaderComponent={
          <Card style={{ flexDirection: 'row' }}>
            <Stat value={fmtDist(mine.distanceM)} label="Recorrido" color={colors.route} small />
            <Stat value={fmtArea(mine.cleanedM2)} label="Limpiado" color={colors.leaf} small />
            <Stat value={fmtKg(mine.wasteKg)} label="Recogido" color={colors.forest} small />
          </Card>
        }
        ListEmptyComponent={
          <Card style={{ alignItems: 'center', paddingVertical: 28 }}>
            <MaterialCommunityIcons name="map-marker-path" size={42} color={colors.leaf} />
            <Text style={st.emptyTitle}>Aún no hay rutas</Text>
            <Text style={st.emptyText}>Sal a caminar, correr o pasear al perro. Si recoges algo por el camino, mejor.</Text>
            <Button title="Empezar actividad" icon="play" onPress={() => onStart({})} style={{ marginTop: 14, alignSelf: 'stretch' }} />
          </Card>
        }
        renderItem={({ item: a }) => {
          const t = typeInfo(a.type);
          const zone = state.zones.find((z) => z.id === a.zoneId);
          return (
            <Pressable onPress={() => setOpen(a.id)}>
              <Card>
                <View style={st.row}>
                  <View style={st.icon}><MaterialCommunityIcons name={t.icon} size={22} color={colors.forest} /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={st.title}>{t.label}{zone ? ` · ${zone.name}` : ''}</Text>
                    <Text style={st.meta}>
                      {fmtDate(a.date)}
                      {a.routeMode ? ` · ${a.routeMode === 'circular' ? 'Circular' : 'Lineal'}` : ''}
                      {a.demo ? ' · demo' : ''}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color={colors.muted} />
                </View>
                <View style={[st.row, { marginTop: 12 }]}>
                  <Metric icon="footsteps" color={colors.route} value={fmtDist(a.distanceM)} />
                  <Metric icon="time" color={colors.muted} value={fmtDur(a.durationS)} />
                  <Metric icon="leaf" color={colors.leaf} value={fmtArea(a.cleaned?.areaM2 || 0)} />
                  <Metric icon="trash" color={colors.forest} value={fmtKg(a.wasteKg || 0)} />
                </View>
              </Card>
            </Pressable>
          );
        }}
      />
      {act && <ActivityDetail activity={act} onClose={() => setOpen(null)} />}
    </Screen>
  );
}

function Metric({ icon, color, value }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
      <Ionicons name={icon} size={15} color={color} />
      <Text style={{ marginLeft: 5, fontWeight: '700', color: colors.ink, fontSize: 13 }}>{value}</Text>
    </View>
  );
}

export function ActivityDetail({ activity: a, onClose }) {
  const insets = useSafeAreaInsets();
  const { state } = useStore();
  const [publicView, setPublicView] = useState(false);
  const trim = state.prefs?.privacyTrimM || 0;
  const pieces = splitAtGaps(a.route || []);
  const shown = publicView ? pieces.map((p) => trimEnds(p, trim)).filter((p) => p.length > 1) : pieces;
  const items = Object.entries(a.items || {});
  const V = VERIFICATION[a.verification || 'none'];
  const t = typeInfo(a.type);
  const all = [...(a.route || []), ...(a.cleaned?.polygons || []).flat(), ...(a.cleaned?.segments || []).flat()];
  const region = regionFor(all, 1.6);
  return (
    <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <View style={{ height: 300 }}>
          {region && (
            <MapView style={StyleSheet.absoluteFill} initialRegion={region}>
              {publicView && pieces.map((p, i) => <Polyline key={`g${i}`} coordinates={p} strokeColor="rgba(120,120,120,0.35)" strokeWidth={4} lineDashPattern={[4, 6]} />)}
              {shown.map((p, i) => <Polyline key={`r${i}`} coordinates={p} strokeColor={colors.route} strokeWidth={5} />)}
              {(a.cleaned?.segments || []).map((s, i) => (
                <Polyline key={i} coordinates={s} strokeColor="rgba(47,158,98,0.75)" strokeWidth={12} lineCap="round" />
              ))}
              {(a.cleaned?.polygons || []).map((p, i) => (
                <Polygon key={i} coordinates={p} fillColor="rgba(47,158,98,0.35)" strokeColor={colors.leaf} strokeWidth={2} />
              ))}
            </MapView>
          )}
          <IconButton icon="close" label="Cerrar" onPress={onClose} style={[st.close, { top: insets.top + 10 }]} />
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24 }}>
          <Text style={st.h1} accessibilityRole="header">{t.label}</Text>
          <Text style={st.meta}>
            {fmtDate(a.date)}{a.environment ? ` · ${envInfo(a.environment)?.label}` : ''}{a.participants > 1 ? ` · ${a.participants} personas` : ''}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 }}>
            {a.demo ? <Chip label="Demo: no cuenta" icon="easel" /> : <Chip label={V.label} icon="shield-checkmark" />}
            {(a.route || []).length > 1 && (
              <Chip label={publicView ? 'Así la ven los demás' : 'Ver como los demás'} icon="eye" active={publicView} onPress={() => setPublicView(!publicView)} />
            )}
          </View>
          {publicView && (
            <Text style={st.meta}>
              {trim ? `El principio y el final (${trim} m) quedan ocultos para proteger dónde vives.` : 'Has elegido mostrar la ruta completa. Puedes cambiarlo en Perfil.'}
            </Text>
          )}
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
            <Card style={[st.half, { borderTopColor: colors.route }]}>
              <Text style={st.label}>Ruta recorrida</Text>
              <Text style={st.big}>{fmtDist(a.distanceM)}</Text>
              <Text style={st.meta}>{fmtDur(a.durationS)} · +{a.elevationGainM || 0} m</Text>
            </Card>
            <Card style={[st.half, { borderTopColor: colors.leaf }]}>
              <Text style={st.label}>Superficie limpiada</Text>
              <Text style={st.big}>{fmtArea(a.cleaned?.areaM2 || 0)}</Text>
              <Text style={st.meta}>{a.cleaned?.method === 'drawn' ? 'Dibujada a mano' : a.cleaned?.method === 'spot' ? 'Estimación manual' : 'Estimada por GPS'}</Text>
            </Card>
          </View>
          {Object.keys(a.waste || {}).length > 0 && (
            <>
              <SectionTitle>Residuos · {fmtKg(a.wasteKg)}</SectionTitle>
              <Card>
                {Object.entries(a.waste).map(([k, v]) => (
                  <View key={k} style={[st.row, { paddingVertical: 5 }]}>
                    <MaterialCommunityIcons name={wasteInfo(k)?.icon || 'trash-can-outline'} size={18} color={colors.forest} />
                    <Text style={{ flex: 1, marginLeft: 10, color: colors.ink }}>{wasteInfo(k)?.label || k}</Text>
                    <Text style={{ fontWeight: '700', color: colors.ink }}>{fmtKg(v)}</Text>
                  </View>
                ))}
                <Text style={st.meta}>{a.kgMethod === 'scale' ? 'Pesado en báscula' : 'Peso estimado'}</Text>
              </Card>
            </>
          )}
          {items.length > 0 && (
            <>
              <SectionTitle>Objetos contados</SectionTitle>
              <Card>
                {items.map(([k, n]) => (
                  <View key={k} style={[st.row, { paddingVertical: 5 }]}>
                    <Text style={{ flex: 1, color: colors.ink }}>{itemInfo(k)?.label || k}</Text>
                    <Text style={{ fontWeight: '700', color: colors.ink }}>{n}</Text>
                  </View>
                ))}
              </Card>
            </>
          )}
          {(a.hazards || []).length > 0 && (
            <>
              <SectionTitle>Peligros avisados</SectionTitle>
              <Card>
                {a.hazards.map((h, i) => (
                  <View key={i} style={[st.row, { paddingVertical: 5 }]}>
                    <MaterialCommunityIcons name={hazardInfo(h.type).icon} size={18} color={colors.violet} />
                    <Text style={{ flex: 1, marginLeft: 10, color: colors.ink }}>{hazardInfo(h.type).label}</Text>
                  </View>
                ))}
              </Card>
            </>
          )}
          {(a.photos?.before || a.photos?.after) && (
            <>
              <SectionTitle>Antes y después</SectionTitle>
              <PhotoView photos={a.photos} />
            </>
          )}
          {a.note ? (
            <>
              <SectionTitle>Nota para quien llegue después</SectionTitle>
              <Card><Text style={{ color: colors.ink, fontSize: 15 }}>{a.note}</Text></Card>
            </>
          ) : null}
        </ScrollView>
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  icon: { width: 42, height: 42, borderRadius: 13, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  title: { fontSize: 16, fontWeight: '700', color: colors.ink },
  meta: { fontSize: 13, color: colors.muted, marginTop: 2 },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: colors.ink, marginTop: 10 },
  emptyText: { fontSize: 14, color: colors.muted, textAlign: 'center', marginTop: 6 },
  close: { position: 'absolute', left: 14, width: 42, height: 42, borderRadius: 21, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', elevation: 4 },
  h1: { fontSize: 26, fontWeight: '800', color: colors.ink },
  half: { flex: 1, borderTopWidth: 4 },
  label: { fontSize: 12, fontWeight: '700', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.6 },
  big: { fontSize: 24, fontWeight: '800', color: colors.ink, marginTop: 6 },
});
