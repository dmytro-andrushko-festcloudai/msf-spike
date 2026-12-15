// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { ANALYTICS_HOSTS, analyticsMarker, gtagScriptUrl, gtmScriptUrl, metaPixelScriptUrl, planOfMarker } from './analytics-templates';

describe('script addresses', () => {
  it('keeps every third party host in this one place', () => {
    expect(ANALYTICS_HOSTS).toEqual({
      googleTagManager: 'www.googletagmanager.com',
      metaPixel: 'connect.facebook.net',
    });
  });

  it('builds the Google Analytics address from a valid id only', () => {
    expect(gtagScriptUrl('G-ABC123XYZ')).toBe('https://www.googletagmanager.com/gtag/js?id=G-ABC123XYZ');
    for (const bad of ['', 'g-abc123xyz', 'G-ABC 123', 'G-ABC123&x=1', 'GTM-ABC1234', 'G-ABC123XYZ"><script>', 42, null, undefined]) {
      expect(gtagScriptUrl(bad)).toBeUndefined();
    }
  });

  it('builds the Tag Manager address from a valid id only', () => {
    expect(gtmScriptUrl('GTM-ABC1234')).toBe('https://www.googletagmanager.com/gtm.js?id=GTM-ABC1234');
    for (const bad of ['GTM-abc1234', 'GTM-ABC12', 'GTM-ABC1234\n', '../x', 7, undefined]) expect(gtmScriptUrl(bad)).toBeUndefined();
  });

  it('builds the Meta Pixel address with no id in it, and only for a valid id', () => {
    expect(metaPixelScriptUrl('123456789012345')).toBe('https://connect.facebook.net/en_US/fbevents.js');
    for (const bad of ['12345', '12345678901234x', '１２３４５６７８９０１２３４５', ' 123456789012345', undefined])
      expect(metaPixelScriptUrl(bad)).toBeUndefined();
  });
});

describe('the marker the server leaves for the loader', () => {
  it('carries only valid ids and reads back the same', () => {
    const plan = {
      ga4Id: 'G-ABC123XYZ',
      gtmId: 'GTM-ABC1234',
      metaPixelId: '123456789012345',
    };
    const attributes = analyticsMarker(plan);
    expect(Object.keys(attributes).every((k) => k.startsWith('data-msf-'))).toBe(true);
    const el = document.implementation.createHTMLDocument('').createElement('div');
    for (const [k, v] of Object.entries(attributes)) el.setAttribute(k, v);
    expect(planOfMarker(el)).toEqual(plan);
  });

  it('drops a value of a wrong form when read back', () => {
    const el = document.implementation.createHTMLDocument('').createElement('div');
    el.setAttribute('data-msf-ga4', '"><script>');
    el.setAttribute('data-msf-pixel', '123456789012345');
    expect(planOfMarker(el)).toEqual({ metaPixelId: '123456789012345' });
    expect(planOfMarker(null)).toEqual({});
  });
});
