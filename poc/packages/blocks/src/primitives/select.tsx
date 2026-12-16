import { NodeStyles } from '../style/node-styles';
import { fieldStyleOf } from './field-style';
import { uniqueChoices } from './select-choices';
import { SelectField } from './select-field';
import type { PrimitiveProps } from './shared';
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
  const strings = Array.isArray(options) ? options.filter((option): option is string => typeof option === 'string') : [];
  const choices = uniqueChoices(strings.map((option) => ({ value: option, label: option })));

  return (
    <>
      <NodeStyles atoms={atoms} custom={layout.custom} editor={editor} />
      <SelectField
        id={id}
        className={`${styles.field} ${layout.className}`}
        controlClass={`${styles.control} ${styles.select} ${controlClass}`.trim()}
        name={name}
        label={label}
        choices={choices}
        placeholder={placeholder || undefined}
        required={required === true}
        editor={editor}
        dragRef={dragRef}
      />
    </>
  );
}
