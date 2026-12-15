import { SUPPORTED_LOCALES, type SiteLocale } from '@msf/block-schema';

export interface MaintenanceTexts {
  title: string;
  /** Shown when the owner left the message empty. */
  defaultText: string;
  /** The answer to a form or an order sent while the site is closed. */
  refusal: string;
}

export const MAINTENANCE_TEXTS: Record<SiteLocale, MaintenanceTexts> = {
  en: {
    title: "We'll be back soon",
    defaultText: 'We are updating the site. Please come back a little later.',
    refusal: 'The site is being updated. Please try again a little later.',
  },
  uk: {
    title: 'Скоро повернемося', // uk-input
    defaultText: 'Ми оновлюємо сайт. Будь ласка, зайдіть трохи пізніше.', // uk-input
    refusal: 'Сайт оновлюється. Будь ласка, спробуйте трохи пізніше.', // uk-input
  },
  pl: {
    title: 'Wrócimy wkrótce',
    defaultText: 'Aktualizujemy stronę. Prosimy wrócić nieco później.',
    refusal: 'Strona jest aktualizowana. Prosimy spróbować nieco później.',
  },
};

export const maintenanceTextsOf = (locale: string): MaintenanceTexts =>
  (SUPPORTED_LOCALES as readonly string[]).includes(locale) ? MAINTENANCE_TEXTS[locale as SiteLocale] : MAINTENANCE_TEXTS.en;
