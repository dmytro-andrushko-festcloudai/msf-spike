import type { CSSProperties } from 'react';
import { Render } from '@puckeditor/core/rsc';
import type { PageData } from '@poc/block-schema';
import { buildPuckConfig } from '@poc/blocks';
import type { Product } from '@poc/data';
import { themeStyle } from './theme';

const PAGE_LAYOUT: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  minHeight: '100vh',
  background: 'var(--color-bg)',
  color: 'var(--color-text)',
};

export function renderPage(
  data: PageData,
  theme: Record<string, string>,
  products: (collectionId: string) => Product[],
) {
  return (
    <main className="theme-root" style={{ ...(themeStyle(theme) as CSSProperties), ...PAGE_LAYOUT }}>
      <Render config={buildPuckConfig({ products })} data={data} />
    </main>
  );
}
