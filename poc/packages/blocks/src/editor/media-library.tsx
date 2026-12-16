'use client';

import { useCallback, useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { MEDIA_LIMITS, MEDIA_MESSAGES, STOCK_MEDIA } from '@msf/block-schema';
import { isHumanMessage } from './messages';
import type { MediaApi, MediaInUse, MediaItem } from './media-picker';
import styles from './media-picker.module.css';

export const SHARED_NOTE = 'Shared photos are available to every site and cannot be deleted';

const SHARED_ITEMS: MediaItem[] = STOCK_MEDIA.map((stock) => ({
  id: stock.id,
  url: stock.url,
  originalFilename: stock.label,
  width: stock.width,
  height: stock.height,
  alt: stock.label,
}));

const UPLOAD_FAILED = 'The file could not be uploaded. Try again';
const LOAD_FAILED = 'The images could not be loaded. Try again';
const DELETE_FAILED = 'The image could not be deleted. Try again';

function problemWith(file: File): string | undefined {
  if (file.size === 0) return MEDIA_MESSAGES.empty;
  if (!(MEDIA_LIMITS.mimeTypes as readonly string[]).includes(file.type)) return MEDIA_MESSAGES.type;
  if (file.size > MEDIA_LIMITS.maxBytes) return MEDIA_MESSAGES.tooLarge;
  return undefined;
}

export interface MediaLibraryProps {
  api: MediaApi;
  /** Makes every picture a button that picks it; left out where the library is only browsed and managed. */
  onChoose?(item: MediaItem): void;
  selectedId?: string;
  /** Shown at the end of the search bar, for instance the button that closes a dialog. */
  barEnd?: ReactNode;
}

/** The pictures of the site, with search, upload and delete, and the shared pictures every site may use. */
export function MediaLibrary({ api, onChoose, selectedId, barEnd }: MediaLibraryProps) {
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
    void load('');
  }, [load]);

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
      const uploaded = await api.upload(file);
      if (onChoose) onChoose(uploaded);
      else await load(query);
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

  const needle = query.trim().toLowerCase();
  const shared = needle === '' ? SHARED_ITEMS : SHARED_ITEMS.filter((item) => item.originalFilename.toLowerCase().includes(needle));
  const src = (item: MediaItem) => api.previewUrl?.(item.url) ?? item.url;
  const picture = (item: MediaItem) =>
    onChoose ? (
      <button type="button" data-media-id={item.id} aria-label={item.alt || item.originalFilename} aria-pressed={selectedId === item.id} onClick={() => onChoose(item)}>
        <img src={src(item)} alt="" />
      </button>
    ) : (
      <img className={styles.still} src={src(item)} alt={item.alt || item.originalFilename} />
    );

  return (
    <>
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
        {barEnd}
      </div>
      <section aria-label="This site" data-media-section="site" className={styles.section}>
        <h3 className={styles.heading}>This site</h3>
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
              {onChoose ? (
                <button type="button" data-media-id={item.id} aria-pressed={selectedId === item.id} onClick={() => onChoose(item)}>
                  <img src={src(item)} alt={item.alt || item.originalFilename} />
                </button>
              ) : (
                <img className={styles.still} src={src(item)} alt={item.alt || item.originalFilename} />
              )}
              {api.remove && (
                <button type="button" className={styles.erase} aria-label={`Delete ${item.originalFilename}`} onClick={() => void erase(item, false)}>
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>
      <section aria-label="Shared" data-media-section="shared" className={styles.section}>
        <h3 className={styles.heading}>Shared</h3>
        <p className={styles.hint}>{SHARED_NOTE}</p>
        {shared.length === 0 && <p className={styles.hint}>No shared photos match this search</p>}
        <ul className={styles.grid}>
          {shared.map((item) => (
            <li key={item.id}>{picture(item)}</li>
          ))}
        </ul>
      </section>
    </>
  );
}
