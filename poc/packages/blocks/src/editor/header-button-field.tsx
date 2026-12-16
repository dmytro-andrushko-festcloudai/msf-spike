'use client';

import { useEffect, useRef, useState } from 'react';
import type { z } from 'zod';
import { SITE_HEADER_LIMITS, blockDefinitions } from '@msf/block-schema';
import styles from './style-fields.module.css';

export interface HeaderButton {
  label: string;
  href: string;
  newTab?: boolean;
}

export interface HeaderButtonFieldProps {
  value: HeaderButton | undefined;
  onChange(next: HeaderButton | undefined): void;
}

interface Draft {
  label: string;
  href: string;
  newTab: boolean;
}

type Problems = Partial<Record<'label' | 'href', string>>;

const draftOf = (value: HeaderButton | undefined): Draft => ({ label: value?.label ?? '', href: value?.href ?? '', newTab: value?.newTab === true });

// The same schema the server checks the page with; its optional wrapper is taken off to check a button that is being filled in.
const button = (() => {
  const shape = (blockDefinitions.SiteHeader.schema as unknown as { shape: Record<string, z.ZodType> }).shape;
  const cta = shape.cta as z.ZodType & { unwrap(): z.ZodType };
  return cta.unwrap();
})();

function problemsOf(draft: Draft): { problems: Problems; stored?: HeaderButton } {
  const found: Problems = {};
  if (draft.label.trim() === '') found.label = 'Write the text';
  if (draft.href.trim() === '') found.href = 'Choose a page or an address';
  if (found.label || found.href) return { problems: found };
  const stored: HeaderButton = { label: draft.label, href: draft.href, ...(draft.newTab ? { newTab: true } : {}) };
  const parsed = button.safeParse(stored);
  if (parsed.success) return { problems: {}, stored: parsed.data as HeaderButton };
  for (const issue of parsed.error.issues) {
    const key = issue.path[0];
    if ((key === 'label' || key === 'href') && !found[key]) found[key] = issue.message;
  }
  return { problems: found };
}

/** The button of the header: a text and a page or address, and whether it opens in a new tab. Only a whole, valid button is stored. */
export function HeaderButtonField({ value, onChange }: HeaderButtonFieldProps) {
  const [draft, setDraft] = useState<Draft>(draftOf(value));
  const [problems, setProblems] = useState<Problems>({});
  const emitted = useRef(JSON.stringify(value ?? null));

  // A change that did not come from here (undo, another panel) replaces what the field shows.
  useEffect(() => {
    const json = JSON.stringify(value ?? null);
    if (json === emitted.current) return;
    emitted.current = json;
    setDraft(draftOf(value));
    setProblems({});
  }, [value]);

  const update = (next: Draft) => {
    setDraft(next);
    if (next.label.trim() === '' && next.href.trim() === '') {
      setProblems({});
      emitted.current = JSON.stringify(null);
      onChange(undefined);
      return;
    }
    const result = problemsOf(next);
    setProblems(result.problems);
    if (!result.stored) return;
    emitted.current = JSON.stringify(result.stored);
    onChange(result.stored);
  };

  const text = (key: 'label' | 'href', name: string, maxLength?: number) => (
    <label className={styles.field}>
      <span className={styles.hint}>{name}</span>
      <input type="text" aria-label={name} value={draft[key]} maxLength={maxLength} onChange={(e) => update({ ...draft, [key]: e.target.value })} />
      {problems[key] && (
        <p className={styles.error} role="alert">
          {problems[key]}
        </p>
      )}
    </label>
  );

  return (
    <div className={styles.click} data-header-button>
      {text('label', 'Label', SITE_HEADER_LIMITS.ctaLabel)}
      {text('href', 'Page or address')}
      <label className={styles.check}>
        <input type="checkbox" checked={draft.newTab} onChange={(e) => update({ ...draft, newTab: e.target.checked })} />
        Open in a new tab
      </label>
      <p className={styles.hint}>Leave both fields empty to have no button.</p>
    </div>
  );
}
