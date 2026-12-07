'use client';

import { useState, type FormEvent } from 'react';
import { Field } from '@base-ui/react/field';
import styles from './contact-form.module.css';

export interface ContactFormProps {
  title: string;
  submitLabel: string;
}

export function ContactForm({ title, submitLabel }: ContactFormProps) {
  const [sent, setSent] = useState(false);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSent(true);
  }

  return (
    <section className={styles.section}>
      <h2 className={styles.title}>{title}</h2>
      {sent ? (
        <p role="status">Дякуємо! Ми зв’яжемося з вами.</p>
      ) : (
        <form className={styles.form} onSubmit={onSubmit}>
          <Field.Root className={styles.field}>
            <Field.Label className={styles.label}>Ім’я</Field.Label>
            <Field.Control className={styles.input} name="name" required />
          </Field.Root>
          <Field.Root className={styles.field}>
            <Field.Label className={styles.label}>Email</Field.Label>
            <Field.Control className={styles.input} type="email" name="email" required />
          </Field.Root>
          <Field.Root className={styles.field}>
            <Field.Label className={styles.label}>Повідомлення</Field.Label>
            <Field.Control
              className={styles.input}
              name="message"
              required
              render={<textarea rows={4} />}
            />
          </Field.Root>
          <button type="submit" className={styles.submit}>
            {submitLabel}
          </button>
        </form>
      )}
    </section>
  );
}
