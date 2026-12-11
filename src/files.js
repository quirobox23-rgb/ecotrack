import { Platform } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import { SaveFormat, manipulateAsync } from 'expo-image-manipulator';
import * as Sharing from 'expo-sharing';

/**
 * Re-encode a picked photo (this drops EXIF data, GPS position included)
 * and keep it in the app's documents folder, where the system won't delete it.
 */
export async function keepPhoto(uri) {
  if (Platform.OS === 'web') return uri;
  const clean = await manipulateAsync(uri, [{ resize: { width: 1600 } }], { compress: 0.7, format: SaveFormat.JPEG });
  const dir = new Directory(Paths.document, 'photos');
  if (!dir.exists) dir.create({ intermediates: true });
  const dest = new File(dir, `${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`);
  await new File(clean.uri).copy(dest);
  return dest.uri;
}

/** Write a text file and open the share sheet. */
export async function shareText(name, text, mimeType) {
  if (Platform.OS === 'web') {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: mimeType }));
    a.download = name;
    a.click();
    return;
  }
  const f = new File(Paths.cache, name);
  if (f.exists) f.delete();
  f.create();
  await f.write(text);
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(f.uri, { mimeType, dialogTitle: name });
}
