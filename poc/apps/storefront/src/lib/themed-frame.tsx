import type { ReactNode } from 'react';
import { themedPage } from './theme';

/** Puck `overrides.iframe`: runs inside the canvas iframe only, so the editor chrome keeps its own look. */
export function ThemedFrame({ theme, children }: { theme: Record<string, string> | null; children?: ReactNode }) {
  if (!theme) return <>{children}</>;
  return <div {...themedPage(theme)}>{children}</div>;
}
