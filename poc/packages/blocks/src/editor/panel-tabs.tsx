'use client';

import { useSyncExternalStore } from 'react';
import type { BlockType } from '@msf/block-schema';
import { Tabs } from '@msf/editor-ui';
import { TABS, styleGroupsOf, type Tab } from './style-fields';

const TAB_LABELS: Record<Tab, string> = { properties: 'Properties', styles: 'Styles' };

// The sections of a block are separate Puck fields, so the chosen tab lives outside them and every section reads it.
let chosen: Tab = 'properties';
const listeners = new Set<() => void>();

function choose(tab: Tab) {
  if (tab === chosen) return;
  chosen = tab;
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const resetPanelTab = () => choose('properties');

/** The tabs a block has: one only when all its sections belong to it. */
export const tabsOf = (type: BlockType): Tab[] => {
  const have = new Set(styleGroupsOf(type).map((group) => group.tab));
  return TABS.filter((tab) => have.has(tab));
};

/** The chosen tab, or the block's first one when the block has nothing under the chosen. */
export const activeTabFor = (type: BlockType, pick: Tab): Tab => {
  const tabs = tabsOf(type);
  return tabs.includes(pick) ? pick : (tabs[0] ?? pick);
};

export function usePanelTab(type: BlockType): [Tab, (tab: Tab) => void] {
  const pick = useSyncExternalStore(subscribe, () => chosen, () => chosen);
  return [activeTabFor(type, pick), choose];
}

export function PanelTabs({ type }: { type: BlockType }) {
  const [active, setActive] = usePanelTab(type);
  const tabs = tabsOf(type);
  if (tabs.length < 2) return null;

  return <Tabs label="Settings" value={active} options={tabs.map((tab) => ({ value: tab, label: TAB_LABELS[tab] }))} onValueChange={(next) => setActive(next as Tab)} />;
}
