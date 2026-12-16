import { NodeStyles } from '../style/node-styles';
import { styleOf } from '../style/style-of';
import { refOf, type PrimitiveProps } from '../primitives/shared';
import { AccordionItems } from './accordion-items';
import styles from './accordion.module.css';

// Closed panels carry `hidden`, which tokens.css forces to display:none. Doubling the attribute outranks that !important rule.
const NO_SCRIPT_CSS = '[data-msf-accordion-panel][data-msf-accordion-panel]{display:block!important}';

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
        <AccordionItems items={list} allowMultiple={allowMultiple === true} openAt={Number.isInteger(openItem) && openItem! >= 1 && openItem! <= list.length ? openItem! - 1 : -1} />
        {!editor && list.length > 0 && (
          <noscript>
            <style>{NO_SCRIPT_CSS}</style>
          </noscript>
        )}
      </section>
    </>
  );
}
