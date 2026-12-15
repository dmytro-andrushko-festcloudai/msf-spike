// Smallest files whose headers read as each format: enough for a type and size check, not meant to be decoded.
const u32be = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

export const png = (w: number, h: number) =>
  new Uint8Array([
    137, 80, 78, 71, 13, 10, 26, 10, ...u32be(13), ...ascii('IHDR'), ...u32be(w), ...u32be(h), 8, 2, 0, 0, 0, 0, 0, 0, 0,
    ...u32be(0), ...ascii('IEND'), 0xae, 0x42, 0x60, 0x82,
  ]);

export const jpeg = (w: number, h: number) =>
  new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, (h >> 8) & 255, h & 255, (w >> 8) & 255, w & 255, 1, 1, 0x11, 0, 0xff, 0xd9]);

const riff = (chunk: number[]) => new Uint8Array([...ascii('RIFF'), ...u32be(chunk.length + 4).reverse(), ...ascii('WEBP'), ...chunk]);
const le24 = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255];

export const webpLossy = (w: number, h: number) =>
  riff([...ascii('VP8 '), 10, 0, 0, 0, 0, 0, 0, 0x9d, 0x01, 0x2a, w & 255, (w >> 8) & 0x3f, h & 255, (h >> 8) & 0x3f]);

export const webpLossless = (w: number, h: number) => {
  const bits = (w - 1) | ((h - 1) << 14);
  return riff([...ascii('VP8L'), 5, 0, 0, 0, 0x2f, bits & 255, (bits >> 8) & 255, (bits >> 16) & 255, (bits >>> 24) & 255]);
};

export const webpExtended = (w: number, h: number) =>
  riff([...ascii('VP8X'), 10, 0, 0, 0, 0, 0, 0, 0, ...le24(w - 1), ...le24(h - 1)]);

export const avif = (w: number, h: number) => {
  const ispe = [...u32be(20), ...ascii('ispe'), 0, 0, 0, 0, ...u32be(w), ...u32be(h)];
  const ipco = [...u32be(8 + ispe.length), ...ascii('ipco'), ...ispe];
  const iprp = [...u32be(8 + ipco.length), ...ascii('iprp'), ...ipco];
  const meta = [...u32be(12 + iprp.length), ...ascii('meta'), 0, 0, 0, 0, ...iprp];
  const ftyp = [...u32be(24), ...ascii('ftyp'), ...ascii('avif'), 0, 0, 0, 0, ...ascii('avif'), ...ascii('mif1')];
  return new Uint8Array([...ftyp, ...meta]);
};

export const bytes = (s: string) => new TextEncoder().encode(s);

const u32le = (n: number) => u32be(n).reverse();
const u16be = (n: number) => [(n >> 8) & 255, n & 255];
export const concat = (...parts: ArrayLike<number>[]) => new Uint8Array(parts.flatMap((p) => Array.from(p)));

/** Where a block of text sits in a file, or -1. */
export const indexOfText = (haystack: Uint8Array, text: string) => Buffer.from(haystack).indexOf(text);

/** Little-endian TIFF with a camera name and, when given, an orientation; the camera name carries a GPS marker. */
export const tiff = (orientation?: number) => {
  const entries: number[][] = [];
  const make = ascii('GPS-secret-cam\0');
  const count = orientation === undefined ? 1 : 2;
  const dataAt = 8 + 2 + count * 12 + 4;
  entries.push([0x0f, 0x01, 2, 0, ...u32le(make.length), ...u32le(dataAt)]);
  if (orientation !== undefined) entries.push([0x12, 0x01, 3, 0, 1, 0, 0, 0, orientation, 0, 0, 0]);
  return [...ascii('II'), 42, 0, ...u32le(8), count, 0, ...entries.flat(), 0, 0, 0, 0, ...make];
};

const SOS_SCAN = [0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd0, 0x78];
const segment = (marker: number, payload: number[]) => [0xff, marker, ...u16be(payload.length + 2), ...payload];

/** A JPEG that carries every kind of metadata the stripper must remove, and an ICC profile it must keep. */
export const jpegWithMetadata = (w: number, h: number, orientation?: number) =>
  new Uint8Array([
    0xff, 0xd8,
    ...segment(0xe0, [...ascii('JFIF'), 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]),
    ...segment(0xe1, [...ascii('Exif'), 0, 0, ...tiff(orientation)]),
    ...segment(0xe1, [...ascii('http://ns.adobe.com/xap/1.0/'), 0, ...ascii('<x:xmpmeta>secret-xmp</x:xmpmeta>')]),
    ...segment(0xed, [...ascii('Photoshop 3.0'), 0, ...ascii('8BIM-iptc-secret')]),
    ...segment(0xfe, ascii('comment-secret')),
    ...segment(0xe2, [...ascii('ICC_PROFILE'), 0, 1, 1, ...ascii('icc-payload')]),
    ...segment(0xdb, [0, ...new Array(64).fill(3)]),
    ...segment(0xc0, [8, ...u16be(h), ...u16be(w), 1, 1, 0x11, 0]),
    ...segment(0xda, [1, 1, 0, 0, 63, 0]),
    ...SOS_SCAN,
    0xff, 0xd9,
  ]);
export const JPEG_SCAN = SOS_SCAN;

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (data: number[]) => {
  let c = 0xffffffff;
  for (const b of data) c = CRC_TABLE[(c ^ b) & 255]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
export const pngChunk = (type: string, data: number[]) => [...u32be(data.length), ...ascii(type), ...data, ...u32be(crc32([...ascii(type), ...data]))];

/** A PNG with text, XMP, time and EXIF chunks around a colour profile and the picture data. */
export const pngWithMetadata = (w: number, h: number, orientation?: number) =>
  new Uint8Array([
    137, 80, 78, 71, 13, 10, 26, 10,
    ...pngChunk('IHDR', [...u32be(w), ...u32be(h), 8, 2, 0, 0, 0]),
    ...pngChunk('tEXt', [...ascii('Comment'), 0, ...ascii('text-secret GPS')]),
    ...pngChunk('iCCP', [...ascii('icc'), 0, 0, ...ascii('profile-bytes')]),
    ...pngChunk('iTXt', [...ascii('XML:com.adobe.xmp'), 0, 0, 0, 0, 0, ...ascii('http://ns.adobe.com/xap/1.0/ xmp-secret')]),
    ...pngChunk('zTXt', [...ascii('Note'), 0, 0, ...ascii('ztxt-secret')]),
    ...pngChunk('tIME', [7, 0xe9, 12, 15, 10, 20, 30]),
    ...pngChunk('eXIf', tiff(orientation)),
    ...pngChunk('IDAT', ascii('picture-data')),
    ...pngChunk('IEND', []),
  ]);

const webpChunk = (type: string, data: number[]) => [...ascii(type), ...u32le(data.length), ...data, ...(data.length % 2 ? [0] : [])];
export const WEBP_PICTURE = [0, 0, 0, 0x9d, 0x01, 0x2a, 0, 1, 0, 1, 7];

/** An extended WebP that carries EXIF and XMP chunks beside a colour profile and the picture. */
export const webpWithMetadata = (w: number, h: number) =>
  riff([
    ...webpChunk('VP8X', [0x2c, 0, 0, 0, ...le24(w - 1), ...le24(h - 1)]),
    ...webpChunk('ICCP', ascii('icc-profile')),
    ...webpChunk('VP8 ', WEBP_PICTURE),
    ...webpChunk('EXIF', [...ascii('Exif'), 0, 0, ...tiff(6)]),
    ...webpChunk('XMP ', ascii('http://ns.adobe.com/xap/1.0/ odd')),
  ]);

const box = (type: string, payload: number[]) => [...u32be(8 + payload.length), ...ascii(type), ...payload];
const fullBox = (type: string, payload: number[], version = 0) => box(type, [version, 0, 0, 0, ...payload]);
export const AVIF_PICTURE = ascii('av01-picture-bytes');
export const AVIF_EXIF = [...u32be(0), ...ascii('Exif'), 0, 0, ...tiff(6), ...ascii('GPS')];
export const AVIF_XMP = ascii('http://ns.adobe.com/xap/1.0/ <rdf>secret</rdf>');

export interface AvifOptions {
  constructionMethod?: number;
  /** Moves the Exif item's data this many bytes past the end of the file. */
  exifOffsetPastEnd?: number;
  /** Item version of the entries in the item list. */
  infeVersion?: number;
  extraTopLevel?: number[];
}

/** An AVIF whose Exif and XMP items live in the media data box, found through the item list and the item locations. */
export const avifWithMetadata = (w: number, h: number, o: AvifOptions = {}) => {
  const ftyp = box('ftyp', [...ascii('avif'), 0, 0, 0, 0, ...ascii('avif'), ...ascii('mif1')]);
  const infe = (id: number, type: string, extra: number[] = []) =>
    fullBox('infe', [...u16be(id), 0, 0, ...ascii(type), 0, ...extra], o.infeVersion ?? 2);
  const iinf = fullBox('iinf', [...u16be(3), ...infe(1, 'av01'), ...infe(2, 'Exif'), ...infe(3, 'mime', [...ascii('application/rdf+xml'), 0])]);
  const ispe = fullBox('ispe', [...u32be(w), ...u32be(h)]);
  const iprp = box('iprp', box('ipco', ispe));
  const build = (mdatStart: number) => {
    const at = [mdatStart, mdatStart + AVIF_PICTURE.length, mdatStart + AVIF_PICTURE.length + AVIF_EXIF.length];
    const item = (id: number, offset: number, length: number, method = 0) => [...u16be(id), ...u16be(method), 0, 0, 0, 1, ...u32be(offset), ...u32be(length)];
    const iloc = fullBox(
      'iloc',
      [0x44, 0x00, ...u16be(3), ...item(1, at[0]!, AVIF_PICTURE.length), ...item(2, at[1]! + (o.exifOffsetPastEnd ?? 0), AVIF_EXIF.length, o.constructionMethod ?? 0), ...item(3, at[2]!, AVIF_XMP.length)],
      1,
    );
    return fullBox('meta', [...iinf, ...iloc, ...iprp]);
  };
  const metaLength = build(0).length;
  const mdatStart = ftyp.length + metaLength + 8;
  const mdat = box('mdat', [...AVIF_PICTURE, ...AVIF_EXIF, ...AVIF_XMP]);
  return new Uint8Array([...ftyp, ...build(mdatStart), ...mdat, ...(o.extraTopLevel ?? [])]);
};

/** A WebP with the animation flag, an ANIM chunk and one frame. */
export const webpAnimated = (w: number, h: number) =>
  riff([
    ...webpChunk('VP8X', [0x12, 0, 0, 0, ...le24(w - 1), ...le24(h - 1)]),
    ...webpChunk('ANIM', [0, 0, 0, 0, 0, 0]),
    ...webpChunk('ANMF', [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 10, 0, 0, 0, 0, 0, ...webpChunk('VP8 ', WEBP_PICTURE)]),
  ]);
