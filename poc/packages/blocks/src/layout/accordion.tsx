import { NodeStyles } from '../style/node-styles';
import { styleOf } from '../style/style-of';
import { refOf, type PrimitiveProps } from '../primitives/shared';
import styles from './accordion.module.css';

export interface AccordionItem {
  question: string;
  answer: string;
}

export interface AccordionProps extends PrimitiveProps {
  items?: AccordionItem[];
  allowMultiple?: boolean;
  openItem?: number;
}

export function Accordion({ id, items, allowMultiple, openItem, editor, dragRef, ...props }: AccordionProps) {
  const style = styleOf('Accordion', { id, ...props }, { editor });
  const list = Array.isArray(items) ? items.filter((item) => typeof item?.question === 'string' && typeof item?.answer === 'string') : [];

  return (
    <>
      <NodeStyles atoms={style.atoms} custom={style.custom} editor={editor} />
      <section id={id} className={`${styles.accordion} ${style.className}`} ref={refOf(editor, dragRef)}>
        {list.map((item, index) => (
          <details key={`${index}:${openItem}`} className={styles.item} name={allowMultiple === true ? undefined : id} open={openItem === index + 1}>
            <summary className={styles.question}>{item.question}</summary>
            <p className={styles.answer}>{item.answer}</p>
          </details>
        ))}
      </section>
    </>
  );
}
