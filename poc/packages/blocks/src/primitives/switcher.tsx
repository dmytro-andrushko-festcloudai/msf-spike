import { NodeStyles } from '../style/node-styles';
import { effectiveProps, styleOf } from '../style/style-of';
import { adaptiveClasses, type PrimitiveProps } from './shared';
import { SwitcherField } from './switcher-field';
import styles from './switcher.module.css';

const DIRECTIONS = ['row', 'column'] as const;

export interface SwitcherProps extends PrimitiveProps {
  name: string;
  label?: string;
  options?: string[];
  defaultValue?: string;
  appearance?: 'buttons' | 'radio';
  required?: boolean;
}

export function Switcher({ id, name, label, options, defaultValue, appearance, required, editor, dragRef, ...props }: SwitcherProps) {
  const own = { id, ...props };
  const { className, atoms, custom } = styleOf('Switcher', own, { editor });
  const eff = effectiveProps('Switcher', own);
  const choices = Array.isArray(options) ? [...new Set(options.filter((option): option is string => typeof option === 'string'))] : [];
  const picked = choices.includes(defaultValue as string) ? defaultValue : required === true ? choices[0] : undefined;
  const group = [styles.group, appearance === 'radio' ? styles.radio : styles.buttons, ...adaptiveClasses(styles, eff, 'direction', 'row', DIRECTIONS)].join(' ');

  return (
    <>
      <NodeStyles atoms={atoms} custom={custom} editor={editor} />
      <SwitcherField id={id} className={`${styles.switcher} ${className}`} groupClass={group} name={name} label={label} choices={choices} picked={picked} required={required} editor={editor} dragRef={dragRef} />
    </>
  );
}
