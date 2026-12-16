import { NodeStyles } from '../style/node-styles';
import { fieldStyleOf } from './field-style';
import { Input as BaseInput } from '@base-ui/react/input';
import { NumberFieldControl } from './number-field';
import { refOf, type PrimitiveProps } from './shared';
import styles from './input.module.css';

const TYPES = ['text', 'email', 'tel', 'number'] as const;

export interface InputProps extends PrimitiveProps {
  name: string;
  label?: string;
  type?: string;
  multiline?: boolean;
  rows?: number;
  min?: number;
  max?: number;
  step?: number;
  stepper?: boolean;
  placeholder?: string;
  required?: boolean;
}

export function Input({ id, name, label, type, multiline, rows, min, max, step, stepper, placeholder, required, editor, dragRef, ...props }: InputProps) {
  const { layout, controlClass: fieldClass, atoms } = fieldStyleOf('Input', id, props, editor);
  const { className, custom } = layout;
  const common = { name, placeholder: placeholder || undefined, required: required === true };
  const inputType = TYPES.find((t) => t === type) ?? 'text';
  const controlClass = `${styles.control} ${fieldClass}`.trim();
  const limits = inputType === 'number' ? { min, max, step } : {};
  // The buttons come before the field inside the label, so the label names its field explicitly: a click on the text must reach the field, not the first button.
  const withButtons = inputType === 'number' && stepper === true && !multiline;

  return (
    <>
      <NodeStyles atoms={atoms} custom={custom} editor={editor} />
      <label id={id} className={`${styles.field} ${className}`} ref={refOf(editor, dragRef)} {...(withButtons ? { htmlFor: `${id}-field` } : {})}>
        {label && <span className={styles.label}>{label}</span>}
        {multiline ? (
          <textarea className={`${styles.control} ${styles.textarea} ${fieldClass}`.trim()} rows={rows ?? 4} {...common} />
        ) : withButtons ? (
          <NumberFieldControl ids={[id, `${id}-field`]} controlClass={controlClass} fieldId={`${id}-field`} name={name} placeholder={common.placeholder} required={common.required} min={min} max={max} step={step} editor={editor} />
        ) : inputType === 'number' ? (
          <input className={controlClass} type="number" {...common} {...limits} />
        ) : (
          <BaseInput className={controlClass} type={inputType} {...common} />
        )}
      </label>
    </>
  );
}
