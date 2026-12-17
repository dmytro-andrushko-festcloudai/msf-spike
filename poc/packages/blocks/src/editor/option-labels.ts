// Plain words for every choice of every select field of the schema. The stored value never changes: only the label shown.
export const OPTION_LABELS: Record<string, Record<string, string>> = {
  thumbnails: { bottom: 'Below the photo', left: 'Beside the photo' },
  aspectRatio: { '1/1': 'Square', '4/3': 'Landscape 4:3', '3/4': 'Portrait 3:4', '16/9': 'Wide 16:9' },
  as: { div: 'Plain box', section: 'Section', header: 'Page header', footer: 'Page footer', nav: 'Navigation' },
  direction: { row: 'Side by side', column: 'One under another' },
  headerScroll: { static: 'Scrolls away', sticky: 'Stays at the top', autoHide: 'Hides on scroll down' },
  action: { none: 'Nothing', addToCart: 'Add to cart', toggleWishlist: 'Add to or remove from wishlist', invoke: 'Control another block', submit: 'Send the form' },
  widthMode: { fill: 'Fill', hug: 'Hug', fixed: 'Fixed' },
  heightMode: { fill: 'Fill', hug: 'Hug', fixed: 'Fixed' },
  horizontalAlign: { start: 'Start', center: 'Center', end: 'End', 'space-between': 'Spread out', stretch: 'Stretch' },
  verticalAlign: { start: 'Start', center: 'Center', end: 'End', 'space-between': 'Spread out', stretch: 'Stretch' },
  variant: { h1: 'Heading 1', h2: 'Heading 2', h3: 'Heading 3', body: 'Body text', small: 'Small text', primary: 'Primary', secondary: 'Secondary', outline: 'Outline' },
  source: {
    'product.name': 'Product name',
    'product.price': 'Price',
    'product.compareAtPrice': 'Old price',
    'product.description': 'Product description',
    'product.sku': 'Product code',
    'product.stockStatus': 'Availability',
    'product.image': 'Product photo',
    'product.discount': 'Discount',
    'product.trail': 'Path to the product',
    'site.email': 'Site e-mail',
    'site.phone': 'Site phone',
    'item.title': 'Item title',
    'item.text': 'Item text',
    'item.image': 'Item picture',
    all: 'All products',
    recent: 'Recently viewed',
  },
  align: { start: 'Start', center: 'Center', end: 'End' },
  size: { sm: 'Small', md: 'Medium', lg: 'Large' },
  type: { text: 'Text', email: 'E-mail', tel: 'Phone number', number: 'Number' },
  fit: { cover: 'Fill the frame', contain: 'Show the whole picture' },
  orientation: { horizontal: 'Horizontal', vertical: 'Vertical' },
  icon: { cart: 'Cart', user: 'Person', heart: 'Heart', menu: 'Menu', mail: 'Envelope', phone: 'Phone', instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook', linkedin: 'LinkedIn' },
  separator: { chevron: 'Arrow', slash: 'Slash' },
  appearance: { buttons: 'Buttons', radio: 'Radio buttons' },
  layout: {
    grid: 'Grid',
    carousel: 'Carousel',
    classic: 'Logo on the left, menu next to it',
    centered: 'Logo in the middle, menu underneath',
    split: 'Logo in the middle, menu on both sides',
    minimal: 'Logo and a menu button only',
    columns: 'Several columns',
    simple: 'One simple column',
    wide: 'Logo, links and contacts in one row',
  },
  view: { cart: 'Cart', checkout: 'Checkout', order: 'Order confirmation' },
  overlay: { off: 'Off', home: 'Home page only', all: 'All pages' },
  textColor: { light: 'Light', dark: 'Dark' },
  afterScroll: { solid: 'Becomes solid', transparent: 'Stays transparent', fade: 'Fades out' },
};

/** `autoHide` becomes "Auto hide", `some_new.value` becomes "Some new value": a choice nobody labelled still reads as words. */
export function humanize(value: string): string {
  const words = value
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[-_./]+/g, ' ')
    .trim()
    .toLowerCase();
  return words ? words[0]!.toUpperCase() + words.slice(1) : value;
}

export function optionLabel(field: string, value: string | number): string {
  const text = String(value);
  const labels = OPTION_LABELS[field];
  return labels && Object.hasOwn(labels, text) ? labels[text]! : humanize(text);
}
