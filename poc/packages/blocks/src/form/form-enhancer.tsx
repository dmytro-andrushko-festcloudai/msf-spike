'use client';

import { useEffect, useState } from 'react';
import { sendForm } from './send';
import styles from './form.module.css';

const FIELD_ERROR = 'data-field-error';

function clearFieldErrors(form: HTMLElement) {
  form.querySelectorAll(`[${FIELD_ERROR}]`).forEach((el) => el.remove());
  form.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
}

/** Sends the form without leaving the page; with no script the form still posts by itself. */
export function FormEnhancer({ formId, errorMessage }: { formId: string; errorMessage: string }) {
  const [text, setText] = useState('');

  useEffect(() => {
    const form = document.getElementById(formId) as HTMLFormElement | null;
    if (!form) return;
    let sending = false;
    const onSubmit = async (event: SubmitEvent) => {
      event.preventDefault();
      if (sending) return;
      sending = true;
      const buttons = Array.from(form.querySelectorAll<HTMLButtonElement>('button[type="submit"]'));
      buttons.forEach((b) => (b.disabled = true));
      clearFieldErrors(form);
      setText('');
      const result = await sendForm(formId, new FormData(form).entries());
      sending = false;
      buttons.forEach((b) => (b.disabled = false));
      if (result.kind === 'sent') {
        if (result.redirectTo) {
          window.location.assign(result.redirectTo);
          return;
        }
        form.reset();
        setText(result.message);
      } else if (result.kind === 'invalid') {
        let first: HTMLElement | null = null;
        for (const issue of result.issues) {
          const input = Array.from(form.elements).find((el) => (el as HTMLInputElement).name === issue.path) as HTMLElement | undefined;
          if (!input) continue;
          input.setAttribute('aria-invalid', 'true');
          const note = document.createElement('p');
          note.setAttribute(FIELD_ERROR, '');
          note.className = styles.fieldError!;
          note.textContent = issue.message;
          (input.closest('label') ?? input).after(note);
          first ??= input;
        }
        first?.focus();
      } else {
        setText(result.message ?? errorMessage);
      }
    };
    form.addEventListener('submit', onSubmit);
    return () => form.removeEventListener('submit', onSubmit);
  }, [formId, errorMessage]);

  return <p className={styles.live} data-site-only="" role="status" aria-live="polite">{text}</p>;
}
