import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { TEMPLATE_PICTURE_SLUGS, templatePictureOf } from './template-previews';

const DIR = path.resolve(__dirname, '../../public/template-previews');

describe('template previews', () => {
  it('an unknown id or a prototype key has no picture', () => {
    expect(templatePictureOf('tpl-mine')).toBeNull();
    expect(templatePictureOf('__proto__')).toBeNull();
    expect(templatePictureOf('constructor')).toBeNull();
  });

  it.each(TEMPLATE_PICTURE_SLUGS)('%s.svg is a small static picture that cannot run or load anything', (slug) => {
    const file = `${DIR}/${slug}.svg`;
    expect(statSync(file).size).toBeLessThan(8 * 1024);
    const svg = readFileSync(file, 'utf8');
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" /);
    expect(svg).toContain('viewBox="0 0 480 300"');
    expect(svg).toContain('width="480" height="300"');
    expect(svg).toContain('preserveAspectRatio="xMidYMid slice"');
    expect(svg).toMatch(/<rect x="0" y="0" width="480" height="300" rx="0" fill="#ffffff"\/>/);
    expect(svg).not.toMatch(/<script|<foreignObject|<image|<use|<style|<a[ >]|<!ENTITY|<!DOCTYPE/i);
    expect(svg).not.toMatch(/\son[a-z]+\s*=/i);
    expect(svg).not.toMatch(/javascript:|data:|xlink:href|\shref=|url\(\s*['"]?https?:/i);
    expect(svg.match(/https?:\/\/[^"' )]+/g)).toEqual(['http://www.w3.org/2000/svg']);
  });
});
