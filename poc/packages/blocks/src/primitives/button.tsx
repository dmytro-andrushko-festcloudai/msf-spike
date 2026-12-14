import type { ProductContext } from '../product/context';
import { NodeStyles } from '../style/node-styles';
import { effectiveProps, styleOf } from '../style/style-of';
import { t } from '../i18n/t';
import { clickPropsOf, clickRoot } from './click';
import { adaptiveClasses, refOf, type PrimitiveProps } from './shared';
import styles from './button.module.css';

const VARIANTS = ['primary', 'secondary', 'outline'] as const;
const SIZES = ['sm', 'md', 'lg'] as const;

export interface ButtonProps extends PrimitiveProps {
  label: string;
  ariaLabel?: string;
  product?: ProductContext;
  locale?: string;
}

export function Button({ id, label, ariaLabel, product, locale, editor, dragRef, ...props }: ButtonProps) {
  const click = clickRoot(clickPropsOf(props), product);
  if (!click) return null;
  const own = { id, ...props };
  const { className, atoms, custom } = styleOf('Button', own, { editor });
  const eff = effectiveProps('Button', own);
  const classes = [
    styles.button,
    ...adaptiveClasses(styles, eff, 'variant', 'primary', VARIANTS),
    ...adaptiveClasses(styles, eff, 'size', 'md', SIZES),
    className,
  ].join(' ');
  const ref = refOf(editor, dragRef);
  const common = { id, className: classes, ...click.attrs, 'aria-label': ariaLabel || undefined, ref };
  const text = click.disabled ? t('outOfStock', locale) : label;

  return (
    <>
      <NodeStyles atoms={atoms} custom={custom} editor={editor} />
      {click.tag === 'a' ? (
        <a {...common}>{text}</a>
      ) : click.tag === 'span' ? (
        <span {...common}>{text}</span>
      ) : (
        <button {...common} type={click.type ?? 'button'} disabled={click.disabled || undefined}>
          {text}
        </button>
      )}
    </>
  );
}
