import { describe, expect, it } from 'vitest';
import { foreignMediaIssues, usesMedia } from './media-owner';
import type { PageNode } from './validate';

const node = (type: string, props: Record<string, unknown>): PageNode => ({ type, props }) as unknown as PageNode;
const image = (src: string) => node('Image', { id: 'i1', src });
const MINE = '/media/tenant-a/websites/site-a/a1.png';

describe('foreignMediaIssues', () => {
  it.each([
    ['its own site', MINE],
    ['its own tenant library', '/media/tenant-a/library/a1.png'],
    ['a built-in picture', '/block-assets/placeholder-square.svg'],
  ])('allows an image of %s', (_name, src) => {
    expect(foreignMediaIssues([image(src)], 'tenant-a', 'site-a')).toEqual([]);
  });

  it.each([
    ['another tenant', '/media/tenant-b/websites/site-a/a1.png'],
    ['another tenant library', '/media/tenant-b/library/a1.png'],
    ['another site of the same tenant', '/media/tenant-a/websites/site-b/a1.png'],
    ['a tenant whose name only starts like this one', '/media/tenant-ax/library/a1.png'],
    ['another tenant behind a CDN host', 'https://cdn.example.com/media/tenant-b/library/a1.png'],
  ])('refuses an image of %s, with the words the picker uses, at its place in the page', (_name, src) => {
    expect(foreignMediaIssues([node('Stack', { id: 's', children: [image(src)] })], 'tenant-a', 'site-a')).toEqual([
      { path: 'content.0.props.children.0.props.src', message: 'Choose an image from the media library' },
    ]);
  });

  it('checks the background of any block too', () => {
    const issues = foreignMediaIssues([node('Stack', { id: 's', backgroundImage: '/media/tenant-b/library/a1.png', children: [] })], 'tenant-a', 'site-a');
    expect(issues.map((i) => i.path)).toEqual(['content.0.props.backgroundImage']);
  });

  it('leaves addresses that are not library pictures to the schema', () => {
    expect(foreignMediaIssues([image('https://evil.com/a.png'), image('')], 'tenant-a', 'site-a')).toEqual([]);
  });

  it('does not take a product image address for a library one', () => {
    expect(foreignMediaIssues([node('Text', { id: 't', text: '/media/tenant-b/library/a1.png' })], 'tenant-a', 'site-a')).toEqual([]);
  });
});

describe('usesMedia', () => {
  const FILE = { id: 'a1', url: '/media/tenant-a/websites/site-a/a1.png' };

  it('finds an Image that shows the file, by its address or by its file id', () => {
    expect(usesMedia([image(FILE.url)], FILE)).toBe(true);
    expect(usesMedia([node('Image', { id: 'i2', src: '/block-assets/placeholder-square.svg', mediaId: 'a1' })], FILE)).toBe(true);
  });

  it('finds the file as the background of any block, deep in the page', () => {
    const page = [node('Stack', { id: 's', children: [node('Grid', { id: 'g', backgroundImage: FILE.url, children: [] })] })];
    expect(usesMedia(page, FILE)).toBe(true);
  });

  it('finds the file behind a CDN host', () => {
    expect(usesMedia([image(`https://cdn.example.com${FILE.url}`)], FILE)).toBe(true);
  });

  it('does not take another file, or a file whose name only starts like this one, for it', () => {
    expect(usesMedia([image('/media/tenant-a/websites/site-a/a2.png')], FILE)).toBe(false);
    expect(usesMedia([image('/media/tenant-a/websites/site-a/a1.png.png')], FILE)).toBe(false);
    expect(usesMedia([node('Image', { id: 'i', src: '/block-assets/placeholder-square.svg', mediaId: 'a10' })], FILE)).toBe(false);
  });

  it('does not take text for a picture', () => {
    expect(usesMedia([node('Text', { id: 't', text: FILE.url })], FILE)).toBe(false);
  });
});

describe('pictures of the items of a List', () => {
  const list = (image: string, extra: Record<string, unknown> = {}) =>
    node('List', { id: 'l', children: [], items: [{ title: 'One', image: MINE }, { title: 'Two', image }], ...extra });

  it('are held to the same owner rule as the picture of an Image', () => {
    expect(foreignMediaIssues([list(MINE)], 'tenant-a', 'site-a')).toEqual([]);
    expect(foreignMediaIssues([list('/media/tenant-b/library/a1.png')], 'tenant-a', 'site-a')).toEqual([
      { path: 'content.0.props.items.1.image', message: 'Choose an image from the media library' },
    ]);
    expect(foreignMediaIssues([list('/media/tenant-a/websites/site-b/a1.png')], 'tenant-a', 'site-a')).toHaveLength(1);
  });

  it('count as a use of the file', () => {
    expect(usesMedia([list(MINE)], { id: 'x', url: MINE })).toBe(true);
    expect(usesMedia([list(MINE)], { id: 'x', url: '/media/tenant-a/websites/site-a/zz.png' })).toBe(false);
  });

  it('survive an item that is not an object', () => {
    expect(foreignMediaIssues([node('List', { id: 'l', children: [], items: [null, 'x', 3] })], 'tenant-a', 'site-a')).toEqual([]);
  });
});


describe('the logo of the site header and footer', () => {
  const part = (type: string, logoSrc: string) => node(type, { id: type.toLowerCase(), logoSrc });
  const tests = [
    ['SiteHeader', 'site-header'],
    ['SiteFooter', 'site-footer'],
  ] as const;

  it.each(tests)('%s: allows a logo of its own site and tenant library', (type) => {
    expect(foreignMediaIssues([node('Stack', { id: 'z', children: [part(type, MINE)] })], 'tenant-a', 'site-a')).toEqual([]);
    expect(foreignMediaIssues([part(type, '/media/tenant-a/library/a1.png')], 'tenant-a', 'site-a')).toEqual([]);
  });

  it.each(tests)('%s: refuses a logo of another tenant or of another site', (type) => {
    for (const src of ['/media/tenant-b/websites/site-a/a1.png', '/media/tenant-b/library/a1.png', '/media/tenant-a/websites/site-b/a1.png']) {
      expect(foreignMediaIssues([node('Stack', { id: 'z', children: [part(type, src)] })], 'tenant-a', 'site-a'), src).toEqual([
        { path: 'content.0.props.children.0.props.logoSrc', message: 'Choose an image from the media library' },
      ]);
    }
  });

  it.each(tests)('%s: counts as a use of the file, so a used logo cannot be deleted', (type) => {
    expect(usesMedia([node('Stack', { id: 'z', children: [part(type, MINE)] })], { id: 'x', url: MINE })).toBe(true);
    expect(usesMedia([part(type, MINE)], { id: 'x', url: '/media/tenant-a/websites/site-a/other.png' })).toBe(false);
  });
});
