import { createElement, type ComponentType, type ReactNode } from 'react';
import { NodeStyles } from '../style/node-styles';
import { HeaderScroll } from '../layout/header-scroll';
import { headerScrollOf, styleOf } from '../style/style-of';
import { clickPropsOf, clickRoot } from './click';
import { refOf, type PrimitiveProps } from './shared';
import styles from './stack.module.css';

const TAGS = ['div', 'section', 'header', 'footer', 'nav'] as const;

export interface StackProps extends PrimitiveProps {
  mediaBase?: string;
  as?: string;
  ariaLabel?: string;
  // In Puck this is the slot component; outside it (tests, plain React) ordinary nodes.
  children?: ReactNode | ComponentType<Record<string, unknown>>;
}

export function Stack({ id, as, ariaLabel, children, editor, dragRef, mediaBase, ...props }: StackProps) {
  const own = TAGS.find((t) => t === as) ?? 'div';
  const click = editor ? undefined : (clickRoot(clickPropsOf(props), undefined) ?? undefined);
  const clickable = click?.tag === 'a' || click?.tag === 'button';
  const tag = clickable ? click.tag! : own;
  const { className, atoms, custom } = styleOf('Stack', { id, ...props }, { editor, mediaBase });
  const classes = `${styles.stack} ${className}`;
  const ref = refOf(editor, dragRef);
  const scroll = headerScrollOf({ id, ...props }, editor);
  const attrs: Record<string, unknown> = {
    id,
    ...(scroll === 'static' ? {} : { 'data-header-scroll': scroll }),
    ...(clickable ? { ...click!.attrs, 'aria-label': ariaLabel || undefined } : {}),
    ...(clickable && click!.tag === 'button' ? { type: click!.type } : {}),
  };

  // In the editor the slot element IS the root: any wrapper around it would break `.row > .wFill` and the drag handle.
  // Puck's slot passes on only `as`, `className`, `style` and `ref`, so outside the editor `as` is a component that adds the rest.
  const root =
    typeof children === 'function'
      ? createElement(children as ComponentType<Record<string, unknown>>, {
          as: editor ? tag : (slot: Record<string, unknown>) => createElement(tag, { ...attrs, ...slot }),
          className: classes,
          ...(editor ? { minEmptyHeight: 48, ref } : {}),
        })
      : createElement(tag, { ...attrs, className: classes, ref }, children as ReactNode);

  return (
    <>
      <NodeStyles atoms={atoms} custom={custom} editor={editor} />
      {root}
      {scroll === 'autoHide' && <HeaderScroll headerId={id} />}
    </>
  );
}
