import type { Framing } from '@shootspot/shared/gear';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

/** Long side of a saved shot: sharp on any screen and in the PDF, small on the phone. */
const MAX = 2560;

/**
 * Cuts the photo to the recording frame. The long side of the photo matches the long side of the
 * live image; the other side follows from the frame's shape. Where the lens sees more than the
 * phone, the photo covers only part of the frame (`cover` below 1).
 */
export async function cropToFrame(uri: string, framing: Framing, aspect: number) {
  const full = await ImageManipulator.manipulate(uri).renderAsync();
  const landscape = full.width >= full.height;
  const w = landscape ? framing.x * full.width : framing.y * full.height * aspect;
  const h = w / aspect;
  const width = Math.min(full.width, Math.round(w));
  const height = Math.min(full.height, Math.round(h));
  const cropped = await ImageManipulator.manipulate(uri)
    .crop({
      originX: Math.floor((full.width - width) / 2),
      originY: Math.floor((full.height - height) / 2),
      width,
      height,
    })
    .resize(width >= height ? { width: Math.min(width, MAX) } : { height: Math.min(height, MAX) })
    .renderAsync();
  const saved = await cropped.saveAsync({ format: SaveFormat.JPEG, compress: 0.9 });
  return { uri: saved.uri, cover: { x: Math.min(1, width / w), y: Math.min(1, height / h) } };
}
