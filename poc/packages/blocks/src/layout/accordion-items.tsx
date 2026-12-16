'use client';

import type { KeyboardEvent } from 'react';
import { Accordion } from '@base-ui/react/accordion';
import styles from './accordion.module.css';

export interface AccordionItemsProps {
  items: { question: string; answer: string }[];
  allowMultiple: boolean;
  /** Zero-based index of the item open at the start, or -1. */
  openAt: number;
}

// Base UI 1.9 Accordion has no arrow-key navigation, so the WAI-ARIA accordion keys are handled here.
function moveFocus(event: KeyboardEvent<HTMLElement>) {
  if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
  const triggers = [...event.currentTarget.querySelectorAll<HTMLElement>('h3 > button:not([disabled])')];
  const at = triggers.findIndex((t) => t === document.activeElement);
  if (at < 0) return;
  const last = triggers.length - 1;
  const next = { arrowdown: at === last ? 0 : at + 1, arrowup: at === 0 ? last : at - 1, home: 0, end: last }[event.key.toLowerCase() as 'home'];
  if (next === undefined) return;
  event.preventDefault();
  triggers[next]!.focus();
}

/** The questions of an Accordion on Base UI. Every panel stays mounted so the answers are in the page HTML and can be found by search. */
export function AccordionItems({ items, allowMultiple, openAt }: AccordionItemsProps) {
  return (
    <Accordion.Root onKeyDown={moveFocus} key={`${openAt}:${items.length}:${allowMultiple}`} className={styles.root} multiple={allowMultiple} defaultValue={openAt >= 0 ? [openAt] : []}>
      {items.map((item, index) => (
        <Accordion.Item key={index} value={index} className={styles.item}>
          <Accordion.Header className={styles.header}>
            <Accordion.Trigger className={styles.question}>{item.question}</Accordion.Trigger>
          </Accordion.Header>
          <Accordion.Panel keepMounted className={styles.panel} data-msf-accordion-panel="">
            <p className={styles.answer}>{item.answer}</p>
          </Accordion.Panel>
        </Accordion.Item>
      ))}
    </Accordion.Root>
  );
}
