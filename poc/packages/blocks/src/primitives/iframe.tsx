import { IFRAME_SANDBOX, embedHostOf } from '@msf/block-schema';
import { NodeStyles } from '../style/node-styles';
import { styleOf } from '../style/style-of';
import { refOf, type PrimitiveProps } from './shared';
import styles from './iframe.module.css';

export interface IframeProps extends PrimitiveProps {
  url: string;
  title: string;
}

export function Iframe({ id, url, title, editor, dragRef, ...props }: IframeProps) {
  if (embedHostOf(url) === undefined) return null;
  const { className, atoms, custom } = styleOf('Iframe', { id, ...props }, { editor });

  return (
    <>
      <NodeStyles atoms={atoms} custom={custom} editor={editor} />
      <iframe
        id={id}
        className={`${styles.frame} ${className}`}
        src={url}
        title={title}
        loading="lazy"
        referrerPolicy="strict-origin-when-cross-origin"
        sandbox={IFRAME_SANDBOX}
        ref={refOf(editor, dragRef)}
      />
    </>
  );
}
