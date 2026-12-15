import { createElement, type ComponentType, type ReactNode } from 'react';
import { NodeStyles } from '../style/node-styles';
import { styleOf } from '../style/style-of';
import { refOf, type PrimitiveProps } from '../primitives/shared';
import styles from '../primitives/stack.module.css';
import messageStyles from './form.module.css';
import { FormEnhancer } from './form-enhancer';
import { LOCALE_FIELD, TRAP_FIELD } from './send';

export interface FormProps extends PrimitiveProps {
  mediaBase?: string;
  displayName?: string;
  successMessage?: string;
  errorMessage?: string;
  redirectTo?: string;
  /** The language of the page; the server answers the visitor in it. */
  locale?: string;
  // In Puck this is the slot component; outside it (tests, plain React) ordinary nodes.
  children?: ReactNode | ComponentType<Record<string, unknown>>;
}

// The address is fixed: a page cannot point its form anywhere but the site's own route.
export const formAction = (id: string) => `/api/forms/${encodeURIComponent(id)}`;

export function Form({ id, displayName, successMessage, errorMessage, redirectTo: _r, locale, children, editor, dragRef, mediaBase, ...props }: FormProps) {
  const { className, atoms, custom } = styleOf('Stack', { id, ...props }, { editor, mediaBase });
  const classes = `${styles.stack} ${className}`;
  const ref = refOf(editor, dragRef);
  // In the editor a real form would let Enter or a click send the page to the server, so it is an ordinary box there.
  const tag = editor ? 'div' : 'form';
  const attrs: Record<string, unknown> = { id, ...(editor ? { 'data-form': displayName ?? '' } : { method: 'post', action: formAction(id), 'aria-label': displayName || undefined }) };

  // Without a script the server sends the visitor back to the form's own address with #<id>-sent or #<id>-error.
  const site = editor ? null : (
    <>
      <p id={`${id}-sent`} data-site-only="" role="status" className={`${messageStyles.message} ${messageStyles.sent}`}>{successMessage}</p>
      <p id={`${id}-error`} data-site-only="" role="alert" className={`${messageStyles.message} ${messageStyles.error}`}>{errorMessage}</p>
      {locale && <input type="hidden" name={LOCALE_FIELD} value={locale} data-site-only="" />}
      <FormEnhancer formId={id} errorMessage={errorMessage ?? ''} />
      <input type="text" data-site-only="" name={TRAP_FIELD} tabIndex={-1} autoComplete="off" aria-hidden="true" className={messageStyles.trap} defaultValue="" />
    </>
  );

  const root =
    typeof children === 'function'
      ? createElement(children as ComponentType<Record<string, unknown>>, {
          as: ({ children: inside, ...slot }: Record<string, unknown>) => createElement(tag, { ...attrs, ...slot }, site, inside as ReactNode),
          className: classes,
          ...(editor ? { minEmptyHeight: 48, ref } : {}),
        })
      : createElement(tag, { ...attrs, className: classes, ref }, site, children as ReactNode);

  return (
    <>
      <NodeStyles atoms={atoms} custom={custom} editor={editor} />
      {root}
    </>
  );
}
