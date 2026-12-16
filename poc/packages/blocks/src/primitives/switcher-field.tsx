'use client';

import { useRef, useState } from 'react';
import { Fieldset } from '@base-ui/react/fieldset';
import { Radio } from '@base-ui/react/radio';
import { RadioGroup } from '@base-ui/react/radio-group';
import { useFormReset } from './use-form-reset';
import { useLive } from '../popup/use-live';
import { refOf, type DragRef } from './shared';
import styles from './switcher.module.css';

interface SwitcherFieldProps {
  id: string;
  className: string;
  groupClass: string;
  name: string;
  label?: string;
  choices: string[];
  picked?: string;
  required?: boolean;
  editor?: boolean;
  dragRef?: DragRef;
}

/** The native fieldset of radio buttons until the page is live, then Base UI Fieldset, RadioGroup and Radio with the same name, values and choice; the editor never goes live. */
export function SwitcherField({ id, className, groupClass, name, label, choices, picked, required, editor, dragRef }: SwitcherFieldProps) {
  const live = useLive() && !editor;
  const group = useRef<HTMLDivElement>(null);
  const liveGroup = useRef<HTMLDivElement>(null);
  const [value, setValue] = useState<string | null | undefined>(undefined);
  // The choice made before the swap is read once, in the render that replaces the native radios.
  if (live && value === undefined) {
    const checked = group.current?.querySelector<HTMLInputElement>('input[type="radio"]:checked');
    setValue(checked ? checked.value : group.current ? null : (picked ?? null));
  }

  useFormReset(liveGroup, live, () => setValue(picked ?? null));

  if (!live) {
    return (
      <fieldset id={id} className={className} ref={refOf(editor, dragRef)}>
        {label && <legend className={styles.legend}>{label}</legend>}
        <div ref={group} key={picked ?? ''} className={groupClass}>
          {choices.map((option) => (
            <label key={option} className={styles.option}>
              <input type="radio" className={styles.input} name={name} value={option} required={required === true} defaultChecked={option === picked} />
              <span className={styles.text}>{option}</span>
            </label>
          ))}
        </div>
      </fieldset>
    );
  }

  return (
    <Fieldset.Root id={id} className={className}>
      {label && <Fieldset.Legend className={styles.legend}>{label}</Fieldset.Legend>}
      <RadioGroup ref={liveGroup} className={groupClass} name={name} required={required === true} value={value ?? null} onValueChange={(next) => setValue(String(next))}>
        {choices.map((option) => (
          <label key={option} className={styles.option}>
            <Radio.Root className={`${styles.input} ${styles.dot}`} value={option} />
            <span className={styles.text}>{option}</span>
          </label>
        ))}
      </RadioGroup>
    </Fieldset.Root>
  );
}
