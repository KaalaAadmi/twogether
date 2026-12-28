import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

export type Shot = { uri: string; thumb: string };

/** Photo library. Returns null when cancelled; throws a readable Error when permission is refused. (The camera is CameraModal.) */
export async function pick(): Promise<string | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new Error('Allow photo access in Settings to choose a photo.');
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
  return r.canceled ? null : r.assets[0].uri;
}

async function shrink(uri: string, width: number, compress: number) {
  const ctx = ImageManipulator.manipulate(uri);
  ctx.resize({ width, height: null }); // ponytail: width only; a very tall photo keeps its height. Cap both if that ever matters.
  const img = await ctx.renderAsync();
  return (await img.saveAsync({ format: SaveFormat.JPEG, compress })).uri;
}

/** ~1600 px photo (roughly 300-500 KB) plus a 400 px thumbnail, as the spec asks. */
export async function prepare(uri: string): Promise<Shot> {
  return { uri: await shrink(uri, 1600, 0.6), thumb: await shrink(uri, 400, 0.6) };
}

/** PUT straight to the R2 link Convex made. Only the host is signed, so no headers are needed. */
export async function put(url: string, fileUri: string) {
  const body = await (await fetch(fileUri)).blob();
  const r = await fetch(url, { method: 'PUT', body });
  if (!r.ok) throw new Error(`Upload failed (${r.status})`);
}
