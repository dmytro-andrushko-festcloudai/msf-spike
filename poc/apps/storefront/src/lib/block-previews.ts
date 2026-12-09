// Blocks that have a screenshot in public/block-previews/<Type>.png. A drawer card shows its image only for these,
// because the client cannot ask the server which files exist. Task 10 adds a name here for every PNG it captures
// (block-previews.test.ts compares this list with the directory, so a forgotten update fails the tests).
export const BLOCK_PREVIEWS: readonly string[] = ['Banner', 'ContactForm', 'Faq', 'Footer', 'Header', 'ProductGrid', 'RichText'];

export const hasPreview = (type: string) => BLOCK_PREVIEWS.includes(type);

export const previewUrl = (type: string) => `/block-previews/${type}.png`;
