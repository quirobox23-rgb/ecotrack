import { useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, Polygon, Polyline } from '../map';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useStore, useTotals, weekly, zoneAgeDays, zoneCleanedM2, zoneStatus } from '../store';
import { VERIFICATION, colors, hazardInfo, STATUS, wasteInfo } from '../theme';
import { Avatar, Badge, Button, IconButton, Progress, Stat } from '../components/ui';
import { fmtArea, fmtDate, fmtKg, timeAgo, uid } from '../format';
import { regionFor, splitAtGaps } from '../geo';

// Each state also has its own line style, so it reads without colour too.
const STROKE = { clean: undefined, partial: [10, 6], pending: [3, 6] };
const STATUS_ICON = { clean: 'checkmark-circle', partial: 'ellipse-outline', pending: 'alert-circle' };

export default function MapScreen({ onStart, onReport }) {
  const { state, dispatch } = useStore();
  const { collective } = useTotals();
  const week = weekly(state);
  const insets = useSafeAreaInsets();
  const mapRef = useRef(null);
  const [zoneId, setZoneId] = useState(null);
  const [pointId, setPointId] = useState(null);
  const [layers, setLayers] = useState({ routes: true, mine: true, points: true });
  const [mapType, setMapType] = useState('standard');
  const [tilt, setTilt] = useState(false);
  const [center, setCenter] = useState(state.center);

  const MAP_TYPES = ['standard', 'satellite', Platform.OS === 'android' ? 'terrain' : 'hybrid'];
  const MAP_LABEL = { standard: 'Mapa', satellite: 'Satélite', terrain: 'Relieve', hybrid: 'Híbrido' };
  const cycleMapType = () => setMapType((t) => MAP_TYPES[(MAP_TYPES.indexOf(t) + 1) % MAP_TYPES.length]);
  const toggleTilt = () => {
    const next = !tilt;
    setTilt(next);
    mapRef.current?.animateCamera({ pitch: next ? 60 : 0, ...(next ? { zoom: 16.5 } : {}) }, { duration: 600 });
  };

  const zone = state.zones.find((z) => z.id === zoneId);
  const point = state.points.find((p) => p.id === pointId);
  const initial = useMemo(() => ({ ...state.center, latitudeDelta: 0.022, longitudeDelta: 0.022 }), []);
  const toggle = (k) => setLayers((l) => ({ ...l, [k]: !l[k] }));

  return (
    <View style={{ flex: 1 }}>
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        initialRegion={initial}
        showsUserLocation
        showsMyLocationButton={false}
        mapType={mapType}
        showsBuildings
        pitchEnabled
        showsCompass={false}
        toolbarEnabled={false}
        onRegionChangeComplete={(r) => r && setCenter({ latitude: r.latitude, longitude: r.longitude })}
        onPress={() => { setZoneId(null); setPointId(null); }}
        onLongPress={(e) => onReport(e.nativeEvent.coordinate)}
      >
        {state.zones.map((z) => {
          const stz = zoneStatus(z);
          return (
            <Polygon
              key={z.id}
              coordinates={z.polygon}
              fillColor={STATUS[stz].fill}
              strokeColor={STATUS[stz].color}
              strokeWidth={zoneId === z.id ? 4 : 2.5}
              lineDashPattern={STROKE[stz]}
              tappable
              onPress={() => { setPointId(null); setZoneId(z.id); }}
            />
          );
        })}
        {layers.routes &&
          state.communityRoutes.map((r) => (
            <Polyline key={r.id} coordinates={r.coords} strokeColor="rgba(47,111,214,0.6)" strokeWidth={3} lineDashPattern={[8, 6]} />
          ))}
        {layers.mine &&
          state.activities.filter((a) => !a.demo).slice(0, 10).flatMap((a) =>
            splitAtGaps(a.route || []).map((piece, i) => <Polyline key={`${a.id}-${i}`} coordinates={piece} strokeColor={colors.route} strokeWidth={4} />)
          )}
        {layers.points &&
          state.points
            .filter((p) => !p.cleaned && !p.demo)
            .map((p) => (
              <Marker
                key={p.id}
                coordinate={p.coord}
                pinColor={p.hazardous ? 'purple' : 'red'}
                onPress={(e) => { e.stopPropagation?.(); setZoneId(null); setPointId(p.id); }}
              />
            ))}
      </MapView>

      {/* Header + collective stats */}
      <View style={[st.top, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
        <View style={st.headerCard}>
          <View style={st.brandRow}>
            <View style={st.logo}>
              <MaterialCommunityIcons name="leaf" size={18} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={st.brand}>ECO TRACK</Text>
              <Text style={st.brandSub}>Mapa de tu entorno</Text>
            </View>
            <View style={st.live} accessible accessibilityLabel={`Esta semana ${week.thisWeek} de ${week.goal} salidas. Racha de ${week.streak} semanas`}>
              <MaterialCommunityIcons name="fire" size={15} color={week.streak ? colors.amber : colors.muted} />
              <Text style={st.liveText}> {week.thisWeek}/{week.goal} semana{week.streak ? ` · ${week.streak}🔥` : ''}</Text>
            </View>
          </View>
          <View style={st.statsRow}>
            <Stat value={collective.clean} label="Áreas limpias" color={colors.leaf} />
            <View style={st.sep} />
            <Stat value={collective.pending} label="Pendientes" color={colors.coral} />
            <View style={st.sep} />
            <Stat value={collective.participants} label="Participantes" color={colors.forest} />
          </View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingVertical: 8 }}>
          <Legend status="clean" />
          <Legend status="partial" />
          <Legend status="pending" />
          <LayerChip icon="git-network" label="Rutas comunidad" on={layers.routes} onPress={() => toggle('routes')} />
          <LayerChip icon="footsteps" label="Mis rutas" on={layers.mine} onPress={() => toggle('mine')} />
          <LayerChip icon="warning" label="Puntos sucios" on={layers.points} onPress={() => toggle('points')} />
        </ScrollView>
      </View>

      {!zone && !point && (
        <View style={[st.mapTools, { bottom: 104 }]}>
          <Tool icon="megaphone-outline" label="Reportar" onPress={() => onReport(center)} a11y="Reportar un punto sucio en el centro del mapa" />
          <Tool icon={mapType === 'standard' ? 'map-outline' : 'earth'} label={MAP_LABEL[mapType]} onPress={cycleMapType} a11y={`Tipo de mapa: ${MAP_LABEL[mapType]}`} />
          <Tool icon="cube-outline" label="3D" on={tilt} onPress={toggleTilt} a11y="Vista 3D" />
          <Tool icon="locate" label="Aquí" onPress={() => mapRef.current?.animateToRegion(initial, 500)} a11y="Volver a mi zona" />
        </View>
      )}

      {!zone && !point && (
        <View style={st.bottom}>
          <View style={{ flexDirection: 'row', gap: 10, alignSelf: 'stretch' }}>
            <Button title="Empezar actividad" icon="play" onPress={() => onStart({ quick: true })} style={[st.start, { flex: 1 }]} />
            <Button title="" label="Opciones de la actividad" icon="options" kind="light" onPress={() => onStart({})} style={[st.start, { paddingHorizontal: 18 }]} />
          </View>
        </View>
      )}

      {zone && (
        <ZoneSheet
          zone={zone}
          onClose={() => setZoneId(null)}
          onContinue={(continues) => onStart({ zoneId: zone.id, continues })}
          onFocus={() => mapRef.current?.animateToRegion(regionFor(zone.polygon, 2.5), 400)}
        />
      )}
      {point && (
        <PointSheet point={point} onClose={() => setPointId(null)} onClean={() => { dispatch({ type: 'CLEAN_POINT', id: point.id }); setPointId(null); }} />
      )}
    </View>
  );
}

function Legend({ status }) {
  const S = STATUS[status];
  return (
    <View style={st.legend}>
      <Ionicons name={STATUS_ICON[status]} size={16} color={S.color} />
      <Text style={[st.legendText, { marginLeft: 5 }]}>{S.label}</Text>
    </View>
  );
}

function LayerChip({ icon, label, on, onPress }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel={label} style={[st.legend, on && { backgroundColor: colors.forest }]}>
      <Ionicons name={icon} size={15} color={on ? '#fff' : colors.forest} />
      <Text style={[st.legendText, { marginLeft: 6 }, on && { color: '#fff' }]}>{label}</Text>
    </Pressable>
  );
}

function Tool({ icon, label, on, onPress, a11y }) {
  return (
    <Pressable style={[st.tool, on && { backgroundColor: colors.forest }]} onPress={onPress} accessibilityRole="button" accessibilityLabel={a11y} accessibilityState={on != null ? { selected: on } : undefined}>
      <Ionicons name={icon} size={22} color={on ? '#fff' : colors.forest} />
      <Text style={[st.toolText, on && { color: '#fff' }]}>{label}</Text>
    </Pressable>
  );
}

function ZoneSheet({ zone, onClose, onContinue, onFocus }) {
  const { state, dispatch } = useStore();
  const status = zoneStatus(zone);
  const S = STATUS[status];
  const pct = Math.min(1, zoneCleanedM2(zone) / zone.areaM2);
  const age = zoneAgeDays(zone);
  const fading = age != null && age > 14 && status !== 'pending';
  const event = state.events.filter((e) => e.zoneId === zone.id && new Date(e.date) > new Date()).sort((a, b) => new Date(a.date) - new Date(b.date))[0];
  // The most recent note left by someone else, to pick up from.
  const handover = zone.history.find((h) => h.note && h.user !== state.user.name);
  const going = event?.going.includes(state.user.name);

  return (
    <View style={st.sheet}>
      <View style={st.sheetHead}>
        <View style={{ flex: 1 }}>
          <Text style={st.sheetTitle} accessibilityRole="header">{zone.name}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6, flexWrap: 'wrap' }}>
            <Badge label={S.label} color={S.color} soft={S.soft} />
            <Text style={st.meta}>  {fmtArea(zone.areaM2)} · {age == null ? 'nunca limpiada' : age === 0 ? 'limpiada hoy' : `última limpieza hace ${age} días`}</Text>
          </View>
        </View>
        <IconButton icon="scan" label="Acercar a la zona" color={colors.muted} onPress={onFocus} style={{ marginRight: 16 }} />
        <IconButton icon="close" label="Cerrar" color={colors.muted} onPress={onClose} />
      </View>
      <Progress value={pct} color={S.color} />
      <Text style={st.meta}>{Math.round(pct * 100)} % de la superficie limpiada</Text>
      {fading && <Text style={[st.meta, { color: colors.amber, fontWeight: '700' }]}>Se está volviendo a ensuciar: hace falta una vuelta.</Text>}

      {event && (
        <View style={st.event}>
          <MaterialCommunityIcons name="calendar-clock" size={20} color={colors.forest} />
          <View style={{ flex: 1, marginLeft: 8 }}>
            <Text style={st.eventTitle}>{event.title}</Text>
            <Text style={st.meta}>{fmtDate(event.date)} · {event.going.length} van</Text>
          </View>
          <Button title={going ? 'Vas' : 'Voy'} kind={going ? 'light' : 'leaf'} onPress={() => dispatch({ type: 'TOGGLE_GOING', id: event.id })} style={{ paddingVertical: 8, paddingHorizontal: 14 }} />
        </View>
      )}

      <Text style={st.histTitle}>Historial de intervenciones</Text>
      <ScrollView style={{ maxHeight: 150 }}>
        {zone.history.length === 0 && <Text style={st.meta}>Nadie ha limpiado aquí todavía. ¿Te animas a ser la primera persona?</Text>}
        {zone.history.map((h) => {
          const V = VERIFICATION[h.verification || 'none'];
          return (
            <View key={h.id} style={st.hist}>
              <Avatar name={h.user} size={32} />
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={st.histMain}>
                  <Text style={{ fontWeight: '700' }}>{h.user}</Text> limpió {fmtArea(h.areaM2)}
                  {h.wasteKg ? ` · ${fmtKg(h.wasteKg)}` : ''}
                </Text>
                <Text style={st.meta}>
                  {timeAgo(h.date)} · <Text style={{ color: V.color }}>{V.label}</Text>
                  {h.continues ? ` · tomó el relevo de ${h.continues.user}` : ''}
                </Text>
                {h.note ? <Text style={st.note}>“{h.note}”</Text> : null}
              </View>
              {!h.mine && (
                <Pressable
                  onPress={() => dispatch({ type: 'THANK', zoneId: zone.id, entryId: h.id })}
                  accessibilityRole="button"
                  accessibilityLabel={`Dar las gracias a ${h.user}`}
                  hitSlop={8}
                  style={st.thanks}
                >
                  <Ionicons name={h.thankedByMe ? 'heart' : 'heart-outline'} size={20} color={colors.coral} />
                  <Text style={st.thanksText}>{h.thanks || 0}</Text>
                </Pressable>
              )}
            </View>
          );
        })}
      </ScrollView>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
        {handover && status !== 'clean' ? (
          <Button
            title={`Tomo el relevo de ${handover.user.split(' ')[0]}`}
            icon="hand-left"
            kind="leaf"
            onPress={() => onContinue({ entryId: handover.id, user: handover.user })}
            style={{ flex: 1 }}
          />
        ) : (
          <Button title={status === 'clean' ? 'Mantener limpia' : 'Limpiar aquí'} icon="play" kind="leaf" onPress={() => onContinue(null)} style={{ flex: 1 }} />
        )}
      </View>
    </View>
  );
}

function PointSheet({ point, onClose, onClean }) {
  const { state, dispatch } = useStore();
  const items = Object.entries(point.waste || {});
  const event = state.events.find((e) => e.pointId === point.id && new Date(e.date) > new Date());
  const going = event?.going.includes(state.user.name);
  const askHelp = () => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    d.setHours(18, 0, 0, 0);
    dispatch({
      type: 'ADD_EVENT',
      event: { id: uid(), groupId: null, zoneId: null, pointId: point.id, title: 'Ayuda para retirar residuos', date: d.toISOString(), needs: ['Guantes', 'Sacos', '2 personas'], going: [state.user.name], organizer: state.user.name, help: true, mine: true },
    });
  };
  return (
    <View style={st.sheet}>
      <View style={st.sheetHead}>
        <View style={{ flex: 1 }}>
          <Text style={st.sheetTitle} accessibilityRole="header">{point.hazardous ? hazardInfo(point.hazardType).label : 'Punto sucio'}</Text>
          <Text style={st.meta}>Avisado por {point.user} · {timeAgo(point.date)}</Text>
        </View>
        <IconButton icon="close" label="Cerrar" color={colors.muted} onPress={onClose} />
      </View>
      {point.hazardous && (
        <View style={st.hazard}>
          <Ionicons name="warning" size={18} color={colors.violet} />
          <Text style={st.hazardText}>Residuo peligroso: no lo toques. Necesita retirada especializada; avisa al ayuntamiento. Si hay riesgo inmediato, llama al 112.</Text>
        </View>
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 }}>
        {items.map(([k, v]) => (
          <View key={k} style={st.wasteTag}>
            <MaterialCommunityIcons name={wasteInfo(k)?.icon || 'trash-can-outline'} size={14} color={colors.forest} />
            <Text style={st.wasteTagText}> {wasteInfo(k)?.label || k} · ~{fmtKg(v)}</Text>
          </View>
        ))}
      </View>
      {point.note ? <Text style={[st.note, { marginTop: 8 }]}>“{point.note}”</Text> : null}
      {event && (
        <View style={st.event}>
          <MaterialCommunityIcons name="account-group" size={20} color={colors.forest} />
          <View style={{ flex: 1, marginLeft: 8 }}>
            <Text style={st.eventTitle}>{event.title}</Text>
            <Text style={st.meta}>{fmtDate(event.date)} · {event.going.length} van · {event.needs.join(', ')}</Text>
          </View>
          <Button title={going ? 'Vas' : 'Me apunto'} kind={going ? 'light' : 'leaf'} onPress={() => dispatch({ type: 'TOGGLE_GOING', id: event.id })} style={{ paddingVertical: 8, paddingHorizontal: 12 }} />
        </View>
      )}
      {!point.hazardous && (
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
          <Button title="Lo he limpiado" icon="checkmark-circle" kind="leaf" onPress={onClean} style={{ flex: 1 }} />
          {!event && <Button title="Pedir ayuda" icon="people" kind="light" onPress={askHelp} style={{ flex: 1 }} />}
        </View>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  top: { position: 'absolute', left: 12, right: 12, top: 0 },
  headerCard: { backgroundColor: 'rgba(255,255,255,0.97)', borderRadius: 20, padding: 14, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 12, elevation: 4 },
  brandRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  logo: { width: 34, height: 34, borderRadius: 11, backgroundColor: colors.forest, alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  brand: { fontSize: 18, fontWeight: '900', color: colors.forest, letterSpacing: 1.5 },
  brandSub: { fontSize: 13, color: colors.muted },
  live: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.amberSoft, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  liveText: { fontSize: 13, fontWeight: '700', color: colors.forest },
  statsRow: { flexDirection: 'row', alignItems: 'center' },
  sep: { width: 1, height: 30, backgroundColor: colors.line },
  legend: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.96)', borderRadius: 999, paddingHorizontal: 12, minHeight: 40, marginRight: 6 },
  legendText: { fontSize: 14, fontWeight: '600', color: colors.forest },
  mapTools: { position: 'absolute', right: 14, gap: 8 },
  tool: { width: 60, minHeight: 54, paddingVertical: 6, borderRadius: 16, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', elevation: 4, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 8 },
  toolText: { fontSize: 11, fontWeight: '700', color: colors.forest, marginTop: 2 },
  bottom: { position: 'absolute', left: 16, right: 16, bottom: 16, alignItems: 'center' },
  start: { paddingVertical: 17, borderRadius: 18, elevation: 6, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 10 },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18, paddingBottom: 18, elevation: 12, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 16 },
  sheetHead: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 12 },
  sheetTitle: { fontSize: 21, fontWeight: '800', color: colors.ink },
  meta: { fontSize: 13, color: colors.muted, marginTop: 4 },
  event: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.mint, borderRadius: 14, padding: 10, marginTop: 10 },
  eventTitle: { fontSize: 15, fontWeight: '700', color: colors.ink },
  histTitle: { fontSize: 13, fontWeight: '700', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 14, marginBottom: 6 },
  hist: { flexDirection: 'row', paddingVertical: 6, alignItems: 'flex-start' },
  histMain: { fontSize: 15, color: colors.ink },
  note: { fontSize: 14, color: colors.forest, fontStyle: 'italic', marginTop: 3 },
  thanks: { alignItems: 'center', paddingHorizontal: 6, minWidth: 44, minHeight: 44, justifyContent: 'center' },
  thanksText: { fontSize: 12, color: colors.muted, fontWeight: '700' },
  hazard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#EFE8F7', borderRadius: 12, padding: 10 },
  hazardText: { marginLeft: 8, color: colors.violet, fontWeight: '600', flex: 1 },
  wasteTag: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.mint, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, marginRight: 6, marginBottom: 6 },
  wasteTagText: { fontSize: 13, color: colors.forest, fontWeight: '600' },
});
