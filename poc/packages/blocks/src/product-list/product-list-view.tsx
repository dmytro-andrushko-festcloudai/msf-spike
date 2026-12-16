'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Input } from '@base-ui/react/input';
import { t } from '../i18n/t';
import { SelectControl } from '../primitives/select-field';
import { readRecent } from '../shop/recent';
import { arrange, pageCount, windowOf, type CardInfo, type SortKey } from './arrange';
import styles from './product-list.module.css';

export interface ProductListViewProps {
  cards: CardInfo[];
  source: 'all' | 'recent';
  search: boolean;
  sort: boolean;
  mode: 'pages' | 'more' | 'all';
  pageSize: number;
  showSummary: boolean;
  editor?: boolean;
  locale?: string;
  children: ReactNode;
}

const sortChoices = (locale: string | undefined) => [
  { value: 'default', label: t('sortDefault', locale) },
  { value: 'priceAsc', label: t('sortPriceAsc', locale) },
  { value: 'priceDesc', label: t('sortPriceDesc', locale) },
  { value: 'name', label: t('sortName', locale) },
];

const fill = (text: string, values: Record<string, number>) => text.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''));

/** Search, sort, pages and Show more over the cards the server drew; they need script, so without it every card shows. */
export function ProductListView({ cards, source, search, sort, mode, pageSize, showSummary, editor, locale, children }: ProductListViewProps) {
  const grid = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [order, setOrder] = useState<SortKey>('default');
  const [step, setStep] = useState(1);

  // Read after mount: what the visitor looked at is not known to the server.
  const [recent, setRecent] = useState<string[] | null>(null);
  useEffect(() => {
    if (source === 'recent') setRecent(readRecent());
  }, [source]);

  const found = arrange(cards, { query: search ? query : '', sort: sort ? order : 'default', ...(source === 'recent' ? { only: recent ?? [] } : {}) });
  const pages = pageCount(found.length, pageSize);
  const current = mode === 'pages' ? Math.min(step, pages) : step;
  const visible = windowOf(found, { mode, pageSize, step: current });

  useEffect(() => {
    if (editor) return;
    const els = grid.current?.querySelectorAll<HTMLElement>('[data-product-card]');
    const place = new Map(visible.map((index, position) => [index, position]));
    els?.forEach((el, index) => {
      const position = place.get(index);
      el.hidden = position === undefined;
      el.style.order = position === undefined ? '' : String(position);
    });
  });

  const change = (apply: () => void) => {
    apply();
    setStep(1);
  };

  const controls = (search || sort) && (
    <div className={styles.toolbar}>
      {search && <Input type="search" className={styles.search} aria-label={t('searchProducts', locale)} placeholder={t('searchProducts', locale)} maxLength={100} value={query} disabled={editor} onChange={(e) => change(() => setQuery(e.target.value))} />}
      {sort && (
        <SelectControl
          className={`${styles.sort} ${styles.sortSelect}`}
          choices={sortChoices(locale)}
          ariaLabel={t('sortProducts', locale)}
          disabled={editor}
          editor={editor}
          value={order}
          onValueChange={(next) => change(() => setOrder(next as SortKey))}
        />
      )}
    </div>
  );

  return (
    <>
      {controls}
      {showSummary && (
        <p className={styles.summary} aria-live="polite">
          {fill(t('showing', locale), { shown: editor ? cards.length : visible.length, total: editor ? cards.length : found.length })}
        </p>
      )}
      <div ref={grid} className={styles.view}>
        {children}
      </div>
      {!editor && found.length === 0 && cards.length > 0 && (source === 'all' || recent !== null) && (
        <p className={styles.empty}>{source === 'recent' && query.trim() === '' ? t('noRecent', locale) : t('nothingFound', locale)}</p>
      )}
      {!editor && mode === 'pages' && pages > 1 && (
        <div className={styles.pager}>
          <button type="button" aria-label={t('previousPage', locale)} disabled={current <= 1} onClick={() => setStep(current - 1)}>
            ‹
          </button>
          <span aria-live="polite">{fill(t('pageOf', locale), { page: current, pages })}</span>
          <button type="button" aria-label={t('nextPage', locale)} disabled={current >= pages} onClick={() => setStep(current + 1)}>
            ›
          </button>
        </div>
      )}
      {!editor && mode === 'more' && visible.length < found.length && (
        <div className={styles.pager}>
          <button type="button" onClick={() => setStep(current + 1)}>
            {t('showMore', locale)}
          </button>
        </div>
      )}
    </>
  );
}
