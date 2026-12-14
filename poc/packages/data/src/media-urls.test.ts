import { describe, expect, it } from 'vitest';
import { isMediaUrl, walkNodes, type PageNode } from '@msf/block-schema';
import { PAGE_TEMPLATES, templateBlocks } from './page-templates';
import { createMockData } from './index';
import { seedState } from './seed';

const imagesOf = (content: PageNode[]) => {
  const found: { type: string; key: string; value: unknown }[] = [];
  walkNodes(content, (node) => {
    for (const key of ['src', 'backgroundImage'] as const) {
      if (key in node.props) found.push({ type: node.type, key, value: (node.props as Record<string, unknown>)[key] });
    }
  });
  return found;
};

describe('images in the data the platform ships', () => {
  it('has no page template with an image from outside the library', () => {
    const found = PAGE_TEMPLATES.flatMap((template) => imagesOf(templateBlocks(template)));
    expect(found.length).toBeGreaterThan(0);
    for (const image of found) expect(isMediaUrl(image.value), `${image.type}.${image.key} = ${String(image.value)}`).toBe(true);
  });

  it('has no seeded page with an image from outside the library', () => {
    const revisions = Object.values(seedState().pages).flat();
    expect(revisions.length).toBeGreaterThan(0);
    for (const revision of revisions) {
      for (const image of imagesOf(revision.data.content)) expect(isMediaUrl(image.value), `${image.type}.${image.key} = ${String(image.value)}`).toBe(true);
    }
  });
});

describe("a site cannot show another owner's pictures", () => {
  const withImage = (src: string) => ({
    content: [{ type: 'Image', props: { id: 'i1', src, alt: 'x' } }],
    root: { props: { title: 'x' } },
  });
  const save = (src: string) => createMockData().pages.saveDraft('tenant-a', 'store-a', 'home', 'uk', withImage(src) as never, 'editor', 'user-a');

  it('keeps a page with a picture of its own site or library', async () => {
    await expect(save('/media/tenant-a/websites/store-a/a1.png')).resolves.toBeDefined();
    await expect(save('/media/tenant-a/library/a1.png')).resolves.toBeDefined();
  });

  it.each(['/media/tenant-b/websites/store-b1/a1.png', '/media/tenant-b/library/a1.png', '/media/tenant-a/websites/store-b1/a1.png'])(
    'refuses a picture of %s, and says what to do',
    async (src) => {
      await expect(save(src)).rejects.toMatchObject({ issues: [{ path: 'content.0.props.src', message: 'Choose an image from the media library' }] });
    },
  );
});
