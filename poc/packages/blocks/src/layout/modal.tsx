import { createElement, type ComponentType, type ReactNode } from 'react';
import { NodeStyles } from '../style/node-styles';
import { styleOf } from '../style/style-of';
import { refOf, type PrimitiveProps } from '../primitives/shared';
import { ModalRuntime } from './modal-runtime';
import styles from './modal.module.css';

const SIZES = ['sm', 'md', 'lg'] as const;

export interface ModalProps extends PrimitiveProps {
  mediaBase?: string;
  label?: string;
  size?: string;
  closeOnBackdrop?: boolean;
  openAtStart?: boolean;
  // In Puck this is the slot component; outside it (tests, plain React) ordinary nodes.
  children?: ReactNode | ComponentType<Record<string, unknown>>;
}

export function Modal({ id, label, size, closeOnBackdrop, openAtStart, children, editor, dragRef, mediaBase, ...props }: ModalProps) {
  const style = styleOf('Modal', { id, ...props }, { editor, mediaBase });
  const name = label || 'Popup';
  const body = typeof children === 'function' ? createElement(children as ComponentType<Record<string, unknown>>, { className: `${styles.body} ${style.className}`, ...(editor ? { minEmptyHeight: 48 } : {}) }) : <div className={`${styles.body} ${style.className}`}>{children as ReactNode}</div>;

  if (editor) {
    return (
      <>
        <NodeStyles atoms={style.atoms} custom={style.custom} editor />
        <div id={id} className={styles.editorBox} ref={refOf(editor, dragRef)}>
          <div className={styles.editorTitle}>Popup: {name}</div>
          {body}
        </div>
      </>
    );
  }

  const sized = SIZES.find((s) => s === size) ?? 'md';
  return (
    <>
      <NodeStyles atoms={style.atoms} custom={style.custom} />
      <dialog id={id} className={`${styles.dialog} ${styles[sized]}`} aria-label={name} open={openAtStart === true ? true : undefined}>
        <form method="dialog" className={styles.closeForm}>
          <button type="submit" aria-label="Close" className={styles.close}>
            ×
          </button>
        </form>
        {body}
        <ModalRuntime id={id} closeOnBackdrop={closeOnBackdrop !== false} openAtStart={openAtStart === true} />
      </dialog>
    </>
  );
}
