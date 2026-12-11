export const MAX_SLUG = 60;

// Ukrainian transliteration: these letters read differently at the start of a word.
const WORD_START: Record<string, string> = { 'є': 'ye', 'ї': 'yi', 'й': 'y', 'ю': 'yu', 'я': 'ya' };
const LETTERS: Record<string, string> = {
  'а': 'a', 'б': 'b', 'в': 'v', 'г': 'h', 'ґ': 'g', 'д': 'd', 'е': 'e', 'є': 'ie',
  'ж': 'zh', 'з': 'z', 'и': 'y', 'і': 'i', 'ї': 'i', 'й': 'i', 'к': 'k', 'л': 'l',
  'м': 'm', 'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'у': 'u',
  'ф': 'f', 'х': 'kh', 'ц': 'ts', 'ч': 'ch', 'ш': 'sh', 'щ': 'shch', 'ь': '', 'ю': 'iu',
  'я': 'ia', 'ъ': '', 'ы': 'y', 'э': 'e', 'ё': 'e', "'": '', '’': '', 'ʼ': '',
};

/** A page address made of a title; empty when the title has nothing to make one of. */
export function slugify(title: string): string {
  const chars = Array.from(title.toLowerCase());
  return chars
    .map((char, i) => ((i === 0 || !/\p{L}/u.test(chars[i - 1]!)) && WORD_START[char]) || (LETTERS[char] ?? char))
    .join('')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_SLUG)
    .replace(/-+$/, '');
}

/** `base`, or `base-2`, `base-3`, ... : the first one `taken` does not claim. */
export function freeSlug(base: string, taken: (slug: string) => boolean): string {
  const root = base || 'page';
  let slug = root;
  for (let n = 2; taken(slug); n++) {
    const suffix = `-${n}`;
    slug = `${root.slice(0, MAX_SLUG - suffix.length)}${suffix}`;
  }
  return slug;
}
