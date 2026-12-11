import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useStore, useTotals, zoneStatus } from '../store';
import { STATUS, colors, typeInfo } from '../theme';
import { Avatar, Button, Card, Chip, Progress, Screen, SectionTitle } from '../components/ui';
import { fmtArea, fmtDate, fmtDist, fmtDur, fmtKg, timeAgo, uid } from '../format';

const ROLES = [
  { key: 'carer', label: 'Cuido la zona', icon: 'shield-account' },
  { key: 'organizer', label: 'Organizo', icon: 'clipboard-text' },
  { key: 'gear', label: 'Tengo material', icon: 'toolbox' },
  { key: 'van', label: 'Tengo furgoneta', icon: 'van-utility' },
];
const NEEDS = ['Guantes', 'Sacos', 'Pinzas', 'Furgoneta', '2 personas'];

export default function SocialScreen() {
  const { state, dispatch } = useStore();
  const { mine } = useTotals();
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState('following');
  const [liked, setLiked] = useState({});
  const [creating, setCreating] = useState(false);
  const me = state.user.name;

  const myFeed = state.activities.filter((a) => !a.demo).slice(0, 3).map((a) => ({
    id: a.id, user: me, type: a.type, date: a.date, distanceM: a.distanceM, durationS: a.durationS,
    cleanedM2: a.cleaned?.areaM2 || 0, wasteKg: a.wasteKg || 0, place: state.zones.find((z) => z.id === a.zoneId)?.name, likes: 0, me: true,
  }));
  const feed = [...myFeed, ...state.feed.filter((f) => filter === 'all' || state.following.includes(f.user))].sort(
    (a, b) => new Date(b.date) - new Date(a.date)
  );
  const events = state.events.filter((e) => new Date(e.date) > new Date()).sort((a, b) => new Date(a.date) - new Date(b.date));

  const myPart = (c) =>
    c.metric === 'kg' ? mine.wasteKg : c.metric === 'm2' ? mine.cleanedM2 : state.activities.filter((a) => !a.demo && a.type === 'dog' && a.wasteKg > 0).length;

  return (
    <Screen title="Comunidad" subtitle="Quedadas, retos y grupos" insetsTop={insets.top}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 4, paddingBottom: 40 }}>
        <SectionTitle right={<Button title="Crear" icon="add" kind="light" onPress={() => setCreating(true)} style={{ paddingVertical: 6, paddingHorizontal: 14 }} />}>
          Próximas quedadas
        </SectionTitle>
        {events.length === 0 && <Text style={st.meta}>No hay quedadas a la vista. ¡Crea la primera!</Text>}
        {events.map((e) => {
          const zone = state.zones.find((z) => z.id === e.zoneId);
          const point = state.points.find((p) => p.id === e.pointId);
          const group = state.groups.find((g) => g.id === e.groupId);
          const going = e.going.includes(me);
          return (
            <Card key={e.id} style={e.help ? { borderLeftWidth: 4, borderLeftColor: colors.amber } : null}>
              <View style={st.row}>
                <View style={st.dateBox}>
                  <Text style={st.dateDay}>{new Date(e.date).getDate()}</Text>
                  <Text style={st.dateMon}>{new Date(e.date).toLocaleDateString('es-ES', { month: 'short' })}</Text>
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={st.name}>{e.help ? '🙋 ' : ''}{e.title}</Text>
                  <Text style={st.meta}>
                    {fmtDate(e.date)}{zone ? ` · ${zone.name}` : point ? ' · punto sucio' : ''}{group ? ` · ${group.name}` : ''}
                  </Text>
                </View>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 }}>
                {e.needs.map((n) => (
                  <View key={n} style={st.need}><Text style={st.needText}>{n}</Text></View>
                ))}
              </View>
              <View style={[st.row, { marginTop: 10 }]}>
                <View style={{ flexDirection: 'row', flex: 1 }}>
                  {e.going.slice(0, 5).map((n, i) => (
                    <View key={n} style={{ marginLeft: i ? -8 : 0, borderWidth: 2, borderColor: '#fff', borderRadius: 18 }}><Avatar name={n} size={30} /></View>
                  ))}
                  <Text style={[st.meta, { marginLeft: 8, alignSelf: 'center' }]}>{e.going.length} {e.going.length === 1 ? 'va' : 'van'}</Text>
                </View>
                <Button title={going ? 'Voy ✓' : 'Voy'} kind={going ? 'light' : 'leaf'} onPress={() => dispatch({ type: 'TOGGLE_GOING', id: e.id })} style={{ paddingVertical: 8, paddingHorizontal: 18 }} />
              </View>
            </Card>
          );
        })}

        <SectionTitle>Retos colectivos</SectionTitle>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16 }}>
          {state.challenges.map((c) => {
            const part = myPart(c);
            const v = c.base + part;
            return (
              <Card key={c.id} style={st.challenge}>
                <MaterialCommunityIcons name="flag-checkered" size={22} color={colors.amber} />
                <Text style={st.chTitle}>{c.title}</Text>
                <Text style={st.chDesc}>{c.desc}</Text>
                <Progress value={v / c.goal} color={colors.leaf} />
                <Text style={st.chMeta}>{Math.round(v).toLocaleString('es-ES')} / {c.goal.toLocaleString('es-ES')} {c.unit}</Text>
                <Text style={[st.meta, { color: part ? colors.forest : colors.muted, fontWeight: part ? '700' : '400' }]}>
                  Tu aporte: {Math.round(part).toLocaleString('es-ES')} {c.unit}
                </Text>
              </Card>
            );
          })}
        </ScrollView>

        <SectionTitle>Grupos de limpieza</SectionTitle>
        {state.groups.map((g) => {
          const joined = state.joinedGroups.includes(g.id);
          const zone = state.zones.find((z) => z.id === g.zoneId);
          const zs = zone && zoneStatus(zone);
          const roles = state.myRoles?.[g.id] || [];
          const carers = [...(g.carers || []), ...(roles.includes('carer') ? [me] : [])];
          return (
            <Card key={g.id}>
              <View style={st.row}>
                <View style={st.groupIcon}><Ionicons name="people" size={20} color={colors.forest} /></View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={st.name}>{g.name}</Text>
                  <Text style={st.meta}>{g.members + (joined ? 1 : 0)} miembros{carers.length ? ` · cuidan la zona: ${carers.join(', ')}` : ''}</Text>
                </View>
                <Pressable onPress={() => dispatch({ type: 'TOGGLE_GROUP', id: g.id })} style={[st.follow, joined && st.following]} accessibilityRole="button" accessibilityLabel={joined ? `Salir de ${g.name}` : `Unirme a ${g.name}`}>
                  <Text style={[st.followText, joined && { color: colors.forest }]}>{joined ? 'Dentro' : 'Unirme'}</Text>
                </Pressable>
              </View>
              {zone && (
                <View style={st.zoneRow}>
                  <Ionicons name="location" size={16} color={STATUS[zs].color} />
                  <Text style={st.zoneText}>Su zona: {zone.name} · <Text style={{ color: STATUS[zs].color, fontWeight: '700' }}>{STATUS[zs].label}</Text></Text>
                </View>
              )}
              {joined && (
                <>
                  <Text style={[st.meta, { marginTop: 10, marginBottom: 6 }]}>¿Cómo ayudas en el grupo?</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                    {ROLES.map((r) => (
                      <Chip key={r.key} label={r.label} icon={r.icon} mci active={roles.includes(r.key)} onPress={() => dispatch({ type: 'TOGGLE_ROLE', groupId: g.id, role: r.key })} />
                    ))}
                  </View>
                </>
              )}
            </Card>
          );
        })}

        <SectionTitle
          right={
            <View style={{ flexDirection: 'row' }}>
              <Chip label="Siguiendo" active={filter === 'following'} onPress={() => setFilter('following')} />
              <Chip label="Todos" active={filter === 'all'} onPress={() => setFilter('all')} />
            </View>
          }
        >
          Actividad
        </SectionTitle>
        {feed.map((f) => {
          const t = typeInfo(f.type);
          const following = state.following.includes(f.user);
          return (
            <Card key={f.id}>
              <View style={st.row}>
                <Avatar name={f.user} />
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={st.name}>{f.me && f.user !== 'Tú' ? `${f.user} (tú)` : f.user}</Text>
                  <Text style={st.meta}>{timeAgo(f.date)}{f.place ? ` · ${f.place}` : ''}</Text>
                </View>
                {!f.me && (
                  <Pressable onPress={() => dispatch({ type: 'TOGGLE_FOLLOW', name: f.user })} style={[st.follow, following && st.following]} accessibilityRole="button">
                    <Text style={[st.followText, following && { color: colors.forest }]}>{following ? 'Siguiendo' : 'Seguir'}</Text>
                  </Pressable>
                )}
              </View>
              <View style={[st.row, { marginTop: 12 }]}>
                <MaterialCommunityIcons name={t.icon} size={18} color={colors.forest} />
                <Text style={st.activity}> {t.label}</Text>
              </View>
              <View style={st.metrics}>
                <M label="Distancia" value={fmtDist(f.distanceM)} />
                <M label="Tiempo" value={fmtDur(f.durationS)} />
                <M label="Limpiado" value={fmtArea(f.cleanedM2)} color={colors.leaf} />
                <M label="Recogido" value={fmtKg(f.wasteKg)} />
              </View>
              {!f.me && (
                <Pressable style={[st.row, { marginTop: 10, minHeight: 40 }]} onPress={() => setLiked((l) => ({ ...l, [f.id]: !l[f.id] }))} accessibilityRole="button" accessibilityLabel="Dar ánimos">
                  <Ionicons name={liked[f.id] ? 'leaf' : 'leaf-outline'} size={20} color={colors.leaf} />
                  <Text style={st.meta}>  {f.likes + (liked[f.id] ? 1 : 0)} ánimos</Text>
                </Pressable>
              )}
            </Card>
          );
        })}
        {feed.length === 0 && <Text style={st.meta}>Sigue a alguien para ver aquí su actividad.</Text>}
      </ScrollView>
      {creating && <NewEvent onClose={() => setCreating(false)} />}
    </Screen>
  );
}

function NewEvent({ onClose }) {
  const { state, dispatch } = useStore();
  const insets = useSafeAreaInsets();
  const [title, setTitle] = useState('');
  const [zoneId, setZoneId] = useState(state.zones.find((z) => zoneStatus(z) !== 'clean')?.id || state.zones[0]?.id);
  const [day, setDay] = useState(6);
  const [hour, setHour] = useState(10);
  const [needs, setNeeds] = useState(['Guantes', 'Sacos']);
  const [groupId, setGroupId] = useState(state.joinedGroups[0] || null);
  const days = [1, 2, 3, 4, 5, 6, 7].map((n) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return { n, label: d.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric' }) };
  });
  const save = () => {
    const d = new Date();
    d.setDate(d.getDate() + day);
    d.setHours(hour, 0, 0, 0);
    const zone = state.zones.find((z) => z.id === zoneId);
    dispatch({
      type: 'ADD_EVENT',
      event: { id: uid(), groupId, zoneId, title: title.trim() || `Limpieza en ${zone?.name || 'el barrio'}`, date: d.toISOString(), needs, going: [state.user.name], organizer: state.user.name, mine: true },
    });
    onClose();
  };
  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 20, paddingTop: insets.top + 20, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Text style={st.h1} accessibilityRole="header">Nueva quedada</Text>
        <SectionTitle>Nombre</SectionTitle>
        <TextInput value={title} onChangeText={setTitle} placeholder="Ej.: Limpieza de la ribera" placeholderTextColor={colors.muted} style={st.input} accessibilityLabel="Nombre de la quedada" />
        <SectionTitle>Zona</SectionTitle>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {state.zones.map((z) => <Chip key={z.id} label={z.name} active={zoneId === z.id} onPress={() => setZoneId(z.id)} />)}
        </View>
        <SectionTitle>Día</SectionTitle>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {days.map((d) => <Chip key={d.n} label={d.label} active={day === d.n} onPress={() => setDay(d.n)} />)}
        </View>
        <SectionTitle>Hora</SectionTitle>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {[9, 10, 11, 17, 18, 19].map((h) => <Chip key={h} label={`${h}:00`} active={hour === h} onPress={() => setHour(h)} />)}
        </View>
        <SectionTitle>Qué hace falta</SectionTitle>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {NEEDS.map((n) => <Chip key={n} label={n} active={needs.includes(n)} onPress={() => setNeeds((x) => (x.includes(n) ? x.filter((y) => y !== n) : [...x, n]))} />)}
        </View>
        {state.joinedGroups.length > 0 && (
          <>
            <SectionTitle>Grupo</SectionTitle>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              <Chip label="Abierta a todos" active={!groupId} onPress={() => setGroupId(null)} />
              {state.groups.filter((g) => state.joinedGroups.includes(g.id)).map((g) => <Chip key={g.id} label={g.name} active={groupId === g.id} onPress={() => setGroupId(g.id)} />)}
            </View>
          </>
        )}
        <Button title="Crear quedada" icon="calendar" onPress={save} style={{ marginTop: 20, paddingVertical: 17 }} />
        <Button title="Cancelar" kind="ghost" onPress={onClose} style={{ marginTop: 10 }} />
      </ScrollView>
    </Modal>
  );
}

function M({ label, value, color = colors.ink }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={{ fontWeight: '800', color, fontSize: 15 }}>{value}</Text>
      <Text style={{ fontSize: 12, color: colors.muted }}>{label}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  h1: { fontSize: 26, fontWeight: '800', color: colors.ink },
  name: { fontSize: 16, fontWeight: '700', color: colors.ink },
  meta: { fontSize: 13, color: colors.muted, marginTop: 2 },
  activity: { fontSize: 15, fontWeight: '600', color: colors.forest },
  metrics: { flexDirection: 'row', marginTop: 10, backgroundColor: colors.bg, borderRadius: 12, padding: 10 },
  follow: { backgroundColor: colors.forest, paddingHorizontal: 14, minHeight: 40, justifyContent: 'center', borderRadius: 999 },
  following: { backgroundColor: colors.mint },
  followText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  challenge: { width: 240, marginRight: 10 },
  chTitle: { fontSize: 16, fontWeight: '800', color: colors.ink, marginTop: 6 },
  chDesc: { fontSize: 13, color: colors.muted, marginVertical: 6, minHeight: 36 },
  chMeta: { fontSize: 13, color: colors.forest, fontWeight: '700', marginTop: 6 },
  groupIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center' },
  zoneRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10, backgroundColor: colors.bg, borderRadius: 10, padding: 8 },
  zoneText: { marginLeft: 6, fontSize: 14, color: colors.ink },
  dateBox: { width: 50, height: 54, borderRadius: 12, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center' },
  dateDay: { fontSize: 20, fontWeight: '800', color: colors.forest },
  dateMon: { fontSize: 12, color: colors.forest, textTransform: 'uppercase', fontWeight: '700' },
  need: { backgroundColor: colors.amberSoft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, marginRight: 6, marginBottom: 6 },
  needText: { fontSize: 13, color: colors.ink, fontWeight: '600' },
  input: { backgroundColor: '#fff', borderRadius: 14, padding: 14, fontSize: 16, color: colors.ink, minHeight: 50 },
});
