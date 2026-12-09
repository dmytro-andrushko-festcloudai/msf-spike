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

export function Input({ id, name, label, type, placeholder, required, editor, dragRef, ...props }: InputProps) {
  const { className, atoms, custom } = styleOf('Input', { id, ...props }, { editor });
  const common = { name, placeholder: placeholder || undefined, required: required === true };
  const inputType = TYPES.find((t) => t === type) ?? 'text';

  return (
    <>
      <NodeStyles atoms={atoms} custom={custom} editor={editor} />
      <label className={`${styles.field} ${className}`} ref={refOf(editor, dragRef)}>
        {label && <span className={styles.label}>{label}</span>}
        {type === 'textarea' ? (
          <textarea className={`${styles.control} ${styles.textarea}`} {...common} />
        ) : (
          <input className={styles.control} type={inputType} {...common} />
        )}
      </label>
    </>
  );
}
