import { themedPage } from '@msf/block-schema';
import { Render } from '@puckeditor/core/rsc';
import type { PageData } from '@msf/block-schema';
import { buildPuckConfig } from '@msf/blocks';
import type { Product } from '@msf/data';

export function renderPage(
  data: PageData,
  theme: Record<string, string>,
  products: (collectionId: string) => Product[],
) {
  return (
    <main {...themedPage(theme)}>
      <Render config={buildPuckConfig({ products })} data={data} />
    </main>
  );
}
