import { z } from 'zod';

export const ICON_NAMES = ['cart', 'user', 'heart', 'menu', 'mail', 'phone', 'instagram', 'tiktok', 'facebook', 'linkedin'] as const;
export type IconName = (typeof ICON_NAMES)[number];

export const IconValue = z.enum(ICON_NAMES, { message: 'Choose an icon from the list' });
