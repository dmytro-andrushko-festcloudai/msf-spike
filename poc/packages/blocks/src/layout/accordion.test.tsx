import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Accordion } from './accordion';

const ITEMS = [
  { question: 'First?', answer: 'Yes' },
  { question: 'Second?', answer: 'No' },
  { question: 'Third?', answer: 'Maybe' },
];
const html = (props: Record<string, unknown> = {}) => renderToStaticMarkup(<Accordion id="acc" items={ITEMS} {...props} />);
const details = (out: string) => [...out.matchAll(/<details[^>]*>/g)].map((m) => m[0]);

describe('Accordion', () => {
  it('draws one native details element per question with its answer, and no client code', () => {
    const out = html();
    expect(details(out)).toHaveLength(3);
    expect([...out.matchAll(/<summary[^>]*>([^<]*)<\/summary>/g)].map((m) => m[1])).toEqual(['First?', 'Second?', 'Third?']);
    for (const item of ITEMS) expect(out).toContain(item.answer);
    expect(out).toMatch(/^(<style[^>]*>.*?<\/style>)?<section id="acc"/);
  });

  it('shares one group name so that only one question is open at a time', () => {
    const names = details(html()).map((d) => d.match(/name="([^"]*)"/)?.[1]);
    expect(new Set(names).size).toBe(1);
    expect(names[0]).toBeTruthy();
  });

  it('lets several questions stay open when asked to', () => {
    for (const d of details(html({ allowMultiple: true }))) expect(d).not.toContain('name=');
  });

  it('opens the chosen question at the start, and none otherwise', () => {
    expect(details(html({ openItem: 2 })).map((d) => d.includes(' open'))).toEqual([false, true, false]);
    expect(details(html()).some((d) => d.includes(' open'))).toBe(false);
  });

  it('ignores an open question that does not exist', () => {
    expect(details(html({ openItem: 9 })).some((d) => d.includes(' open'))).toBe(false);
  });

  it('shows markup in the texts as text', () => {
    const out = html({ items: [{ question: '<script>alert(1)</script>', answer: '<img src=x onerror=alert(1)>' }] });
    expect(out).not.toContain('<script>');
    expect(out).not.toContain('<img');
  });

  it('tolerates a missing list', () => {
    expect(details(html({ items: undefined }))).toEqual([]);
  });
});
