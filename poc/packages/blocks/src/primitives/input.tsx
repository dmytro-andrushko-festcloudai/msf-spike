import { NodeStyles } from '../style/node-styles';
import { styleOf } from '../style/style-of';
import { NumberStepper } from './number-stepper';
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

// The label is the layout node; what the author sees as the field (background, border, corners) is the control inside it.
const VISUAL_KEYS = ['bgColor', 'borderColor', 'borderRadius'];

export function Input({ id, name, label, type, multiline, rows, min, max, step, stepper, placeholder, required, editor, dragRef, ...props }: InputProps) {
  const visual = Object.fromEntries(VISUAL_KEYS.filter((k) => k in props).map((k) => [k, props[k]]));
  const layoutProps = Object.fromEntries(Object.entries(props).filter(([k]) => !VISUAL_KEYS.includes(k)));
  const { className, atoms, custom } = styleOf('Input', { id, ...layoutProps }, { editor });
  const field = styleOf('Input', visual, { editor });
  const fieldClass = field.className
    .split(' ')
    .filter((c) => c.startsWith('a-') || c.includes('bordered'))
    .join(' ');
  const common = { name, placeholder: placeholder || undefined, required: required === true };
  const inputType = TYPES.find((t) => t === type) ?? 'text';
  const controlClass = `${styles.control} ${fieldClass}`.trim();
  const limits = inputType === 'number' ? { min, max, step } : {};
  // The buttons come before the field inside the label, so the label names its field explicitly: a click on the text must reach the field, not the first button.
  const withButtons = inputType === 'number' && stepper === true && !multiline;

  return (
    <>
      <NodeStyles atoms={[...atoms, ...field.atoms]} custom={custom} editor={editor} />
      <label id={id} className={`${styles.field} ${className}`} ref={refOf(editor, dragRef)} {...(withButtons ? { htmlFor: `${id}-field` } : {})}>
        {label && <span className={styles.label}>{label}</span>}
        {multiline ? (
          <textarea className={`${styles.control} ${styles.textarea} ${fieldClass}`.trim()} rows={rows ?? 4} {...common} />
        ) : withButtons ? (
          <NumberStepper controlClass={controlClass} field={{ ...common, ...limits, id: `${id}-field` }} editor={editor} />
        ) : (
          <input className={controlClass} type={inputType} {...common} {...limits} />
        )}
      </label>
    </>
  );
}
