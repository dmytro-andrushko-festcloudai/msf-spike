'use client';

import { Accordion } from '@base-ui/react/accordion';
import styles from './faq.module.css';

export interface FaqProps {
  items: { question: string; answer: string }[];
}

export function Faq({ items }: FaqProps) {
  return (
    <section className={styles.faq}>
      <Accordion.Root>
        {items.map((item, i) => (
          <Accordion.Item key={i} value={String(i)} className={styles.item}>
            <Accordion.Header className={styles.header}>
              <Accordion.Trigger className={styles.trigger}>{item.question}</Accordion.Trigger>
            </Accordion.Header>
            <Accordion.Panel keepMounted className={styles.panel}>
              <p className={styles.answer}>{item.answer}</p>
            </Accordion.Panel>
          </Accordion.Item>
        ))}
      </Accordion.Root>
    </section>
  );
}
