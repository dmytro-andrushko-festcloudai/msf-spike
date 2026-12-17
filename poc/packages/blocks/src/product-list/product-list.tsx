
import { PRODUCT_LIST_MAX_CARDS } from '@msf/block-schema';
import { t } from '../i18n/t';
import { CarouselControls } from '../layout/carousel-controls';
import { NodeStyles } from '../style/node-styles';
import { styleOf } from '../style/style-of';
import { refOf, type PrimitiveProps } from '../primitives/shared';
import { ProductCard, type ProductCardData } from './product-card';
import { ProductListView } from './product-list-view';
import styles from './product-list.module.css';

const ABOVE_THE_FOLD = 4;

export type { ProductCardData } from './product-card';

export interface ProductListProps extends PrimitiveProps {
  mediaBase?: string;
  products?: ProductCardData[];
  shop?: boolean;
  locale?: string;
  pathPrefix?: string;
  source?: 'all' | 'recent';
  search?: boolean;
  sort?: boolean;
  pagination?: boolean;
  loadMore?: boolean;
  pageSize?: number;
  showSummary?: boolean;
  layout?: 'grid' | 'carousel';
  columns?: number;
  emptyText?: string;
}

export function ProductList({
  id,
  products = [],
  shop = false,
  locale,
  pathPrefix,
  source = 'all',
  search = false,
  sort = false,
  pagination = false,
  loadMore = false,
  pageSize = 12,
  showSummary = false,
  layout = 'grid',
  emptyText,
  editor,
  dragRef,
  mediaBase,
  ...props
}: ProductListProps) {
  const style = styleOf('ProductList', { id, ...props }, { editor, mediaBase });
  const cards = products.slice(0, PRODUCT_LIST_MAX_CARDS);
  const carousel = layout === 'carousel';
  const mode = carousel ? 'all' : pagination ? 'pages' : loadMore ? 'more' : 'all';
  const track = carousel && !editor ? { 'data-carousel-track': '', tabIndex: 0, role: 'group', 'aria-label': t('searchProducts', locale) } : {};

  return (
    <>
      <NodeStyles atoms={style.atoms} custom={style.custom} editor={editor} />
      <div id={id} className={`${styles.list} ${style.className}`} ref={refOf(editor, dragRef)}>
        {cards.length === 0 ? (
          <p className={styles.empty}>{emptyText || t('noProducts', locale)}</p>
        ) : (
          <ProductListView cards={cards.map(({ id, name, price }) => ({ id, name, price }))} source={source} search={search} sort={sort} mode={mode} pageSize={pageSize} showSummary={showSummary} editor={editor} locale={locale}>
            <div className={carousel ? styles.track : styles.grid} data-product-grid="" {...track}>
              {cards.map((product, i) => (
                <ProductCard key={product.id} product={product} priority={i < ABOVE_THE_FOLD} shop={shop} locale={locale} pathPrefix={pathPrefix} hidden={source === 'recent' && !editor} />
              ))}
            </div>
          </ProductListView>
        )}
        {carousel && !editor && cards.length > 0 && <CarouselControls arrows dots fallback={typeof props.columns === 'number' ? props.columns : 4} />}
      </div>
    </>
  );
}

