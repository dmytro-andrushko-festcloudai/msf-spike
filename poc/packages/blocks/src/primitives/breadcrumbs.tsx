import { Fragment } from 'react';
import { isSafeHref } from '../link';
import { t } from '../i18n/t';
import type { ProductContext } from '../product/context';
import { NodeStyles } from '../style/node-styles';
import { styleOf } from '../style/style-of';
import { refOf, type PrimitiveProps } from './shared';
import styles from './breadcrumbs.module.css';

interface Step {
  label: string;
  href?: string;
}

export interface BreadcrumbsProps extends PrimitiveProps {
  items?: Step[];
  separator?: string;
  collapseAfter?: number;
  source?: 'product.trail';
  product?: ProductContext;
  locale?: string;
  pathPrefix?: string;
}

const ELLIPSIS = '…';

function trailOf(product: ProductContext, locale: string, pathPrefix: string): Step[] {
  return [
    { label: t('home', locale), href: pathPrefix || '/' },
    { label: product.name },
  ];
}

// With more steps than `after`, the first one and the last two stay and the rest folds into one "…".
function folded(steps: Step[], after: number | undefined): (Step | null)[] {
  if (after === undefined || steps.length <= after || steps.length < 4) return steps;
  return [steps[0]!, null, ...steps.slice(-2)];
}

export function Breadcrumbs({ id, items = [], separator, collapseAfter, source, product, locale = 'en', pathPrefix = '', editor, dragRef, ...props }: BreadcrumbsProps) {
  const steps = source && product ? trailOf(product, locale, pathPrefix) : items;
  const shown = folded(steps, collapseAfter);
  const mark = separator === 'slash' ? '/' : '›';
  const { className, atoms, custom } = styleOf('Breadcrumbs', { id, ...props }, { editor });

  return (
    <>
      <NodeStyles atoms={atoms} custom={custom} editor={editor} />
      <nav id={id} aria-label={t('breadcrumbs', locale)} className={`${styles.crumbs} ${className}`} ref={refOf(editor, dragRef)}>
        <ol className={styles.list}>
          {shown.map((step, i) => {
            const last = i === shown.length - 1;
            return (
              <Fragment key={i}>
                {last ? (
                  <li aria-current="page" className={`${styles.step} ${styles.current}`}>
                    {step?.label}
                  </li>
                ) : (
                  <li className={styles.step}>
                    {step === null ? ELLIPSIS : step.href && isSafeHref(step.href) ? <a href={step.href}>{step.label}</a> : step.label}
                    <span aria-hidden="true" className={styles.separator}>
                      {mark}
                    </span>
                  </li>
                )}
              </Fragment>
            );
          })}
        </ol>
      </nav>
    </>
  );
}
