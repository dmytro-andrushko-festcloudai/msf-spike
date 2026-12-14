// Smallest files whose headers read as each format: enough for a type and size check, not meant to be decoded.
const u32be = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

export const png = (w: number, h: number) =>
  new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, ...u32be(13), ...ascii('IHDR'), ...u32be(w), ...u32be(h), 8, 2, 0, 0, 0, 0, 0, 0, 0]);

export const jpeg = (w: number, h: number) =>
  new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, (h >> 8) & 255, h & 255, (w >> 8) & 255, w & 255, 1, 1, 0x11, 0, 0xff, 0xd9]);

const riff = (chunk: number[]) => new Uint8Array([...ascii('RIFF'), ...u32be(0).reverse(), ...ascii('WEBP'), ...chunk]);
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
