import { createElement, type ComponentType, type ReactNode } from 'react';
import { NodeStyles } from '../style/node-styles';
import { styleOf } from '../style/style-of';
import { refOf, type PrimitiveProps } from '../primitives/shared';
import { ItemProvider, type ListItemData } from './item-context';
import { ListPager } from './list-pager';
import styles from './list.module.css';

export interface ListProps extends PrimitiveProps {
  mediaBase?: string;
  items?: ListItemData[];
  pageSize?: number;
  pagination?: boolean;
  emptyText?: string;
  // In Puck this is the slot component; outside it (tests, plain React) ordinary nodes.
  children?: ReactNode | ComponentType<Record<string, unknown>>;
}

const template = (children: ListProps['children']) =>
  typeof children === 'function' ? createElement(children as ComponentType<Record<string, unknown>>) : (children as ReactNode);

export function List({ id, items = [], pageSize = 6, pagination, emptyText, children, editor, dragRef, mediaBase, ...props }: ListProps) {
  const style = styleOf('List', { id, ...props }, { editor, mediaBase });

  return (
    <>
      <NodeStyles atoms={style.atoms} custom={style.custom} editor={editor} />
      <div id={id} className={`${styles.list} ${style.className}`} ref={refOf(editor, dragRef)}>
        {editor ? (
          <div className={styles.template}>
            <p className={styles.templateLabel}>{`Template, repeated for each of ${items.length} items`}</p>
            <ItemProvider value={items[0] ?? null}>{template(children)}</ItemProvider>
          </div>
        ) : items.length === 0 ? (
          emptyText ? <p className={styles.empty}>{emptyText}</p> : null
        ) : (
          <>
            <div className={styles.items}>
              {items.map((item, index) => (
                <div key={index} className={styles.item} data-list-item="">
                  <ItemProvider value={item}>{template(children)}</ItemProvider>
                </div>
              ))}
            </div>
            {pagination === true && <ListPager count={items.length} pageSize={pageSize} />}
          </>
        )}
      </div>
    </>
  );
}
