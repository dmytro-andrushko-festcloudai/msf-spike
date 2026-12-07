import type { ComponentType } from 'react';
import type { BlockType } from '@poc/block-schema';
import { Header } from './header/header';
import { Footer } from './footer/footer';
import { Banner } from './banner/banner';
import { RichText } from './rich-text/rich-text';
import { ProductGrid } from './product-grid/product-grid';
import { Faq } from './faq/faq';
import { ContactForm } from './contact-form/contact-form';

export const blockComponents: { [K in BlockType]: ComponentType<any> } = {
  Header,
  Footer,
  Banner,
  RichText,
  ProductGrid,
  Faq,
  ContactForm,
};
