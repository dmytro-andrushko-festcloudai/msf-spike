import { z } from 'zod';
import { MAX_HREF_LENGTH, isSafeHrefValue } from './href';

export const EMBED_MESSAGE = 'This site cannot be embedded. Use a link from Google Maps, YouTube or Vimeo';

// A path ending in "/" is a prefix, any other is exact; the page policy reads the same list, so the two cannot drift apart.
const RULES: Record<string, readonly string[]> = {
  'www.google.com': ['/maps/embed', '/maps/embed/'],
  'www.youtube.com': ['/embed/'],
  'www.youtube-nocookie.com': ['/embed/'],
  'player.vimeo.com': ['/video/'],
};

export const EMBED_HOSTS: readonly string[] = Object.keys(RULES);

/** The `frame-src` sources of the page policy: exactly the addresses a block may embed. */
export const EMBED_FRAME_SOURCES: readonly string[] = Object.entries(RULES).flatMap(([host, paths]) => paths.map((path) => `https://${host}${path}`));

export const IFRAME_SANDBOX = 'allow-scripts allow-same-origin allow-popups';

const pathAllowed = (paths: readonly string[], pathname: string) =>
  paths.some((rule) => (rule.endsWith('/') ? pathname.startsWith(rule) : pathname === rule));

/** The host of an address that may be embedded, or `undefined`. The address is parsed, never matched as text. */
export function embedHostOf(url: string): string | undefined {
  if (typeof url !== 'string' || url.length > MAX_HREF_LENGTH || !url.startsWith('https://') || !isSafeHrefValue(url)) return undefined;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return undefined;
  }
  if (parsed.protocol !== 'https:' || parsed.username !== '' || parsed.password !== '' || parsed.port !== '') return undefined;
  const paths = Object.hasOwn(RULES, parsed.hostname) ? RULES[parsed.hostname] : undefined;
  return paths && pathAllowed(paths, parsed.pathname) ? parsed.hostname : undefined;
}

export const EmbedUrl = z
  .string()
  .refine((url) => embedHostOf(url) !== undefined, { message: EMBED_MESSAGE })
  .describe('Embed link: https address of a Google Maps embed (www.google.com/maps/embed), a YouTube embed (www.youtube.com/embed/ or www.youtube-nocookie.com/embed/) or a Vimeo player (player.vimeo.com/video/)')
  .meta({ id: 'EmbedUrl' });
