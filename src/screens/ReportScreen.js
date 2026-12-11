import { useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import MapView, { Marker } from '../map';
import * as Location from 'expo-location';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useStore } from '../store';
import { ENVIRONMENTS, colors } from '../theme';
import { Button, Card, Chip, Screen, SectionTitle } from '../components/ui';
import WasteEditor from '../components/WasteEditor';
import HazardEditor from '../components/HazardEditor';
import PhotoPair from '../components/PhotoPair';
import SafetyGuide from '../components/SafetyGuide';
import { squareAround } from '../geo';
import { fmtArea, uid } from '../format';
import { success } from '../haptics';

const AREAS = [10, 50, 100, 300, 1000];
const MINUTES = [5, 15, 30, 60];
const EMPTY = { waste: {}, items: {}, kgMethod: 'estimated' };

export default function ReportScreen({ initialCoord, onDone, onSaved }) {
  const { state, dispatch } = useStore();
  const insets = useSafeAreaInsets();
  const mapRef = useRef(null);
  const [coord, setCoord] = useState(initialCoord || null);
  const [mode, setMode] = useState('dirty'); // dirty | hazard
  const [collected, setCollected] = useState(EMPTY);
  const [hazardType, setHazardType] = useState(null);
  const [photos, setPhotos] = useState({});
  const [note, setNote] = useState('');
  const [cleaned, setCleaned] = useState(false);
  const [area, setArea] = useState(50);
  const [minutes, setMinutes] = useState(15);
  const [env, setEnv] = useState(null);
  const [showSafety, setShowSafety] = useState(false);

  useEffect(() => {
    if (initialCoord) {
      setCoord(initialCoord);
      mapRef.current?.animateToRegion({ ...initialCoord, latitudeDelta: 0.004, longitudeDelta: 0.004 }, 300);
    } else useMyLocation();
  }, [initialCoord]);

  async function useMyLocation() {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return setCoord((c) => c || state.center);
      const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const c = { latitude: p.coords.latitude, longitude: p.coords.longitude };
      setCoord(c);
      mapRef.current?.animateToRegion({ ...c, latitudeDelta: 0.004, longitudeDelta: 0.004 }, 300);
    } catch {
      setCoord((c) => c || state.center);
    }
  }

  const hazardous = mode === 'hazard';
  const isCleaned = cleaned && !hazardous;
  const totalKg = Object.values(collected.waste).reduce((a, b) => a + b, 0);
  const totalItems = Object.values(collected.items).reduce((a, b) => a + b, 0);

  function toggleCleaned(v) {
    if (v && !state.prefs.safetyAck) return setShowSafety(true);
    setCleaned(v);
  }

  function reset() {
    setCollected(EMPTY); setPhotos({}); setNote(''); setCleaned(false); setHazardType(null); setEnv(null);
  }

  function submit() {
    if (!coord) return;
    if (hazardous && !hazardType) return Alert.alert('Falta información', 'Indica qué tipo de residuo peligroso es.');
    if (!hazardous && !totalKg && !totalItems) return Alert.alert('Falta información', 'Indica al menos un tipo de residuo y una cantidad aproximada.');
    const now = new Date().toISOString();
    dispatch({
      type: 'ADD_POINT',
      point: {
        id: uid(), coord, waste: hazardous ? {} : collected.waste, items: hazardous ? {} : collected.items, hazardous,
        hazardType: hazardous ? hazardType : undefined, environment: env, note, date: now, user: state.user.name, photos,
        cleaned: isCleaned, cleanedBy: isCleaned ? state.user.name : undefined,
      },
    });
    if (isCleaned) {
      // A spot clean-up also counts as cleaned surface for the zone history.
      dispatch({
        type: 'ADD_ACTIVITY',
        activity: {
          id: uid(), type: 'spot', date: now, durationS: minutes * 60, cleaningS: minutes * 60, distanceM: 0, elevationGainM: 0, route: [],
          cleaned: { areaM2: area, method: 'spot', segments: [], polygons: [squareAround(coord, area)] },
          ...collected, wasteKg: Math.round(totalKg * 10) / 10, environment: env, participants: 1, photos, note,
          verification: photos.before && photos.after ? 'evidence' : 'none',
        },
      });
      reset();
      success();
      onSaved();
      return;
    }
    reset();
    success();
    Alert.alert('Aviso publicado', 'El punto aparece en el mapa para quien pase por allí.', [
      { text: 'Ver en el mapa', onPress: onDone },
      { text: 'OK' },
    ]);
  }

  const region = { ...(coord || state.center), latitudeDelta: 0.004, longitudeDelta: 0.004 };

  return (
    <Screen title="Reportar" subtitle="Un punto sucio, un peligro o una limpieza rápida" insetsTop={insets.top}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 4, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          <Chip label="Basura" icon="trash" active={mode === 'dirty'} onPress={() => setMode('dirty')} />
          <Chip label="Residuo peligroso" icon="warning" active={mode === 'hazard'} onPress={() => setMode('hazard')} />
        </View>
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          <View style={{ height: 170 }}>
            <MapView ref={mapRef} style={StyleSheet.absoluteFill} initialRegion={region} showsUserLocation onPress={(e) => setCoord(e.nativeEvent.coordinate)}>
              {coord && <Marker coordinate={coord} draggable onDragEnd={(e) => setCoord(e.nativeEvent.coordinate)} pinColor={hazardous ? 'purple' : 'red'} />}
            </MapView>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', padding: 12 }}>
            <Ionicons name="location" size={18} color={colors.coral} />
            <Text style={{ flex: 1, marginLeft: 6, color: colors.muted, fontSize: 13 }}>Toca el mapa o arrastra el pin para ajustar</Text>
            <Button title="Aquí" icon="locate" kind="light" onPress={useMyLocation} style={{ paddingVertical: 8, paddingHorizontal: 12 }} />
          </View>
        </Card>

        {hazardous ? (
          <>
            <SectionTitle>¿Qué has encontrado?</SectionTitle>
            <Card><HazardEditor value={hazardType} onChange={setHazardType} /></Card>
          </>
        ) : (
          <>
            <SectionTitle>Tipo de residuo y cantidad</SectionTitle>
            <Card><WasteEditor value={collected} onChange={setCollected} /></Card>
          </>
        )}

        <SectionTitle>Lugar</SectionTitle>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {ENVIRONMENTS.map((e) => <Chip key={e.key} label={e.label} active={env === e.key} onPress={() => setEnv(env === e.key ? null : e.key)} />)}
        </View>

        {!hazardous && (
          <Card style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <Text style={st.toggleTitle}>Lo he limpiado yo</Text>
              <Text style={st.toggleSub}>Se suma a tus estadísticas y al historial de la zona.</Text>
            </View>
            <Switch value={isCleaned} onValueChange={toggleCleaned} trackColor={{ true: colors.leaf }} accessibilityLabel="Lo he limpiado yo" />
          </Card>
        )}
        {isCleaned && (
          <>
            <SectionTitle>Superficie limpiada aproximada</SectionTitle>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {AREAS.map((a) => <Chip key={a} label={fmtArea(a)} active={area === a} onPress={() => setArea(a)} />)}
            </View>
            <SectionTitle>Tiempo dedicado</SectionTitle>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {MINUTES.map((m) => <Chip key={m} label={`${m} min`} active={minutes === m} onPress={() => setMinutes(m)} />)}
            </View>
          </>
        )}

        <SectionTitle>Fotos</SectionTitle>
        <PhotoPair value={photos} onChange={setPhotos} onlyBefore={!isCleaned} />

        <SectionTitle>Para quien llegue después</SectionTitle>
        <TextInput
          value={note}
          onChangeText={setNote}
          multiline
          placeholder="Ej.: hay cristales entre las rocas; se necesita furgoneta para el colchón."
          placeholderTextColor={colors.muted}
          accessibilityLabel="Nota para quien llegue después"
          style={st.input}
        />
        <Button
          title={isCleaned ? 'Guardar limpieza' : hazardous ? 'Avisar del peligro' : 'Publicar aviso'}
          icon={isCleaned ? 'checkmark-circle' : 'megaphone'}
          kind={isCleaned ? 'leaf' : 'primary'}
          onPress={submit}
          style={{ marginTop: 16, paddingVertical: 17 }}
        />
      </ScrollView>
      <SafetyGuide
        visible={showSafety}
        onAccept={() => { setShowSafety(false); dispatch({ type: 'SET_PREFS', prefs: { safetyAck: true } }); setCleaned(true); }}
      />
    </Screen>
  );
}

const st = StyleSheet.create({
  toggleTitle: { fontSize: 16, fontWeight: '700', color: colors.ink },
  toggleSub: { fontSize: 13, color: colors.muted, marginTop: 2 },
  input: { backgroundColor: '#fff', borderRadius: 14, padding: 14, minHeight: 80, fontSize: 15, color: colors.ink, textAlignVertical: 'top' },
});
