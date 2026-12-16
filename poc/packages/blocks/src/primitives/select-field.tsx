'use client';

import { useEffect, useRef, useState, type KeyboardEvent, type MutableRefObject } from 'react';
import { Select as BaseSelect } from '@base-ui/react/select';
import { useLive } from '../popup/use-live';
import { usePortalContainer } from '../popup/portal-host';
import type { SelectChoice } from './select-choices';
import { refOf, type DragRef } from './shared';
import inputStyles from './input.module.css';
import popupStyles from '../popup/popup.module.css';

interface SelectControlProps {
  choices: SelectChoice[];
  className: string;
  name?: string;
  required?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  labelId?: string;
  disabled?: boolean;
  /** Set when the parent owns the value (a sort order); a form field keeps its own. */
  value?: string;
  onValueChange?: (value: string) => void;
  /** The choice read from the native select that this control replaces, when the parent swapped it. */
  seed?: string | null;
  editor?: boolean;
  /** Receives the button once the control is live, so a label outside it can focus it. */
  triggerRef?: MutableRefObject<HTMLButtonElement | null>;
}

const pickedOf = (select: HTMLSelectElement) => {
  const picked = select.selectedOptions[0];
  return picked && !picked.disabled ? picked.value : null;
};

const startOf = (choices: SelectChoice[], placeholder: string | undefined) => (placeholder ? null : (choices[0]?.value ?? null));

/** The native drop-down until the page is live, then a Base UI Select with the same name, values and choice; its list is drawn in the popup host. The editor never goes live. */
export function SelectControl({ choices, className, name, required, placeholder, ariaLabel, labelId, disabled, value, onValueChange, seed, editor, triggerRef }: SelectControlProps) {
  const live = useLive() && !editor;
  const container = usePortalContainer();
  const native = useRef<HTMLSelectElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const actions = useRef<BaseSelect.Root.Actions | null>(null);
  const controlled = value !== undefined;
  const [own, setOwn] = useState<string | null | undefined>(undefined);
  // The choice made before the swap is read once, in the render that replaces the native select.
  if (live && !controlled && own === undefined) {
    setOwn(seed !== undefined ? seed : native.current ? pickedOf(native.current) : startOf(choices, placeholder));
  }

  useEffect(() => {
    const form = live && !controlled ? trigger.current?.closest('form') : null;
    if (!form) return;
    const reset = () => setOwn(startOf(choices, placeholder));
    form.addEventListener('reset', reset);
    return () => form.removeEventListener('reset', reset);
  }, [live, controlled, choices, placeholder]);

  if (!live) {
    return (
      <select
        ref={native}
        className={className}
        name={name}
        required={required === true}
        aria-label={ariaLabel}
        disabled={disabled}
        {...(controlled ? { value, onChange: (event: React.ChangeEvent<HTMLSelectElement>) => onValueChange?.(event.target.value) } : { defaultValue: placeholder ? '' : undefined })}
      >
        {placeholder && !controlled && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {choices.map((choice) => (
          <option key={choice.value} value={choice.value}>
            {choice.label}
          </option>
        ))}
      </select>
    );
  }

  // A native drop-down is as wide as its widest option; the button reserves the same width with an invisible copy of every label.
  const widest = [...(placeholder ? [placeholder] : []), ...choices.map((choice) => choice.label)];
  // Base UI keeps Tab inside the open list; a native drop-down closes on it.
  const onTab = (event: KeyboardEvent) => {
    if (event.key !== 'Tab' || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    actions.current?.close();
  };
  const current = controlled ? value : (own ?? null);
  return (
    <BaseSelect.Root
      name={name}
      required={required === true}
      disabled={disabled}
      items={choices}
      actionsRef={actions}
      value={current}
      onValueChange={(next) => {
        if (controlled) onValueChange?.(next === null ? '' : String(next));
        else setOwn(next === null ? null : String(next));
      }}
    >
      <BaseSelect.Trigger
        ref={(node) => {
          trigger.current = node;
          if (triggerRef) triggerRef.current = node;
        }}
        className={className}
        aria-label={ariaLabel}
        aria-labelledby={labelId}
      >
        <span className={inputStyles.valueBox}>
          <BaseSelect.Value className={inputStyles.valueText} placeholder={placeholder || '\u200B'} />
          {widest.map((text, index) => (
            <span key={index} className={inputStyles.ghost} data-text={text} aria-hidden="true" />
          ))}
        </span>
      </BaseSelect.Trigger>
      <BaseSelect.Portal container={container}>
        <BaseSelect.Positioner className={popupStyles.selectPositioner} alignItemWithTrigger={false} sideOffset={4} collisionPadding={8}>
          <BaseSelect.Popup className={popupStyles.selectPopup} onKeyDown={onTab}>
            <BaseSelect.List className={popupStyles.selectList}>
              {choices.map((choice) => (
                <BaseSelect.Item key={choice.value} value={choice.value} className={popupStyles.selectItem}>
                  <BaseSelect.ItemText>{choice.label}</BaseSelect.ItemText>
                </BaseSelect.Item>
              ))}
            </BaseSelect.List>
          </BaseSelect.Popup>
        </BaseSelect.Positioner>
      </BaseSelect.Portal>
    </BaseSelect.Root>
  );
}

interface SelectFieldProps {
  id: string;
  className: string;
  controlClass: string;
  name: string;
  label?: string;
  choices: SelectChoice[];
  placeholder?: string;
  required?: boolean;
  editor?: boolean;
  dragRef?: DragRef;
}

/** The labelled form field: the native label around a drop-down until the page is live, then a label that names the Base UI button. */
export function SelectField({ id, className, controlClass, name, label, choices, placeholder, required, editor, dragRef }: SelectFieldProps) {
  const live = useLive() && !editor;
  const button = useRef<HTMLButtonElement | null>(null);
  const wrap = useRef<HTMLLabelElement>(null);
  const [seed, setSeed] = useState<string | null | undefined>(undefined);
  // The wrapper changes from label to div at the swap, so the choice made before it is read here, once.
  if (live && seed === undefined) {
    const select = wrap.current?.querySelector('select');
    setSeed(select ? pickedOf(select) : startOf(choices, placeholder));
  }
  const labelId = `${id}-label`;

  if (!live) {
    return (
      <label id={id} className={className} ref={editor ? refOf(editor, dragRef) : wrap}>
        {label && <span className={inputStyles.label}>{label}</span>}
        <SelectControl choices={choices} className={controlClass} name={name} required={required} placeholder={placeholder} editor={editor} />
      </label>
    );
  }

  return (
    <div id={id} className={className}>
      {label && (
        <span id={labelId} className={inputStyles.label} onClick={() => button.current?.focus()}>
          {label}
        </span>
      )}
      <SelectControl choices={choices} className={controlClass} name={name} required={required} placeholder={placeholder} labelId={label ? labelId : undefined} seed={seed} triggerRef={button} />
    </div>
  );
}
