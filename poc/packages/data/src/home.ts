import { NOT_FOUND_SLUG } from './page-templates';
import { pageKey, type State } from './seed';
import { isSystemSlug } from './shop-pages';
import type { PublishVersion, Store } from './types';

export const canBeHome = (slug: string) => !isSystemSlug(slug) && slug !== NOT_FOUND_SLUG;

const pick = <T extends { slug: string }>(pages: T[]) => pages.find((p) => p.slug === 'home') ?? pages[0];

// Pages have no id of their own: the first revision's stays with a page through saves, renames and restores.
export function homeCandidates(state: State, store: Store): { id: string; slug: string }[] {
  return Object.entries(state.pages).flatMap(([key, revisions]) => {
    const head = revisions.at(-1);
    if (!head || Object.hasOwn(state.deletedPages, key)) return [];
    const { storeId, slug, locale } = head;
    if (storeId !== store.id || locale !== store.locales[0] || !canBeHome(slug)) return [];
    return key === pageKey(storeId, slug, locale) ? [{ id: revisions[0]!.id, slug }] : [];
  });
}

export function draftHome(state: State, store: Store) {
  const pages = homeCandidates(state, store);
  return pages.find((p) => p.id === store.homePageId) ?? pick(pages);
}

/** Keeps `homePageId` pointing at a page the draft has. */
export function settleHome(state: State, store: Store): void {
  const home = draftHome(state, store);
  if (home) store.homePageId = home.id;
  else delete store.homePageId;
}

/** The home page among a version's pages: the first of `wanted` it holds, else `home`, else the first eligible one. */
export function homeIn(store: Store, pages: PublishVersion['pages'], ...wanted: (string | undefined)[]): string | undefined {
  const eligible = pages.filter((p) => p.locale === store.locales[0] && canBeHome(p.slug));
  return wanted.find((slug) => slug && eligible.some((p) => p.slug === slug)) ?? pick(eligible)?.slug;
}
