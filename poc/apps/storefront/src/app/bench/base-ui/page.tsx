import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import styles from '../bench.module.css';
import { benchEnabled } from '../content';
import { Widgets } from './widgets';

export default async function BaseUiBench() {
  await connection();
  if (!benchEnabled()) notFound();
  return (
    <main className={styles.page}>
      <h1 className={styles.h1}>Storefront widgets</h1>
      <Widgets />
    </main>
  );
}
