import type { ReactNode } from 'react';
import { themedPage, type PageData } from '@msf/block-schema';
import { Render } from '@puckeditor/core/rsc';
import { buildPuckConfig, CartLink } from '@msf/blocks';

export interface FramePage {
  data: PageData;
  theme: Record<string, string>;
}

/** The shop's own pages wear the header and footer of the published home page, in its theme. */
export function SiteFrame({ home, children }: { home: FramePage | null; children: ReactNode }) {
  const content = home?.data.content ?? [];
  const config = buildPuckConfig({ shop: true });
  return (
    <>
      <main {...themedPage(home?.theme ?? {})}>
        <Render config={config} data={{ content: content.filter((b) => b.type === 'Header'), root: { props: {} } }} />
        {children}
        <Render config={config} data={{ content: content.filter((b) => b.type === 'Footer'), root: { props: {} } }} />
      </main>
      <CartLink />
    </>
  );
}
