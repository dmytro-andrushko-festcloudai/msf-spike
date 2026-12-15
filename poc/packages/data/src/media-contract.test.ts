import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from './errors';
import { MEDIA_MESSAGES, UploadGoneError, type MediaStorage } from './media';
import { bytes, indexOfText, jpeg, jpegWithMetadata, png } from './media-fixtures';
import { createLocalMedia } from './media-local';

const SECRET = 'contract-test-secret-sixteen+';
const T = 'tenant-a';
const W = 'site-a';

interface Driver {
  media: MediaStorage;
  /** What the browser does with the ticket: send the file to the address it was given. */
  put(ticket: { uploadUrl: string; headers: Record<string, string> }, body: Uint8Array, contentType?: string): Promise<void>;
  receive(token: string, body: Uint8Array, contentType: string): Promise<void>;
  advance(ms: number): void;
  reopen(): Driver;
  files(): string[];
  root: string;
}

function local(root = mkdtempSync(join(tmpdir(), 'msf-media-'))): Driver {
  let now = 1_700_000_000_000;
  const media = createLocalMedia({
    root,
    secret: SECRET,
    now: () => now,
    websiteExists: async (tenantId, websiteId) => tenantId === T && websiteId === W,
  });
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
  return {
    media,
    root,
    receive: (token, body, contentType) => media.receive(token, body, contentType),
    advance: (ms) => void (now += ms),
    reopen: () => local(root),
    files: () => walk(root).filter((f) => !f.endsWith('assets.json')),
    put: async (ticket, body, contentType) => {
      await media.receive(ticket.uploadUrl.split('/').pop()!, body, contentType ?? ticket.headers['Content-Type']!);
    },
  };
}

const DRIVERS: [string, () => Driver][] = [['local', () => local()]];

describe.each(DRIVERS)('MediaStorage (%s)', (_, make) => {
  const upload = async (d: Driver, file: Uint8Array, over: Partial<{ filename: string; mimeType: string; sizeBytes: number; tenantId: string; websiteId: string | null }> = {}) => {
    const ticket = await d.media.createUpload({ tenantId: T, websiteId: W, filename: 'photo.png', mimeType: 'image/png', sizeBytes: file.length, ...over });
    await d.put(ticket, file);
    return { ticket, asset: await d.media.complete(ticket.assetId, over.tenantId ?? T) };
  };

  describe('the upload', () => {
    it('goes create, send, complete and ends READY with what was read from the file', async () => {
      const d = make();
      const file = png(640, 480);
      const { ticket, asset } = await upload(d, file);
      expect(ticket).toMatchObject({ method: 'PUT', headers: { 'Content-Type': 'image/png' } });
      expect(new Date(ticket.expiresAt).getTime()).toBe(1_700_000_000_000 + 15 * 60 * 1000);
      expect(asset).toMatchObject({
        id: ticket.assetId,
        tenantId: T,
        websiteId: W,
        mimeType: 'image/png',
        status: 'READY',
        width: 640,
        height: 480,
        sizeBytes: file.length,
        originalFilename: 'photo.png',
      });
      expect(asset.checksum).toMatch(/^[0-9a-f]{64}$/);
      expect(asset.storageKey).toBe(`${T}/websites/${W}/${ticket.assetId}.png`);
      expect(d.media.publicUrl(asset)).toBe(`/media/${asset.storageKey}`);
    });

    it('takes the extension of the file from its content, not from the name', async () => {
      const d = make();
      const { asset } = await upload(d, jpeg(10, 10), { filename: 'looks-like.png', mimeType: 'image/jpeg' });
      expect(asset.storageKey.endsWith('.jpg')).toBe(true);
    });

    it('keeps no part of the file name in the path, only a cleaned copy as a label', async () => {
      const d = make();
      const { asset } = await upload(d, png(5, 5), { filename: '../../etc/evil\u0000.png' });
      expect(asset.originalFilename).toBe('evil.png');
      expect(d.files().join('\n')).not.toContain('evil');
    });

    it('is READY again, unchanged, when complete is called twice', async () => {
      const d = make();
      const { ticket, asset } = await upload(d, png(5, 5));
      expect(await d.media.complete(ticket.assetId, T)).toEqual(asset);
    });
  });

  describe('metadata in the file', () => {
    it('is not stored: the served file, its size and its checksum come from the cleaned bytes', async () => {
      const d = make();
      const file = jpegWithMetadata(40, 30, 6);
      const { asset } = await upload(d, file, { mimeType: 'image/jpeg', filename: 'photo.jpg' });
      const stored = await d.media.readByKey(asset.storageKey);
      expect(stored).not.toBeNull();
      expect(indexOfText(stored!.bytes, 'GPS')).toBe(-1);
      expect(indexOfText(stored!.bytes, 'xap')).toBe(-1);
      expect(asset).toMatchObject({ status: 'READY', width: 40, height: 30, sizeBytes: stored!.bytes.length });
      expect(stored!.bytes.length).toBeLessThan(file.length);
      expect(asset.checksum).toBe(createHash('sha256').update(stored!.bytes).digest('hex'));
      expect(d.files().map((f) => readFileSync(f)).every((b) => b.indexOf('GPS') === -1)).toBe(true);
    });

    it('fails the file, and keeps no copy, when it cannot be read safely', async () => {
      const d = make();
      const file = jpegWithMetadata(40, 30);
      const { asset } = await upload(d, file.slice(0, 70), { mimeType: 'image/jpeg', filename: 'cut.jpg' });
      expect(asset).toMatchObject({ status: 'FAILED', reason: MEDIA_MESSAGES.type });
      expect(d.files()).toEqual([]);
    });
  });

  describe('a file that is not what it says', () => {
    it.each([
      ['an SVG behind an image type', bytes('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'), 'image/png'],
      ['HTML behind an image type', bytes('<html><script>alert(1)</script></html>'), 'image/jpeg'],
      ['a JPEG that says PNG', jpeg(9, 9), 'image/png'],
      ['a truncated PNG', png(9, 9).slice(0, 14), 'image/png'],
    ])('fails %s with a reason and leaves nothing on disk', async (_n, file, mimeType) => {
      const d = make();
      const { ticket, asset } = await upload(d, file, { mimeType });
      expect(asset.status).toBe('FAILED');
      expect(asset.reason).toBe(MEDIA_MESSAGES.type);
      expect(d.files()).toEqual([]);
      expect(await d.media.list(T, W)).toEqual([]);
      expect(await d.media.readByKey(`${T}/websites/${W}/${ticket.assetId}.png`)).toBeNull();
    });
  });

  describe('createUpload refuses before anything is stored', () => {
    it.each(['image/svg+xml', 'image/gif', 'text/html', 'application/pdf', 'image/PNG', 'image/png; charset=x', ''])('the type %j', async (mimeType) => {
      const d = make();
      await expect(d.media.createUpload({ tenantId: T, websiteId: W, filename: 'a', mimeType, sizeBytes: 10 })).rejects.toThrow(MEDIA_MESSAGES.type);
      expect(await d.media.list(T, W)).toEqual([]);
    });
    it.each([[5 * 1024 * 1024 + 1, MEDIA_MESSAGES.tooLarge], [0, MEDIA_MESSAGES.empty], [-1, MEDIA_MESSAGES.empty], [1.5, MEDIA_MESSAGES.empty], [Number.NaN, MEDIA_MESSAGES.empty]])('the size %s', async (sizeBytes, message) => {
      const d = make();
      await expect(d.media.createUpload({ tenantId: T, websiteId: W, filename: 'a.png', mimeType: 'image/png', sizeBytes })).rejects.toThrow(message);
    });
    it('accepts exactly the limit', async () => {
      const d = make();
      await expect(d.media.createUpload({ tenantId: T, websiteId: W, filename: 'a.png', mimeType: 'image/png', sizeBytes: 5 * 1024 * 1024 })).resolves.toBeDefined();
    });
    it.each(['../x', 'a/b', 'a b', '', '.', '..', 'a\u0000'])('an id that could leave the folder: %j', async (id) => {
      const d = make();
      for (const over of [{ tenantId: id }, { websiteId: id }]) {
        await expect(d.media.createUpload({ tenantId: T, websiteId: W, filename: 'a.png', mimeType: 'image/png', sizeBytes: 5, ...over })).rejects.toThrow();
      }
    });
    it('a site that is not the tenant\u2019s, as if it did not exist', async () => {
      const d = make();
      await expect(d.media.createUpload({ tenantId: 'tenant-b', websiteId: W, filename: 'a.png', mimeType: 'image/png', sizeBytes: 5 })).rejects.toBeInstanceOf(NotFoundError);
      await expect(d.media.createUpload({ tenantId: T, websiteId: 'site-b', filename: 'a.png', mimeType: 'image/png', sizeBytes: 5 })).rejects.toBeInstanceOf(NotFoundError);
    });
    it('a refusal is a ValidationError a person can read', async () => {
      const d = make();
      await expect(d.media.createUpload({ tenantId: T, websiteId: W, filename: 'a.svg', mimeType: 'image/svg+xml', sizeBytes: 5 })).rejects.toBeInstanceOf(ValidationError);
    });
  });

  describe('the ticket', () => {
    const ticketFor = (d: Driver, file = png(5, 5)) => d.media.createUpload({ tenantId: T, websiteId: W, filename: 'a.png', mimeType: 'image/png', sizeBytes: file.length });

    it('works once: a second upload with it is a conflict and the first file stays', async () => {
      const d = make();
      const t = await ticketFor(d);
      await d.put(t, png(5, 5));
      await expect(d.put(t, png(6, 6))).rejects.toBeInstanceOf(ConflictError);
      expect((await d.media.complete(t.assetId, T)).width).toBe(5);
    });
    it('is refused after it expired', async () => {
      const d = make();
      const t = await ticketFor(d);
      d.advance(60 * 60 * 1000);
      await expect(d.put(t, png(5, 5))).rejects.toBeInstanceOf(UploadGoneError);
      expect(d.files()).toEqual([]);
    });
    it('is refused when changed, and when it belongs to another asset', async () => {
      const d = make();
      const [a, b] = [await ticketFor(d), await ticketFor(d)];
      const tokenOf = (t: { uploadUrl: string }) => t.uploadUrl.split('/').pop()!;
      await expect(d.receive(tokenOf(a).slice(0, -2) + 'xx', png(5, 5), 'image/png')).rejects.toBeInstanceOf(ForbiddenError);
      const swapped = [b.assetId, ...tokenOf(a).split('.').slice(1)].join('.');
      await expect(d.receive(swapped, png(5, 5), 'image/png')).rejects.toBeInstanceOf(ForbiddenError);
      expect(d.files()).toEqual([]);
    });
    it('does not take more bytes than were announced, or another content type', async () => {
      const d = make();
      const t = await ticketFor(d, png(5, 5));
      await expect(d.put(t, new Uint8Array(png(5, 5).length + 1))).rejects.toThrow(MEDIA_MESSAGES.tooLarge);
      await expect(d.put(t, png(5, 5), 'text/html')).rejects.toThrow(MEDIA_MESSAGES.type);
      expect(d.files()).toEqual([]);
      await d.put(t, png(5, 5));
      expect((await d.media.complete(t.assetId, T)).status).toBe('READY');
    });
    it('cannot be completed before the file was sent', async () => {
      const d = make();
      const t = await ticketFor(d);
      await expect(d.media.complete(t.assetId, T)).rejects.toBeInstanceOf(ConflictError);
    });
  });

  describe('another tenant', () => {
    it('does not see, complete, list or remove the files of this one', async () => {
      const d = make();
      const { ticket, asset } = await upload(d, png(5, 5));
      await expect(d.media.get('tenant-b', asset.id)).rejects.toBeInstanceOf(NotFoundError);
      await expect(d.media.remove(asset.id, 'tenant-b')).rejects.toBeInstanceOf(NotFoundError);
      await expect(d.media.complete(ticket.assetId, 'tenant-b')).rejects.toBeInstanceOf(NotFoundError);
      expect(await d.media.list('tenant-b', W)).toEqual([]);
      expect(await d.media.list(T, 'site-b')).toEqual([]);
      expect(await d.media.get(T, asset.id)).toEqual(asset);
    });
    it('cannot write into the folder of this tenant with its own ticket', async () => {
      const d = make();
      const pending = await d.media.createUpload({ tenantId: T, websiteId: W, filename: 'a.png', mimeType: 'image/png', sizeBytes: 100 });
      await expect(d.media.complete(pending.assetId, 'tenant-b')).rejects.toBeInstanceOf(NotFoundError);
      expect(d.files()).toEqual([]);
    });
  });

  describe('the library', () => {
    it('lists only finished files of the site, newest first, filtered by name', async () => {
      const d = make();
      const first = (await upload(d, png(5, 5), { filename: 'Summer sale.png' })).asset;
      d.advance(1000);
      const second = (await upload(d, png(6, 6), { filename: 'logo.png' })).asset;
      await d.media.createUpload({ tenantId: T, websiteId: W, filename: 'pending.png', mimeType: 'image/png', sizeBytes: 5 });
      expect((await d.media.list(T, W)).map((a) => a.id)).toEqual([second.id, first.id]);
      expect((await d.media.list(T, W, 'SUMMER')).map((a) => a.id)).toEqual([first.id]);
      expect(await d.media.list(T, W, 'nothing')).toEqual([]);
    });
    it('remove deletes the file and the record', async () => {
      const d = make();
      const { asset } = await upload(d, png(5, 5));
      await d.media.remove(asset.id, T);
      expect(d.files()).toEqual([]);
      expect(await d.media.list(T, W)).toEqual([]);
      expect(await d.media.readByKey(asset.storageKey)).toBeNull();
      await expect(d.media.remove(asset.id, T)).rejects.toBeInstanceOf(NotFoundError);
    });
    it('survives a restart', async () => {
      const d = make();
      const { asset } = await upload(d, png(5, 5));
      const again = d.reopen();
      expect(await again.media.list(T, W)).toEqual([asset]);
      expect((await again.media.readByKey(asset.storageKey))!.bytes).toEqual(png(5, 5));
    });
  });

  describe('readByKey', () => {
    it('gives the file and its record for a finished file only', async () => {
      const d = make();
      const { asset } = await upload(d, png(5, 5));
      const found = (await d.media.readByKey(asset.storageKey))!;
      expect(found.asset).toEqual(asset);
      expect(found.bytes).toEqual(png(5, 5));
      expect(await d.media.readByKey(`${T}/websites/${W}/00000000-0000-4000-8000-000000000000.png`)).toBeNull();
    });
    it.each([
      '../secret.txt',
      '..%2fsecret.txt',
      '%2e%2e/secret.txt',
      `${T}/websites/${W}/../../../secret.txt`,
      `${T}/websites/../websites/${W}/x.png`,
      '/etc/passwd',
      'C:\\Windows\\win.ini',
      `${T}/websites/${W}/a.png\u0000.txt`,
      `${T}\\websites\\${W}\\a.png`,
      `${T}/websites/${W}/.upload`,
      'assets.json',
      '',
      'a'.repeat(5000),
    ])('answers nothing for %j and never reads outside the root', async (key) => {
      const d = make();
      writeFileSync(join(d.root, '..', 'secret.txt'), 'top secret');
      await upload(d, png(5, 5));
      expect(await d.media.readByKey(key)).toBeNull();
      expect(existsSync(join(d.root, '..', 'secret.txt'))).toBe(true);
    });
    it('does not hand out a file whose record says it is not finished', async () => {
      const d = make();
      const t = await d.media.createUpload({ tenantId: T, websiteId: W, filename: 'a.png', mimeType: 'image/png', sizeBytes: png(5, 5).length });
      await d.put(t, png(5, 5));
      for (const ext of ['png', 'upload']) expect(await d.media.readByKey(`${T}/websites/${W}/${t.assetId}.${ext}`)).toBeNull();
    });
  });
});
