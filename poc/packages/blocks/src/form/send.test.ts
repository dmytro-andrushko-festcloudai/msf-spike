import { describe, expect, it } from 'vitest';
import { sendForm } from './send';

const reply = (status: number, body: unknown) => async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const data = (entries: Record<string, string>) => new Map(Object.entries(entries));

describe('sendForm', () => {
  it('sends the values and the trap as JSON to the form route and reports the message', async () => {
    let seen: { url: string; init: RequestInit } | undefined;
    const result = await sendForm('contact', data({ name: 'Ann', _gotcha: '' }), async (url, init) => {
      seen = { url: String(url), init: init! };
      return new Response(JSON.stringify({ ok: true, message: 'Thanks!' }), { status: 200 });
    });
    expect(result).toEqual({ kind: 'sent', message: 'Thanks!' });
    expect(seen!.url).toBe('/api/forms/contact');
    expect(JSON.parse(String(seen!.init.body))).toEqual({ values: { name: 'Ann' }, _gotcha: '' });
    expect(seen!.init.method).toBe('POST');
  });

  it('sends the language of the page apart from the values', async () => {
    let body: unknown;
    await sendForm('contact', data({ name: 'Ann', _locale: 'en', _gotcha: '' }), async (_url, init) => {
      body = JSON.parse(String(init!.body));
      return new Response(JSON.stringify({ ok: true, message: 'x' }), { status: 200 });
    });
    expect(body).toEqual({ values: { name: 'Ann' }, _gotcha: '', locale: 'en' });
  });

  it('passes on the page to go to', async () => {
    expect(await sendForm('c', data({}), reply(200, { ok: true, message: 'x', redirectTo: '/thanks' }))).toEqual({ kind: 'sent', message: 'x', redirectTo: '/thanks' });
  });

  it('reports a message per field when the server finds a mistake', async () => {
    const issues = [{ path: 'email', message: 'Enter an email like name@example.com' }];
    expect(await sendForm('c', data({}), reply(400, { error: 'Check the highlighted fields', issues }))).toEqual({ kind: 'invalid', issues });
  });

  it('reports the server wording when the visitor sent too much', async () => {
    expect(await sendForm('c', data({}), reply(429, { error: 'Too many messages. Please try again later.' }))).toEqual({ kind: 'failed', message: 'Too many messages. Please try again later.' });
  });

  it('reports a failed network or an unreadable answer without throwing', async () => {
    expect(await sendForm('c', data({}), async () => { throw new TypeError('offline'); })).toEqual({ kind: 'failed' });
    expect(await sendForm('c', data({}), async () => new Response('<html>', { status: 502 }))).toEqual({ kind: 'failed' });
  });
});
