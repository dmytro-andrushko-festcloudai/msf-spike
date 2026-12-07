import type { Metadata } from 'next';
import { connection } from 'next/server';
import { allowedOrigins } from '../../../../lib/frame';
import { EditorClient } from './editor-client';

export const metadata: Metadata = { robots: { index: false, follow: false } };

type Params = Promise<{ storeId: string; slug: string }>;

export default async function EditorPage({ params }: { params: Params }) {
  // META4_ORIGIN is read per request so a deployment can change it without a rebuild.
  await connection();
  const { storeId, slug } = await params;
  return <EditorClient storeId={storeId} slug={slug} origins={allowedOrigins()} />;
}
