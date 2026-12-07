export const CITIES = ['Kyiv', 'Lviv', 'Odesa', 'Kharkiv', 'Dnipro', 'Zaporizhzhia', 'Vinnytsia', 'Lutsk'];

export const TABS = [
  { id: 'overview', label: 'Overview', body: 'Overview panel: what the order contains and how it is packed.' },
  { id: 'shipping', label: 'Shipping', body: 'Shipping panel: carriers, delivery windows and tracking.' },
  { id: 'returns', label: 'Returns', body: 'Returns panel: how to send an item back within 14 days.' },
];

export const FAQ = Array.from({ length: 5 }, (_, i) => ({
  id: `q${i + 1}`,
  question: `Question ${i + 1}`,
  answer: `Answer ${i + 1}: a short explanation shown when the item is expanded.`,
}));

export const MODAL = {
  trigger: 'Open modal',
  title: 'Delivery details',
  body: 'Choose a delivery option and confirm the address before paying.',
  close: 'Close',
};

export function benchEnabled(): boolean {
  return process.env.POC_BENCH === '1';
}
