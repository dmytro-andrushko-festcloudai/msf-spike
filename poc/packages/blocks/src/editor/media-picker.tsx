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
}

export interface MediaPickerProps {
  value?: { src: string; mediaId?: string };
  onChange(next: { src: string; mediaId: string } | undefined): void;
  api: MediaApi;
}

const UPLOAD_FAILED = 'The file could not be uploaded. Try again';
const LOAD_FAILED = 'The images could not be loaded. Try again';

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

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    void send(e.dataTransfer?.files?.[0]);
  };

  return (
    <div className={styles.picker} data-media-picker>
      {value?.src && <img className={styles.current} src={value.src} alt="" />}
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
            <p className={styles.hint}>JPG, PNG, WebP or AVIF, up to 5 MB</p>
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
          {items?.length === 0 && !loadError && <p className={styles.hint}>{query === '' ? 'No images yet. Drop a file here to add one' : 'No images match this search'}</p>}
          <ul className={styles.grid}>
            {items?.map((item) => (
              <li key={item.id}>
                <button type="button" data-media-id={item.id} aria-pressed={value?.mediaId === item.id} onClick={() => choose(item)}>
                  <img src={item.url} alt={item.alt || item.originalFilename} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
