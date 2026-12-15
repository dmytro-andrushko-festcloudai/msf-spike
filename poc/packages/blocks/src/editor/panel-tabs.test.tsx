// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PRIMITIVE_TYPES, SECTION_TYPES, type BlockType } from '@msf/block-schema';
import { PanelTabs, activeTabFor, resetPanelTab, tabsOf, usePanelTab } from './panel-tabs';
import { styleGroupsOf } from './style-fields';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('tabsOf', () => {
  it('offers a tab only when the block has sections under it', () => {
    for (const type of [...PRIMITIVE_TYPES, ...SECTION_TYPES] as BlockType[]) {
      const have = new Set(styleGroupsOf(type).map((g) => g.tab));
      expect(tabsOf(type), type).toEqual((['properties', 'styles'] as const).filter((t) => have.has(t)));
    }
  });

  it('gives a container both tabs', () => {
    expect(tabsOf('Stack')).toEqual(['properties', 'styles']);
  });
});

describe('activeTabFor', () => {
  it('keeps the chosen tab when the block has it, else the first one the block has', () => {
    expect(activeTabFor('Stack', 'styles')).toBe('styles');
    expect(activeTabFor('Stack', 'properties')).toBe('properties');
    const onlyStyles = ([...PRIMITIVE_TYPES, ...SECTION_TYPES] as BlockType[]).find((t) => tabsOf(t).length === 1);
    if (onlyStyles) expect(activeTabFor(onlyStyles, tabsOf(onlyStyles)[0] === 'styles' ? 'properties' : 'styles')).toBe(tabsOf(onlyStyles)[0]);
  });
});

describe('PanelTabs', () => {
  let host: HTMLElement;
  let root: Root;

  function Probe() {
    return <span data-active>{usePanelTab('Stack')[0]}</span>;
  }

  beforeEach(() => {
    resetPanelTab();
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
  });

  const tabs = () => [...host.querySelectorAll('[role="tab"]')] as HTMLElement[];

  it('shows Properties and Styles as tabs, Properties first', async () => {
    await act(async () => root.render(<PanelTabs type="Stack" />));
    expect(host.querySelector('[role="tablist"]')!.getAttribute('aria-label')).toBe('Settings');
    expect(tabs().map((t) => [t.textContent, t.getAttribute('aria-selected')])).toEqual([['Properties', 'true'], ['Styles', 'false']]);
  });

  it('switches the tab for every section that reads it', async () => {
    await act(async () => root.render(<><PanelTabs type="Stack" /><Probe /></>));
    await act(async () => tabs()[1]!.click());
    expect(tabs().map((t) => t.getAttribute('aria-selected'))).toEqual(['false', 'true']);
    expect(host.querySelector('[data-active]')!.textContent).toBe('styles');
  });

  it('is not shown for a block with one tab', async () => {
    const single = ([...PRIMITIVE_TYPES, ...SECTION_TYPES] as BlockType[]).find((t) => tabsOf(t).length === 1);
    if (!single) return;
    await act(async () => root.render(<PanelTabs type={single} />));
    expect(host.querySelector('[role="tablist"]')).toBeNull();
  });
});
