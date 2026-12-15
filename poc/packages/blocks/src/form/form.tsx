import { createElement, type ComponentType, type ReactNode } from 'react';
import { NodeStyles } from '../style/node-styles';
import { styleOf } from '../style/style-of';
import { refOf, type PrimitiveProps } from '../primitives/shared';
import styles from '../primitives/stack.module.css';

export interface FormProps extends PrimitiveProps {
  mediaBase?: string;
  displayName?: string;
  successMessage?: string;
  errorMessage?: string;
  redirectTo?: string;
  // In Puck this is the slot component; outside it (tests, plain React) ordinary nodes.
  children?: ReactNode | ComponentType<Record<string, unknown>>;
}

// The address is fixed: a page cannot point its form anywhere but the site's own route.
export const formAction = (id: string) => `/api/forms/${encodeURIComponent(id)}`;

export function Form({ id, displayName, successMessage: _s, errorMessage: _e, redirectTo: _r, children, editor, dragRef, mediaBase, ...props }: FormProps) {
  const { className, atoms, custom } = styleOf('Stack', { id, ...props }, { editor, mediaBase });
  const classes = `${styles.stack} ${className}`;
  const ref = refOf(editor, dragRef);
  // In the editor a real form would let Enter or a click send the page to the server, so it is an ordinary box there.
  const tag = editor ? 'div' : 'form';
  const attrs: Record<string, unknown> = { id, ...(editor ? { 'data-form': displayName ?? '' } : { method: 'post', action: formAction(id), 'aria-label': displayName || undefined }) };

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
    </>
  );
}
