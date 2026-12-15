import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ForbiddenError, NotFoundError, ValidationError, createMockData, type DataStore } from './index';

const T = 'tenant-a';
const OTHER = 'tenant-b';

const node = (type: string, props: Record<string, unknown>) => ({ type, props });
const field = (name: string, extra: Record<string, unknown> = {}) => node('Input', { id: `f-${name}`, name, label: name, ...extra });
const send = () => node('Button', { id: 'send', label: 'Send', action: 'submit' });
const formNode = (extra: Record<string, unknown> = {}, fields: unknown[] = [field('name', { required: true }), field('email', { type: 'email' }), send()]) =>
  node('Form', { id: 'contact-form', displayName: 'Contact form', children: fields, ...extra });
const pageOf = (...content: unknown[]) => ({ root: { props: { title: 'Contact' } }, content }) as never;

async function setup(form = formNode(), statePath?: string) {
  const d = createMockData(statePath ? { statePath } : {});
  const s = await d.stores.create(T, { name: 'N', subdomain: 'forms-site', templateId: 'tpl-fashion' }, 'user-a');
  await d.pages.saveDraft(T, s.id, 'contact', 'uk', pageOf(form), 'editor', 'user-a');
  await d.publish.create(T, s.id, 'user-a');
  return { d, s, id: s.id };
}

const sent = (values: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({ values, ...extra });
const issuesOf = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    if (e instanceof ValidationError) return Object.fromEntries(e.issues.map((i) => [i.path, i.message]));
    throw e;
  }
  throw new Error('expected a ValidationError');
};

describe('finding a form', () => {
  it('knows a form of the published page, with its fields', async () => {
    const { d, id } = await setup();
    const spec = await d.forms.spec(id, 'contact-form');
    expect(spec).toMatchObject({ formKey: 'contact-form', formName: 'Contact form', pageSlug: 'contact', locale: 'uk' });
    expect(spec!.fields.map((f) => [f.name, f.kind, f.required])).toEqual([['name', 'text', true], ['email', 'email', false]]);
  });

  it('does not know a form that is only in a draft', async () => {
    const { d, id } = await setup();
    await d.pages.saveDraft(T, id, 'contact', 'uk', pageOf(formNode({ id: 'new-form' })), 'editor', 'user-a');
    expect(await d.forms.spec(id, 'new-form')).toBeNull();
  });

  it('does not find a form of another site', async () => {
    const { d, id } = await setup(formNode({ id: 'only-here' }));
    expect(await d.forms.spec(id, 'only-here')).not.toBeNull();
    expect(await d.forms.spec('store-b1', 'only-here')).toBeNull();
    await expect(d.forms.submit('store-b1', 'only-here', sent({ name: 'A' }))).rejects.toThrow(NotFoundError);
  });

  it('does not know a form that is not there, or any value in place of an id', async () => {
    const { d, id } = await setup();
    for (const key of ['nope', '', '__proto__', 'constructor']) expect(await d.forms.spec(id, key), key).toBeNull();
  });

  it('keeps the page to go to only while the published site has it', async () => {
    const { d, id } = await setup(formNode({ redirectTo: '/delivery' }));
    expect((await d.forms.spec(id, 'contact-form'))!.redirectTo).toBe('/delivery');
    await d.pages.remove(T, id, 'delivery', 'uk', 'user-a');
    await d.publish.create(T, id, 'user-a');
    expect((await d.forms.spec(id, 'contact-form'))!.redirectTo).toBeUndefined();
  });
});

describe('saving a page with a form', () => {
  it('refuses a page to go to that the site does not have, in plain words', async () => {
    const { d, id } = await setup();
    const save = (to: string) => d.pages.saveDraft(T, id, 'contact', 'uk', pageOf(formNode({ redirectTo: to })), 'editor', 'user-a');
    await expect(save('/nope')).rejects.toThrow(ValidationError);
    await expect(save('/nope')).rejects.toThrow('This page does not exist on your site');
    await expect(save('/delivery')).resolves.toBeTruthy();
    await expect(save('/')).resolves.toBeTruthy();
  });
});

describe('sending a form', () => {
  it('keeps what was filled in, trimmed, and nothing the form does not have', async () => {
    const { d, s, id } = await setup();
    await d.forms.submit(id, 'contact-form', sent({ name: '  Ann  ', email: 'ann@example.com', extra: 'x', __proto__: 'y', tenant_id: 'tenant-b', website_fcp_id: 'store-b1' }));
    const { items } = await d.forms.list(T, s.id);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ status: 'NEW', formKey: 'contact-form', formName: 'Contact form', pageSlug: 'contact', locale: 'uk', storeId: id, tenantId: T });
    expect(items[0]!.content).toEqual({ name: 'Ann', email: 'ann@example.com' });
  });

  it('says in plain words what to fix, next to the field', async () => {
    const { d, id } = await setup();
    expect(await issuesOf(d.forms.submit(id, 'contact-form', sent({ email: 'not-an-email' })))).toEqual({
      name: 'Fill in this field',
      email: 'Enter an email like name@example.com',
    });
  });

  it('never repeats what was typed in the message', async () => {
    const { d, id } = await setup();
    const secret = 'private-value-123';
    const messages = Object.values(await issuesOf(d.forms.submit(id, 'contact-form', sent({ name: 'Ann', email: secret }))));
    expect(messages.join(' ')).not.toContain(secret);
  });

  it('checks each kind of field', async () => {
    const fields = [
      field('phone', { type: 'tel' }),
      field('age', { type: 'number', min: 18, max: 99 }),
      field('about', { multiline: true }),
      node('Select', { id: 's', name: 'size', options: ['S', 'M'], required: true }),
      node('Switcher', { id: 'w', name: 'pick', options: ['a', 'b'] }),
      node('Checkbox', { id: 'c', name: 'agree', label: 'I agree', required: true }),
      send(),
    ];
    const { d, id } = await setup(formNode({}, fields));
    const ok = { size: 'S', agree: 'on' };
    await expect(d.forms.submit(id, 'contact-form', sent({ ...ok, phone: '+380 50 123 45 67', age: '30', about: 'line 1\nline 2', pick: 'b' }))).resolves.toBeTruthy();
    const bad = await issuesOf(d.forms.submit(id, 'contact-form', sent({ phone: 'abc', age: '12', about: 'x', size: 'XL', pick: 'c' })));
    expect(Object.keys(bad).sort()).toEqual(['age', 'agree', 'phone', 'pick', 'size']);
    expect(bad.agree).toBe('Tick this box to continue');
    expect(bad.size).toBe('Choose one of the options');
    expect(await issuesOf(d.forms.submit(id, 'contact-form', sent({ ...ok, age: '100' })))).toEqual({ age: 'Enter a number from 18 to 99' });
    expect(await issuesOf(d.forms.submit(id, 'contact-form', sent({ ...ok, age: 'NaN' })))).toEqual({ age: 'Enter a number from 18 to 99' });
  });

  it('turns a ticked box into true and an unticked one into false', async () => {
    const { d, s, id } = await setup(formNode({}, [field('name'), node('Checkbox', { id: 'c', name: 'news', label: 'News' }), send()]));
    await d.forms.submit(id, 'contact-form', sent({ name: 'A', news: 'on' }));
    await d.forms.submit(id, 'contact-form', sent({ name: 'B' }));
    expect((await d.forms.list(T, s.id)).items.map((i) => i.content.news).sort()).toEqual([false, true]);
  });

  it('limits the length, and refuses control characters', async () => {
    const { d, id } = await setup(formNode({}, [field('name'), field('about', { multiline: true }), send()]));
    expect(await issuesOf(d.forms.submit(id, 'contact-form', sent({ name: 'a'.repeat(2001) })))).toEqual({ name: 'Use at most 2000 characters' });
    expect(await issuesOf(d.forms.submit(id, 'contact-form', sent({ about: 'a'.repeat(5001) })))).toEqual({ about: 'Use at most 5000 characters' });
    await expect(d.forms.submit(id, 'contact-form', sent({ about: 'a'.repeat(5000) }))).resolves.toBeTruthy();
    expect(await issuesOf(d.forms.submit(id, 'contact-form', sent({ name: 'a\u0000b' })))).toEqual({ name: 'This field has characters that cannot be sent' });
    expect(await issuesOf(d.forms.submit(id, 'contact-form', sent({ name: 'one\ntwo' })))).toEqual({ name: 'This field has characters that cannot be sent' });
    await expect(d.forms.submit(id, 'contact-form', sent({ about: 'one\ntwo\ttab' }))).resolves.toBeTruthy();
  });

  it('keeps HTML and formulas as plain text', async () => {
    const { d, s, id } = await setup(formNode({}, [field('name'), send()]));
    await d.forms.submit(id, 'contact-form', sent({ name: '<img src=x onerror=alert(1)>' }));
    await d.forms.submit(id, 'contact-form', sent({ name: '=HYPERLINK("http://evil.test")' }));
    expect((await d.forms.list(T, s.id)).items.map((i) => i.content.name).sort()).toEqual(['<img src=x onerror=alert(1)>', '=HYPERLINK("http://evil.test")']);
  });

  it('takes a value that is not text for a missing one', async () => {
    const { d, id } = await setup();
    expect(await issuesOf(d.forms.submit(id, 'contact-form', sent({ name: { a: 1 }, email: ['x'] })))).toMatchObject({ name: 'Fill in this field' });
    await expect(d.forms.submit(id, 'contact-form', { values: null })).rejects.toThrow(ValidationError);
  });

  it('answers with the schema of the published page, not the draft', async () => {
    const { d, s, id } = await setup();
    await d.pages.saveDraft(T, id, 'contact', 'uk', pageOf(formNode({}, [field('phone', { required: true }), send()])), 'editor', 'user-a');
    await d.forms.submit(id, 'contact-form', sent({ name: 'Ann' }));
    expect((await d.forms.list(T, s.id)).items[0]!.content).toEqual({ name: 'Ann' });
  });

  it('keeps a spam catch as spam, with nothing the sender wrote', async () => {
    const { d, s, id } = await setup();
    await d.forms.submit(id, 'contact-form', sent({ name: 'Bot', email: 'bot@spam.test' }, { spam: true }));
    const { items } = await d.forms.list(T, s.id);
    expect(items[0]).toMatchObject({ status: 'SPAM', content: {} });
  });

  it('keeps only the referrer without its query, and a short browser line', async () => {
    const { d, s, id } = await setup();
    await d.forms.submit(id, 'contact-form', sent({ name: 'A' }, { metadata: { referrer: 'https://forms-site.localhost/contact?utm=a&email=x@y.z#top', userAgent: 'U'.repeat(500), ip: '10.0.0.1' } }));
    const { metadata } = (await d.forms.list(T, s.id)).items[0]!;
    expect(metadata.referrer).toBe('https://forms-site.localhost/contact');
    expect(metadata.userAgent).toHaveLength(200);
    expect(JSON.stringify(metadata)).not.toContain('10.0.0.1');
  });
});

describe('the owner of the site', () => {
  async function filled() {
    const ctx = await setup();
    for (const [i, n] of ['A', 'B', 'C'].entries()) {
      await ctx.d.forms.submit(ctx.id, 'contact-form', sent({ name: n }));
      if (i === 1) await ctx.d.forms.setStatus(T, ctx.s.id, (await ctx.d.forms.list(T, ctx.s.id)).items[0]!.id, 'ARCHIVED');
    }
    return ctx;
  }

  it('sees the newest first, in pages, and what forms there are', async () => {
    const { d, id } = await filled();
    const all = await d.forms.list(T, id);
    expect(all.items.map((i) => i.content.name)).toEqual(['C', 'B', 'A']);
    expect(all.total).toBe(3);
    expect(all.forms).toEqual([{ formKey: 'contact-form', formName: 'Contact form', count: 3 }]);
    expect((await d.forms.list(T, id, { limit: 2 })).items).toHaveLength(2);
    expect((await d.forms.list(T, id, { limit: 2, offset: 2 })).items.map((i) => i.content.name)).toEqual(['A']);
  });

  it('filters by form and by status', async () => {
    const { d, id } = await filled();
    expect((await d.forms.list(T, id, { status: 'ARCHIVED' })).items.map((i) => i.content.name)).toEqual(['B']);
    expect((await d.forms.list(T, id, { status: 'NEW' })).total).toBe(2);
    expect((await d.forms.list(T, id, { formKey: 'other' })).total).toBe(0);
  });

  it('marks a message as read by opening it, and leaves the other states alone', async () => {
    const { d, id } = await filled();
    const [first] = (await d.forms.list(T, id, { status: 'NEW' })).items;
    expect((await d.forms.open(T, id, first!.id)).status).toBe('READ');
    const archived = (await d.forms.list(T, id, { status: 'ARCHIVED' })).items[0]!;
    expect((await d.forms.open(T, id, archived.id)).status).toBe('ARCHIVED');
  });

  it('changes a status to one of the four, and nothing else', async () => {
    const { d, id } = await filled();
    const one = (await d.forms.list(T, id)).items[0]!;
    for (const status of ['READ', 'SPAM', 'ARCHIVED', 'NEW'] as const) expect((await d.forms.setStatus(T, id, one.id, status)).status).toBe(status);
    await expect(d.forms.setStatus(T, id, one.id, 'DELETED' as never)).rejects.toThrow(ValidationError);
  });

  it('is the only one who sees them', async () => {
    const { d, id } = await filled();
    const one = (await d.forms.list(T, id)).items[0]!;
    await expect(d.forms.list(OTHER, id)).rejects.toThrow(ForbiddenError);
    await expect(d.forms.open(OTHER, id, one.id)).rejects.toThrow(ForbiddenError);
    await expect(d.forms.setStatus(OTHER, id, one.id, 'READ')).rejects.toThrow(ForbiddenError);
    await expect(d.forms.remove(OTHER, id, one.id, true)).rejects.toThrow(ForbiddenError);
    await expect(d.forms.removeForm(OTHER, id, 'contact-form', true)).rejects.toThrow(ForbiddenError);
  });

  it('cannot reach a message of another site by its number', async () => {
    const { d, id } = await filled();
    const one = (await d.forms.list(T, id)).items[0]!;
    await expect(d.forms.open(OTHER, 'store-b1', one.id)).rejects.toThrow(NotFoundError);
    await expect(d.forms.open(T, 'store-a', one.id)).rejects.toThrow(NotFoundError);
  });

  it('deletes one message or a whole form only when asked to confirm', async () => {
    const { d, id } = await filled();
    const one = (await d.forms.list(T, id)).items[0]!;
    await expect(d.forms.remove(T, id, one.id, false as never)).rejects.toThrow('Confirm that you want to delete this');
    await expect(d.forms.remove(T, id, one.id, undefined as never)).rejects.toThrow(ValidationError);
    expect((await d.forms.list(T, id)).total).toBe(3);
    await d.forms.remove(T, id, one.id, true);
    expect((await d.forms.list(T, id)).total).toBe(2);
    await expect(d.forms.removeForm(T, id, 'contact-form', false as never)).rejects.toThrow(ValidationError);
    await d.forms.removeForm(T, id, 'contact-form', true);
    expect((await d.forms.list(T, id)).total).toBe(0);
  });

  it('loses the messages together with the site', async () => {
    const { d, id } = await filled();
    await d.stores.remove(T, id);
    const again = await d.stores.create(T, { name: 'N', subdomain: 'forms-site', templateId: 'tpl-fashion' }, 'user-a');
    expect((await d.forms.list(T, again.id)).total).toBe(0);
  });
});

describe('how long they are kept', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }));
  afterEach(() => vi.useRealTimers());

  it('removes a message after twelve months, and not before', async () => {
    vi.setSystemTime(new Date('2027-01-01T00:00:00Z'));
    const { d, id } = await setup();
    await d.forms.submit(id, 'contact-form', sent({ name: 'Old' }));
    vi.setSystemTime(new Date('2027-12-31T00:00:00Z'));
    await d.forms.submit(id, 'contact-form', sent({ name: 'Young' }));
    expect((await d.forms.list(T, id)).total).toBe(2);
    vi.setSystemTime(new Date('2028-01-02T00:00:00Z'));
    expect((await d.forms.list(T, id)).items.map((i) => i.content.name)).toEqual(['Young']);
  });

  it('keeps the messages of a form after it is taken off the page, until they expire', async () => {
    vi.setSystemTime(new Date('2027-01-01T00:00:00Z'));
    const { d, id } = await setup();
    await d.forms.submit(id, 'contact-form', sent({ name: 'Kept' }));
    await d.pages.saveDraft(T, id, 'contact', 'uk', pageOf(node('Text', { id: 't', text: 'No form' })), 'editor', 'user-a');
    await d.publish.create(T, id, 'user-a');
    expect(await d.forms.spec(id, 'contact-form')).toBeNull();
    expect((await d.forms.list(T, id)).total).toBe(1);
  });
});

describe('what the store keeps to itself', () => {
  it('writes nothing of a message to the console, and not into a failure', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((k) => vi.spyOn(console, k).mockImplementation(() => {}));
    const { d, id } = await setup();
    await d.forms.submit(id, 'contact-form', sent({ name: 'Secret Person', email: 'secret@example.com' }));
    await issuesOf(d.forms.submit(id, 'contact-form', sent({ name: 'Secret Person', email: 'bad' })));
    for (const spy of spies) expect(JSON.stringify(spy.mock.calls)).not.toMatch(/Secret Person|secret@example/);
    spies.forEach((s) => s.mockRestore());
  });

  it('survives a restart from the state file', async () => {
    const { mkdtempSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const statePath = join(mkdtempSync(join(tmpdir(), 'poc-forms-')), 'state.json');
    const { d, s, id } = await setup(formNode(), statePath);
    await d.forms.submit(id, 'contact-form', sent({ name: 'Ann' }));
    const again = createMockData({ statePath }) as DataStore;
    expect((await again.forms.list(T, s.id)).items[0]!.content).toEqual({ name: 'Ann' });
  });
});

describe('the contact page a new site starts with', () => {
  it('has a form that takes a message as soon as the site is published', async () => {
    const d = createMockData();
    const s = await d.stores.create(T, { name: 'Fresh', subdomain: 'fresh-site', templateId: 'tpl-fashion' }, 'user-a');
    await d.publish.create(T, s.id, 'user-a');
    const spec = await d.forms.spec(s.id, 'contact-form');
    expect(spec).toMatchObject({ pageSlug: 'contact' });
    expect(spec!.fields.map((f) => [f.name, f.required])).toEqual([['name', true], ['email', true], ['message', false], ['consent', true]]);
    await d.forms.submit(s.id, 'contact-form', sent({ name: 'Ann', email: 'ann@example.com', consent: 'on' }));
    expect((await d.forms.list(T, s.id)).total).toBe(1);
  });
});
