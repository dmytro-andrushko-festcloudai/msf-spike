import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { listBlockMeta } from '@msf/block-schema';
import { blocksTokenValid } from '../../lib/preview';

export const metadata: Metadata = { robots: { index: false, follow: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function BlocksIndex({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const { pt } = await searchParams;
  const token = typeof pt === 'string' ? pt : null;
  if (!(await blocksTokenValid(token))) notFound();

  return (
    <main style={{ padding: 24, fontFamily: 'system-ui, sans-serif' }}>
      <h1>Blocks</h1>
      <ul>
        {listBlockMeta().map((b) => (
          <li key={b.type}>
            <strong>{b.label}</strong> ({b.type}, {b.category}): {b.description}
            <ul>
              {b.examples.map((_, i) => (
                <li key={i}>
                  <a href={`/_blocks/${b.type}?variant=${i}&pt=${encodeURIComponent(token!)}`}>Variant {i + 1}</a>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </main>
  );
}
