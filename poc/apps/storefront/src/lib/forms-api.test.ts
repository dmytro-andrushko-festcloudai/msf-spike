import { describe, expect, it } from 'vitest';
import { createMockData } from '@msf/data';
import { csvOf, exportForm, listForms, removeAllOf, removeOne, setStatusOf } from './forms-api';
import { postForm } from './form-post';
import { createRateLimiter } from './rate-limit';

const T = 'tenant-a';
const node = (type: string, props: Record<string, unknown>) => ({ type, props });
const field = (form: string, name: string) => node('Input', { id: `f-${form}-${name}`, name, label: name });
const form = (id: string) =>
  node('Form', { id, displayName: `Form ${id}`, children: [field(id, 'name'), field(id, 'note'), node('Button', { id: `s-${id}`, label: 'Send', action: 'submit' })] });

async function setup() {
  const data = createMockData({});
  const store = await data.stores.create(T, { name: 'N', subdomain: 'forms-site', templateId: 'tpl-fashion' }, 'user-a');
  await data.pages.saveDraft(T, store.id, 'contact', 'uk', { root: { props: { title: 'C' } }, content: [form('one'), form('two')] } as never, 'editor', 'user-a');
  await data.publish.create(T, store.id, 'user-a');
  const send = (id: string, values: Record<string, string>, ip: string) =>
    postForm(
      new Request(`https://x.test/api/forms/${id}`, {
        method: 'POST',
        headers: { host: 'x.test', 'content-type': 'application/json', 'x-forwarded-for': ip },
        body: JSON.stringify({ values }),
      }),
      id,
      { data, site: { tenantId: T, storeId: store.id }, byIp: createRateLimiter(99, 1000), byForm: createRateLimiter(99, 1000) },
    );
  return { data, storeId: store.id, send };
}
const url = (q = '') => new URL(`https://x.test/api/stores/s/forms${q}`);

describe('csvOf', () => {
  const row = (content: Record<string, string>, status = 'NEW') => ({ createdAt: '2026-12-15T10:00:00.000Z', status, content }) as never;

  it('makes a column for every field any message has, in order of first appearance', () => {
    const lines = csvOf([row({ name: 'A' }), row({ name: 'B', phone: '1' })]).replace('﻿', '').split('\r\n');
    expect(lines[0]).toBe('Received,Status,name,phone');
    expect(lines[1]).toBe('2026-12-15T10:00:00.000Z,NEW,A,');
    expect(lines[2]).toBe('2026-12-15T10:00:00.000Z,NEW,B,1');
  });

  it.each(['=', '+', '-', '@', '\t', '\r'])('defuses a value that starts with %j so a spreadsheet never runs it', (c) => {
    const csv = csvOf([row({ name: `${c}cmd|calc` })]);
    expect(csv).toContain(`'${c}cmd|calc`);
  });

  it('quotes commas, quotes and line breaks', () => {
    const csv = csvOf([row({ name: 'a,b', note: 'say "hi"\nbye' })]);
    expect(csv).toContain('"a,b"');
    expect(csv).toContain('"say ""hi""\nbye"');
  });

  it('adds the time of the site next to the one in UTC, which stays as it was', () => {
    const lines = csvOf([row({ name: 'A' })], 'Europe/Kyiv').replace('﻿', '').split('\r\n');
    expect(lines[0]).toBe('Received,Received (Europe/Kyiv),Status,name');
    expect(lines[1]).toBe('2026-12-15T10:00:00.000Z,2026-12-15 12:00:00,NEW,A');
  });

  it('follows the summer time of the zone', () => {
    const summer = { createdAt: '2026-07-01T10:00:00.000Z', status: 'NEW', content: { name: 'A' } } as never;
    expect(csvOf([summer], 'Europe/Kyiv').split('\r\n')[1]).toBe('2026-07-01T10:00:00.000Z,2026-07-01 13:00:00,NEW,A');
    expect(csvOf([summer], 'America/New_York').split('\r\n')[1]).toBe('2026-07-01T10:00:00.000Z,2026-07-01 06:00:00,NEW,A');
  });

  it('has no extra column for a site with no time zone', () => {
    expect(csvOf([row({ name: 'A' })]).replace('﻿', '').split('\r\n')[0]).toBe('Received,Status,name');
  });

  it.each(['Mars/Base', 'europe/kyiv', '../etc', '=cmd|calc', '__proto__', 'Europe/Kyiv '])('falls back to UTC for the zone %j, and says so in the header', (zone) => {
    const lines = csvOf([row({ name: 'A' })], zone).replace('﻿', '').split('\r\n');
    expect(lines[0]).toBe('Received,Received (UTC),Status,name');
    expect(lines[1]).toBe('2026-12-15T10:00:00.000Z,2026-12-15 10:00:00,NEW,A');
  });

  it('keeps a value that looks like a formula inert next to the time columns', () => {
    expect(csvOf([row({ name: '=cmd|calc' })], 'Europe/Kyiv')).toContain("'=cmd|calc");
  });

  it('starts with a byte order mark so a spreadsheet reads the letters right', () => {
    expect(csvOf([row({ name: 'A' })]).startsWith('﻿')).toBe(true);
  });
});

describe('the owner of a site', () => {
  it('lists messages with the forms and their counts, filtered and paged', async () => {
    const s = await setup();
    await s.send('one', { name: 'A' }, '1.1.1.1');
    await s.send('one', { name: 'B' }, '1.1.1.2');
    await s.send('two', { name: 'C' }, '1.1.1.3');
    const all = await (await listForms(s.data, T, s.storeId, url())).json();
    expect(all.total).toBe(3);
    expect(all.forms).toEqual(expect.arrayContaining([{ formKey: 'one', formName: 'Form one', count: 2 }, { formKey: 'two', formName: 'Form two', count: 1 }]));
    const one = await (await listForms(s.data, T, s.storeId, url('?formKey=one&limit=1&offset=1'))).json();
    expect(one.total).toBe(2);
    expect(one.items).toHaveLength(1);
    expect(one.items[0].content).toEqual({ name: 'A' });
  });

  it('refuses a status or a number that makes no sense', async () => {
    const s = await setup();
    expect((await listForms(s.data, T, s.storeId, url('?status=DONE'))).status).toBe(400);
    expect((await listForms(s.data, T, s.storeId, url('?limit=abc'))).status).toBe(400);
  });

  it('reading the list does not mark anything read', async () => {
    const s = await setup();
    await s.send('one', { name: 'A' }, '1.1.1.1');
    await listForms(s.data, T, s.storeId, url());
    expect((await (await listForms(s.data, T, s.storeId, url('?status=NEW'))).json()).total).toBe(1);
  });

  it('changes the status and refuses an unknown one', async () => {
    const s = await setup();
    await s.send('one', { name: 'A' }, '1.1.1.1');
    const [m] = (await s.data.forms.list(T, s.storeId)).items;
    const ok = await setStatusOf(s.data, T, s.storeId, m!.id, { status: 'ARCHIVED' });
    expect((await ok.json()).status).toBe('ARCHIVED');
    expect((await setStatusOf(s.data, T, s.storeId, m!.id, { status: 'WHATEVER' })).status).toBe(400);
    expect((await setStatusOf(s.data, T, s.storeId, m!.id, {})).status).toBe(400);
  });

  it('exports one form as a file with a safe name and defused cells', async () => {
    const s = await setup();
    await s.send('one', { name: '=HYPERLINK("http://evil")' }, '1.1.1.1');
    await s.send('two', { name: 'Other' }, '1.1.1.2');
    const res = await exportForm(s.data, T, s.storeId, url('?formKey=one'));
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/csv');
    expect(res.headers.get('content-disposition')).toMatch(/^attachment; filename="[A-Za-z0-9_-]+\.csv"$/);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const text = await res.text();
    expect(text).toContain("'=HYPERLINK");
    expect(text).not.toContain('Other');
    expect((await exportForm(s.data, T, s.storeId, url())).status).toBe(400);
  });

  it('deletes one message or a whole form only after the owner confirms', async () => {
    const s = await setup();
    await s.send('one', { name: 'A' }, '1.1.1.1');
    await s.send('one', { name: 'B' }, '1.1.1.2');
    await s.send('two', { name: 'C' }, '1.1.1.3');
    const [m] = (await s.data.forms.list(T, s.storeId, { formKey: 'one' })).items;
    const refused = await removeOne(s.data, T, s.storeId, m!.id, url());
    expect(refused.status).toBe(400);
    expect((await refused.json()).error).toBe('Confirm that you want to delete this');
    expect((await s.data.forms.list(T, s.storeId)).total).toBe(3);
    expect((await removeOne(s.data, T, s.storeId, m!.id, url('?confirm=true'))).status).toBe(204);
    expect((await s.data.forms.list(T, s.storeId)).total).toBe(2);
    expect((await removeAllOf(s.data, T, s.storeId, url('?formKey=one'))).status).toBe(400);
    expect((await removeAllOf(s.data, T, s.storeId, url('?formKey=one&confirm=true'))).status).toBe(204);
    expect((await s.data.forms.list(T, s.storeId)).items.map((i) => i.formKey)).toEqual(['two']);
  });

  it('cannot read, change, export or delete the messages of another tenant', async () => {
    const s = await setup();
    await s.send('one', { name: 'A' }, '1.1.1.1');
    const [m] = (await s.data.forms.list(T, s.storeId)).items;
    const results = await Promise.all([
      listForms(s.data, 'tenant-b', s.storeId, url()),
      setStatusOf(s.data, 'tenant-b', s.storeId, m!.id, { status: 'SPAM' }),
      exportForm(s.data, 'tenant-b', s.storeId, url('?formKey=one')),
      removeOne(s.data, 'tenant-b', s.storeId, m!.id, url('?confirm=true')),
      removeAllOf(s.data, 'tenant-b', s.storeId, url('?formKey=one&confirm=true')),
    ]);
    expect(results.map((r) => r.status)).toEqual([403, 403, 403, 403, 403]);
    const still = (await s.data.forms.list(T, s.storeId)).items;
    expect(still).toHaveLength(1);
    expect(still[0]!.status).toBe('NEW');
  });
});

describe('the export of a site with a time zone', () => {
  it('uses the zone the owner set, and the first column stays in UTC', async () => {
    const s = await setup();
    await s.send('one', { name: 'A', note: 'x' }, '10.0.0.1');
    await s.data.stores.updateSettings(T, s.storeId, { timeZone: 'Asia/Tokyo' });
    const lines = (await (await exportForm(s.data, T, s.storeId, url('?formKey=one'))).text()).replace('﻿', '').split('\r\n');
    expect(lines[0]).toBe('Received,Received (Asia/Tokyo),Status,name,note');
    expect(lines[1]).toMatch(/^\d{4}-\d\d-\d\dT[\d:.]+Z,\d{4}-\d\d-\d\d \d\d:\d\d:\d\d,NEW,A,x$/);
  });

  it('leaves a site with no zone as it was, and does not borrow the zone of another site', async () => {
    const s = await setup();
    await s.send('one', { name: 'A', note: 'x' }, '10.0.0.2');
    const other = await s.data.stores.create(T, { name: 'O', subdomain: 'forms-other', templateId: 'tpl-fashion' }, 'user-a');
    await s.data.stores.updateSettings(T, other.id, { timeZone: 'Asia/Tokyo' });
    const csv = await (await exportForm(s.data, T, s.storeId, url('?formKey=one'))).text();
    expect(csv.replace('﻿', '').split('\r\n')[0]).toBe('Received,Status,name,note');
  });
});
