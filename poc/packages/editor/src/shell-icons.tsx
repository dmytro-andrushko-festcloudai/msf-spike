import type { ReactNode } from 'react';

const icon = (children: ReactNode) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {children}
  </svg>
);

export const ICONS = {
  add: icon(<path d="M12 5v14M5 12h14" />),
  outline: icon(<path d="M4 6h16M8 12h12M12 18h8" />),
  undo: icon(<path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" />),
  redo: icon(<path d="m15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3" />),
  close: icon(<path d="M6 6l12 12M18 6 6 18" />),
  inspector: icon(
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M15 4v16" />
    </>,
  ),
  desktop: icon(
    <>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </>,
  ),
  tablet: icon(
    <>
      <rect x="5" y="3" width="14" height="18" rx="2" />
      <path d="M11 17h2" />
    </>,
  ),
  mobile: icon(
    <>
      <rect x="7" y="3" width="10" height="18" rx="2" />
      <path d="M11 17h2" />
    </>,
  ),
};
