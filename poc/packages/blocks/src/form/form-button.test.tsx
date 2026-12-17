import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Button } from '../primitives/button';
import { Form } from './form';

const classesOf = (html: string) => /<button[^>]*class="([^"]*)"/.exec(html)![1]!.split(' ').filter((c) => !c.startsWith('a-') && c !== '');

describe('the submit button of a Form', () => {
  it('is the Button block, with the same classes as a primary Button', () => {
    const own = renderToStaticMarkup(<Button id="b" label="Go" variant="primary" />);
    const inForm = renderToStaticMarkup(
      <Form id="f" displayName="F">
        <Button id="b" label="Go" action="submit" variant="primary" />
      </Form>,
    );
    expect(inForm).toMatch(/<button[^>]*type="submit"/);
    expect(classesOf(inForm)).toEqual(classesOf(own));
  });

  it('gets its corners from the theme, like the other buttons of the site', () => {
    const css = readFileSync(join(__dirname, '../primitives/button.module.css'), 'utf8');
    expect(/\.button\s*\{[^}]*border-radius:\s*var\(--radius-md\)/.test(css)).toBe(true);
  });
});
