import { revalidateTag } from 'next/cache';

export const revalidateStore = (storeId: string) => revalidateTag(`store:${storeId}`, { expire: 0 });
