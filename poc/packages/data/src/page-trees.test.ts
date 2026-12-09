import { describe, expect, it } from 'vitest';
import { createMockData } from './index';

const T = 'tenant-a';

const tree = (deepText: string, order: 'a' | 'b' = 'a') => ({
  content: [
    { type: 'RichText', props: { id: 'flat', body: 'Плоский' } },
    {
      type: 'Stack',
      props: {
        id: 's1',
        children: [{ type: 'Stack', props: { id: 's2', children: [{ type: 'Text', props: order === 'a' ? { id: 't', text: deepText } : { text: deepText, id: 't' } }] } }],
      },
    },
  ],
  root: { props: { title: 'Дерево' } },
});

async function setup() {
  const d = createMockData();
  const s = await d.stores.create(T, { name: 'N', subdomain: 'trees', templateId: 'tpl-fashion' }, 'user-a');
  const v1 = await d.publish.create(T, s.id, 'user-a');
  return { d, s, v1 };
}
const status = async (d: Awaited<ReturnType<typeof setup>>['d'], id: string) =>
  (await d.pages.list(T, id)).find((p) => p.slug === 'home')!.status;

describe('page trees in draft summaries, diffs and revisions', () => {
  it('counts a page as changed only when a nested node differs', async () => {
    const { d, s, v1 } = await setup();
    await d.pages.saveDraft(T, s.id, 'home', 'uk', tree('один'), 'editor', 'user-a');
    expect(await status(d, s.id)).toBe('changed');
    const v2 = await d.publish.create(T, s.id, 'user-a');
    expect(await status(d, s.id)).toBe('published');

    await d.pages.saveDraft(T, s.id, 'home', 'uk', tree('два'), 'editor', 'user-a');
    expect(await status(d, s.id)).toBe('changed');
    expect((await d.publish.diff(T, s.id, v2.id)).pages).toEqual([]);

    const v3 = await d.publish.create(T, s.id, 'user-a');
    expect((await d.publish.diff(T, s.id, v2.id)).pages).toEqual([{ slug: 'home', locale: 'uk', change: 'changed' }]);
    expect((await d.publish.diff(T, s.id, v1.id)).pages.map((p) => `${p.slug}:${p.change}`)).toEqual(['home:changed']);
    expect(v3.number).toBe(3);
  });

  it('treats a tree that only differs in key order as unchanged, and keeps the tree through restore', async () => {
    const { d, s } = await setup();
    await d.pages.saveDraft(T, s.id, 'home', 'uk', tree('один'), 'editor', 'user-a');
    await d.publish.create(T, s.id, 'user-a');
    await d.pages.saveDraft(T, s.id, 'home', 'uk', tree('один', 'b'), 'editor', 'user-a');
    expect(await status(d, s.id)).toBe('published');

    await d.pages.saveDraft(T, s.id, 'home', 'uk', tree('два'), 'editor', 'user-a');
    const revs = await d.pages.listRevisions(T, s.id, 'home', 'uk');
    let first;
    for (const r of revs) if (JSON.stringify((await d.pages.getRevision(T, s.id, r.id)).data).includes('один')) first = r;
    await d.pages.restoreRevision(T, s.id, first!.id, 'user-a', { page: { slug: 'home', locale: 'uk' } });
    const draft = await d.pages.getDraft(T, s.id, 'home', 'uk');
    expect(JSON.stringify(draft.data.content)).toContain('один');
    expect(await status(d, s.id)).toBe('published');
  });
});
