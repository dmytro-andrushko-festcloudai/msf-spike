import { describe, expect, it } from 'vitest';
import { ValidationError, createMockData } from './index';

const T = 'tenant-a';
const OTHER = 'tenant-b';

const node = (type: string, props: Record<string, unknown>) => ({ type, props });
const send = (id: string) => node('Button', { id: `${id}-send`, label: 'Send', action: 'submit' });
const form = (id: string, displayName: string | undefined) => node('Form', { id, ...(displayName === undefined ? {} : { displayName }), children: [node('Input', { id: `${id}-n`, name: 'name', label: 'Name' }), send(id)] });
const pageOf = (...content: unknown[]) => ({ root: { props: { title: 'Page' } }, content }) as never;

async function setup() {
  const d = createMockData({});
  const a = await d.stores.create(T, { name: 'A', subdomain: 'names-a', templateId: 'tpl-fashion' }, 'user-a');
  const b = await d.stores.create(OTHER, { name: 'B', subdomain: 'names-b', templateId: 'tpl-fashion' }, 'user-b');
  for (const slug of ['one', 'two']) await d.pages.create(T, a.id, { slug, title: slug, locale: 'uk' }, 'user-a');
  await d.pages.create(OTHER, b.id, { slug: 'one', title: 'one', locale: 'uk' }, 'user-b');
  return { d, a: a.id, b: b.id };
}

const save = (d: Awaited<ReturnType<typeof setup>>['d'], store: string, slug: string, tenant = T, ...content: unknown[]) =>
  d.pages.saveDraft(tenant, store, slug, 'uk', pageOf(...content), 'editor', 'user-a');
const issuesOf = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    if (e instanceof ValidationError) return e.issues;
    throw e;
  }
  throw new Error('expected a ValidationError');
};
const formOf = (draft: { data: { content: unknown[] } }) => (draft.data.content as { type: string; props: { id: string; displayName: string } }[]).find((n) => n.type === 'Form')!.props;
const nameOn = async (d: Awaited<ReturnType<typeof setup>>['d'], store: string, slug: string) => {
  const draft = await d.pages.getDraft(T, store, slug, 'uk');
  return formOf(draft).displayName;
};

describe('form names on a site', () => {
  it('refuses a name another form of the site already has, in plain words at the name field', async () => {
    const { d, a } = await setup();
    await save(d, a, 'one', T, form('f1', 'Contact'));
    const issues = await issuesOf(save(d, a, 'two', T, form('f2', '  contact ')));
    expect(issues).toEqual([{ path: 'content.0.props.displayName', message: 'Another form on this site is already called "contact". Give each form its own name so you can tell the answers apart.' }]);
  });

  it('refuses two forms of one page with the same name', async () => {
    const { d, a } = await setup();
    const issues = await issuesOf(save(d, a, 'one', T, form('f1', 'Contact'), form('f2', 'CONTACT')));
    expect(issues.map((i) => i.path)).toEqual(['content.1.props.displayName']);
  });

  it('lets a page be saved again with its own name', async () => {
    const { d, a } = await setup();
    await save(d, a, 'one', T, form('f1', 'Contact'));
    await expect(save(d, a, 'one', T, form('f1', 'Contact'))).resolves.toBeTruthy();
  });

  it('compares forms of one language only', async () => {
    const { d, a } = await setup();
    await save(d, a, 'one', T, form('f1', 'Contact'));
    await d.locales.add(T, a, { locale: 'pl' });
    await d.pages.create(T, a, { slug: 'pl-page', title: 'p', locale: 'pl' }, 'user-a');
    await expect(d.pages.saveDraft(T, a, 'pl-page', 'pl', pageOf(form('f9', 'Contact')), 'editor', 'user-a')).resolves.toBeTruthy();
  });

  it('does not compare with the forms of another site', async () => {
    const { d, a, b } = await setup();
    await save(d, a, 'one', T, form('f1', 'Contact'));
    await expect(save(d, b, 'one', OTHER, form('f1', 'Contact'))).resolves.toBeTruthy();
  });

  it('does not reveal or read the forms of another tenant: a swapped tenant or site is refused before any name check', async () => {
    const { d, a, b } = await setup();
    await save(d, a, 'one', T, form('f1', 'Contact'));
    await expect(save(d, a, 'one', OTHER, form('f2', 'Contact'))).rejects.not.toBeInstanceOf(ValidationError);
    await expect(save(d, b, 'one', T, form('f2', 'Contact'))).rejects.not.toBeInstanceOf(ValidationError);
  });

  it('does not block an old page that already shares a name; only a name changed to a taken one is refused', async () => {
    const { d, a } = await setup();
    await save(d, a, 'one', T, form('f1', 'Contact'));
    const old = (await d.pages.listRevisions(T, a, 'one', 'uk')).find((r) => r.isDraft)!;
    await save(d, a, 'one', T, form('f1', 'Renamed'));
    await save(d, a, 'two', T, form('f2', 'Contact'));
    // Restoring an older revision is how a duplicate can exist: it is not checked, so old pages stay usable.
    await d.pages.restoreRevision(T, a, old.id, 'user-a');
    expect(await nameOn(d, a, 'one')).toBe('Contact');
    await expect(save(d, a, 'one', T, form('f1', 'Contact'), node('Text', { id: 't', text: 'x' }))).resolves.toBeTruthy();
    await expect(save(d, a, 'one', T, form('f1', 'Contact 2'))).resolves.toBeTruthy();
    await expect(save(d, a, 'one', T, form('f1', 'Contact'))).rejects.toThrow(ValidationError);
  });

  it('fills in a name for a form that has none, unique among the forms of the site', async () => {
    const { d, a } = await setup();
    await save(d, a, 'one', T, form('f1', undefined));
    expect(await nameOn(d, a, 'one')).toBe('Contact form');
    await save(d, a, 'two', T, form('f2', ' '));
    expect(await nameOn(d, a, 'two')).toBe('Contact form 2');
  });

  it('refuses a form id that another page of the site already uses', async () => {
    const { d, a } = await setup();
    await save(d, a, 'one', T, form('same', 'First'));
    const issues = await issuesOf(save(d, a, 'two', T, form('same', 'Second')));
    expect(issues[0]!.path).toBe('content.0.props.id');
    expect(issues[0]!.message).toBe('This form is a copy of another form on this site. Add a new form from the block list instead.');
  });

  it('gives a copied page its own form names and ids', async () => {
    const { d, a } = await setup();
    await save(d, a, 'one', T, form('f1', 'Contact'));
    await d.pages.duplicate(T, a, 'one', 'uk', 'user-a');
    const copy = await d.pages.getDraft(T, a, 'one-copy', 'uk');
    const props = formOf(copy);
    expect(props.displayName).toBe('Contact 2');
    expect(props.id).not.toBe('f1');
  });
});

describe('adding a stock contact form', () => {
  it('numbers a new form that came with the stock name when the site already has one, without an error', async () => {
    const { d, a } = await setup();
    await save(d, a, 'one', T, form('f1', 'Contact form'));
    await save(d, a, 'two', T, form('f2', 'Contact form'));
    expect(await nameOn(d, a, 'one')).toBe('Contact form');
    expect(await nameOn(d, a, 'two')).toBe('Contact form 2');
    await expect(save(d, a, 'two', T, form('f2', 'Contact form'))).rejects.toThrow(ValidationError);
  });
});
