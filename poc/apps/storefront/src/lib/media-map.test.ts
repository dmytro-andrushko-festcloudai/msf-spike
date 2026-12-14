import { describe, expect, it } from 'vitest';
import { NotFoundError, type MediaAsset } from '@msf/data';
import type { PageData } from '@msf/block-schema';
import { mediaMapOf } from './media-map';

const asset = (id: string, over: Partial<MediaAsset> = {}): MediaAsset => ({
  id,
  tenantId: 'tenant-a',
  websiteId: 'site-a',
  storageKey: `tenant-a/websites/site-a/${id}.png`,
  originalFilename: 'photo.png',
  mimeType: 'image/png',
  sizeBytes: 10,
  width: 800,
  height: 600,
  status: 'READY',
  alt: 'A photo',
  createdDate: '2026-01-01T00:00:00.000Z',
  ...over,
});

const library = (assets: MediaAsset[]) => ({
  async get(tenantId: string, id: string) {
    const found = assets.find((a) => a.id === id && a.tenantId === tenantId);
    if (!found) throw new NotFoundError('File not found');
    return found;
  },
});

const image = (id: string, mediaId?: string) => ({ type: 'Image', props: { id, src: '/media/t/library/x.png', ...(mediaId ? { mediaId } : {}) } });
const page = (content: unknown[]): PageData => ({ content, root: { props: {} } }) as PageData;

describe('mediaMapOf', () => {
  it('gives the size and the description of each library image of the page', async () => {
    const map = await mediaMapOf(page([image('a', 'm1')]), 'tenant-a', 'site-a', () => library([asset('m1')]));
    expect(map).toEqual({ m1: { width: 800, height: 600, alt: 'A photo' } });
  });

  it('finds images inside other blocks', async () => {
    const nested = { type: 'Stack', props: { id: 's', children: [image('a', 'm1')] } };
    expect(Object.keys(await mediaMapOf(page([nested]), 'tenant-a', 'site-a', () => library([asset('m1')])))).toEqual(['m1']);
  });

  it('asks once for an image used twice, and not at all for a page without library images', async () => {
    let asked = 0;
    const counting = { get: async (t: string, id: string) => (asked++, library([asset('m1')]).get(t, id)) };
    await mediaMapOf(page([image('a', 'm1'), image('b', 'm1')]), 'tenant-a', 'site-a', () => counting);
    expect(asked).toBe(1);
    expect(await mediaMapOf(page([image('a')]), 'tenant-a', 'site-a', () => counting)).toEqual({});
    expect(asked).toBe(1);
  });

  it('does not touch the storage for a page without library images, so such a page never depends on it', async () => {
    const broken = () => {
      throw new Error('the storage is not configured');
    };
    expect(await mediaMapOf(page([image('a')]), 'tenant-a', 'site-a', broken)).toEqual({});
  });

  it('skips a missing file instead of failing the page', async () => {
    expect(await mediaMapOf(page([image('a', 'gone')]), 'tenant-a', 'site-a', () => library([]))).toEqual({});
  });

  it("never reads another tenant's file", async () => {
    const theirs = asset('m1', { tenantId: 'tenant-b' });
    expect(await mediaMapOf(page([image('a', 'm1')]), 'tenant-a', 'site-a', () => library([theirs]))).toEqual({});
  });

  it("skips a file of another site of the same tenant, but takes the tenant's own library", async () => {
    const other = asset('m1', { websiteId: 'site-b' });
    const shared = asset('m2', { websiteId: null });
    const map = await mediaMapOf(page([image('a', 'm1'), image('b', 'm2')]), 'tenant-a', 'site-a', () => library([other, shared]));
    expect(Object.keys(map)).toEqual(['m2']);
  });

  it('skips a file that is not finished or has no size', async () => {
    const pending = asset('m1', { status: 'PENDING' });
    const bare = asset('m2', { width: undefined, height: undefined });
    expect(await mediaMapOf(page([image('a', 'm1'), image('b', 'm2')]), 'tenant-a', 'site-a', () => library([pending, bare]))).toEqual({});
  });

  it('leaves out an empty description', async () => {
    const map = await mediaMapOf(page([image('a', 'm1')]), 'tenant-a', 'site-a', () => library([asset('m1', { alt: undefined })]));
    expect(map.m1).toEqual({ width: 800, height: 600 });
  });
});
