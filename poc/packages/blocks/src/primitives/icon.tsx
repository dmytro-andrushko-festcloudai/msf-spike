import { ICON_NAMES, type IconName } from '@msf/block-schema';
import { NodeStyles } from '../style/node-styles';
import { styleOf } from '../style/style-of';
import { clickPropsOf, clickRoot } from './click';
import { ICON_SHAPES } from './icons';
import { refOf, type PrimitiveProps } from './shared';
import styles from './icon.module.css';

export interface IconProps extends PrimitiveProps {
  icon: IconName;
  ariaLabel?: string;
}

export function Icon({ id, icon, ariaLabel, editor, dragRef, ...props }: IconProps) {
  if (!ICON_NAMES.includes(icon)) return null;
  const click = clickRoot(clickPropsOf(props), undefined);
  if (!click) return null;
  const { className, atoms, custom } = styleOf('Icon', { id, ...props }, { editor });
  const label = ariaLabel || undefined;
  const wrapped = click.tag === 'a' || click.tag === 'button';
  const svg = (
    <svg
      id={id}
      className={`${styles.icon} ${className}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...(label && !wrapped ? { role: 'img', 'aria-label': label } : { 'aria-hidden': 'true' })}
      focusable="false"
      ref={refOf(editor, dragRef)}
    >
      {ICON_SHAPES[icon]}
    </svg>
  );

  return (
    <>
      <NodeStyles atoms={atoms} custom={custom} editor={editor} />
      {click.tag === 'a' ? (
        <a className={styles.link} {...click.attrs} aria-label={label}>
          {svg}
        </a>
      ) : click.tag === 'button' ? (
        <button className={styles.link} {...click.attrs} aria-label={label} type={click.type} disabled={click.disabled || undefined}>
          {svg}
        </button>
      ) : (
        svg
      )}
    </>
  );
}
