import type { ComponentType } from 'react';
import type { FlatBlockType, PrimitiveType } from '@msf/block-schema';
import { Header } from './header/header';
import { Footer } from './footer/footer';
import { Banner } from './banner/banner';
import { RichText } from './rich-text/rich-text';
import { ProductGrid } from './product-grid/product-grid';
import { Faq } from './faq/faq';
import { ContactForm } from './contact-form/contact-form';
import { ShopContent } from './shop-content/shop-content';
import { Stack } from './primitives/stack';
import { Text } from './primitives/text';
import { Button } from './primitives/button';
import { Input } from './primitives/input';
import { Image } from './primitives/image';

export const blockComponents: { [K in FlatBlockType]: ComponentType<any> } = {
  Header,
  Footer,
  Banner,
  RichText,
  ProductGrid,
  Faq,
  ContactForm,
  ShopContent,
};

export const primitiveComponents: { [K in PrimitiveType]: ComponentType<any> } = {
  Stack,
  Text,
  Button,
  Input,
  Image,
};
