import { revalidateTag } from 'next/cache';
import type { Job } from '@poc/data';

export function revalidateJobStore(job: Job): void {
  if (job.storeId) revalidateTag(`store:${job.storeId}`, { expire: 0 });
}
