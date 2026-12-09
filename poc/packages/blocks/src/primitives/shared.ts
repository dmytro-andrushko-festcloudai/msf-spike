import type { Ref } from 'react';

// Puck hands one callback for every element type.
export type DragRef = Ref<any> | null;

export interface PrimitiveProps {
  id: string;
  editor?: boolean;
  dragRef?: DragRef;
  [key: string]: unknown;
}

// The three breakpoints always carry a class, so a later media block overrides an earlier one whatever the other values are.
export function adaptiveClasses(
  classes: { readonly [key: string]: string },
  effective: Record<'desktop' | 'tablet' | 'mobile', Record<string, unknown>>,
  key: string,
  fallback: string,
  allowed: readonly string[],
): string[] {
  return (['desktop', 'tablet', 'mobile'] as const).map((bp) => {
    const raw = effective[bp][key];
    const value = typeof raw === 'string' && allowed.includes(raw) ? raw : fallback;
    return classes[`${bp === 'desktop' ? '' : bp === 'tablet' ? 't-' : 'm-'}${value}`] ?? '';
  });
}

export const refOf = (editor: boolean | undefined, dragRef: DragRef | undefined) => (editor ? (dragRef ?? null) : null);
