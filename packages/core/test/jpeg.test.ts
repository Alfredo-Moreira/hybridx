import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { InvalidImageError, sanitizeJpeg } from '../src/jpeg.ts';

// Synthetic 8×6 grey image made with a browser canvas: no personal data.
const GREY = readFileSync(new URL('./fixtures/grey-8x6.jpg', import.meta.url));

/** The fixture with a fake EXIF segment (carrying a "GPS" marker string) after SOI. */
function withExif(jpeg: Buffer): Buffer {
  const payload = Buffer.from('Exif\0\0GPSLatitude=14.93N', 'latin1');
  const len = Buffer.alloc(2);
  len.writeUInt16BE(payload.length + 2);
  return Buffer.concat([
    jpeg.subarray(0, 2),
    Buffer.from([0xff, 0xe1]),
    len,
    payload,
    jpeg.subarray(2),
  ]);
}

describe('sanitizeJpeg', () => {
  it('reads the frame size', () => {
    const out = sanitizeJpeg(GREY);
    expect([out.width, out.height]).toEqual([8, 6]);
  });

  it('strips EXIF, ICC and comments but keeps JFIF and the image data', () => {
    const dirty = withExif(GREY);
    expect(dirty.includes('GPSLatitude')).toBe(true);
    const out = sanitizeJpeg(dirty);
    expect(out.bytes.includes('GPSLatitude')).toBe(false);
    expect(out.bytes.includes('ICC_PROFILE')).toBe(false);
    expect(out.bytes.includes('JFIF')).toBe(true);
    expect(out.bytes.subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]));
    expect(out.bytes.subarray(-2)).toEqual(Buffer.from([0xff, 0xd9]));
    // Stripping twice changes nothing.
    expect(sanitizeJpeg(out.bytes).bytes).toEqual(out.bytes);
  });

  it.each([
    ['PNG', Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex')],
    ['HTML', Buffer.from('<html><script>alert(1)</script></html>')],
    ['truncated JPEG', GREY.subarray(0, 40)],
    ['empty', Buffer.alloc(0)],
  ])('rejects %s', (_name, bytes) => {
    expect(() => sanitizeJpeg(bytes)).toThrow(InvalidImageError);
  });

  it('rejects a segment length that runs past the end', () => {
    const bad = Buffer.from(GREY);
    bad.writeUInt16BE(0xfff0, 4); // APP0 length
    expect(() => sanitizeJpeg(bad)).toThrow(InvalidImageError);
  });
});
