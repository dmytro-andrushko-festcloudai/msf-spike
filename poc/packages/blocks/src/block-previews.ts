// Blocks that have a screenshot in public/block-previews/<Type>.png. A drawer card shows its image only for these,
// because the client cannot ask the server which files exist. `npm run capture-previews` draws one for every block that renders something
// (block-previews.test.ts compares this list with the directory, so a forgotten update fails the tests).
export const BLOCK_PREVIEWS: readonly string[] = [
  'Badge',
  'Banner',
  'Breadcrumbs',
  'Button',
  'BuyButton',
  'ContactForm',
  'CtaSection',
  'Divider',
  'Faq',
  'FeaturesSection',
  'Footer',
  'FormSection',
  'Grid',
  'Header',
  'HeroSection',
  'Icon',
  'Iframe',
  'Image',
  'Input',
  'Select',
  'Link',
  'ProductDescription',
  'ProductGallery',
  'ProductGrid',
  'ProductMeta',
  'ProductPrice',
  'ProductSection',
  'ProductTitle',
  'RichText',
  'ShopContent',
  'SplitSection',
  'Stack',
  'StockStatus',
  'Text',
  'TextSection',
];

export const hasPreview = (type: string) => BLOCK_PREVIEWS.includes(type);

export const previewUrl = (type: string) => `/block-previews/${type}.png`;
