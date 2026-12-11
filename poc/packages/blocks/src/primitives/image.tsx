import { useProduct, type ProductContext } from '../product/context';
import { isSafeHref } from '../link';
import { NodeStyles } from '../style/node-styles';
import { styleOf } from '../style/style-of';
import { refOf, type PrimitiveProps } from './shared';
import styles from './image.module.css';

export interface ImageProps extends PrimitiveProps {
  src: string;
  alt?: string;
  source?: 'product.image';
  product?: ProductContext;
}

export function Image({ id, src: ownSrc, alt: ownAlt, source, product: pageProduct, editor, dragRef, ...props }: ImageProps) {
  const product = useProduct() ?? pageProduct;
  if (source && !product) return null;
  const src = source ? product?.images[0] : ownSrc;
  const alt = source ? product?.name : ownAlt;
  if (!isSafeHref(src)) return null;
  const { className, atoms, custom } = styleOf('Image', { id, ...props }, { editor });

  return (
    <>
      <NodeStyles atoms={atoms} custom={custom} editor={editor} />
      <img className={`${styles.image} ${className}`} src={src} alt={alt ?? ''} ref={refOf(editor, dragRef)} />
    </>
  );
}
