// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MEDIA_MESSAGES, STOCK_MEDIA } from '@msf/block-schema';
import { MediaPicker, type MediaApi, type MediaItem } from './media-picker';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const item = (id: string, name: string, over: Partial<MediaItem> = {}): MediaItem => ({
  id,
  url: `/media/t/websites/s/${id}.png`,
  originalFilename: name,
  width: 800,
  height: 600,
  ...over,
});

const CAT = item('a1', 'cat.png', { alt: 'A cat' });
const DOG = item('b2', 'dog.png');

let host: HTMLElement;
let root: Root;
let onChange: ReturnType<typeof vi.fn<(next: { src: string; mediaId: string } | undefined) => void>>;
let api: {
  list: ReturnType<typeof vi.fn<MediaApi['list']>>;
  upload: ReturnType<typeof vi.fn<MediaApi['upload']>>;
  remove: ReturnType<typeof vi.fn<NonNullable<MediaApi['remove']>>>;
};

const flush = () => act(async () => {});
const render = async (value?: { src: string; mediaId?: string }, over: Partial<MediaApi> = {}) => {
  await act(async () => root.render(<MediaPicker value={value} onChange={onChange} api={{ ...api, ...over }} />));
  await flush();
};
const click = (el: Element | null) => act(async () => (el as HTMLElement).click());
const byLabel = (label: string) => host.querySelector(`[aria-label="${label}"]`) as HTMLInputElement;
const buttonWith = (text: string) => [...host.querySelectorAll('button')].find((b) => b.textContent?.trim() === text) ?? null;
const open = async (value?: { src: string; mediaId?: string }) => {
  await render(value);
  await click(buttonWith(value ? 'Change image' : 'Choose image'));
  await flush();
};

async function type(el: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await flush();
}

async function pick(file: File) {
  const input = byLabel('Upload an image');
  await act(async () => {
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await flush();
}

const file = (name: string, type: string, size = 10) => new File([new Uint8Array(size)], name, { type });

beforeEach(() => {
  onChange = vi.fn();
  api = { list: vi.fn(async () => [CAT, DOG]), upload: vi.fn(async (f: File) => item('c3', f.name)), remove: vi.fn(async () => ({ removed: true as const })) };
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

describe('MediaPicker', () => {
  it('starts closed, with a way to choose, and does not load the library before it is needed', async () => {
    await render();
    expect(buttonWith('Choose image')).not.toBeNull();
    expect(host.querySelector('[role="dialog"]')).toBeNull();
    expect(api.list).not.toHaveBeenCalled();
  });

  it('shows the library as thumbnails described by their text, or by their name', async () => {
    await open();
    const dialog = host.querySelector('[role="dialog"]')!;
    expect(dialog.getAttribute('aria-label')).toBe('Media');
    const imgs = [...dialog.querySelectorAll('[data-media-section="site"] img')];
    expect(imgs.map((i) => i.getAttribute('alt'))).toEqual(['A cat', 'dog.png']);
    expect(imgs[0]!.getAttribute('src')).toBe(CAT.url);
  });

  it('draws the pictures from the address the host gives when the editor lives on another origin', async () => {
    const previewUrl = (url: string) => `https://shop.example.com${url}`;
    await render({ src: CAT.url, mediaId: CAT.id }, { previewUrl });
    expect(host.querySelector('img')!.getAttribute('src')).toBe(`https://shop.example.com${CAT.url}`);
    await click(buttonWith('Change image'));
    await flush();
    const thumbs = [...host.querySelectorAll('[role="dialog"] [data-media-section="site"] img')].map((i) => i.getAttribute('src'));
    expect(thumbs).toEqual([`https://shop.example.com${CAT.url}`, `https://shop.example.com${DOG.url}`]);
    await click(host.querySelector('[role="dialog"] [data-media-section="site"] img')!.closest('button'));
    expect(onChange).toHaveBeenCalledWith({ src: CAT.url, mediaId: CAT.id });
  });

  it('searches by name', async () => {
    await open();
    api.list.mockResolvedValueOnce([DOG]);
    await type(byLabel('Search by name'), 'dog');
    expect(api.list).toHaveBeenLastCalledWith('dog');
    expect([...host.querySelectorAll('[role="dialog"] [data-media-section="site"] img')].map((i) => i.getAttribute('alt'))).toEqual(['dog.png']);
  });

  it('keeps the answer of the last search when an earlier one arrives late', async () => {
    await open();
    let late!: (items: MediaItem[]) => void;
    api.list.mockImplementationOnce(() => new Promise((resolve) => (late = resolve)));
    api.list.mockResolvedValueOnce([DOG]);
    await type(byLabel('Search by name'), 'd');
    await type(byLabel('Search by name'), 'dog');
    await act(async () => late([CAT]));
    expect([...host.querySelectorAll('[role="dialog"] [data-media-section="site"] img')].map((i) => i.getAttribute('alt'))).toEqual(['dog.png']);
  });

  it('says so when the library is empty, or nothing matches', async () => {
    api.list.mockResolvedValueOnce([]);
    await open();
    expect(host.textContent).toContain('No images yet. Drop a file here to add one');
    api.list.mockResolvedValueOnce([]);
    await type(byLabel('Search by name'), 'zzz');
    expect(host.textContent).toContain('No images match this search');
  });

  it('chooses an image: gives the address and the file, and closes the window', async () => {
    await open();
    await click(host.querySelector('[data-media-id="a1"]'));
    expect(onChange).toHaveBeenCalledWith({ src: CAT.url, mediaId: 'a1' });
    expect(host.querySelector('[role="dialog"]')).toBeNull();
  });

  it('marks the image that is in use', async () => {
    await open({ src: CAT.url, mediaId: 'a1' });
    expect(host.querySelector('[data-media-id="a1"]')?.getAttribute('aria-pressed')).toBe('true');
    expect(host.querySelector('[data-media-id="b2"]')?.getAttribute('aria-pressed')).toBe('false');
  });

  it('shows the current image and can remove it', async () => {
    await render({ src: CAT.url, mediaId: 'a1' });
    expect(host.querySelector('img')?.getAttribute('src')).toBe(CAT.url);
    await click(buttonWith('Remove image'));
    expect(onChange).toHaveBeenCalledWith(undefined);
  });

  it('has no Remove button when there is no image', async () => {
    await render();
    expect(buttonWith('Remove image')).toBeNull();
  });

  it('uploads a file, then chooses it', async () => {
    await open();
    const png = file('new.png', 'image/png');
    await pick(png);
    expect(api.upload).toHaveBeenCalledWith(png);
    expect(onChange).toHaveBeenCalledWith({ src: '/media/t/websites/s/c3.png', mediaId: 'c3' });
  });

  it('shows that a file is being sent, and blocks a second one meanwhile', async () => {
    await open();
    let done!: (m: MediaItem) => void;
    api.upload.mockImplementationOnce(() => new Promise((resolve) => (done = resolve)));
    await pick(file('slow.png', 'image/png'));
    expect(host.querySelector('[role="status"]')?.textContent).toContain('Uploading');
    expect(byLabel('Upload an image').disabled).toBe(true);
    await act(async () => done(item('c3', 'slow.png')));
    expect(host.querySelector('[role="status"]')).toBeNull();
  });

  it.each([
    ['logo.gif', 'image/gif', 10, MEDIA_MESSAGES.type],
    ['doc.pdf', 'application/pdf', 10, MEDIA_MESSAGES.type],
    ['huge.png', 'image/png', 5 * 1024 * 1024 + 1, MEDIA_MESSAGES.tooLarge],
    ['empty.png', 'image/png', 0, MEDIA_MESSAGES.empty],
  ])('refuses %s before sending it, and says why next to the upload area', async (name, type, size, message) => {
    await open();
    await pick(file(name, type, size));
    expect(api.upload).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
    expect(host.querySelector('[data-drop-zone] [role="alert"]')?.textContent).toBe(message);
  });

  it('takes a file dropped on the area', async () => {
    await open();
    const png = file('dropped.png', 'image/png');
    await act(async () => {
      const drop = new Event('drop', { bubbles: true, cancelable: true });
      Object.defineProperty(drop, 'dataTransfer', { value: { files: [png] } });
      host.querySelector('[data-drop-zone]')!.dispatchEvent(drop);
    });
    await flush();
    expect(api.upload).toHaveBeenCalledWith(png);
  });

  it("shows the host's message when the upload fails, in plain words", async () => {
    await open();
    api.upload.mockRejectedValueOnce(new Error('This file type is not supported. Use JPG, PNG, WebP, AVIF or SVG up to 5 MB'));
    await pick(file('fake.png', 'image/png'));
    expect(host.querySelector('[data-drop-zone] [role="alert"]')?.textContent).toBe(MEDIA_MESSAGES.type);
    api.upload.mockRejectedValueOnce(new Error('TypeError: Failed to fetch at fetch (undefined)'));
    await pick(file('again.png', 'image/png'));
    expect(host.querySelector('[data-drop-zone] [role="alert"]')?.textContent).toBe('The file could not be uploaded. Try again');
  });

  it('says so when the library cannot be loaded', async () => {
    api.list.mockRejectedValueOnce(new Error('500'));
    await open();
    expect(host.querySelector('[role="dialog"] [role="alert"]')?.textContent).toBe('The images could not be loaded. Try again');
  });

  it('closes without choosing', async () => {
    await open();
    await click(buttonWith('Close'));
    expect(host.querySelector('[role="dialog"]')).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('closes on Escape', async () => {
    await open();
    await act(async () => host.querySelector('[role="dialog"]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(host.querySelector('[role="dialog"]')).toBeNull();
  });

  it('uses no technical word anywhere a person can read or hear', async () => {
    await open({ src: CAT.url, mediaId: 'a1' });
    const spoken = [host.textContent, ...[...host.querySelectorAll('[aria-label],[placeholder],[title],[alt]')].flatMap((e) => [e.getAttribute('aria-label'), e.getAttribute('placeholder'), e.getAttribute('title'), e.getAttribute('alt')])].join(' ');
    expect(spoken).not.toMatch(/\b(src|mediaId|storage|MIME|URL|href|upload ticket|asset)\b/i);
  });
});

describe('MediaPicker: shared pictures', () => {
  const shared = () => host.querySelector('[data-media-section="shared"]') as HTMLElement;

  it('shows a Shared section next to This site, with the closed list of stock pictures and a note that they cannot be deleted', async () => {
    await open();
    expect(host.querySelector('[data-media-section="site"] h3')?.textContent).toBe('This site');
    expect(shared().querySelector('h3')?.textContent).toBe('Shared');
    expect(shared().textContent).toContain('Shared photos are available to every site and cannot be deleted');
    expect(shared().querySelectorAll('li')).toHaveLength(STOCK_MEDIA.length);
    expect([...shared().querySelectorAll('button')].map((b) => b.getAttribute('data-media-id'))).toEqual(STOCK_MEDIA.map((i) => i.id));
  });

  it('has no delete button on a shared picture, even when the editor can delete its own', async () => {
    await open();
    expect(shared().querySelector('[aria-label^="Delete"]')).toBeNull();
    expect(host.querySelectorAll('[data-media-section="site"] [aria-label^="Delete"]')).toHaveLength(2);
    expect(api.remove).not.toHaveBeenCalled();
  });

  it('chooses a shared picture by its address from the list', async () => {
    await open();
    const first = STOCK_MEDIA[0]!;
    await click(shared().querySelector(`[data-media-id="${first.id}"]`));
    expect(onChange).toHaveBeenCalledWith({ src: first.url, mediaId: first.id });
    expect(host.querySelector('[role="dialog"]')).toBeNull();
  });

  it('is searched by name too, and says so when nothing matches', async () => {
    await open();
    await type(byLabel('Search by name'), 'lake');
    expect([...shared().querySelectorAll('button')].map((b) => b.getAttribute('aria-label'))).toEqual(['Quiet lake']);
    await type(byLabel('Search by name'), 'zzz');
    expect(shared().textContent).toContain('No shared photos match this search');
  });

  it('draws shared pictures from the address the host gives', async () => {
    await render(undefined, { previewUrl: (url) => `https://shop.example.com${url}` });
    await click(buttonWith('Choose image'));
    await flush();
    expect(shared().querySelector('img')!.getAttribute('src')).toBe(`https://shop.example.com${STOCK_MEDIA[0]!.url}`);
  });
});

describe('MediaPicker: deleting an image', () => {
  const del = (name: string) => click(host.querySelector(`[aria-label="Delete ${name}"]`));

  it('deletes an image nobody uses, and the list no longer shows it', async () => {
    await open();
    api.list.mockResolvedValueOnce([DOG]);
    await del('cat.png');
    expect(api.remove).toHaveBeenCalledWith('a1', false);
    await flush();
    expect([...host.querySelectorAll('[role="dialog"] [data-media-section="site"] img')].map((i) => i.getAttribute('alt'))).toEqual(['dog.png']);
  });

  it('asks first when pages show the image, says which, and keeps it until the person agrees', async () => {
    await open();
    api.remove.mockResolvedValueOnce({
      message: 'This image is used on 2 pages. Delete it anyway?',
      usedIn: [
        { title: 'Home', live: true },
        { title: 'About', live: false },
      ],
    });
    await del('cat.png');
    const ask = host.querySelector('[role="alertdialog"]')!;
    expect(ask.textContent).toContain('This image is used on 2 pages. Delete it anyway?');
    expect(ask.textContent).toContain('Home');
    expect(ask.textContent).toContain('on the site');
    expect(ask.textContent).toContain('About');
    expect(ask.textContent).toContain('draft only');
    expect(api.remove).toHaveBeenCalledTimes(1);
    expect(host.querySelector('[data-media-id="a1"]')).not.toBeNull();
  });

  it('deletes it for good after "Delete anyway", and not before', async () => {
    await open();
    api.remove.mockResolvedValueOnce({ message: 'This image is used on 1 page. Delete it anyway?', usedIn: [{ title: 'Home', live: true }] });
    await del('cat.png');
    await click(buttonWith('Delete anyway'));
    expect(api.remove).toHaveBeenLastCalledWith('a1', true);
    expect(host.querySelector('[role="alertdialog"]')).toBeNull();
  });

  it('keeps the image when the person changes their mind', async () => {
    await open();
    api.remove.mockResolvedValueOnce({ message: 'This image is used on 1 page. Delete it anyway?', usedIn: [{ title: 'Home', live: true }] });
    await del('cat.png');
    await click(buttonWith('Keep image'));
    expect(api.remove).toHaveBeenCalledTimes(1);
    expect(host.querySelector('[role="alertdialog"]')).toBeNull();
    expect(host.querySelector('[data-media-id="a1"]')).not.toBeNull();
  });

  it('says so when the image could not be deleted', async () => {
    await open();
    api.remove.mockRejectedValueOnce(new Error('TypeError: Failed to fetch'));
    await del('cat.png');
    expect(host.querySelector('[role="dialog"] [role="alert"]')?.textContent).toBe('The image could not be deleted. Try again');
  });

  it('offers no delete when the editor cannot delete', async () => {
    await render(undefined, { remove: undefined });
    await click(buttonWith('Choose image'));
    await flush();
    expect(host.querySelector('[aria-label^="Delete "]')).toBeNull();
  });
});
