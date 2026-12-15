import { NodeStyles } from '../style/node-styles';
import { fieldStyleOf } from './field-style';
import { refOf, type PrimitiveProps } from './shared';
import styles from './input.module.css';

export interface SelectProps extends PrimitiveProps {
  name: string;
  label?: string;
  options?: string[];
  placeholder?: string;
  required?: boolean;
}

export function Select({ id, name, label, options, placeholder, required, editor, dragRef, ...props }: SelectProps) {
  const { layout, controlClass, atoms } = fieldStyleOf('Select', id, props, editor);
  const choices = Array.isArray(options) ? options.filter((option): option is string => typeof option === 'string') : [];

  return (
    <>
      <NodeStyles atoms={atoms} custom={layout.custom} editor={editor} />
      <label id={id} className={`${styles.field} ${layout.className}`} ref={refOf(editor, dragRef)}>
        {label && <span className={styles.label}>{label}</span>}
        <select className={`${styles.control} ${styles.select} ${controlClass}`.trim()} name={name} required={required === true} defaultValue={placeholder ? '' : undefined}>
          {placeholder && (
            <option value="" disabled>
              {placeholder}
            </option>
          )}
          {choices.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}
