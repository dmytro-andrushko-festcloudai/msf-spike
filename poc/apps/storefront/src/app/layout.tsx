import type { ReactNode } from 'react';
import '@poc/blocks/src/tokens.css';

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="uk">
      <body>{children}</body>
    </html>
  );
}
