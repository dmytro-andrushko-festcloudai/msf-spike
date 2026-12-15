import { isMediaUrl, withMediaBase } from '@msf/block-schema';
import { ItemImage } from '../layout/item-context';
import type { ProductContext } from '../product/context';
import { isSafeHref } from '../link';
import { NodeStyles } from '../style/node-styles';
import { styleOf } from '../style/style-of';
import { clickPropsOf, clickRoot } from './click';
import { refOf, type PrimitiveProps } from './shared';
import styles from './image.module.css';

export interface MediaFacts {
  width: number;
  height: number;
  alt?: string;
}

export interface ImageProps extends PrimitiveProps {
  src?: string;
  alt?: string;
  mediaId?: string;
  media?: MediaFacts;
  mediaBase?: string;
  ariaLabel?: string;
  source?: 'product.image' | 'item.image';
  product?: ProductContext;
}

export function Image({ id, src: ownSrc, alt: ownAlt, ariaLabel, source, product, media, mediaBase, mediaId: _mediaId, editor, dragRef, ...props }: ImageProps) {
  if (source === 'item.image') {
    const { className, atoms, custom } = styleOf('Image', { id, ...props }, { editor, mediaBase });
    return (
      <>
        <NodeStyles atoms={atoms} custom={custom} editor={editor} />
        <ItemImage id={id} className={`${styles.image} ${className}`} mediaBase={mediaBase} elRef={refOf(editor, dragRef) as never} />
      </>
    );
  }
  if (source && !product) return null;
  const src = source ? product?.images[0] : ownSrc;
  const alt = source ? product?.name : ownAlt || media?.alt;
  // A product photo comes from the catalog; a page's own image only from the library.
  if (source ? !isSafeHref(src) : !isMediaUrl(src)) return null;
  const click = clickRoot(clickPropsOf(props), product);
  if (!click) return null;
  const { className, atoms, custom } = styleOf('Image', { id, ...props }, { editor, mediaBase });
  const img = <img id={id} className={`${styles.image} ${className}`} src={source ? src : withMediaBase(src!, mediaBase)} alt={alt ?? ''} {...(!source && media ? { width: media.width, height: media.height } : {})} ref={refOf(editor, dragRef)} />;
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
