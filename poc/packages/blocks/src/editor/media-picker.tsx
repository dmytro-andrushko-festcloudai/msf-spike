'use client';

import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import { MEDIA_LIMITS, MEDIA_MESSAGES } from '@msf/block-schema';
import { isHumanMessage } from './messages';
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

const UPLOAD_FAILED = 'The file could not be uploaded. Try again';
const LOAD_FAILED = 'The images could not be loaded. Try again';
const DELETE_FAILED = 'The image could not be deleted. Try again';

function problemWith(file: File): string | undefined {
  if (file.size === 0) return MEDIA_MESSAGES.empty;
  if (!(MEDIA_LIMITS.mimeTypes as readonly string[]).includes(file.type)) return MEDIA_MESSAGES.type;
  if (file.size > MEDIA_LIMITS.maxBytes) return MEDIA_MESSAGES.tooLarge;
  return undefined;
}

/** Choosing an image from the site's library, or adding one: the person never sees an address. */
export function MediaPicker({ value, onChange, api }: MediaPickerProps) {
  const [isOpen, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<MediaItem[] | undefined>();
  const [loadError, setLoadError] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [busy, setBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [asking, setAsking] = useState<{ item: MediaItem; use: MediaInUse } | undefined>();
  const request = useRef(0);

  const load = useCallback(
    async (text: string) => {
      const mine = ++request.current;
      try {
        const found = await api.list(text === '' ? undefined : text);
        if (mine !== request.current) return;
        setItems(found);
        setLoadError('');
      } catch {
        if (mine === request.current) setLoadError(LOAD_FAILED);
      }
    },
    [api],
  );

  useEffect(() => {
    if (isOpen) void load('');
  }, [isOpen, load]);

  const choose = (item: MediaItem) => {
    onChange({ src: item.url, mediaId: item.id });
    setOpen(false);
  };

  const send = async (file: File | undefined) => {
    if (!file || busy) return;
    const problem = problemWith(file);
    if (problem) {
      setUploadError(problem);
      return;
    }
    setUploadError('');
    setBusy(true);
    try {
      choose(await api.upload(file));
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      setUploadError(isHumanMessage(message) ? message : UPLOAD_FAILED);
    } finally {
      setBusy(false);
    }
  };

  const erase = async (item: MediaItem, confirmed: boolean) => {
    if (!api.remove) return;
    setDeleteError('');
    try {
      const result = await api.remove(item.id, confirmed);
      if ('removed' in result) {
        setAsking(undefined);
        await load(query);
      } else {
        setAsking({ item, use: result });
      }
    } catch {
      setAsking(undefined);
      setDeleteError(DELETE_FAILED);
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    void send(e.dataTransfer?.files?.[0]);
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
          <div className={styles.bar}>
            <input
              type="search"
              aria-label="Search by name"
              placeholder="Search by name"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                void load(e.target.value);
              }}
            />
            <button type="button" onClick={() => setOpen(false)}>
              Close
            </button>
          </div>
          <div className={styles.zone} data-drop-zone onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
            <label>
              Drop a file here or{' '}
              <input
                type="file"
                aria-label="Upload an image"
                accept={MEDIA_LIMITS.mimeTypes.join(',')}
                disabled={busy}
                onChange={(e) => {
                  void send(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
            <p className={styles.hint}>JPG, PNG, WebP, AVIF or SVG, up to 5 MB</p>
            {busy && <p role="status">Uploading…</p>}
            {uploadError && (
              <p className={styles.error} role="alert">
                {uploadError}
              </p>
            )}
          </div>
          {loadError && (
            <p className={styles.error} role="alert">
              {loadError}
            </p>
          )}
          {deleteError && (
            <p className={styles.error} role="alert">
              {deleteError}
            </p>
          )}
          {asking && (
            <div className={styles.ask} role="alertdialog" aria-label="Delete image">
              <p>{asking.use.message}</p>
              <ul>
                {asking.use.usedIn.map((page, i) => (
                  <li key={i}>
                    {page.title} ({page.live ? 'on the site' : 'draft only'})
                  </li>
                ))}
              </ul>
              <div className={styles.actions}>
                <button type="button" onClick={() => void erase(asking.item, true)}>
                  Delete anyway
                </button>
                <button type="button" onClick={() => setAsking(undefined)}>
                  Keep image
                </button>
              </div>
            </div>
          )}
          {items?.length === 0 && !loadError && <p className={styles.hint}>{query === '' ? 'No images yet. Drop a file here to add one' : 'No images match this search'}</p>}
          <ul className={styles.grid}>
            {items?.map((item) => (
              <li key={item.id}>
                <button type="button" data-media-id={item.id} aria-pressed={value?.mediaId === item.id} onClick={() => choose(item)}>
                  <img src={api.previewUrl?.(item.url) ?? item.url} alt={item.alt || item.originalFilename} />
                </button>
                {api.remove && (
                  <button type="button" className={styles.erase} aria-label={`Delete ${item.originalFilename}`} onClick={() => void erase(item, false)}>
                    ×
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
