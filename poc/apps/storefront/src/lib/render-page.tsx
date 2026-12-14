import { themedPage, visibleContent, type SiteTheme } from '@msf/block-schema';
import { Render } from '@puckeditor/core/rsc';
import type { PageData } from '@msf/block-schema';
import { ActionDispatcher, buildPuckConfig, CartLink, type BlockContext, type ProductCardData } from '@msf/blocks';

/** What a page shows of its site's catalog: the visible products, and whether the site sells (has a catalog). */
export interface SiteShop {
  products: ProductCardData[];
  shop: boolean;
}

export const NO_SHOP: SiteShop = { products: [], shop: false };

export function renderPage(
  data: PageData,
  theme: SiteTheme,
  site: SiteShop = NO_SHOP,
  context: Pick<BlockContext, 'product'> & Partial<Pick<BlockContext, 'shopContent' | 'locale' | 'media'>> = {},
) {
  return (
    <>
      <main {...themedPage(theme)}>
        <Render config={buildPuckConfig({ products: () => site.products, shop: site.shop, ...context })} data={visibleContent(data)} />
      </main>
      <ActionDispatcher />
      {site.shop && <CartLink locale={context.locale} />}
    </>
  );
}
