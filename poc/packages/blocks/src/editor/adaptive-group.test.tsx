import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

let selected: { props: Record<string, unknown> } = { props: { id: 'site-header' } };
vi.mock('@puckeditor/core', () => ({
  createUsePuck: () => (select: (state: unknown) => unknown) =>
    select({ selectedItem: selected, appState: { data: { content: [] }, ui: { viewports: { current: { width: 1280 } } } } }),
  useGetPuck: () => () => ({}),
  AutoField: ({ field }: { field: { type: string; options?: { label: string }[] } }) => <span data-control={field.type}>{field.options?.map((o) => o.label).join('|')}</span>,
}));

import { buildPuckConfig } from '../config';
import { AdaptiveGroup } from './adaptive-field';

const panel = (id: string) => {
  selected = { props: { id } };
  const fields = (buildPuckConfig({ editor: false }).components as unknown as Record<string, { fields: Record<string, never> }>).Stack!.fields;
  return renderToStaticMarkup(<AdaptiveGroup type="Stack" groupId="properties" fields={fields} />);
};

describe('the "When scrolling" field in the panel', () => {
  it('is offered for the site header container, with its plain choices', () => {
    const html = panel('site-header');
    expect(html).toContain('When scrolling');
    expect(html).toContain('Scrolls away with the page|Stays at the top|Hides when scrolling down, shows when scrolling up');
  });

  it('is not offered for any other container', () => {
    for (const id of ['hero', 'site-footer']) expect(panel(id), id).not.toContain('When scrolling');
  });
});
