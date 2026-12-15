import type { ComponentType } from 'react';
import type { FlatBlockType, PrimitiveType } from '@msf/block-schema';
import { Header } from './header/header';
import { Footer } from './footer/footer';
import { Banner } from './banner/banner';
import { RichText } from './rich-text/rich-text';
import { Accordion } from './layout/accordion';
import { Carousel } from './layout/carousel';
import { List } from './layout/list';
import { ProductList } from './product-list/product-list';
import { Modal } from './layout/modal';
import { ContactForm } from './contact-form/contact-form';
import { ShopContent } from './shop-content/shop-content';
import { BuyButton } from './product/buy-button';
import { ProductDescription, ProductMeta, ProductPrice, ProductSection, ProductTitle, StockStatus } from './product/elements';
import { ProductGallery } from './product/gallery';
import { Badge } from './primitives/badge';
import { Breadcrumbs } from './primitives/breadcrumbs';
import { Divider } from './primitives/divider';
import { Grid } from './primitives/grid';
import { Icon } from './primitives/icon';
import { Iframe } from './primitives/iframe';
import { TextLink } from './primitives/link';
import { Stack } from './primitives/stack';
import { Text } from './primitives/text';
import { Button } from './primitives/button';
import { Input } from './primitives/input';
import { Checkbox } from './primitives/checkbox';
import { Select } from './primitives/select';
import { Switcher } from './primitives/switcher';
import { Image } from './primitives/image';

export const blockComponents: { [K in FlatBlockType]: ComponentType<any> } = {
  Header,
  Footer,
  Banner,
  RichText,
  ContactForm,
  ShopContent,
  ProductSection,
  ProductTitle,
  ProductPrice,
  BuyButton,
  ProductGallery,
  ProductDescription,
  StockStatus,
  ProductMeta,
};

export const primitiveComponents: { [K in PrimitiveType]: ComponentType<any> } = {
  Stack,
  Grid,
  Divider,
  Badge,
  Link: TextLink,
  Icon,
  Breadcrumbs,
  Iframe,
  Text,
  Button,
  Input,
  Image,
  Select,
  Checkbox,
  Switcher,
  Accordion,
  Modal,
  Carousel,
  List,
  ProductList,
};
