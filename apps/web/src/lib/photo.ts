import { isHeic } from './device.ts';

/**
 * Shrink a picked photo to at most `maxSide` px and re-encode it as JPEG.
 * Re-encoding through a canvas drops EXIF (location, camera) before anything leaves the phone;
 * the server strips metadata again (ADR-0010).
 */
export const HEIC_HELP =
  'This photo is HEIC, which phone browsers can’t read. In the Samsung Camera: Settings → Advanced picture options → High efficiency pictures off, then take it again. Or pick a JPEG.';

export async function shrinkToJpeg(file: Blob, maxSide = 1600, quality = 0.85): Promise<Blob> {
  if (await isHeic(file)) throw new Error(HEIC_HELP);
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('Couldn’t read this photo. Take a new one, or pick a JPEG or PNG.');
  }
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('Could not process the photo on this device');
  g.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', quality),
  );
  if (!blob) throw new Error('Could not process the photo on this device');
  return blob;
}
