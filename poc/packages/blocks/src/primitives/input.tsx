import { NodeStyles } from '../style/node-styles';
import { styleOf } from '../style/style-of';
import { refOf, type PrimitiveProps } from './shared';
import styles from './input.module.css';

const TYPES = ['text', 'email', 'tel'] as const;

export interface InputProps extends PrimitiveProps {
  name: string;
  label?: string;
  type?: string;
  placeholder?: string;
  required?: boolean;
}

// The label is the layout node; what the author sees as the field (background, border, corners) is the control inside it.
const VISUAL_KEYS = ['bgColor', 'borderColor', 'borderRadius'];

export function Input({ id, name, label, type, placeholder, required, editor, dragRef, ...props }: InputProps) {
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

  return (
    <>
      <NodeStyles atoms={[...atoms, ...field.atoms]} custom={custom} editor={editor} />
      <label id={id} className={`${styles.field} ${className}`} ref={refOf(editor, dragRef)}>
        {label && <span className={styles.label}>{label}</span>}
        {type === 'textarea' ? (
          <textarea className={`${styles.control} ${styles.textarea} ${fieldClass}`.trim()} {...common} />
        ) : (
          <input className={`${styles.control} ${fieldClass}`.trim()} type={inputType} {...common} />
        )}
      </label>
    </>
  );
}
