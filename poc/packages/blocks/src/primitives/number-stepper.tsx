'use client';

import { useEffect, useRef, useState, type InputHTMLAttributes } from 'react';
import { stepNumber } from './number-step';
import styles from './input.module.css';

interface NumberStepperProps {
  controlClass: string;
  field: Pick<InputHTMLAttributes<HTMLInputElement>, 'id' | 'name' | 'placeholder' | 'required' | 'min' | 'max' | 'step'>;
  editor?: boolean;
}

/** The buttons need script, so they appear only once the page is live; without script the field stays the browser's own number field. */
export function NumberStepper({ controlClass, field, editor }: NumberStepperProps) {
  const input = useRef<HTMLInputElement>(null);
  const [live, setLive] = useState(false);
  useEffect(() => setLive(true), []);

  const press = (direction: 1 | -1) => () => {
    if (!editor && input.current) stepNumber(input.current, direction);
  };

  return (
    <span className={styles.stepper}>
      {live && (
        <button type="button" className={styles.stepButton} aria-label="Decrease" onClick={press(-1)}>
          −
        </button>
      )}
      <input ref={input} className={controlClass} type="number" {...field} />
      {live && (
        <button type="button" className={styles.stepButton} aria-label="Increase" onClick={press(1)}>
          +
        </button>
      )}
    </span>
  );
}
