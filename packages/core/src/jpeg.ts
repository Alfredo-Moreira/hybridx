/**
 * Minimal JPEG check and metadata stripper for progress photos (ADR-0010).
 *
 * Walks the marker segments before the scan, drops APP1–APP15 (EXIF, XMP, ICC, maker notes)
 * and comments, keeps APP0 (JFIF) and everything needed to decode, and reads the frame size.
 * Anything that is not a well-formed baseline/progressive JPEG is rejected.
 */
export interface SanitizedJpeg {
  bytes: Buffer;
  width: number;
  height: number;
}

const SOF = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);
const SOS = 0xda;
const EOI = 0xd9;
const MAX_SIDE = 8000;

export class InvalidImageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidImageError';
  }
}

export function sanitizeJpeg(input: Buffer): SanitizedJpeg {
  if (input.length < 4 || input[0] !== 0xff || input[1] !== 0xd8) {
    throw new InvalidImageError('Not a JPEG image');
  }
  const out: Buffer[] = [input.subarray(0, 2)];
  let width = 0;
  let height = 0;
  let i = 2;
  while (i < input.length) {
    if (input[i] !== 0xff) throw new InvalidImageError('Corrupt JPEG: expected a marker');
    // Skip fill bytes (0xFF padding before a marker).
    while (input[i] === 0xff && i < input.length) i++;
    const marker = input[i];
    if (marker === undefined) break;
    i++;
    if (marker === EOI) throw new InvalidImageError('Corrupt JPEG: no image data');
    if (i + 2 > input.length) throw new InvalidImageError('Corrupt JPEG: truncated segment');
    const len = input.readUInt16BE(i);
    if (len < 2 || i + len > input.length) {
      throw new InvalidImageError('Corrupt JPEG: bad segment length');
    }
    if (SOF.has(marker)) {
      if (len < 7) throw new InvalidImageError('Corrupt JPEG: short frame header');
      height = input.readUInt16BE(i + 3);
      width = input.readUInt16BE(i + 5);
    }
    const isMetadata = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
    if (!isMetadata) out.push(input.subarray(i - 2, i + len));
    i += len;
    if (marker === SOS) {
      // Entropy-coded data and the rest of the file are copied as they are.
      out.push(input.subarray(i));
      if (!width || !height || width > MAX_SIDE || height > MAX_SIDE) {
        throw new InvalidImageError('JPEG size is missing or too large');
      }
      return { bytes: Buffer.concat(out), width, height };
    }
  }
  throw new InvalidImageError('Corrupt JPEG: no image data');
}
