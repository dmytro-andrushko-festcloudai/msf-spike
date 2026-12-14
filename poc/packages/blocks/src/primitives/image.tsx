import type { ProductContext } from '../product/context';
import { isSafeHref } from '../link';
import { NodeStyles } from '../style/node-styles';
import { styleOf } from '../style/style-of';
import { clickPropsOf, clickRoot } from './click';
import { refOf, type PrimitiveProps } from './shared';
import styles from './image.module.css';

export interface ImageProps extends PrimitiveProps {
  src: string;
  alt?: string;
  ariaLabel?: string;
  source?: 'product.image';
  product?: ProductContext;
}

export function Image({ id, src: ownSrc, alt: ownAlt, ariaLabel, source, product, editor, dragRef, ...props }: ImageProps) {
  if (source && !product) return null;
  const src = source ? product?.images[0] : ownSrc;
  const alt = source ? product?.name : ownAlt;
  if (!isSafeHref(src)) return null;
  const click = clickRoot(clickPropsOf(props), product);
  if (!click) return null;
  const { className, atoms, custom } = styleOf('Image', { id, ...props }, { editor });
  const img = <img id={id} className={`${styles.image} ${className}`} src={src} alt={alt ?? ''} ref={refOf(editor, dragRef)} />;
  const label = ariaLabel || undefined;

  return (
    <>
      <NodeStyles atoms={atoms} custom={custom} editor={editor} />
      {click.tag === 'a' ? (
        <a className={styles.link} {...click.attrs} aria-label={label}>
          {img}
        </a>
      ) : click.tag === 'button' ? (
        <button className={styles.link} {...click.attrs} aria-label={label} type={click.type} disabled={click.disabled || undefined}>
          {img}
        </button>
      ) : (
        img
      )}
    </>
  );
}
