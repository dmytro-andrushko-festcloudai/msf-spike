import { isSafeHref } from '../link';
import { t } from '../i18n/t';
import { AddToCart } from '../shop/add-to-cart';
import { WishlistButton } from '../shop/wishlist-button';
import styles from './product-list.module.css';

/** The fields a product card shows; the host's product type only has to be assignable to it. */
export interface ProductCardData {
  id: string;
  name: string;
  price: number;
  compareAtPrice?: number;
  imageUrl?: string;
  stock?: number;
}

export interface ProductCardProps {
  product: ProductCardData;
  /** A site with a catalog links each card to its product page and enables add to cart. */
  shop: boolean;
  locale?: string;
  /** Goes before the address of the product page, in a language that has a prefix. */
  pathPrefix?: string;
  /** Drawn out of sight, for the script to show it. */
  hidden?: boolean;
  /** The photo is above the fold: load it at once instead of when it scrolls near. */
  priority?: boolean;
}

const PHOTO_SIZE = 800;

export function ProductCard({ product: p, shop, locale, pathPrefix = '', hidden, priority }: ProductCardProps) {
  const sale = p.compareAtPrice !== undefined && p.compareAtPrice > p.price;
  return (
    <article className={styles.card} data-product-card="" data-product-id={p.id} hidden={hidden}>
      <div className={styles.media}>
        {isSafeHref(p.imageUrl) ? (
          <img className={styles.image} src={p.imageUrl} alt={p.name} width={PHOTO_SIZE} height={PHOTO_SIZE} loading={priority ? 'eager' : 'lazy'} decoding="async" />
        ) : (
          <div className={`${styles.image} ${styles.noPhoto}`} data-no-photo="" aria-hidden="true" />
        )}
        {sale && (
          <span className={styles.sale} data-sale="">
            {t('sale', locale)}
          </span>
        )}
        {shop && <WishlistButton productId={p.id} locale={locale} />}
      </div>
      <h3 className={styles.name}>
        {shop ? (
          <a className={styles.link} href={`${pathPrefix}/products/${encodeURIComponent(p.id)}`}>
            {p.name}
          </a>
        ) : (
          p.name
        )}
      </h3>
      <p className={styles.price}>
        {p.price.toFixed(2)}
        {sale && <s className={styles.compareAt}>{p.compareAtPrice!.toFixed(2)}</s>}
      </p>
      <AddToCart product={p} enabled={shop && p.stock !== 0} outOfStock={p.stock === 0} locale={locale} />
    </article>
  );
}
