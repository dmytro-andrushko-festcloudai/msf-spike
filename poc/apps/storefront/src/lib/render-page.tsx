import { themedPage, visibleContent, type SiteTheme } from '@msf/block-schema';
import { Render } from '@puckeditor/core/rsc';
import type { PageData } from '@msf/block-schema';
import { pathPrefix, prefixLinks } from './locale-path';
import { ActionDispatcher, buildPuckConfig, CartLink, PortalHost, type BlockContext, type ProductCardData } from '@msf/blocks';

/** What a page shows of its site's catalog: the visible products, and whether the site sells (has a catalog). */
export interface SiteShop {
  products: ProductCardData[];
  shop: boolean;
}

/** Whether a site header in the tree is set to lie over the first section on the home page only, so the page needs to know if it is the home page. */
export function usesHomeOverlay(node: unknown): boolean {
  if (Array.isArray(node)) return node.some(usesHomeOverlay);
  if (node === null || typeof node !== 'object') return false;
  const { type, props } = node as { type?: unknown; props?: { overlay?: unknown } };
  if (type === 'SiteHeader' && props?.overlay === 'home') return true;
  return Object.values(node).some(usesHomeOverlay);
}

export const NO_SHOP: SiteShop = { products: [], shop: false };

export function renderPage(
  data: PageData,
  theme: SiteTheme,
  site: SiteShop = NO_SHOP,
  context: Pick<BlockContext, 'product'> &
    Partial<Pick<BlockContext, 'shopContent' | 'locale' | 'media' | 'languages' | 'site' | 'siteName' | 'home'>> & {
      /** The languages of the site: with them, the links of the page get the prefix of the language it is shown in. */
      locales?: readonly string[];
    } = {},
) {
  const { locales, ...blockContext } = context;
  const languages = locales && context.locale ? { locale: context.locale, site: { locales } } : null;
  const prefix = languages ? pathPrefix(languages.locale, languages.site) : '';
  const visible = visibleContent(data);
  const shown = languages ? prefixLinks(visible, languages.locale, languages.site) : visible;
  return (
    <>
      <main {...themedPage(theme)}>
        <Render config={buildPuckConfig({ products: () => site.products, shop: site.shop, pathPrefix: prefix, ...blockContext })} data={shown} />
      </main>
      <ActionDispatcher />
      <PortalHost />
      {site.shop && <CartLink locale={context.locale} pathPrefix={prefix} />}
    </>
  );
}
