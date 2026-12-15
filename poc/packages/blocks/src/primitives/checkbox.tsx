import { NodeStyles } from '../style/node-styles';
import { styleOf } from '../style/style-of';
import { isSafeHref } from '../link';
import { refOf, type PrimitiveProps } from './shared';
import styles from './input.module.css';

export interface CheckboxProps extends PrimitiveProps {
  name: string;
  label: string;
  linkLabel?: string;
  href?: string;
  newTab?: boolean;
  required?: boolean;
  defaultChecked?: boolean;
}

export function Checkbox({ id, name, label, linkLabel, href, newTab, required, defaultChecked, editor, dragRef, ...props }: CheckboxProps) {
  const style = styleOf('Checkbox', { id, ...props }, { editor });
  const link = linkLabel && isSafeHref(href) ? { href, ...(newTab ? { target: '_blank', rel: 'noopener noreferrer' } : {}) } : undefined;

  return (
    <>
      <NodeStyles atoms={style.atoms} custom={style.custom} editor={editor} />
      <div id={id} className={`${styles.check} ${style.className}`} ref={refOf(editor, dragRef)}>
        <label className={styles.checkLabel}>
          <input key={String(defaultChecked === true)} type="checkbox" className={styles.checkbox} name={name} required={required === true} defaultChecked={defaultChecked === true} />
          <span>{label}</span>
        </label>
        {link && (
          <>
            {' '}
            <a {...link} className={styles.checkLink}>
              {linkLabel}
            </a>
          </>
        )}
      </div>
    </>
  );
}
