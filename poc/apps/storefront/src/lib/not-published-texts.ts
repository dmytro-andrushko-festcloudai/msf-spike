import { SUPPORTED_LOCALES, type SiteLocale } from '@msf/block-schema';

export interface NotPublishedTexts {
  title: string;
  text: string;
}

export const NOT_PUBLISHED_TEXTS: Record<SiteLocale, NotPublishedTexts> = {
  en: {
    title: 'This site is not published yet',
    text: 'Its owner is still getting it ready. Please come back a little later.',
  },
  uk: {
    title: 'Цей сайт ще не опубліковано', // uk-input
    text: 'Його власник ще готує сайт. Будь ласка, зайдіть трохи пізніше.', // uk-input
  },
  pl: {
    title: 'Ta strona nie została jeszcze opublikowana',
    text: 'Jej właściciel jeszcze ją przygotowuje. Prosimy wrócić nieco później.',
  },
};

export const notPublishedTextsOf = (locale: string): NotPublishedTexts =>
  (SUPPORTED_LOCALES as readonly string[]).includes(locale) ? NOT_PUBLISHED_TEXTS[locale as SiteLocale] : NOT_PUBLISHED_TEXTS.en;
