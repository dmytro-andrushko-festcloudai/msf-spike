import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Image } from '../primitives/image';
import { Text } from '../primitives/text';
import { List } from './list';

const LIB = '/media/t1/library/a1.png';
const render = (child: React.ReactNode, items: Record<string, string>[], props: Record<string, unknown> = {}) =>
  renderToStaticMarkup(
    <List id="l" items={items as never} {...props}>
      {child}
    </List>,
  );

describe('Text with the data of a list item', () => {
  const text = (source: string, extra: Record<string, unknown> = {}) => <Text id="t" text="placeholder" source={source as never} {...extra} />;

  it('shows the title or the text of the item it is drawn for', () => {
    const out = render(text('item.title'), [{ title: 'One' }, { title: 'Two' }]);
    expect(out).toContain('One');
    expect(out).toContain('Two');
    expect(out).not.toContain('placeholder');
    expect(render(text('item.text'), [{ title: 'One', text: 'About one' }])).toContain('About one');
  });

  it('draws nothing for an item that has no such data', () => {
    const out = render(text('item.text'), [{ title: 'One' }]);
    expect(out).not.toContain('<p');
    expect(out).not.toContain('placeholder');
  });

  it('shows markup in an item as text', () => {
    const out = render(text('item.title'), [{ title: '<img src=x onerror=alert(1)>' }]);
    expect(out).not.toContain('<img');
  });

  it('draws nothing outside a list', () => {
    expect(renderToStaticMarkup(text('item.title'))).toBe('');
  });

  it('keeps the variant of the text', () => {
    expect(render(text('item.title', { variant: 'h2' }), [{ title: 'One' }])).toMatch(/<h2[^>]*>One<\/h2>/);
  });

  it('shows the first item as an example in the editor', () => {
    expect(renderToStaticMarkup(<List id="l" items={[{ title: 'One' }, { title: 'Two' }]} editor>{text('item.title', { editor: true })}</List>)).toContain('One');
  });
});

describe('Image with the picture of a list item', () => {
  const image = (extra: Record<string, unknown> = {}) => <Image id="i" alt="" source="item.image" {...extra} />;

  it('shows the picture of the item, named by its title', () => {
    const out = render(image({ mediaBase: 'https://cdn.example' }), [{ title: 'Red hat', image: LIB }]);
    expect(out).toMatch(/<img[^>]*src="https:\/\/cdn\.example\/media\/t1\/library\/a1\.png"/);
    expect(out).toContain('alt="Red hat"');
  });

  it('draws nothing for an item without a picture, or with an address outside the library', () => {
    expect(render(image(), [{ title: 'No picture' }])).not.toContain('<img');
    expect(render(image(), [{ title: 'Bad', image: 'https://evil.example/a.png' }])).not.toContain('<img');
    expect(render(image(), [{ title: 'Bad', image: 'javascript:alert(1)' }])).not.toContain('<img');
  });

  it('draws nothing outside a list', () => {
    expect(renderToStaticMarkup(image())).toBe('');
  });
});
