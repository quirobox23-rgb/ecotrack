// En web, Alert.alert de React Native no muestra nada cuando lleva botones
// (y window.confirm puede estar bloqueado dentro de un iframe). Aquí lo
// sustituimos por un diálogo propio para que la vista previa web funcione.
import { useEffect, useState } from 'react';
import { Alert, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme';

let push = null;
const pending = [];

if (Platform.OS === 'web') {
  Alert.alert = (title, message, buttons) => {
    const item = { title, message, buttons: buttons && buttons.length ? buttons : [{ text: 'OK' }] };
    if (push) push(item); else pending.push(item);
  };
}

export default function AlertHost() {
  const [items, setItems] = useState([]);
  useEffect(() => {
    push = (it) => setItems((x) => [...x, it]);
    if (pending.length) setItems(pending.splice(0));
    return () => { push = null; };
  }, []);
  if (Platform.OS !== 'web' || !items.length) return null;
  const cur = items[0];
  const press = (b) => {
    setItems((x) => x.slice(1));
    if (b && b.onPress) b.onPress();
  };
  const cancel = cur.buttons.find((b) => b.style === 'cancel');
  const many = cur.buttons.length > 2;
  return (
    <Modal transparent visible animationType="fade" onRequestClose={() => press(cancel)}>
      <Pressable style={st.backdrop} onPress={() => cancel && press(cancel)} accessibilityLabel="Cerrar aviso">
        <Pressable style={st.box} accessibilityRole="alert" onPress={() => {}}>
          <Text style={st.title}>{cur.title}</Text>
          {cur.message ? <Text style={st.msg}>{cur.message}</Text> : null}
          <View style={[st.row, many && { flexDirection: 'column' }]}>
            {cur.buttons.map((b, i) => (
              <Pressable
                key={i}
                onPress={() => press(b)}
                accessibilityRole="button"
                accessibilityLabel={b.text}
                style={[st.btn, many ? st.btnFull : { flex: 1 }, b.style === 'cancel' && st.btnCancel, b.style === 'destructive' && st.btnDanger]}
              >
                <Text style={[st.btnText, b.style === 'cancel' && { color: colors.ink }, b.style === 'destructive' && { color: '#fff' }]}>{b.text}</Text>
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const st = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  box: { width: '100%', maxWidth: 340, backgroundColor: '#fff', borderRadius: 18, padding: 20 },
  title: { fontSize: 18, fontWeight: '800', color: colors.ink },
  msg: { fontSize: 15, color: colors.muted, marginTop: 8, lineHeight: 21 },
  row: { flexDirection: 'row', gap: 10, marginTop: 18 },
  btn: { backgroundColor: colors.forest, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 10, alignItems: 'center' },
  btnFull: { alignSelf: 'stretch' },
  btnCancel: { backgroundColor: colors.bg },
  btnDanger: { backgroundColor: colors.coral },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
});
