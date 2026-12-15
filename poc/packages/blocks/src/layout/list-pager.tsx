'use client';

import { useEffect, useRef, useState } from 'react';
import { t } from '../i18n/t';
import styles from './list.module.css';

export interface ListPagerProps {
  count: number;
  pageSize: number;
}

/** Page buttons need script, so they appear only once the page is live; without script every item shows. */
export function ListPager({ count, pageSize }: ListPagerProps) {
  const box = useRef<HTMLDivElement>(null);
  const [wanted, setWanted] = useState(1);
  const pages = Math.max(1, Math.ceil(count / pageSize));
  const page = Math.min(wanted, pages);

  useEffect(() => {
    const items = box.current?.parentElement?.querySelectorAll<HTMLElement>('[data-list-item]');
    items?.forEach((el, index) => {
      el.hidden = pages > 1 && Math.floor(index / pageSize) + 1 !== page;
    });
  }, [count, pageSize, pages, page]);

  useEffect(() => {
    const list = box.current?.parentElement;
    if (!list) return;
    const onSet = (event: Event) => {
      const value = (event as CustomEvent).detail;
      if (Number.isInteger(value) && value >= 1 && value <= pages) setWanted(value);
    };
    list.addEventListener('msf:setpage', onSet);
    return () => list.removeEventListener('msf:setpage', onSet);
  }, [pages]);

  if (pages <= 1) return <div ref={box} hidden />;

  return (
    <div ref={box} className={styles.pager}>
      <button type="button" aria-label={t('previousPage')} disabled={page <= 1} onClick={() => setWanted(page - 1)}>
        ‹
      </button>
      <span aria-live="polite">{t('pageOf').replace('{page}', String(page)).replace('{pages}', String(pages))}</span>
      <button type="button" aria-label={t('nextPage')} disabled={page >= pages} onClick={() => setWanted(page + 1)}>
        ›
      </button>
    </div>
  );
}
