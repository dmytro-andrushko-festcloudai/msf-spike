import { AppRouterCacheProvider } from '@mui/material-nextjs/v16-appRouter';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import styles from '../bench.module.css';
import { benchEnabled } from '../content';
import { Widgets } from './widgets';

export default async function MuiBench() {
  await connection();
  if (!benchEnabled()) notFound();
  return (
    <AppRouterCacheProvider>
      <main className={styles.page}>
        <h1 className={styles.h1}>Storefront widgets</h1>
        <Widgets />
      </main>
    </AppRouterCacheProvider>
  );
}
