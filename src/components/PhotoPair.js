import { Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';
import { keepPhoto } from '../files';

async function pick(fromCamera) {
  const perm = fromCamera
    ? await ImagePicker.requestCameraPermissionsAsync()
    : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    Alert.alert('Permiso necesario', 'Activa el permiso en los ajustes del teléfono para añadir fotos.');
    return null;
  }
  const opts = { mediaTypes: ['images'], quality: 0.8, exif: false };
  const res = fromCamera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (res.canceled) return null;
  try {
    return await keepPhoto(res.assets[0].uri);
  } catch {
    Alert.alert('No se pudo guardar la foto', 'Inténtalo de nuevo.');
    return null;
  }
}

function Slot({ label, uri, onChange }) {
  const choose = () =>
    Alert.alert(label, undefined, [
      { text: 'Hacer foto', onPress: async () => { const u = await pick(true); if (u) onChange(u); } },
      { text: 'Elegir de la galería', onPress: async () => { const u = await pick(false); if (u) onChange(u); } },
      ...(uri ? [{ text: 'Quitar', style: 'destructive', onPress: () => onChange(null) }] : []),
      { text: 'Cancelar', style: 'cancel' },
    ]);
  return (
    <Pressable onPress={choose} style={st.slot} accessibilityRole="button" accessibilityLabel={`Foto de ${label.toLowerCase()}${uri ? ', añadida' : ''}`}>
      {uri ? (
        <Image source={{ uri }} style={st.img} />
      ) : (
        <View style={st.empty}>
          <Ionicons name="camera" size={26} color={colors.forest} />
          <Text style={st.add}>Añadir</Text>
        </View>
      )}
      <View style={st.tag}>
        <Text style={st.tagText}>{label}</Text>
      </View>
    </Pressable>
  );
}

/** Before / after photos. value = { before, after } */
export default function PhotoPair({ value, onChange, onlyBefore }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Slot label="Antes" uri={value.before} onChange={(u) => onChange({ ...value, before: u })} />
      {onlyBefore ? <View style={{ flex: 1 }} /> : <Slot label="Después" uri={value.after} onChange={(u) => onChange({ ...value, after: u })} />}
    </View>
  );
}

export function PhotoView({ photos }) {
  if (!photos?.before && !photos?.after) return null;
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      {['before', 'after'].map((k) =>
        photos[k] ? (
          <View key={k} style={st.slot}>
            <Image source={{ uri: photos[k] }} style={st.img} />
            <View style={st.tag}><Text style={st.tagText}>{k === 'before' ? 'Antes' : 'Después'}</Text></View>
          </View>
        ) : null
      )}
    </View>
  );
}

const st = StyleSheet.create({
  slot: { flex: 1, aspectRatio: 1, borderRadius: 14, overflow: 'hidden', backgroundColor: colors.mint },
  img: { width: '100%', height: '100%' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderStyle: 'dashed', borderColor: '#B8DCC6', borderRadius: 14 },
  add: { color: colors.forest, fontWeight: '600', marginTop: 4 },
  tag: { position: 'absolute', left: 8, top: 8, backgroundColor: 'rgba(24,34,30,0.7)', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  tagText: { color: '#fff', fontSize: 12, fontWeight: '700' },
});
