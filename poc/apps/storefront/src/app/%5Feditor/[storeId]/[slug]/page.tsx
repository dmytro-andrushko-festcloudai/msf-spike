import type { Metadata } from 'next';
import { connection } from 'next/server';
import { devUserIdFor } from '../../../../lib/dev-auth';
import { allowedOrigins } from '../../../../lib/frame';
import { EditorClient } from './editor-client';

export const metadata: Metadata = { robots: { index: false, follow: false } };

type Params = Promise<{ storeId: string; slug: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function EditorPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  // META4_ORIGIN is read per request so a deployment can change it without a rebuild.
  await connection();
  const { storeId, slug } = await params;
  const { user } = await searchParams;
  return (
    <EditorClient
      storeId={storeId}
      slug={slug}
      origins={allowedOrigins()}
      devUserId={devUserIdFor(process.env.NODE_ENV, user)}
    />
  );
}
