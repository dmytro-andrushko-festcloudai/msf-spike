import { revalidateTag } from 'next/cache';
import type { Job } from '@poc/data';

export function revalidateJobStore(job: Job): void {
  if (job.storeId) revalidateTag(`store:${job.storeId}`, { expire: 0 });
}

// `next start` runs with NODE_ENV=production, so the e2e server opts in explicitly.
export const failAtAllowed = () => process.env.NODE_ENV !== 'production' || process.env.POC_ALLOW_FAIL_AT === '1';
