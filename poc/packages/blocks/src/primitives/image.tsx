import { isSafeHref } from '../link';
import { NodeStyles } from '../style/node-styles';
import { styleOf } from '../style/style-of';
import { refOf, type PrimitiveProps } from './shared';
import styles from './image.module.css';

export interface ImageProps extends PrimitiveProps {
  src: string;
  alt?: string;
}

export function Image({ id, src, alt, editor, dragRef, ...props }: ImageProps) {
  if (!isSafeHref(src)) return null;
  const { className, atoms, custom } = styleOf('Image', { id, ...props }, { editor });

  return (
    <>
      <NodeStyles atoms={atoms} custom={custom} editor={editor} />
      <img className={`${styles.image} ${className}`} src={src} alt={alt ?? ''} ref={refOf(editor, dragRef)} />
    </>
  );
}
