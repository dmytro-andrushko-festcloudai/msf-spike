import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PagePreview } from './page-preview';

const theme = { className: 'theme-root', style: { containerName: 'msf', minHeight: '100vh' } as const };
const config = { components: { Probe: { render: () => <a href="/catalog">Catalog</a> } } };
const data = { content: [{ type: 'Probe', props: { id: 'probe-1' } }], root: { props: {} } };

describe('PagePreview', () => {
  const html = renderToStaticMarkup(<PagePreview config={config} data={data} theme={theme} width={390} />);

  it('renders the page as the site does, inside the isolated canvas at the device width', () => {
    expect(html).toContain('class="theme-root msf-canvas"');
    expect(html).toContain('width:390px');
    expect(html).toContain('<a href="/catalog">Catalog</a>');
  });

  it('adds none of the editor wrappers', () => {
    expect(html).not.toContain('data-puck');
  });
});
