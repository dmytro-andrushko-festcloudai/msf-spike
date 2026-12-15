import type { ReactNode } from 'react';
import '@msf/blocks/src/tokens.css';
import { htmlLang } from '../lib/request-locale';

export default async function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang={await htmlLang()}>
      <body>{children}</body>
    </html>
  );
}
