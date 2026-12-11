import { useEffect, useReducer, useRef, useState } from 'react';
import { Alert, AppState, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import MapView, { Marker, Polygon, Polyline } from '../map';
import * as Location from 'expo-location';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { clearDraft, saveDraft, useStore } from '../store';
import { detachTracking, startTracking, stopTracking, takeQueued } from '../tracking';
import { ACTIVITY_TYPES, ENVIRONMENTS, colors, hazardInfo } from '../theme';
import { Button, Card, Chip, HoldButton, IconButton, SectionTitle } from '../components/ui';
import WasteEditor from '../components/WasteEditor';
import HazardEditor from '../components/HazardEditor';
import PhotoPair from '../components/PhotoPair';
import SafetyGuide from '../components/SafetyGuide';
import {
  MAX_CLEAN_RATE_M2_PER_MIN, SWEEP_WIDTH_M, centroid, dist, downsample, estimateCleaned, offset, pathLength, polygonArea, regionFor, splitAtGaps,
} from '../geo';
import { fmtArea, fmtDist, fmtDur, uid } from '../format';
import { success, tap } from '../haptics';

const SPEED = { walk: 1.35, dog: 1.1, run: 2.9, bike: 5.5, hike: 1.15 }; // demo m/s
const MAX_ACCURACY_M = 20; // readings less precise than this are ignored
const GAP_S = 30; // no fix for this long: the route is cut instead of joined

export default function ActivityScreen({ options, onClose, onSaved }) {
  const { state, dispatch } = useStore();
  const insets = useSafeAreaInsets();
  const prefs = state.prefs;
  const draft = options.draft;
  const zone = (options.zoneId || draft?.zoneId) ? state.zones.find((z) => z.id === (options.zoneId || draft?.zoneId)) : null;
  const continues = options.continues || draft?.continues || null;

  const resume = !!(options.resume && draft);
  const [phase, setPhase] = useState(resume ? 'live' : draft ? 'summary' : 'setup'); // setup | live | summary
  const [type, setType] = useState(draft?.type || prefs.type);
  const [routeMode, setRouteMode] = useState(draft?.routeMode || prefs.routeMode);
  const [destination, setDestination] = useState(draft?.destination || null);
  const [demo, setDemo] = useState(draft?.demo || false);
  // The browser preview can't use GPS, so it simulates the walk (and, unlike
  // "Modo demo", it counts, so the preview shows the whole flow).
  const simulate = demo || Platform.OS === 'web';
  const [paused, setPaused] = useState(resume ? !!draft.paused : false);
  const [cleaning, setCleaning] = useState(resume ? !!draft.cleaning : false);
  const [gpsMode, setGpsMode] = useState(null); // background | foreground
  const [elapsed, setElapsed] = useState(draft?.elapsed || 0);
  const [follow, setFollowState] = useState(true);
  const [showSafety, setShowSafety] = useState(false);
  const [, rerender] = useReducer((x) => x + 1, 0);

  const followRef = useRef(true);
  const setFollow = (v) => { followRef.current = v; setFollowState(v); };
  const route = useRef(draft?.route || []);
  const segments = useRef(draft?.segments || []);
  const hazards = useRef(draft?.hazards || []);
  const gain = useRef(draft?.gain || 0);
  // Time spent cleaning, counted from timestamps (timers stop with the screen off).
  const cleanClock = useRef({ acc: draft?.cleaningS || 0, since: null });
  const cleaningS = { get current() { const c = cleanClock.current; return Math.round(c.acc + (c.since ? (Date.now() - c.since) / 1000 : 0)); } };
  const altBase = useRef(null);
  const lastFixAt = useRef(0);
  const pausedRef = useRef(resume ? !!draft.paused : false);
  const cleaningRef = useRef(resume ? !!draft.cleaning : false);
  const startedAt = useRef(draft?.startedAt || null);
  const clock = useRef({ acc: draft?.elapsed || 0, since: null });
  const sub = useRef(null);
  const timers = useRef([]);
  const mapRef = useRef(null);

  // summary state
  const [drawMode, setDrawMode] = useState(false);
  const [manual, setManual] = useState(draft?.manual || []);
  const [collected, setCollected] = useState({ waste: {}, items: {}, kgMethod: 'estimated' });
  const [photos, setPhotos] = useState({});
  const [note, setNote] = useState('');
  const [env, setEnv] = useState(null);
  const [people, setPeople] = useState(1);
  const [hazardTypes, setHazardTypes] = useState({});

  useEffect(() => {
    if (options.quick) start();
    else if (resume) resumeRecording();
    else if (draft) takeQueued().then((q) => {
      mergeQueued(q);
      stopTracking();
      // Count the time the phone kept recording after the app closed.
      const lastT = route.current[route.current.length - 1]?.t;
      if (draft.phase === 'live' && !draft.paused && draft.savedAt && lastT > draft.savedAt) {
        clock.current.acc += (lastT - draft.savedAt) / 1000;
        setElapsed(clock.current.acc);
      }
      snapshot({ phase: 'summary' });
    });
    // Save the activity whenever the app goes to the background.
    const appSub = AppState.addEventListener('change', (s) => {
      if (s !== 'active' && phaseRef.current === 'live') snapshot();
    });
    return () => { appSub.remove(); stopSensors(); };
  }, []);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  // Points the phone kept recording while the app's screen was closed.
  function mergeQueued(q) {
    if (!lastFixAt.current) lastFixAt.current = route.current[route.current.length - 1]?.t || 0;
    const lastT = route.current[route.current.length - 1]?.t || 0;
    q.filter((p) => p.t > lastT && (p.accuracy || 0) <= MAX_ACCURACY_M).forEach((p) => addPoint(p, p.accuracy, true));
    rerender();
  }

  async function resumeRecording() {
    const gone = draft.savedAt ? Math.max(0, (Date.now() - draft.savedAt) / 1000) : 0;
    clock.current = draft.paused ? { acc: (draft.elapsed || 0) + 0, since: null } : { acc: (draft.elapsed || 0) + gone, since: Date.now() };
    if (draft.cleaning && !draft.paused) cleanClock.current = { acc: (draft.cleaningS || 0) + gone, since: Date.now() };
    mergeQueued(await takeQueued());
    timers.current.push(setInterval(() => setElapsed(currentElapsed()), 1000));
    await beginGps();
    snapshot();
  }

  async function beginGps() {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Sin ubicación', 'ECO TRACK necesita la ubicación para registrar tu ruta. Puedes activarla en los ajustes del teléfono.');
      return false;
    }
    const mode = await startTracking((p) => {
      if ((p.accuracy || 0) > MAX_ACCURACY_M) return;
      addPoint(p, p.accuracy);
    });
    setGpsMode(mode);
    return true;
  }

  function snapshot(extra = {}) {
    saveDraft({
      type, routeMode, destination, demo, zoneId: zone?.id, continues,
      startedAt: startedAt.current, elapsed: currentElapsed(),
      route: route.current, segments: segments.current, hazards: hazards.current,
      gain: gain.current, cleaningS: cleaningS.current,
      phase: 'live', paused: pausedRef.current, cleaning: cleaningRef.current, savedAt: Date.now(), ...extra,
    });
  }

  function currentElapsed() {
    const c = clock.current;
    return c.acc + (c.since ? (Date.now() - c.since) / 1000 : 0);
  }

  function stopSensors(keepGps = false) {
    sub.current?.remove?.();
    sub.current = null;
    timers.current.forEach(clearInterval);
    timers.current = [];
    if (keepGps) detachTracking();
    else stopTracking();
  }

  function addPoint(p, accuracy = 0, quiet = false) {
    if (pausedRef.current) return;
    const r = route.current;
    const last = r[r.length - 1];
    const now = p.t || Date.now();
    p = { latitude: p.latitude, longitude: p.longitude, altitude: p.altitude, t: now };
    // Standing still while picking things up makes GPS readings wander:
    // ignore moves smaller than the reading's own uncertainty.
    if (last && dist(last, p) < Math.max(3, accuracy * 0.6)) return;
    if (last && (gapNext.current || (lastFixAt.current && (now - lastFixAt.current) / 1000 > GAP_S))) p = { ...p, gap: true };
    gapNext.current = false;
    lastFixAt.current = now;
    if (p.altitude != null) {
      if (altBase.current == null || p.altitude < altBase.current) altBase.current = p.altitude;
      else if (p.altitude - altBase.current >= 3) {
        gain.current += p.altitude - altBase.current;
        altBase.current = p.altitude;
      }
    }
    r.push(p);
    if (cleaningRef.current) segments.current[segments.current.length - 1].push(p);
    if (r.length % 10 === 0) snapshot();
    if (quiet) return;
    if (followRef.current && mapRef.current && AppState.currentState === 'active') mapRef.current.animateCamera({ center: p }, { duration: 400 });
    rerender();
  }

  async function start() {
    startedAt.current = new Date().toISOString();
    clock.current = { acc: 0, since: Date.now() };
    timers.current.push(setInterval(() => setElapsed(currentElapsed()), 1000));
    if (simulate) {
      let p = { ...(zone ? centroid(zone.polygon) : state.center), altitude: 650 };
      let heading = Math.random() * Math.PI * 2;
      let i = 0;
      const origin = p;
      const target = routeMode === 'linear' ? destination : null;
      addPoint(p);
      timers.current.push(
        setInterval(() => {
          if (pausedRef.current) return;
          i++;
          heading += (Math.random() - 0.5) * (cleaningRef.current ? 1.6 : 0.5);
          const goal = target || (routeMode === 'circular' && i > 90 ? origin : null);
          if (goal && !cleaningRef.current) {
            const want = Math.atan2(goal.latitude - p.latitude, (goal.longitude - p.longitude) * Math.cos((p.latitude * Math.PI) / 180));
            heading = want + (Math.random() - 0.5) * 0.4;
          }
          const step = SPEED[type] * 2 * (cleaningRef.current ? 0.4 : 1);
          const q = offset(p, Math.cos(heading) * step, Math.sin(heading) * step);
          p = { ...q, altitude: p.altitude + Math.sin(i / 12) * 1.6 };
          addPoint(p);
        }, 1000)
      );
    } else if (!(await beginGps())) {
      stopSensors();
      return;
    }
    dispatch({ type: 'SET_PREFS', prefs: { type, routeMode } });
    setPhase('live');
    snapshot();
  }

  function togglePause() {
    const c = clock.current;
    if (!paused) {
      c.acc += (Date.now() - c.since) / 1000;
      c.since = null;
      if (cleaningRef.current) toggleCleaning();
    } else {
      c.since = Date.now();
      // The first point after a pause starts a new piece of route.
      gapNext.current = true;
    }
    pausedRef.current = !paused;
    setPaused(!paused);
    tap();
  }
  const gapNext = useRef(false);

  function toggleCleaning() {
    if (!cleaningRef.current && !prefs.safetyAck) {
      setShowSafety(true);
      return;
    }
    const on = !cleaningRef.current;
    cleaningRef.current = on;
    stopCleanClock();
    if (on) cleanClock.current.since = Date.now();
    if (on) {
      const last = route.current[route.current.length - 1];
      segments.current.push(last ? [last] : []);
    }
    setCleaning(on);
    tap();
  }

  function markHazard() {
    const last = route.current[route.current.length - 1];
    if (!last) return;
    hazards.current.push({ coord: { latitude: last.latitude, longitude: last.longitude } });
    success();
    rerender();
    Alert.alert('Peligro marcado', 'Lo hemos guardado aquí. Al terminar indicas qué es. No lo toques.');
  }

  function stopCleanClock() {
    const c = cleanClock.current;
    if (c.since) c.acc += (Date.now() - c.since) / 1000;
    c.since = null;
  }

  function finish() {
    stopCleanClock();
    const c = clock.current;
    if (c.since) c.acc += (Date.now() - c.since) / 1000;
    c.since = null;
    setElapsed(c.acc);
    stopSensors();
    cleaningRef.current = false;
    setCleaning(false);
    setPhase('summary');
    snapshot({ phase: 'summary' });
    success();
  }

  const distanceM = pathLength(route.current);
  const estimate = estimateCleaned(segments.current);
  const maxByTime = Math.round((cleaningS.current / 60) * MAX_CLEAN_RATE_M2_PER_MIN) + 100;
  const gpsArea = Math.min(estimate.areaM2, maxByTime);
  const drawnArea = manual.length >= 3 ? Math.round(polygonArea(manual)) : 0;
  const drawnCapped = drawnArea ? Math.min(drawnArea, Math.max(maxByTime, 300)) : 0;
  const cleanedArea = drawnArea ? drawnCapped : gpsArea;
  const pts = route.current;
  const last = pts[pts.length - 1];
  const first = pts[0];
  const toStart = first && last ? dist(first, last) : 0;
  const loopClosed = distanceM > 200 && toStart < 40;
  const toDest = destination && last ? dist(last, destination) : null;
  const arrived = toDest != null && toDest < 30;

  function save() {
    const wasteKg = Math.round(Object.values(collected.waste).reduce((a, b) => a + b, 0) * 10) / 10;
    const cleanedSegs = segments.current.filter((s) => s.length > 1).map((s) => s.map((p) => ({ latitude: p.latitude, longitude: p.longitude })));
    const hasEvidence = photos.before && photos.after && (cleanedSegs.length || drawnArea);
    const activity = {
      id: uid(),
      type,
      date: startedAt.current,
      durationS: Math.round(elapsed),
      cleaningS: cleaningS.current,
      distanceM: Math.round(distanceM),
      elevationGainM: Math.round(gain.current),
      route: downsample(pts.map((p) => ({ latitude: p.latitude, longitude: p.longitude, ...(p.gap ? { gap: true } : {}) }))),
      cleaned: {
        areaM2: cleanedArea,
        method: drawnArea ? 'drawn' : 'gps',
        segments: cleanedSegs,
        polygons: drawnArea ? [manual] : estimate.hulls,
      },
      waste: collected.waste,
      items: collected.items,
      kgMethod: collected.kgMethod,
      wasteKg,
      environment: env,
      participants: people,
      photos,
      note,
      hazards: hazards.current.map((h, i) => ({ ...h, type: hazardTypes[i] || 'other' })),
      verification: hasEvidence ? 'evidence' : 'none',
      zoneId: zone?.id,
      continues,
      demo,
      routeMode,
      destination: routeMode === 'linear' ? destination : null,
      loopClosed: routeMode === 'circular' ? loopClosed : undefined,
    };
    dispatch({ type: 'ADD_ACTIVITY', activity });
    clearDraft();
    onSaved(activity);
  }

  function close() {
    if (phase === 'setup') return onClose();
    Alert.alert('¿Descartar actividad?', 'Se perderá la ruta registrada.', [
      { text: 'Seguir', style: 'cancel' },
      { text: 'Descartar', style: 'destructive', onPress: () => { stopSensors(); clearDraft(); onClose(); } },
    ]);
  }

  const region = regionFor(pts.length ? pts : zone ? zone.polygon : [state.center], 1.8) || {
    ...state.center, latitudeDelta: 0.01, longitudeDelta: 0.01,
  };
  const pieces = splitAtGaps(pts);

  return (
    <Modal visible animationType="slide" onRequestClose={close} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        {/* Map */}
        <View style={{ height: phase === 'summary' ? 300 : phase === 'live' ? '52%' : 260 }}>
          <MapView
            ref={mapRef}
            style={StyleSheet.absoluteFill}
            initialRegion={region}
            showsUserLocation={!simulate}
            onPanDrag={() => follow && setFollow(false)}
            onPress={(e) => {
              if (drawMode) setManual((m) => [...m, e.nativeEvent.coordinate]);
              else if (phase === 'setup' && routeMode === 'linear') setDestination(e.nativeEvent.coordinate);
            }}
          >
            {zone && <Polygon coordinates={zone.polygon} strokeColor={colors.amber} fillColor="rgba(227,155,45,0.15)" strokeWidth={2} />}
            {pieces.map((piece, i) => <Polyline key={`o${i}`} coordinates={piece} strokeColor="#FFFFFF" strokeWidth={8} />)}
            {pieces.map((piece, i) => <Polyline key={`r${i}`} coordinates={piece} strokeColor={colors.route} strokeWidth={5} />)}
            {segments.current.map((s, i) =>
              s.length > 1 ? <Polyline key={i} coordinates={s} strokeColor="rgba(47,158,98,0.8)" strokeWidth={12} lineCap="round" /> : null
            )}
            {!drawnArea && estimate.hulls.map((h, i) => <Polygon key={`h${i}`} coordinates={h} fillColor="rgba(47,158,98,0.3)" strokeColor={colors.leaf} strokeWidth={1} />)}
            {manual.length >= 2 && <Polygon coordinates={manual} fillColor="rgba(47,158,98,0.35)" strokeColor={colors.forest} strokeWidth={2} />}
            {first && <Marker coordinate={first} pinColor="green" />}
            {routeMode === 'linear' && destination && <Marker coordinate={destination} pinColor="blue" />}
            {hazards.current.map((h, i) => <Marker key={`z${i}`} coordinate={h.coord} pinColor="purple" />)}
          </MapView>
          <IconButton icon="close" label="Cerrar" onPress={close} style={[st.close, { top: insets.top + 10 }]} />
          {phase === 'live' && !follow && (
            <IconButton
              icon="navigate"
              label="Seguir mi posición"
              color={colors.forest}
              onPress={() => { setFollow(true); last && mapRef.current?.animateCamera({ center: last }); }}
              style={[st.close, { top: insets.top + 10, left: undefined, right: 14 }]}
            />
          )}
          {phase !== 'setup' && (
            <View style={st.mapLegend}>
              <View style={[st.lg, { backgroundColor: colors.route }]} /><Text style={st.lgText}>Ruta recorrida</Text>
              <View style={[st.lg, { backgroundColor: colors.leaf, marginLeft: 12, height: 8 }]} /><Text style={st.lgText}>Superficie limpiada</Text>
            </View>
          )}
        </View>

        {phase === 'setup' && (
          <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 20 }}>
            <Text style={st.h1} accessibilityRole="header">Nueva actividad</Text>
            {zone && (
              <Text style={st.sub}>
                {continues ? 'Tomas el relevo' : 'Continuarás el trabajo'} en <Text style={{ fontWeight: '700' }}>{zone.name}</Text>
              </Text>
            )}
            <SectionTitle>¿Qué vas a hacer?</SectionTitle>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {ACTIVITY_TYPES.map((t) => (
                <Chip key={t.key} label={t.label} icon={t.icon} mci active={type === t.key} onPress={() => setType(t.key)} />
              ))}
            </View>
            <SectionTitle>Tipo de ruta</SectionTitle>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              <Chip label="Circular" icon="repeat" active={routeMode === 'circular'} onPress={() => setRouteMode('circular')} />
              <Chip label="Lineal" icon="arrow-forward" active={routeMode === 'linear'} onPress={() => setRouteMode('linear')} />
            </View>
            <Text style={st.sub}>
              {routeMode === 'circular'
                ? 'Sales y vuelves al mismo punto. Te avisamos cuando cierres el círculo.'
                : destination
                ? 'Destino marcado. Toca el mapa para cambiarlo.'
                : 'De A a B. Toca el mapa de arriba para marcar tu destino (opcional).'}
            </Text>
            <Card style={{ marginTop: 12 }}>
              <Text style={st.p}>
                Tu ruta se registra con el GPS. Cuando te pares a recoger, pulsa <Text style={{ fontWeight: '700' }}>Estoy limpiando</Text>: así
                la superficie limpiada se guarda aparte de los kilómetros recorridos. Mantén la app abierta mientras grabas.
              </Text>
            </Card>
            {prefs.presentation && (
              <View style={st.demoRow}>
                <View style={{ flex: 1 }}>
                  <Text style={st.demoTitle}>Modo demo</Text>
                  <Text style={st.sub}>Simula un paseo sin moverte. No cuenta en el mapa ni en tus estadísticas.</Text>
                </View>
                <Switch value={demo} onValueChange={setDemo} trackColor={{ true: colors.leaf }} accessibilityLabel="Modo demo" />
              </View>
            )}
            <Button title="Empezar" icon="play" onPress={start} style={{ marginTop: 16, paddingVertical: 18 }} />
          </ScrollView>
        )}

        {phase === 'live' && (
          <View style={{ flex: 1, padding: 16, paddingBottom: insets.bottom + 12 }}>
            <View style={st.liveStats} accessible accessibilityLabel={`Tiempo ${fmtDur(elapsed)}, distancia ${fmtDist(distanceM)}`}>
              <Big label="Tiempo" value={fmtDur(elapsed)} />
              <Big label="Distancia" value={fmtDist(distanceM)} />
              <Big label="Desnivel +" value={`${Math.round(gain.current)} m`} />
            </View>
            {gpsMode === 'foreground' && (
              <View style={[st.routeInfo, { backgroundColor: colors.amberSoft }]} accessibilityRole="alert">
                <Ionicons name="warning" size={20} color={colors.ink} />
                <Text style={st.routeInfoText}>En este móvil la ruta solo se graba con la app abierta. No bloquees la pantalla.</Text>
              </View>
            )}
            {gpsMode === 'background' && !pts.length && (
              <View style={st.routeInfo}>
                <Ionicons name="lock-closed" size={18} color={colors.forest} />
                <Text style={st.routeInfoText}>Buscando señal GPS… Puedes bloquear el móvil: la ruta se sigue grabando.</Text>
              </View>
            )}
            <View style={[st.routeInfo, (loopClosed || arrived) && { backgroundColor: colors.mint }]}>
              <Ionicons name={loopClosed || arrived ? 'checkmark-circle' : routeMode === 'circular' ? 'repeat' : 'arrow-forward'} size={20} color={colors.forest} />
              <Text style={st.routeInfoText}>
                {routeMode === 'circular'
                  ? loopClosed ? '¡Ruta circular completada!' : `Circular · vuelta al inicio: ${fmtDist(toStart)}`
                  : arrived ? '¡Has llegado al destino!'
                  : toDest != null ? `Lineal · hasta el destino: ${fmtDist(toDest)}` : 'Ruta lineal (sin destino marcado)'}
              </Text>
              {demo && <Text style={st.demoTag}>DEMO</Text>}
            </View>
            <Pressable
              onPress={toggleCleaning}
              disabled={paused}
              accessibilityRole="switch"
              accessibilityState={{ checked: cleaning, disabled: paused }}
              accessibilityLabel="Estoy limpiando"
              style={[st.cleanBtn, cleaning && st.cleanOn, paused && { opacity: 0.4 }]}
            >
              <MaterialCommunityIcons name="broom" size={30} color={cleaning ? '#fff' : colors.leaf} />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={[st.cleanTitle, cleaning && { color: '#fff' }]}>{cleaning ? 'Limpiando…' : 'Estoy limpiando'}</Text>
                <Text style={[st.cleanSub, cleaning && { color: '#E2F3E9' }]}>
                  Superficie: {fmtArea(gpsArea)}{cleaning ? ' · pulsa al terminar' : ''}
                </Text>
              </View>
              <Ionicons name={cleaning ? 'stop-circle' : 'play-circle'} size={34} color={cleaning ? '#fff' : colors.leaf} />
            </Pressable>
            <Pressable onPress={markHazard} style={st.hazardBtn} accessibilityRole="button" accessibilityLabel="Marcar residuo peligroso aquí">
              <MaterialCommunityIcons name="alert-octagon" size={20} color={colors.violet} />
              <Text style={st.hazardText}>Peligro aquí{hazards.current.length ? ` (${hazards.current.length})` : ''}</Text>
            </Pressable>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 'auto' }}>
              <Button title={paused ? 'Reanudar' : 'Pausa'} icon={paused ? 'play' : 'pause'} kind="ghost" onPress={togglePause} style={{ flex: 1 }} />
              <HoldButton title="Terminar" icon="stop" onDone={finish} style={{ flex: 1 }} />
            </View>
          </View>
        )}

        {phase === 'summary' && (
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24 }} keyboardShouldPersistTaps="handled">
            {draft && (
              <Card style={{ backgroundColor: colors.amberSoft }}>
                <Text style={st.p}>Hemos recuperado una actividad que no llegaste a guardar. Revísala y guárdala.</Text>
              </Card>
            )}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Card style={[st.half, { borderTopColor: colors.route }]}>
                <Text style={st.cardLabel}>Ruta recorrida</Text>
                <Text style={st.cardBig}>{fmtDist(distanceM)}</Text>
                <Text style={st.cardMeta}>{fmtDur(elapsed)} · +{Math.round(gain.current)} m</Text>
                <Text style={st.cardMeta}>{routeMode === 'circular' ? (loopClosed ? 'Circular ✓' : 'Circular (sin cerrar)') : 'Lineal'}</Text>
              </Card>
              <Card style={[st.half, { borderTopColor: colors.leaf }]}>
                <Text style={st.cardLabel}>Superficie limpiada</Text>
                <Text style={st.cardBig}>{fmtArea(cleanedArea)}</Text>
                <Text style={st.cardMeta}>{drawnArea ? 'Dibujada a mano' : `Estimada por GPS (${SWEEP_WIDTH_M} m de barrido)`}</Text>
                <Text style={st.cardMeta}>{fmtDur(cleaningS.current)} limpiando</Text>
              </Card>
            </View>
            {drawnArea > drawnCapped && (
              <Card style={{ backgroundColor: colors.amberSoft }}>
                <Text style={st.p}>
                  Has dibujado {fmtArea(drawnArea)}, pero en {fmtDur(cleaningS.current)} limpiando no da tiempo a tanto. Contamos {fmtArea(drawnCapped)}.
                </Text>
              </Card>
            )}

            <Card>
              <Text style={st.p}>¿La estimación no encaja? Dibuja en el mapa el área que has limpiado tocando sus esquinas.</Text>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                <Button
                  title={drawMode ? 'Listo' : manual.length ? 'Seguir dibujando' : 'Dibujar superficie'}
                  icon={drawMode ? 'checkmark' : 'create'}
                  kind={drawMode ? 'leaf' : 'light'}
                  onPress={() => setDrawMode(!drawMode)}
                  style={{ flex: 1, paddingVertical: 10 }}
                />
                {manual.length > 0 && <Button title="" label="Deshacer último punto" icon="arrow-undo" kind="ghost" onPress={() => setManual((m) => m.slice(0, -1))} style={{ paddingVertical: 10 }} />}
                {manual.length > 0 && <Button title="" label="Borrar dibujo" icon="trash" kind="ghost" onPress={() => setManual([])} style={{ paddingVertical: 10 }} />}
              </View>
              {drawMode && <Text style={[st.cardMeta, { marginTop: 8 }]}>{manual.length} puntos · toca el mapa para añadir</Text>}
            </Card>

            <SectionTitle>¿Dónde has limpiado?</SectionTitle>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {ENVIRONMENTS.map((e) => <Chip key={e.key} label={e.label} active={env === e.key} onPress={() => setEnv(env === e.key ? null : e.key)} />)}
            </View>
            <Card style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={[st.p, { flex: 1 }]}>Personas limpiando</Text>
              <IconButton icon="remove-circle-outline" label="Menos personas" color={colors.forest} size={34} onPress={() => setPeople((n) => Math.max(1, n - 1))} />
              <Text style={st.people}>{people}</Text>
              <IconButton icon="add-circle-outline" label="Más personas" color={colors.forest} size={34} onPress={() => setPeople((n) => n + 1)} />
            </Card>

            <SectionTitle>Residuos recogidos</SectionTitle>
            <Card><WasteEditor value={collected} onChange={setCollected} /></Card>

            {hazards.current.length > 0 && (
              <>
                <SectionTitle>Residuos peligrosos marcados</SectionTitle>
                {hazards.current.map((h, i) => (
                  <Card key={i}>
                    <Text style={[st.p, { fontWeight: '700', marginBottom: 8 }]}>
                      Aviso {i + 1}{hazardTypes[i] ? ` · ${hazardInfo(hazardTypes[i]).label}` : ''}
                    </Text>
                    <HazardEditor value={hazardTypes[i]} onChange={(v) => setHazardTypes((m) => ({ ...m, [i]: v }))} />
                  </Card>
                ))}
              </>
            )}

            <SectionTitle>Fotos</SectionTitle>
            <PhotoPair value={photos} onChange={setPhotos} />
            <Text style={[st.cardMeta, { marginTop: 6 }]}>Con foto de antes y después, tu limpieza queda como «con pruebas». Quitamos la ubicación que guardan las fotos.</Text>

            <SectionTitle>Para quien llegue después</SectionTitle>
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder="Ej.: queda vidrio al fondo del barranco, hacen falta guantes."
              placeholderTextColor={colors.muted}
              multiline
              accessibilityLabel="Nota para quien llegue después"
              style={st.input}
            />
            <Button title="Guardar actividad" icon="checkmark-circle" onPress={save} style={{ marginTop: 16, paddingVertical: 18 }} />
          </ScrollView>
        )}
        <SafetyGuide
          visible={showSafety}
          onAccept={() => {
            setShowSafety(false);
            dispatch({ type: 'SET_PREFS', prefs: { safetyAck: true } });
            prefs.safetyAck = true;
            toggleCleaning();
          }}
        />
      </View>
    </Modal>
  );
}

function Big({ label, value }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text style={st.bigValue}>{value}</Text>
      <Text style={st.bigLabel}>{label}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  close: { position: 'absolute', left: 14, width: 46, height: 46, borderRadius: 23, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', elevation: 4, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 6 },
  mapLegend: { position: 'absolute', bottom: 10, left: 10, flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.95)', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  lg: { width: 16, height: 4, borderRadius: 2, marginRight: 5 },
  lgText: { fontSize: 13, color: colors.ink, fontWeight: '600' },
  h1: { fontSize: 26, fontWeight: '800', color: colors.ink },
  sub: { fontSize: 14, color: colors.muted, marginTop: 4 },
  p: { fontSize: 15, color: colors.ink, lineHeight: 21 },
  demoRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10 },
  demoTitle: { fontSize: 16, fontWeight: '700', color: colors.ink },
  demoTag: { fontSize: 11, fontWeight: '800', color: colors.amber, marginLeft: 6 },
  liveStats: { flexDirection: 'row', backgroundColor: '#fff', borderRadius: 18, paddingVertical: 14, marginBottom: 10 },
  bigValue: { fontSize: 28, fontWeight: '800', color: colors.ink, fontVariant: ['tabular-nums'] },
  bigLabel: { fontSize: 13, color: colors.muted, marginTop: 2 },
  routeInfo: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 10 },
  routeInfoText: { marginLeft: 8, fontSize: 15, fontWeight: '600', color: colors.forest, flex: 1 },
  cleanBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 18, padding: 18, minHeight: 76, borderWidth: 2, borderColor: colors.leaf },
  cleanOn: { backgroundColor: colors.leaf },
  cleanTitle: { fontSize: 18, fontWeight: '800', color: colors.forest },
  cleanSub: { fontSize: 14, color: colors.muted, marginTop: 2 },
  hazardBtn: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', marginTop: 10, paddingHorizontal: 14, minHeight: 44, borderRadius: 999, backgroundColor: '#EFE8F7' },
  hazardText: { marginLeft: 6, color: colors.violet, fontWeight: '700', fontSize: 14 },
  half: { flex: 1, borderTopWidth: 4 },
  cardLabel: { fontSize: 12, fontWeight: '700', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.6 },
  cardBig: { fontSize: 24, fontWeight: '800', color: colors.ink, marginTop: 6 },
  cardMeta: { fontSize: 13, color: colors.muted, marginTop: 4 },
  people: { fontSize: 20, fontWeight: '800', width: 40, textAlign: 'center', color: colors.ink },
  input: { backgroundColor: '#fff', borderRadius: 14, padding: 14, minHeight: 80, fontSize: 15, color: colors.ink, textAlignVertical: 'top' },
});
