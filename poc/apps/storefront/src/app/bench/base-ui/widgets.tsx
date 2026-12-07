'use client';

import { Accordion } from '@base-ui/react/accordion';
import { Dialog } from '@base-ui/react/dialog';
import { Select } from '@base-ui/react/select';
import { Tabs } from '@base-ui/react/tabs';
import styles from '../bench.module.css';
import { CITIES, FAQ, MODAL, TABS } from '../content';

const CITY_ITEMS = CITIES.map((c) => ({ value: c, label: c }));

export function Widgets() {
  return (
    <>
      <Dialog.Root>
        <Dialog.Trigger className={styles.button}>{MODAL.trigger}</Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Backdrop className={styles.backdrop} />
          <Dialog.Popup className={styles.dialog}>
            <Dialog.Title className={styles.dialogTitle}>{MODAL.title}</Dialog.Title>
            <p className={styles.dialogBody}>{MODAL.body}</p>
            <Dialog.Close className={styles.button}>{MODAL.close}</Dialog.Close>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>

      <Select.Root items={CITY_ITEMS} defaultValue="Kyiv">
        <Select.Trigger aria-label="City" className={styles.select}>
          <Select.Value />
          <Select.Icon>▾</Select.Icon>
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner>
            <Select.Popup className={styles.popup}>
              <Select.List>
                {CITY_ITEMS.map((c) => (
                  <Select.Item key={c.value} value={c.value} className={styles.option}>
                    <Select.ItemText>{c.label}</Select.ItemText>
                  </Select.Item>
                ))}
              </Select.List>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>

      <Tabs.Root defaultValue={TABS[0]!.id}>
        <Tabs.List className={styles.tabList}>
          {TABS.map((t) => (
            <Tabs.Tab key={t.id} value={t.id} className={styles.tab}>
              {t.label}
            </Tabs.Tab>
          ))}
        </Tabs.List>
        {TABS.map((t) => (
          <Tabs.Panel key={t.id} value={t.id} className={styles.tabPanel}>
            {t.body}
          </Tabs.Panel>
        ))}
      </Tabs.Root>

      <Accordion.Root>
        {FAQ.map((f) => (
          <Accordion.Item key={f.id} value={f.id} className={styles.item}>
            <Accordion.Header className={styles.header}>
              <Accordion.Trigger className={styles.accordionTrigger}>{f.question}</Accordion.Trigger>
            </Accordion.Header>
            <Accordion.Panel>
              <p className={styles.answer}>{f.answer}</p>
            </Accordion.Panel>
          </Accordion.Item>
        ))}
      </Accordion.Root>
    </>
  );
}
