import { describe, expect, it, vi } from 'vitest';
import { createMockData } from '@msf/data';
import { postForm } from './form-post';
import { createRateLimiter } from './rate-limit';

const T = 'tenant-a';
const HOST = 'forms-site.example.test';
const node = (type: string, props: Record<string, unknown>) => ({ type, props });
const field = (name: string, extra: Record<string, unknown> = {}) => node('Input', { id: `f-${name}`, name, label: name, ...extra });
const send = () => node('Button', { id: 'send', label: 'Send', action: 'submit' });
const formNode = (extra: Record<string, unknown> = {}) =>
  node('Form', { id: 'contact-form', displayName: 'Contact form', children: [field('name', { required: true }), field('email', { type: 'email' }), send()], ...extra });

async function setup(form = formNode(), limits: { ip?: number; form?: number } = {}) {
  const data = createMockData({});
  const store = await data.stores.create(T, { name: 'N', subdomain: 'forms-site', templateId: 'tpl-fashion' }, 'user-a');
  await data.pages.saveDraft(T, store.id, 'contact', 'uk', { root: { props: { title: 'Contact' } }, content: [form] } as never, 'editor', 'user-a');
  await data.publish.create(T, store.id, 'user-a');
  let t = 0;
  const deps = {
    data,
    site: { tenantId: T, storeId: store.id },
    byIp: createRateLimiter(limits.ip ?? 5, 600_000, () => t),
    byForm: createRateLimiter(limits.form ?? 200, 86_400_000, () => t),
  };
  return { data, store, deps, advance: (ms: number) => (t += ms) };
}

const jsonReq = (body: unknown, headers: Record<string, string> = {}) =>
  new Request(`https://${HOST}/api/forms/contact-form`, {
    method: 'POST',
    headers: { host: HOST, 'content-type': 'application/json', 'x-forwarded-for': '1.1.1.1', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
const formReq = (fields: Record<string, string>, headers: Record<string, string> = {}) =>
  new Request(`https://${HOST}/api/forms/contact-form`, {
    method: 'POST',
    headers: { host: HOST, 'content-type': 'application/x-www-form-urlencoded', 'x-forwarded-for': '1.1.1.1', ...headers },
    body: new URLSearchParams(fields).toString(),
  });
const stored = async (s: Awaited<ReturnType<typeof setup>>) => (await s.data.forms.list(T, s.store.id)).items;

describe('posting a form with scripts', () => {
  it('stores the message and answers with the success text, and nothing of the message', async () => {
    const s = await setup(formNode({ successMessage: 'Sent!' }));
    const res = await postForm(jsonReq({ values: { name: ' Ann ', email: 'ann@example.com' } }), 'contact-form', s.deps);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, message: 'Sent!' });
    const items = await stored(s);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ status: 'NEW', content: { name: 'Ann', email: 'ann@example.com' } });
  });

  it('answers with the page to go to when the form has one', async () => {
    const s = await setup(formNode({ redirectTo: '/' }));
    const res = await postForm(jsonReq({ values: { name: 'Ann' } }), 'contact-form', s.deps);
    expect(await res.json()).toMatchObject({ ok: true, redirectTo: '/' });
  });

  it('answers with a message per field and keeps nothing when a field is wrong, without echoing the value', async () => {
    const s = await setup();
    const res = await postForm(jsonReq({ values: { name: '', email: 'secret-not-an-email' } }), 'contact-form', s.deps);
    expect(res.status).toBe(400);
    const text = await res.text();
    expect(text).not.toContain('secret-not-an-email');
    expect(JSON.parse(text).issues).toEqual([
      { path: 'name', message: 'Fill in this field' },
      { path: 'email', message: 'Enter an email like name@example.com' },
    ]);
    expect(await stored(s)).toHaveLength(0);
  });

  it('refuses a body that is not an object', async () => {
    const s = await setup();
    for (const body of ['not json', '[]', '"x"', 'null']) {
      const res = await postForm(jsonReq(body), 'contact-form', s.deps);
      expect(res.status, body).toBe(400);
    }
  });
});

describe('posting a form without scripts', () => {
  it('stores the message and sends the visitor back to the page with the form', async () => {
    const s = await setup();
    const res = await postForm(formReq({ name: 'Ann', email: 'ann@example.com' }), 'contact-form', s.deps);
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe('/contact#contact-form-sent');
    expect(await stored(s)).toHaveLength(1);
  });

  it('sends the visitor to the page the form names', async () => {
    const s = await setup(formNode({ redirectTo: '/' }));
    const res = await postForm(formReq({ name: 'Ann' }), 'contact-form', s.deps);
    expect(res.headers.get('location')).toBe('/');
  });

  it('sends the visitor back with an error and stores nothing when a field is wrong', async () => {
    const s = await setup();
    const res = await postForm(formReq({ name: '' }), 'contact-form', s.deps);
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe('/contact#contact-form-error');
    expect(await stored(s)).toHaveLength(0);
  });
});

describe('who may post', () => {
  it('gives the same 404 to a form that is unknown, only in a draft or from another site', async () => {
    const s = await setup();
    await s.data.pages.saveDraft(T, s.store.id, 'contact', 'uk', { root: { props: { title: 'C' } }, content: [formNode({ id: 'draft-form' })] } as never, 'editor', 'user-a');
    const other = await s.data.stores.create('tenant-b', { name: 'B', subdomain: 'other-site', templateId: 'tpl-fashion' }, 'user-b');
    const answers = [];
    for (const [id, deps] of [['nope', s.deps], ['draft-form', s.deps], ['contact-form', { ...s.deps, site: { tenantId: 'tenant-b', storeId: other.id } }]] as const) {
      const res = await postForm(jsonReq({ values: { name: 'A' } }), id, deps);
      answers.push([res.status, await res.text()]);
    }
    expect(new Set(answers.map((a) => JSON.stringify(a))).size).toBe(1);
    expect(answers[0]![0]).toBe(404);
    expect(await stored(s)).toHaveLength(0);
  });

  it('ignores a tenant or site named in the body', async () => {
    const s = await setup();
    await postForm(jsonReq({ values: { name: 'A', tenant_id: 'tenant-b', website_fcp_id: 'x' }, tenant_id: 'tenant-b', storeId: 'x' }), 'contact-form', s.deps);
    const [item] = await stored(s);
    expect(item!.tenantId).toBe(T);
    expect(item!.content).toEqual({ name: 'A' });
  });

  it('trusts the browser when it says the post comes from the site itself, even with a null origin', async () => {
    const s = await setup();
    const own = await postForm(jsonReq({ values: { name: 'A' } }, { origin: 'null', 'sec-fetch-site': 'same-origin' }), 'contact-form', s.deps);
    expect(own.status).toBe(200);
  });

  it('refuses a post the browser says comes from another site, or from another site of the same domain', async () => {
    const s = await setup();
    for (const site of ['cross-site', 'same-site']) {
      const res = await postForm(jsonReq({ values: { name: 'A' } }, { origin: `https://${HOST}`, 'sec-fetch-site': site }), 'contact-form', s.deps);
      expect(res.status, site).toBe(403);
    }
    expect(await stored(s)).toHaveLength(0);
  });

  it('refuses a post that comes from another site', async () => {
    const s = await setup();
    for (const origin of ['https://evil.test', 'null', 'https://forms-site.example.test.evil.test']) {
      const res = await postForm(jsonReq({ values: { name: 'A' } }, { origin }), 'contact-form', s.deps);
      expect(res.status, origin).toBe(403);
    }
    expect(await stored(s)).toHaveLength(0);
    const ok = await postForm(jsonReq({ values: { name: 'A' } }, { origin: `https://${HOST}` }), 'contact-form', s.deps);
    expect(ok.status).toBe(200);
  });
});

describe('spam and floods', () => {
  it('keeps a filled trap as spam with no content and answers as if it worked', async () => {
    const s = await setup();
    const res = await postForm(formReq({ _gotcha: 'http://spam.test', name: 'Bot' }), 'contact-form', s.deps);
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe('/contact#contact-form-sent');
    const [item] = await stored(s);
    expect(item).toMatchObject({ status: 'SPAM', content: {} });
    const json = await postForm(jsonReq({ _gotcha: 'x', values: { name: 'Bot' } }), 'contact-form', s.deps);
    expect(json.status).toBe(200);
  });

  it('refuses the sixth post from one address in ten minutes, and lets it through after the window', async () => {
    const s = await setup();
    const post = () => postForm(jsonReq({ values: { name: 'A' } }), 'contact-form', s.deps);
    for (let i = 0; i < 5; i++) expect((await post()).status).toBe(200);
    const refused = await post();
    expect(refused.status).toBe(429);
    expect(await refused.json()).toEqual({ error: 'Too many messages. Please try again later.' });
    expect(refused.headers.get('retry-after')).toBeTruthy();
    expect(await stored(s)).toHaveLength(5);
    const other = await postForm(jsonReq({ values: { name: 'A' } }, { 'x-forwarded-for': '2.2.2.2' }), 'contact-form', s.deps);
    expect(other.status).toBe(200);
    s.advance(600_001);
    expect((await post()).status).toBe(200);
  });

  it('refuses posts to one form past its daily limit, whoever sends them', async () => {
    const s = await setup(formNode(), { form: 3 });
    const from = (n: number) => postForm(jsonReq({ values: { name: 'A' } }, { 'x-forwarded-for': `9.9.9.${n}` }), 'contact-form', s.deps);
    for (let i = 0; i < 3; i++) expect((await from(i)).status).toBe(200);
    expect((await from(7)).status).toBe(429);
  });

  it('refuses a body over 32 KB before reading it into the form', async () => {
    const s = await setup();
    const big = JSON.stringify({ values: { name: 'x'.repeat(40_000) } });
    const res = await postForm(jsonReq(big), 'contact-form', s.deps);
    expect(res.status).toBe(413);
    const declared = await postForm(jsonReq({ values: { name: 'A' } }, { 'content-length': '99999' }), 'contact-form', s.deps);
    expect(declared.status).toBe(413);
    expect(await stored(s)).toHaveLength(0);
  });
});

describe('what the visitor sent stays private', () => {
  it('writes nothing of the message to the console, on success or failure', async () => {
    const s = await setup();
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    await postForm(jsonReq({ values: { name: 'Private Person', email: 'private@example.com' } }), 'contact-form', s.deps);
    await postForm(jsonReq({ values: { name: 'Private Person', email: 'private-bad' } }), 'contact-form', s.deps);
    const written = JSON.stringify(spies.flatMap((spy) => spy.mock.calls));
    spies.forEach((spy) => spy.mockRestore());
    expect(written).not.toContain('Private');
    expect(written).not.toContain('private');
  });

  it('keeps the page the visitor came from without its query, and no address', async () => {
    const s = await setup();
    await postForm(jsonReq({ values: { name: 'A' } }, { referer: `https://${HOST}/contact?token=abc#x`, 'user-agent': 'U'.repeat(500) }), 'contact-form', s.deps);
    const [item] = await stored(s);
    expect(JSON.stringify(item)).not.toContain('token');
    expect(JSON.stringify(item)).not.toContain('1.1.1.1');
    expect(item!.metadata.userAgent).toHaveLength(200);
  });
});

describe('the language of the page after sending', () => {
  async function inEnglish(form = formNode({ redirectTo: '/' })) {
    const s = await setup(form, { ip: 100 });
    await s.data.locales.add(T, s.store.id, { locale: 'en', copyFrom: true });
    await s.data.publish.create(T, s.store.id, 'user-a');
    return s;
  }

  it('keeps the visitor on the pages of the language the form was sent from', async () => {
    const s = await inEnglish();
    const en = await postForm(formReq({ name: 'Ann', _locale: 'en' }), 'contact-form', s.deps);
    expect(en.headers.get('location')).toBe('/en');
    const uk = await postForm(formReq({ name: 'Ann', _locale: 'uk' }), 'contact-form', s.deps);
    expect(uk.headers.get('location')).toBe('/');
    const json = await postForm(jsonReq({ values: { name: 'Ann' }, locale: 'en' }), 'contact-form', s.deps);
    expect(await json.json()).toMatchObject({ ok: true, redirectTo: '/en' });
  });

  it('puts the page of the language in the way back, for an error and for a message without a redirect', async () => {
    const s = await inEnglish(formNode());
    const sent = await postForm(formReq({ name: 'Ann', _locale: 'en' }), 'contact-form', s.deps);
    expect(sent.headers.get('location')).toBe('/en/contact#contact-form-sent');
    const bad = await postForm(formReq({ name: '', _locale: 'en' }), 'contact-form', s.deps);
    expect(bad.headers.get('location')).toBe('/en/contact#contact-form-error');
  });

  it('takes the language from the form that was found, not from a value posted for another site', async () => {
    const s = await inEnglish();
    const res = await postForm(formReq({ name: 'Ann', _locale: 'de' }), 'contact-form', s.deps);
    expect(res.headers.get('location')).toBe('/');
  });

  it('stores nothing under a forged language and answers on the pages of the default one', async () => {
    const s = await inEnglish();
    for (const locale of ['__proto__', 'constructor', 'x'.repeat(5000), 'EN', 'en-US', '../en', 'pl']) {
      const res = await postForm(formReq({ name: 'Ann', _locale: locale }), 'contact-form', s.deps);
      expect(res.status, locale.slice(0, 12)).toBeLessThan(400);
      expect(res.headers.get('location'), locale.slice(0, 12)).toBe('/');
      const json = await postForm(jsonReq({ values: { name: 'Ann' }, locale }), 'contact-form', s.deps);
      expect(json.status, locale.slice(0, 12)).toBeLessThan(500);
    }
    expect((await stored(s)).every((m) => m.locale === 'uk')).toBe(true);
  });

  it('does not take a language that belongs to another site', async () => {
    const s = await inEnglish();
    const other = await s.data.stores.create(T, { name: 'Other', subdomain: 'other-forms', templateId: 'tpl-fashion' }, 'user-a');
    await s.data.locales.add(T, other.id, { locale: 'pl', copyFrom: true });
    const res = await postForm(formReq({ name: 'Ann', _locale: 'pl' }), 'contact-form', s.deps);
    expect(res.headers.get('location')).toBe('/');
    expect((await stored(s)).every((m) => m.locale !== 'pl')).toBe(true);
  });

  it('never sends the visitor off the site, whatever address the form data holds', async () => {
    const s = await inEnglish();
    for (const redirectTo of ['//evil.test', 'https://evil.test/x', '/\\evil.test', 'javascript:alert(1)']) {
      const forged = { ...s.data, forms: { ...s.data.forms, spec: async (...a: Parameters<typeof s.data.forms.spec>) => ({ ...(await s.data.forms.spec(...a))!, redirectTo }) } };
      const deps = { ...s.deps, data: { ...s.data, forms: { ...forged.forms, submit: async (...a: Parameters<typeof s.data.forms.submit>) => {
        const r = await s.data.forms.submit(...a);
        return { ...r, spec: { ...r.spec, redirectTo } };
      } } } };
      const res = await postForm(formReq({ name: 'Ann', _locale: 'en' }), 'contact-form', deps as never);
      const to = res.headers.get('location')!;
      expect(to.startsWith('/') && !to.startsWith('//') && !to.includes('\\'), redirectTo).toBe(true);
      expect(to).toContain('/en/contact#');
      const scripted = await postForm(jsonReq({ values: { name: 'Ann' }, locale: 'en' }), 'contact-form', deps as never);
      expect(await scripted.json()).not.toHaveProperty('redirectTo');
    }
  });
});

describe('posting a form while the site is closed', () => {
  const close = async (s: Awaited<ReturnType<typeof setup>>) => {
    await s.data.stores.updateSettings(T, s.store.id, { maintenance: { enabled: true } }, 'user-a');
    await s.data.publish.create(T, s.store.id, 'user-a', { settings: true });
  };

  it('answers 503 to a script and to a plain form, and stores nothing', async () => {
    const s = await setup();
    await close(s);
    const scripted = await postForm(jsonReq({ values: { name: 'Ann' } }), 'contact-form', s.deps);
    expect(scripted.status).toBe(503);
    expect(scripted.headers.get('retry-after')).toBe('3600');
    expect(scripted.headers.get('cache-control')).toBe('no-store');
    expect(await scripted.json()).toEqual({ error: expect.any(String) });
    const plain = await postForm(formReq({ name: 'Ann' }), 'contact-form', s.deps);
    expect(plain.status).toBe(503);
    expect(plain.headers.get('content-type')).toContain('text/html');
    expect(await stored(s)).toHaveLength(0);
  });

  it('does not spend the visitor budget of the sender', async () => {
    const s = await setup(formNode(), { ip: 1 });
    await close(s);
    expect((await postForm(jsonReq({ values: { name: 'Ann' } }), 'contact-form', s.deps)).status).toBe(503);
    expect((await postForm(jsonReq({ values: { name: 'Ann' } }), 'contact-form', s.deps)).status).toBe(503);
  });

  it('takes messages again once the site is open', async () => {
    const s = await setup();
    await close(s);
    await s.data.stores.updateSettings(T, s.store.id, { maintenance: { enabled: false } }, 'user-a');
    await s.data.publish.create(T, s.store.id, 'user-a', { settings: true });
    expect((await postForm(jsonReq({ values: { name: 'Ann' } }), 'contact-form', s.deps)).status).toBe(200);
    expect(await stored(s)).toHaveLength(1);
  });

  it('closes only the site that is closed, and a draft that is on does not close it', async () => {
    const s = await setup();
    await s.data.stores.updateSettings(T, s.store.id, { maintenance: { enabled: true } }, 'user-a');
    expect((await postForm(jsonReq({ values: { name: 'Ann' } }), 'contact-form', s.deps)).status).toBe(200);
    const other = await setup();
    await close(other);
    const first = await setup();
    expect((await postForm(jsonReq({ values: { name: 'Bo' } }), 'contact-form', first.deps)).status).toBe(200);
  });
});

describe('posting a form to a site that was never published', () => {
  it('answers a plain 404 and stores nothing', async () => {
    const data = createMockData({});
    const store = await data.stores.create(T, { name: 'N', subdomain: 'draft-site', templateId: 'tpl-fashion' }, 'user-a');
    await data.pages.saveDraft(T, store.id, 'contact', 'uk', { root: { props: { title: 'Contact' } }, content: [formNode()] } as never, 'editor', 'user-a');
    const deps = { data, site: { tenantId: T, storeId: store.id }, byIp: createRateLimiter(5, 600_000), byForm: createRateLimiter(200, 86_400_000) };
    const scripted = await postForm(jsonReq({ values: { name: 'Ann' } }), 'contact-form', deps);
    expect(scripted.status).toBe(404);
    expect(await scripted.json()).toEqual({ error: 'Not found' });
    expect((await postForm(formReq({ name: 'Ann' }), 'contact-form', deps)).status).toBe(404);
    expect((await data.forms.list(T, store.id)).items).toHaveLength(0);
  });
});
