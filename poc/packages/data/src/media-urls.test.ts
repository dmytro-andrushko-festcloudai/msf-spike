import { describe, expect, it } from 'vitest';
import { isMediaUrl, walkNodes, type PageNode } from '@msf/block-schema';
import { PAGE_TEMPLATES, templateBlocks } from './page-templates';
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
