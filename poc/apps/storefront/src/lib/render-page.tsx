import { themedPage, visibleContent, type SiteTheme } from '@msf/block-schema';
import { Render } from '@puckeditor/core/rsc';
import type { PageData } from '@msf/block-schema';
import { pathPrefix, prefixLinks } from './locale-path';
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
  context: Pick<BlockContext, 'product'> &
    Partial<Pick<BlockContext, 'shopContent' | 'locale' | 'media'>> & {
      /** The languages of the site: with them, the links of the page get the prefix of the language it is shown in. */
      locales?: readonly string[];
    } = {},
) {
  const { locales, ...blockContext } = context;
  const prefix = locales && context.locale ? pathPrefix(context.locale, { locales }) : '';
  const visible = visibleContent(data);
  const shown = locales && context.locale ? prefixLinks(visible, context.locale, { locales }) : visible;
  return (
    <>
      <main {...themedPage(theme)}>
        <Render config={buildPuckConfig({ products: () => site.products, shop: site.shop, pathPrefix: prefix, ...blockContext })} data={shown} />
      </main>
      <ActionDispatcher />
      {site.shop && <CartLink locale={context.locale} pathPrefix={prefix} />}
    </>
  );
}
