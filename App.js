import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { StoreProvider, clearDraft, loadDraft, useStore } from './src/store';
import { stopTracking } from './src/tracking';
import Onboarding from './src/components/Onboarding';
import Achievement from './src/components/Achievement';
import AlertHost from './src/components/AlertHost';
import { colors } from './src/theme';
import MapScreen from './src/screens/MapScreen';
import RoutesScreen from './src/screens/RoutesScreen';
import ReportScreen from './src/screens/ReportScreen';
import SocialScreen from './src/screens/SocialScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import ActivityScreen from './src/screens/ActivityScreen';

const TABS = [
  { key: 'map', label: 'Mapa', icon: 'map' },
  { key: 'routes', label: 'Rutas', icon: 'footsteps' },
  { key: 'report', label: 'Reportar', icon: 'camera' },
  { key: 'social', label: 'Social', icon: 'people' },
  { key: 'profile', label: 'Perfil', icon: 'person-circle' },
];

function Shell() {
  const { ready, state, needsOnboarding, finishOnboarding, storageError, clearStorageError } = useStore();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState('map');
  const [activity, setActivity] = useState(null);
  const [reportAt, setReportAt] = useState(null);

  // An activity that was being recorded when the app was closed.
  useEffect(() => {
    if (!ready || !state) return;
    loadDraft().then((d) => {
      if (!d || (!d.route?.length && d.phase !== 'live')) return;
      const discard = () => { stopTracking(); clearDraft(); };
      if (d.phase === 'live' && !d.demo) {
        Alert.alert('Seguías grabando', 'La app se cerró mientras grababas una actividad. ¿Qué quieres hacer?', [
          { text: 'Descartar', style: 'destructive', onPress: discard },
          { text: 'Terminar', onPress: () => setActivity({ draft: d }) },
          { text: 'Seguir grabando', onPress: () => setActivity({ draft: d, resume: true }) },
        ]);
        return;
      }
      Alert.alert('Actividad sin guardar', 'La app se cerró mientras grababas. ¿Quieres recuperarla?', [
        { text: 'Descartar', style: 'destructive', onPress: discard },
        { text: 'Recuperar', onPress: () => setActivity({ draft: d }) },
      ]);
    });
  }, [ready, !!state]);

  if (ready && needsOnboarding) return <Onboarding onDone={finishOnboarding} />;

  if (!ready || !state) {
    return (
      <View style={st.loading}>
        <MaterialCommunityIcons name="leaf" size={46} color="#fff" />
        <Text style={st.loadingTitle}>ECO TRACK</Text>
        <ActivityIndicator color="#fff" style={{ marginTop: 18 }} />
        <Text style={st.loadingSub}>Buscando tu entorno…</Text>
      </View>
    );
  }

  const start = (opts) => setActivity(opts || {});

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style="dark" />
      {storageError && (
        <Pressable onPress={clearStorageError} style={st.banner} accessibilityRole="alert">
          <Text style={st.bannerText}>{storageError}</Text>
        </Pressable>
      )}
      <View style={{ flex: 1 }}>
        {tab === 'map' && <MapScreen onStart={start} onReport={(c) => { setReportAt(c); setTab('report'); }} />}
        {tab === 'routes' && <RoutesScreen onStart={start} />}
        {tab === 'report' && <ReportScreen initialCoord={reportAt} onDone={() => { setReportAt(null); setTab('map'); }} onSaved={() => setReportAt(null)} />}
        {tab === 'social' && <SocialScreen />}
        {tab === 'profile' && <ProfileScreen />}
      </View>
      <View style={[st.tabbar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
        {TABS.map((t) => {
          const on = tab === t.key;
          return (
            <Pressable
              key={t.key}
              style={st.tab}
              onPress={() => { if (t.key !== 'report') setReportAt(null); setTab(t.key); }}
              accessibilityRole="tab"
              accessibilityLabel={t.label}
              accessibilityState={{ selected: on }}
            >
              <Ionicons name={on ? t.icon : `${t.icon}-outline`} size={24} color={on ? colors.forest : colors.muted} />
              <Text style={[st.tabText, on && { color: colors.forest, fontWeight: '700' }]}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {activity && (
        <ActivityScreen
          options={activity}
          onClose={() => setActivity(null)}
          onSaved={() => setActivity(null)}
        />
      )}
      {state.lastResult && <Achievement onClose={() => setTab(state.lastResult?.zoneId ? 'map' : 'routes')} />}
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <Shell />
        <AlertHost />
      </StoreProvider>
    </SafeAreaProvider>
  );
}

const st = StyleSheet.create({
  loading: { flex: 1, backgroundColor: colors.forest, alignItems: 'center', justifyContent: 'center' },
  loadingTitle: { color: '#fff', fontSize: 26, fontWeight: '900', letterSpacing: 3, marginTop: 10 },
  loadingSub: { color: '#CFE6D9', marginTop: 10 },
  tabbar: { flexDirection: 'row', backgroundColor: '#fff', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: 8 },
  tab: { flex: 1, alignItems: 'center' },
  banner: { backgroundColor: colors.amberSoft, padding: 12, paddingTop: 44 },
  bannerText: { color: colors.ink, fontSize: 13 },
  tabText: { fontSize: 12, color: colors.muted, marginTop: 2 },
});
