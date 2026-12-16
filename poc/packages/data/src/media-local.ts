import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from './errors';
import {
  MEDIA_EXTENSIONS,
  MEDIA_LIMITS,
  MEDIA_MESSAGES,
  signUploadToken,
  sniffImage,
  verifyUploadToken,
  type ImageMime,
  type MediaAsset,
  type MediaStorage,
  type UploadRequest,
  type UploadTicket,
} from './media';
import { InvalidImageError, stripImageMetadata } from './media-strip';

const TICKET_TTL_MS = 15 * 60 * 1000;
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const PUBLIC_KEY = /^[A-Za-z0-9_-]{1,64}\/(?:websites\/[A-Za-z0-9_-]{1,64}|library)\/[A-Za-z0-9-]{1,64}\.(?:jpg|png|webp|avif|svg)$/;
const MAX_KEY = 300;

interface StoredAsset extends MediaAsset {
  pendingKey: string;
  receivedAt?: string;
}

export interface LocalMediaOptions {
  root: string;
  /** Signs the upload tickets; at least 16 characters. */
  secret: string;
  now?: () => number;
  /** Whether this tenant owns this site; asked for every upload to a site. */
  websiteExists?: (tenantId: string, websiteId: string) => Promise<boolean>;
}

export interface LocalMedia extends MediaStorage {
  /** What the upload address does: checks the ticket, takes the file and keeps it until `complete`. */
  receive(token: string, body: Uint8Array, contentType: string): Promise<void>;
}

const cleanName = (name: string) => {
  const last = name.split(/[\\/]/).pop() ?? '';
  return last.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 120) || 'image';
};

const publicOf = ({ pendingKey: _p, receivedAt: _r, ...asset }: StoredAsset): MediaAsset => ({ ...asset });

export function createLocalMedia({ root, secret, now = () => Date.now(), websiteExists }: LocalMediaOptions): LocalMedia {
  const base = resolve(root);
  const registry = join(base, 'assets.json');
  const records = new Map<string, StoredAsset>();
  if (existsSync(registry)) for (const rec of JSON.parse(readFileSync(registry, 'utf8')) as StoredAsset[]) records.set(rec.id, rec);

  const persist = () => {
    mkdirSync(base, { recursive: true });
    const tmp = `${registry}.${randomUUID()}.tmp`;
    writeFileSync(tmp, JSON.stringify([...records.values()]));
    renameSync(tmp, registry);
  };

  // Every path is built from ids that matched a strict pattern; this still refuses anything that would land outside the root.
  const pathOf = (key: string) => {
    const full = resolve(base, key);
    if (!full.startsWith(base + sep)) throw new ForbiddenError('Not allowed');
    return full;
  };
  const drop = (key: string | undefined) => key && rmSync(pathOf(key), { force: true });

  const own = (tenantId: string, assetId: string): StoredAsset => {
    const rec = records.get(assetId);
    if (!rec || rec.tenantId !== tenantId) throw new NotFoundError('File not found');
    return rec;
  };

  const fail = (rec: StoredAsset, reason: string): MediaAsset => {
    drop(rec.pendingKey);
    rec.status = 'FAILED';
    rec.reason = reason;
    persist();
    return publicOf(rec);
  };

  return {
    async createUpload(input: UploadRequest): Promise<UploadTicket> {
      const { tenantId, websiteId, filename, mimeType, sizeBytes } = input;
      if (!ID.test(tenantId) || (websiteId !== null && !ID.test(websiteId))) throw new ValidationError('Invalid site');
      if (!(MEDIA_LIMITS.mimeTypes as readonly string[]).includes(mimeType)) throw new ValidationError(MEDIA_MESSAGES.type);
      if (!Number.isInteger(sizeBytes) || sizeBytes < 1) throw new ValidationError(MEDIA_MESSAGES.empty);
      if (sizeBytes > MEDIA_LIMITS.maxBytes) throw new ValidationError(MEDIA_MESSAGES.tooLarge);
      if (websiteId !== null && !(await websiteExists?.(tenantId, websiteId))) throw new NotFoundError('Site not found');

      const assetId = randomUUID();
      const folder = websiteId === null ? `${tenantId}/library` : `${tenantId}/websites/${websiteId}`;
      const expiresAt = now() + TICKET_TTL_MS;
      records.set(assetId, {
        id: assetId,
        tenantId,
        websiteId,
        storageKey: `${folder}/${assetId}.${MEDIA_EXTENSIONS[mimeType as ImageMime]}`,
        pendingKey: `${folder}/${assetId}.upload`,
        originalFilename: cleanName(filename),
        mimeType,
        sizeBytes,
        status: 'PENDING',
        createdDate: new Date(now()).toISOString(),
      });
      persist();
      const token = signUploadToken(secret, { assetId, maxBytes: sizeBytes, expiresAt });
      return {
        assetId,
        uploadUrl: `/api/media/upload/${token}`,
        method: 'PUT',
        headers: { 'Content-Type': mimeType },
        expiresAt: new Date(expiresAt).toISOString(),
      };
    },

    async receive(token, body, contentType) {
      const claims = verifyUploadToken(secret, token, now());
      const rec = records.get(claims.assetId);
      if (!rec) throw new NotFoundError('File not found');
      if (rec.status !== 'PENDING' || rec.receivedAt) throw new ConflictError('This file was already sent');
      if (contentType !== rec.mimeType) throw new ValidationError(MEDIA_MESSAGES.type);
      if (body.length === 0) throw new ValidationError(MEDIA_MESSAGES.empty);
      if (body.length > Math.min(claims.maxBytes, MEDIA_LIMITS.maxBytes)) throw new ValidationError(MEDIA_MESSAGES.tooLarge);
      const target = pathOf(rec.pendingKey);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, body);
      rec.receivedAt = new Date(now()).toISOString();
      persist();
    },

    // TODO(svg): SVG is accepted with only serving headers as protection; see docs/todo.md "Sanitise uploaded SVG".
    async complete(assetId, tenantId) {
      const rec = own(tenantId, assetId);
      if (rec.status !== 'PENDING') return publicOf(rec);
      if (!rec.receivedAt) throw new ConflictError('Send the file first');
      const received = new Uint8Array(readFileSync(pathOf(rec.pendingKey)));
      const found = received.length <= MEDIA_LIMITS.maxBytes ? sniffImage(received) : undefined;
      if (!found || found.mime !== rec.mimeType) return fail(rec, MEDIA_MESSAGES.type);
      let bytes: Uint8Array;
      try {
        bytes = stripImageMetadata(received, found.mime);
      } catch (error) {
        if (error instanceof InvalidImageError) return fail(rec, MEDIA_MESSAGES.type);
        throw error;
      }
      const cleaned = sniffImage(bytes);
      if (cleaned?.mime !== found.mime || cleaned.width !== found.width || cleaned.height !== found.height) return fail(rec, MEDIA_MESSAGES.type);
      const finalPath = pathOf(rec.storageKey);
      mkdirSync(dirname(finalPath), { recursive: true });
      writeFileSync(finalPath, bytes);
      drop(rec.pendingKey);
      Object.assign(rec, {
        status: 'READY',
        width: found.width,
        height: found.height,
        sizeBytes: bytes.length,
        checksum: createHash('sha256').update(bytes).digest('hex'),
      });
      persist();
      return publicOf(rec);
    },

    async get(tenantId, assetId) {
      return publicOf(own(tenantId, assetId));
    },

    async list(tenantId, websiteId, query) {
      const needle = query?.trim().toLowerCase();
      return [...records.values()]
        .filter((r) => r.status === 'READY' && r.tenantId === tenantId && r.websiteId === websiteId)
        .filter((r) => !needle || r.originalFilename.toLowerCase().includes(needle) || (r.alt ?? '').toLowerCase().includes(needle))
        .reverse()
        .sort((a, b) => b.createdDate.localeCompare(a.createdDate))
        .map(publicOf);
    },

    publicUrl: (asset) => `/media/${asset.storageKey}`,

    async remove(assetId, tenantId) {
      const rec = own(tenantId, assetId);
      drop(rec.pendingKey);
      drop(rec.storageKey);
      records.delete(rec.id);
      persist();
    },

    async readByKey(key) {
      if (key.length > MAX_KEY || !PUBLIC_KEY.test(key)) return null;
      const rec = [...records.values()].find((r) => r.status === 'READY' && r.storageKey === key);
      if (!rec) return null;
      try {
        return { asset: publicOf(rec), bytes: new Uint8Array(readFileSync(pathOf(key))) };
      } catch {
        return null;
      }
    },
  };
}
