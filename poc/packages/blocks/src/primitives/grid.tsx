import { createElement, type ComponentType, type ReactNode } from 'react';
import { NodeStyles } from '../style/node-styles';
import { styleOf } from '../style/style-of';
import { refOf, type PrimitiveProps } from './shared';
import styles from './grid.module.css';

export interface GridProps extends PrimitiveProps {
  mediaBase?: string;
  children?: ReactNode | ComponentType<Record<string, unknown>>;
}

export function Grid({ id, children, editor, dragRef, mediaBase, ...props }: GridProps) {
  const { className, atoms, custom } = styleOf('Grid', { id, ...props }, { editor, mediaBase });
  const classes = `${styles.grid} ${className}`;
  const ref = refOf(editor, dragRef);

  // Same reason as in Stack: the slot element is the root, so outside the editor `as` adds the id.
  const root =
    typeof children === 'function'
      ? createElement(children as ComponentType<Record<string, unknown>>, {
          as: editor ? 'div' : (slot: Record<string, unknown>) => createElement('div', { id, ...slot }),
          className: classes,
          ...(editor ? { minEmptyHeight: 48, ref } : {}),
        })
      : createElement('div', { id, className: classes, ref }, children as ReactNode);

  return (
    <>
      <NodeStyles atoms={atoms} custom={custom} editor={editor} />
      {root}
    </>
  );
}
