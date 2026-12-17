'use client';

import { Fragment } from 'react';
import styles from './breadcrumbs.module.css';
import './tokens.css';

export interface Crumb {
  id: string;
  label: string;
  /** Present for the parents; the last crumb is where the person is and does nothing. */
  onSelect?(): void;
}

const Caret = () => (
  <svg className={styles.caret} width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="m6 4 4 4-4 4" />
  </svg>
);

/** Where the person is: the parents are blue links, the current place is bold. */
export function Breadcrumbs({ label, trail }: { label: string; trail: readonly Crumb[] }) {
  return (
    <nav aria-label={label} className={styles.nav}>
      <ol className={styles.list}>
        {trail.map((crumb, index) => {
          const last = index === trail.length - 1;
          return (
            <Fragment key={crumb.id}>
              <li className={styles.item}>
                {last || !crumb.onSelect ? (
                  <span className={styles.current} aria-current={last ? 'page' : undefined} title={crumb.label}>
                    {crumb.label}
                  </span>
                ) : (
                  <button type="button" className={styles.link} title={crumb.label} onClick={crumb.onSelect}>
                    {crumb.label}
                  </button>
                )}
              </li>
              {!last && <Caret />}
            </Fragment>
          );
        })}
      </ol>
    </nav>
  );
}
