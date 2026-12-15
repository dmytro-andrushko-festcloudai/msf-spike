import { ALL_BLOCK_TYPES, SECTION_TYPES } from '@msf/block-schema';

// Sections have a screenshot in public/block-previews/<Type>.png, because a section is a finished piece of a page worth seeing before it is added.
// Every other block has an icon in public/block-icons/<Type>.svg. `npm run capture-previews` draws the screenshots; the client cannot ask the
// server which files exist, so block-previews.test.ts compares these lists with the directories.
export const BLOCK_PREVIEWS: readonly string[] = SECTION_TYPES;

export const BLOCK_ICONS: readonly string[] = ALL_BLOCK_TYPES.filter((type) => !(SECTION_TYPES as readonly string[]).includes(type));

export const hasPreview = (type: string) => BLOCK_PREVIEWS.includes(type);

export const hasIcon = (type: string) => BLOCK_ICONS.includes(type);

export const previewUrl = (type: string) => `/block-previews/${type}.png`;

export const iconUrl = (type: string) => `/block-icons/${type}.svg`;
