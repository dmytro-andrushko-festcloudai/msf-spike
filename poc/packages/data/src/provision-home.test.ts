import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createJobs, createMockData } from './index';

const contentTypes = (page: { data: { content: { type: string }[] } } | null) => page?.data.content.map((c) => c.type);

describe.each([
  ['in memory', () => undefined],
  ['with a state file, which is read again between calls', () => join(mkdtempSync(join(tmpdir(), 'poc-home-')), 'state.json')],
])('the home page of a site made from a template, %s', (_name, statePathOf) => {
  it('is the template home, not the first standard page the shop got meanwhile', async () => {
    const statePath = statePathOf();
    const data = createMockData({ statePath });
    const job = await createJobs(data, { statePath }).start('tenant-a', {
      name: 'new-shop',
      subdomain: 'new-shop',
      templateId: 'tpl-fashion',
      createdBy: 'user-a',
    } as never);
    expect(job.status).toBe('done');
    expect(await data.pages.getPublished(job.storeId!, '', 'uk')).toBeNull();
    await data.publish.create('tenant-a', job.storeId!, 'user-a');

    const reread = statePath ? createMockData({ statePath }) : data;
    expect(contentTypes(await reread.pages.getPublished(job.storeId!, '', 'uk'))).toEqual(['Stack', 'HeroSection', 'ProductList', 'Stack']);
    const pages = await reread.pages.list('tenant-a', job.storeId!);
    expect(pages.find((p) => p.slug === 'home')).toBeDefined();
  });

  it('keeps being the home after the hero is edited and published again', async () => {
    const statePath = statePathOf();
    const data = createMockData({ statePath });
    const jobs = createJobs(data, { statePath });
    const job = await jobs.start('tenant-a', { name: 'tier-shop', subdomain: 'tier-shop', templateId: 'tpl-fashion', createdBy: 'user-a' } as never);
    const draft = await data.pages.getDraft('tenant-a', job.storeId!, 'home', 'uk');
    const content = draft.data.content.map((c) => (c.type === 'HeroSection' ? { ...c, props: { ...c.props, children: [{ type: 'Text', props: { id: 'second', text: 'Second version' } }] } } : c));
    await data.pages.saveDraft('tenant-a', job.storeId!, 'home', 'uk', { ...draft.data, content } as never, 'editor', 'user-a');
    await data.publish.create('tenant-a', job.storeId!, 'user-a');
    const shown = await (statePath ? createMockData({ statePath }) : data).pages.getPublished(job.storeId!, '', 'uk');
    expect(JSON.stringify(shown?.data)).toContain('Second version');
  });
});
