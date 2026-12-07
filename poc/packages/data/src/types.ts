import type { PageData, ValidationIssue } from '@poc/block-schema';

export type { PageData, ValidationIssue };

export const PLATFORM_TENANT = 'platform';

export interface Store {
  id: string;
  tenantId: string;
  name: string;
  isTemplate: boolean;
  subdomain: string;
  theme: Record<string, string>;
  locales: string[];
  collectionId: string;
}

export interface PageRecord {
  slug: string;
  locale: string;
  title: string;
}

export interface Revision {
  id: string;
  storeId: string;
  slug: string;
  locale: string;
  data: PageData;
  source: 'editor' | 'agent_generated' | 'template';
  createdAt: string;
}

export interface PublishVersion {
  id: string;
  storeId: string;
  createdAt: string;
  pages: { slug: string; locale: string; data: PageData }[];
  theme: Record<string, string>;
}

export interface Product {
  id: string;
  collectionId: string;
  name: string;
  price: number;
  imageUrl: string;
}

export interface DataStore {
  domains: { resolve(host: string): Promise<{ storeId: string; tenantId: string } | null> };
  stores: {
    list(tenantId: string): Promise<Store[]>;
    get(tenantId: string, storeId: string): Promise<Store>;
    /** Owner lookup for callers already authorized for this exact store (a verified preview token). */
    ownerOf(storeId: string): Promise<string>;
    /** With `skipClone` the store gets neither the template pages nor a registered domain; the subdomain is only validated. */
    create(
      tenantId: string,
      i: { name: string; subdomain: string; templateId: string; skipClone?: boolean },
    ): Promise<Store>;
    /** Copies template pages the store does not have yet; pages already present are left untouched. */
    cloneTemplate(tenantId: string, storeId: string, templateId: string): Promise<void>;
    /** Registers `<subdomain>.localhost`; idempotent for the same store. */
    assignSubdomain(tenantId: string, storeId: string, subdomain: string): Promise<void>;
    remove(tenantId: string, storeId: string): Promise<void>;
    listTemplates(): Promise<Store[]>;
    createTemplate(tenantId: string, i: { name: string }): Promise<Store>;
    saveAsTemplate(tenantId: string, storeId: string, i: { name: string }): Promise<Store>;
  };
  pages: {
    create(tenantId: string, storeId: string, i: { slug: string; locale: string; title: string }): Promise<Revision>;
    remove(tenantId: string, storeId: string, slug: string, locale: string): Promise<void>;
    list(tenantId: string, storeId: string): Promise<PageRecord[]>;
    getDraft(tenantId: string, storeId: string, slug: string, locale: string): Promise<Revision>;
    saveDraft(
      tenantId: string,
      storeId: string,
      slug: string,
      locale: string,
      data: unknown,
      source: Revision['source'],
    ): Promise<Revision>;
    getPublished(
      storeId: string,
      slug: string,
      locale: string,
    ): Promise<{ data: PageData; theme: Record<string, string>; versionId: string } | null>;
  };
  publish: {
    create(tenantId: string, storeId: string): Promise<PublishVersion>;
    rollback(tenantId: string, storeId: string, versionId: string): Promise<void>;
    list(tenantId: string, storeId: string): Promise<PublishVersion[]>;
  };
  catalog: { products(collectionId: string): Promise<Product[]> };
}
