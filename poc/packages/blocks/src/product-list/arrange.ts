export type SortKey = 'default' | 'priceAsc' | 'priceDesc' | 'name';

export interface CardInfo {
  name: string;
  price: number;
}

export interface Ask {
  query: string;
  sort: SortKey;
}

export const MAX_QUERY = 100;

/** The positions of the cards to show, in the order to show them: the ones whose name holds the query, sorted. */
export function arrange(cards: CardInfo[], { query, sort }: Ask): number[] {
  const needle = query.trim().slice(0, MAX_QUERY).trim().toLowerCase();
  const found = cards.map((_, index) => index).filter((index) => needle === '' || cards[index]!.name.toLowerCase().includes(needle));
  if (sort === 'default') return found;
  // Array.prototype.sort is stable: equal cards keep the order of the catalog.
  const by: Record<Exclude<SortKey, 'default'>, (a: number, b: number) => number> = {
    priceAsc: (a, b) => cards[a]!.price - cards[b]!.price,
    priceDesc: (a, b) => cards[b]!.price - cards[a]!.price,
    name: (a, b) => cards[a]!.name.localeCompare(cards[b]!.name),
  };
  return [...found].sort(by[sort]);
}

export const pageCount = (found: number, pageSize: number): number => Math.max(1, Math.ceil(found / pageSize));

export interface Window {
  mode: 'pages' | 'more' | 'all';
  pageSize: number;
  /** The page number from 1 with pages, how many times Show more was pressed plus one with more. */
  step: number;
}

export function windowOf(found: number[], { mode, pageSize, step }: Window): number[] {
  if (mode === 'all') return found;
  if (mode === 'more') return found.slice(0, pageSize * Math.max(1, step));
  const page = Math.min(Math.max(1, step), pageCount(found.length, pageSize));
  return found.slice((page - 1) * pageSize, page * pageSize);
}
