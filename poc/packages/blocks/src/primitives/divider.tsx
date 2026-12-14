import { NodeStyles } from '../style/node-styles';
import { styleOf } from '../style/style-of';
import { refOf, type PrimitiveProps } from './shared';
import styles from './divider.module.css';

export interface DividerProps extends PrimitiveProps {
  orientation?: string;
}

export function Divider({ id, orientation, editor, dragRef, ...props }: DividerProps) {
  const { className, atoms, custom } = styleOf('Divider', { id, ...props }, { editor });
  const vertical = orientation === 'vertical';
  const classes = `${styles.divider} ${vertical ? styles.vertical : styles.horizontal} ${className}`;
  const ref = refOf(editor, dragRef);

  return (
    <>
      <NodeStyles atoms={atoms} custom={custom} editor={editor} />
      {vertical ? <div id={id} role="separator" aria-orientation="vertical" className={classes} ref={ref} /> : <hr id={id} className={classes} ref={ref} />}
    </>
  );
}
