'use client';

import { Accordion } from '@base-ui/react/accordion';
import styles from './accordion.module.css';

export interface AccordionItemsProps {
  items: { question: string; answer: string }[];
  allowMultiple: boolean;
  /** Zero-based index of the item open at the start, or -1. */
  openAt: number;
}

/** The questions of an Accordion on Base UI. Every panel stays mounted so the answers are in the page HTML and can be found by search. */
export function AccordionItems({ items, allowMultiple, openAt }: AccordionItemsProps) {
  return (
    <Accordion.Root key={`${openAt}:${items.length}:${allowMultiple}`} className={styles.root} multiple={allowMultiple} defaultValue={openAt >= 0 ? [openAt] : []}>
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
