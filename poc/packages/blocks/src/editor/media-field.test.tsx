// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MediaField, applyMedia } from './media-field';
import type { MediaApi } from './media-picker';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SRC = '/media/t/websites/s/a1.png';

describe('applyMedia', () => {
  it('writes the address and the file of an Image together', () => {
    expect(applyMedia('Image', { id: 'i', alt: 'x' }, 'desktop', 'src', { src: SRC, mediaId: 'a1' })).toEqual({
      props: { id: 'i', alt: 'x', src: SRC, mediaId: 'a1' },
    });
  });

  it('removes both when the image is removed', () => {
    expect(applyMedia('Image', { id: 'i', src: SRC, mediaId: 'a1' }, 'desktop', 'src', undefined).props).toEqual({ id: 'i' });
  });

  it('writes only the address of a background: it needs no file facts', () => {
    expect(applyMedia('Stack', { id: 's' }, 'desktop', 'backgroundImage', { src: SRC, mediaId: 'a1' }).props).toEqual({ id: 's', backgroundImage: SRC });
    expect(applyMedia('Stack', { id: 's', backgroundImage: SRC }, 'desktop', 'backgroundImage', undefined).props).toEqual({ id: 's' });
  });

  it('refuses an address that is not from the library and leaves the block as it was', () => {
    const props = { id: 'i' };
    const result = applyMedia('Image', props, 'desktop', 'src', { src: 'https://evil.com/a.png', mediaId: 'a1' });
    expect(result.props).toBe(props);
    expect(result.error).toBe('Choose an image from the media library');
  });
});

describe('MediaField', () => {
  let host: HTMLElement;
  let root: Root;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
  });

  const api: MediaApi = { list: vi.fn(async () => []), upload: vi.fn() };

  it('shows the picker with the image the block has', async () => {
    await act(async () => root.render(<MediaField fieldKey="src" props={{ id: 'i', src: SRC, mediaId: 'a1' }} api={api} onApply={() => {}} />));
    expect(host.querySelector('img')?.getAttribute('src')).toBe(SRC);
  });

  it('shows the background of a container under its own key', async () => {
    await act(async () => root.render(<MediaField fieldKey="backgroundImage" props={{ id: 's', backgroundImage: SRC }} api={api} onApply={() => {}} />));
    expect(host.querySelector('img')?.getAttribute('src')).toBe(SRC);
  });

  it('says what is missing when the editor has no library, instead of offering a field that cannot work', async () => {
    await act(async () => root.render(<MediaField fieldKey="src" props={{ id: 'i' }} onApply={() => {}} />));
    expect(host.textContent).toBe('The media library is not available here');
    expect(host.querySelector('input,button')).toBeNull();
  });
});
