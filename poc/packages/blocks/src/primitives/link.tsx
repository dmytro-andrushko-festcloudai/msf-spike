import { NodeStyles } from '../style/node-styles';
import { styleOf } from '../style/style-of';
import { clickPropsOf, clickRoot } from './click';
import { refOf, type PrimitiveProps } from './shared';
import styles from './link.module.css';

export interface TextLinkProps extends PrimitiveProps {
  text: string;
}

export function TextLink({ id, text, editor, dragRef, ...props }: TextLinkProps) {
  const click = clickRoot(clickPropsOf(props), undefined);
  if (!click) return null;
  const { className, atoms, custom } = styleOf('Link', { id, ...props }, { editor });
  const common = { id, ...click.attrs, className: `${styles.link} ${className}`, ref: refOf(editor, dragRef) };

  return (
    <>
      <NodeStyles atoms={atoms} custom={custom} editor={editor} />
      {click.tag === 'a' ? (
        <a {...common}>{text}</a>
      ) : click.tag === 'button' ? (
        <button {...common} type={click.type ?? 'button'}>
          {text}
        </button>
      ) : (
        <span {...common}>{text}</span>
      )}
    </>
  );
}
