import { describe, expect, it } from 'vitest';
import { blockDefinitions } from '@msf/block-schema';
import { buildPuckConfig } from './config';

describe('what a header starts with when added from the palette', () => {
  it('lies over the first section of the home page, while a stored header without the setting stays as it was', () => {
    const added = buildPuckConfig().components.SiteHeader!.defaultProps as Record<string, unknown>;
    expect(added).toMatchObject({ overlay: 'home', textColor: 'light', afterScroll: 'solid' });
    expect(blockDefinitions.SiteHeader.schema.parse({})).toMatchObject({ overlay: 'off' });
    expect(blockDefinitions.SiteHeader.defaults).toMatchObject({ overlay: 'off' });
  });
});
