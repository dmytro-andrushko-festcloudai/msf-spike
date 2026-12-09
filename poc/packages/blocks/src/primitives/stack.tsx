import { createElement, type ComponentType, type ReactNode } from 'react';
import { NodeStyles } from '../style/node-styles';
import { styleOf } from '../style/style-of';
import { refOf, type PrimitiveProps } from './shared';
import styles from './stack.module.css';

const TAGS = ['div', 'section', 'header', 'footer', 'nav', 'form'] as const;

export interface StackProps extends PrimitiveProps {
  as?: string;
  // In Puck this is the slot component; outside it (tests, plain React) ordinary nodes.
  children?: ReactNode | ComponentType<Record<string, unknown>>;
}

export function Stack({ id, as, children, editor, dragRef, ...props }: StackProps) {
  const tag = TAGS.find((t) => t === as) ?? 'div';
  const { className, atoms, custom } = styleOf('Stack', { id, ...props }, { editor });
  const classes = `${styles.stack} ${className}`;
  const ref = refOf(editor, dragRef);

  // In the editor the slot element IS the root: any wrapper around it would break `.row > .wFill` and the drag handle.
  const root =
    typeof children === 'function'
      ? createElement(children as ComponentType<Record<string, unknown>>, {
          as: tag,
          className: classes,
          ...(editor ? { minEmptyHeight: 48, ref } : {}),
        })
      : createElement(tag, { className: classes, ref }, children as ReactNode);

  return (
    <>
      <NodeStyles atoms={atoms} custom={custom} editor={editor} />
      {root}
    </>
  );
}
