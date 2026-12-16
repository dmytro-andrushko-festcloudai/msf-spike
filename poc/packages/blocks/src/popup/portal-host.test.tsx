// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PortalHost, updateHeaderBottom, usePortalContainer } from './portal-host';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let seen: (HTMLElement | null)[] = [];
function Probe() {
  seen.push(usePortalContainer());
  return null;
}

let root: Root;
let mount: HTMLElement;

beforeEach(() => {
  seen = [];
  mount = document.createElement('div');
  document.body.append(mount);
  root = createRoot(mount);
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = '';
});

const hosts = () => document.querySelectorAll('#msf-portal');

describe('usePortalContainer', () => {
  it('is null on the server', () => {
    expect(renderToStaticMarkup(<Probe />)).toBe('');
    expect(seen).toEqual([null]);
  });

  it('is null at first and the one #msf-portal element in the body once the host is mounted', async () => {
    await act(async () =>
      root.render(
        <>
          <Probe />
          <PortalHost />
        </>,
      ),
    );
    expect(seen[0]).toBeNull();
    const host = document.getElementById('msf-portal')!;
    expect(host.parentElement === document.body).toBe(true);
    expect(seen.at(-1) === host).toBe(true);
    expect(seen.filter(Boolean).every((n) => n === host)).toBe(true);
  });

  it('gives the same node to every caller and creates one host only', async () => {
    const nodes: (HTMLElement | null)[] = [];
    const Second = () => {
      nodes.push(usePortalContainer());
      return null;
    };
    await act(async () =>
      root.render(
        <>
          <Probe />
          <Second />
          <PortalHost />
          <PortalHost />
        </>,
      ),
    );
    expect(hosts()).toHaveLength(1);
    expect(nodes.at(-1) === seen.at(-1)).toBe(true);
    expect(nodes.at(-1)?.id).toBe('msf-portal');
  });

  it('removes the host when the page unmounts it', async () => {
    await act(async () => root.render(<PortalHost />));
    expect(hosts()).toHaveLength(1);
    await act(async () => root.render(<></>));
    expect(hosts()).toHaveLength(0);
  });

  it('creates no host in the editor, so nothing can portal over the canvas', async () => {
    await act(async () =>
      root.render(
        <>
          <Probe />
          <PortalHost editor />
        </>,
      ),
    );
    expect(hosts()).toHaveLength(0);
    expect(seen.every((n) => n === null)).toBe(true);
  });
});

describe('PortalHost mirror of the theme', () => {
  function themeRoot() {
    const el = document.createElement('main');
    el.className = 'theme-root other-class';
    el.setAttribute('style', '--color-primary-500: #123456; --font-body: serif; background: red; display: flex; min-height: 100vh');
    el.setAttribute('onclick', 'alert(1)');
    el.setAttribute('data-secret', 'x');
    el.id = 'page';
    el.append(document.createElement('span'));
    document.body.append(el);
    return el;
  }

  it('copies the theme variables and the theme-root class, nothing else', async () => {
    themeRoot();
    await act(async () => root.render(<PortalHost />));
    const host = document.getElementById('msf-portal')!;
    expect(host.classList.contains('theme-root')).toBe(true);
    expect(host.classList.contains('other-class')).toBe(false);
    expect(host.style.getPropertyValue('--color-primary-500')).toBe('#123456');
    expect(host.style.getPropertyValue('--font-body')).toBe('serif');
    expect(host.style.background).toBe('');
    expect(host.style.display).toBe('');
    expect(host.style.minHeight).toBe('');
    expect(host.hasAttribute('onclick')).toBe(false);
    expect(host.hasAttribute('data-secret')).toBe(false);
    expect(host.getAttribute('id')).toBe('msf-portal');
    expect(host.children).toHaveLength(0);
  });

  it('only has the class when the tree has no theme root', async () => {
    await act(async () => root.render(<PortalHost />));
    const host = document.getElementById('msf-portal')!;
    expect(host.classList.contains('theme-root')).toBe(true);
    expect(host.style.getPropertyValue('--color-text')).toBe('');
  });

  it('follows a later change of the theme variables', async () => {
    const source = themeRoot();
    await act(async () => root.render(<PortalHost />));
    await act(async () => {
      source.setAttribute('style', '--color-primary-500: #abcdef');
      await new Promise((r) => setTimeout(r, 0));
    });
    const host = document.getElementById('msf-portal')!;
    expect(host.style.getPropertyValue('--color-primary-500')).toBe('#abcdef');
    expect(host.style.getPropertyValue('--font-body')).toBe('');
  });
});

describe('PortalHost against a tenant page', () => {
  it('does not take position, z-index or display from the page wrapper style', async () => {
    const el = document.createElement('main');
    el.className = 'theme-root';
    el.setAttribute('style', '--color-text: #111; position: absolute; z-index: -5; display: none; pointer-events: none; inset: 10px');
    document.body.append(el);
    await act(async () => root.render(<PortalHost />));
    const host = document.getElementById('msf-portal')!;
    expect(host.style.getPropertyValue('--color-text')).toBe('#111');
    for (const property of ['position', 'zIndex', 'display', 'pointerEvents', 'inset']) {
      expect(host.style[property as 'position'], property).toBe('');
    }
  });

  it('does not let a tenant sit on the host id or mark itself as the host through a copied class', async () => {
    const el = document.createElement('main');
    el.className = 'theme-root evil';
    el.id = 'msf-portal-fake';
    document.body.append(el);
    await act(async () => root.render(<PortalHost />));
    const host = document.getElementById('msf-portal')!;
    expect(host.className.split(' ')).not.toContain('evil');
    expect(hosts()).toHaveLength(1);
  });
});

describe('PortalHost observer', () => {
  it('does not feed on its own changes: the host is not its own theme source (regression of the endless mirror loop)', async () => {
    await act(async () => root.render(<PortalHost />));
    const host = document.getElementById('msf-portal')!;
    const set = vi.spyOn(host.style, 'setProperty');
    const remove = vi.spyOn(host.style, 'removeProperty');
    await act(async () => {
      host.style.setProperty('--probe', '1');
      for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
    });
    expect(set.mock.calls.length + remove.mock.calls.length).toBeLessThan(5);
  });
});

describe('header bottom', () => {
  it('puts the measured bottom edge of the site header on the host', async () => {
    const header = document.createElement('header');
    header.setAttribute('data-site-header', '');
    header.getBoundingClientRect = () => ({ bottom: 72 }) as DOMRect;
    document.body.append(header);
    await act(async () => root.render(<PortalHost />));
    updateHeaderBottom();
    expect(document.getElementById('msf-portal')!.style.getPropertyValue('--msf-header-bottom')).toBe('72px');
  });

  it('is 0px without a header', async () => {
    await act(async () => root.render(<PortalHost />));
    updateHeaderBottom();
    expect(document.getElementById('msf-portal')!.style.getPropertyValue('--msf-header-bottom')).toBe('0px');
  });
});
