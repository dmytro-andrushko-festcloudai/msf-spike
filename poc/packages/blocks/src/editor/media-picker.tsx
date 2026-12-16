'use client';

import { useState } from 'react';
import { MediaLibrary } from './media-library';
import styles from './media-picker.module.css';

export interface MediaItem {
  id: string;
  url: string;
  originalFilename: string;
  width?: number;
  height?: number;
  alt?: string;
}

/** What the host of the editor gives the picker; the blocks package knows no routes. */
export interface MediaApi {
  list(query?: string): Promise<MediaItem[]>;
  /** Sends the file and returns the finished one; a failure is an `Error` whose message is for a person. */
  upload(file: File): Promise<MediaItem>;
  /**
   * Deletes the file. When pages still show it and `confirmed` is false nothing is deleted: the host answers with the
   * question to ask and the pages it found. Left out where the editor cannot delete.
   */
  remove?(id: string, confirmed: boolean): Promise<{ removed: true } | MediaInUse>;
  /** Where the browser can load a stored `/media/...` address from; left out where the editor shares the storefront's origin. */
  previewUrl?(url: string): string;
}

export interface MediaInUse {
  message: string;
  usedIn: { title: string; live: boolean }[];
}

export interface MediaPickerProps {
  value?: { src: string; mediaId?: string };
  onChange(next: { src: string; mediaId: string } | undefined): void;
  api: MediaApi;
}

/** Choosing an image from the site's library or the shared pictures, or adding one: the person never sees an address. */
export function MediaPicker({ value, onChange, api }: MediaPickerProps) {
  const [isOpen, setOpen] = useState(false);

  const choose = (item: MediaItem) => {
    onChange({ src: item.url, mediaId: item.id });
    setOpen(false);
  };

  return (
    <div className={styles.picker} data-media-picker>
      {value?.src && <img className={styles.current} src={api.previewUrl?.(value.src) ?? value.src} alt="" />}
      <div className={styles.actions}>
        <button type="button" onClick={() => setOpen(true)}>
          {value?.src ? 'Change image' : 'Choose image'}
        </button>
        {value?.src && (
          <button type="button" onClick={() => onChange(undefined)}>
            Remove image
          </button>
        )}
      </div>
      {isOpen && (
        <div
          className={styles.dialog}
          role="dialog"
          aria-label="Media"
          onKeyDown={(e) => {
            if (e.key === 'Escape') setOpen(false);
          }}
        >
          <MediaLibrary
            api={api}
            onChoose={choose}
            selectedId={value?.mediaId}
            barEnd={
              <button type="button" onClick={() => setOpen(false)}>
                Close
              </button>
            }
          />
        </div>
      )}
    </div>
  );
}
