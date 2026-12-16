import type { ComponentType } from 'react';
import type { FlatBlockType, PrimitiveType } from '@msf/block-schema';
import { Accordion } from './layout/accordion';
import { Carousel } from './layout/carousel';
import { List } from './layout/list';
import { ProductList } from './product-list/product-list';
import { Form } from './form/form';
import { LanguageSwitcher } from './layout/language-switcher';
import { Modal } from './layout/modal';
import { SiteHeader } from './layout/site-header';
import { SiteFooter } from './layout/site-part-placeholder';
import { Cart } from './cart/cart-block';
import { ProductMeta } from './product/elements';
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
  ProductGallery,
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
  LanguageSwitcher,
  Text,
  Button,
  Input,
  Image,
  Select,
  Checkbox,
  Switcher,
  Accordion,
  Form,
  Modal,
  Carousel,
  List,
  ProductList,
  Cart,
  SiteHeader,
  SiteFooter,
};
