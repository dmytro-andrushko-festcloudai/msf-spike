'use client';

import '@puckeditor/core/puck.css';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Puck, useGetPuck, type Data, type Overrides } from '@puckeditor/core';
import { VIEWPORTS, buildPuckConfig } from '@poc/blocks';
import type { Product, Revision } from '@poc/data';
import type { DevUserId } from '../../../../lib/dev-auth';
import { collectionIds } from '../../../../lib/collection-ids';
import { isAllowedParent } from '../../../../lib/frame';
import { formatIssues } from '../../../../lib/format-issues';
import { EDITOR_UI, DeviceSwitch } from '../../../../lib/device-switch';
import { CanvasTheme, withCanvasFrame } from '../../../../lib/themed-frame';
import styles from './editor.module.css';

type Phase = 'no-parent' | 'waiting' | 'loading' | 'ready' | 'failed';
type Status = { kind: 'idle' | 'busy' | 'ok' | 'error'; text: string };

interface Props {
  storeId: string;
  slug: string;
  origins: string[];
  devUserId: DevUserId | null;
}

const IDLE: Status = { kind: 'idle', text: '' };

// The API validates a strict page shape; Puck's in-memory data also carries editor-only keys such as `zones`.
function toPage(data: Data) {
  return { content: data.content, root: { props: data.root?.props ?? {} } };
}

async function errorText(res: Response, page?: unknown): Promise<string> {
  const body = (await res.json().catch(() => null)) as { error?: string; issues?: { path: string; message: string }[] } | null;
  if (res.status === 400 && body?.issues?.length) return formatIssues(body.issues, page);
  if (res.status === 401) return 'Сесія недійсна або завершилась. Відкрийте редактор з Meta4 знову.';
  if (res.status === 403) return 'Немає доступу до цього магазину.';
  if (res.status === 404) return 'Сторінку не знайдено.';
  return body?.error ?? `Помилка ${res.status}`;
}

function HeaderActions({ onSave, onPublish, busy }: { onSave(d: Data): void; onPublish(d: Data): void; busy: boolean }) {
  const getPuck = useGetPuck();
  return (
    <>
      <DeviceSwitch />
      <button type="button" className={styles.action} disabled={busy} onClick={() => onSave(getPuck().appState.data)}>
        Зберегти
      </button>
      <button
        type="button"
        className={`${styles.action} ${styles.primary}`}
        disabled={busy}
        onClick={() => onPublish(getPuck().appState.data)}
      >
        Опублікувати
      </button>
    </>
  );
}

function DrawerCard({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className={styles.card}>
      <img className={styles.cardImage} src={`/block-previews/${name}.png`} alt="" loading="lazy" />
      {children}
    </div>
  );
}

export function EditorClient({ storeId, slug, origins, devUserId }: Props) {
  const [phase, setPhase] = useState<Phase>('waiting');
  const [token, setToken] = useState<string | null>(null);
  const [draft, setDraft] = useState<Data | null>(null);
  const [theme, setTheme] = useState<Record<string, string> | null>(null);
  const [products, setProducts] = useState<Record<string, Product[]>>({});
  const [status, setStatus] = useState<Status>(IDLE);
  const [listening, setListening] = useState(false);
  const parentOrigin = useRef<string | null>(null);
  const requested = useRef(new Set<string>());

  const pageUrl = `/api/stores/${encodeURIComponent(storeId)}/pages/${encodeURIComponent(slug)}`;
  const themeUrl = `/api/stores/${encodeURIComponent(storeId)}/theme`;
  const publishUrl = `/api/stores/${encodeURIComponent(storeId)}/publish`;

  const postToParent = useCallback(
    (message: { type: 'storefront:ready' } | { type: 'storefront:resize'; height: number }) => {
      // Never '*': before auth we do not know which allowed origin embeds us, so each gets a targeted copy.
      for (const origin of parentOrigin.current ? [parentOrigin.current] : origins) {
        window.parent.postMessage(message, origin);
      }
    },
    [origins],
  );

  useEffect(() => {
    if (window.parent === window) {
      if (!devUserId) setPhase('no-parent');
      return;
    }
    const onMessage = (e: MessageEvent) => {
      if (e.source !== window.parent || !isAllowedParent(e.origin, origins)) return;
      const msg = e.data as { type?: unknown; token?: unknown } | null;
      if (!msg || msg.type !== 'storefront:auth' || typeof msg.token !== 'string' || !msg.token) return;
      parentOrigin.current = e.origin;
      setToken(msg.token);
    };
    window.addEventListener('message', onMessage);
    setListening(true);
    postToParent({ type: 'storefront:ready' });
    return () => {
      window.removeEventListener('message', onMessage);
      setListening(false);
    };
  }, [origins, postToParent, devUserId]);

  useEffect(() => {
    if (!devUserId) return;
    let cancelled = false;
    (async () => {
      const res = await fetch('/api/dev-token', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ userId: devUserId }),
      });
      const body = res.ok ? ((await res.json()) as { token?: unknown }) : null;
      if (cancelled) return;
      if (typeof body?.token !== 'string' || !body.token) throw new Error(`dev-token ${res.status}`);
      setToken(body.token);
    })().catch(() => {
      if (cancelled) return;
      setStatus({ kind: 'error', text: 'Не вдалося отримати dev-токен.' });
      setPhase('failed');
    });
    return () => {
      cancelled = true;
    };
  }, [devUserId]);

  useEffect(() => {
    if (phase === 'no-parent' || window.parent === window) return;
    const root = document.documentElement;
    let last = -1;
    const observer = new ResizeObserver(() => {
      if (root.scrollHeight === last) return;
      last = root.scrollHeight;
      postToParent({ type: 'storefront:resize', height: last });
    });
    observer.observe(root);
    return () => observer.disconnect();
  }, [phase, postToParent]);

  const ensureProducts = useCallback((data: Partial<Data>) => {
    for (const id of collectionIds(data)) {
      if (requested.current.has(id)) continue;
      requested.current.add(id);
      fetch(`/api/blocks/products?collectionId=${encodeURIComponent(id)}`, { cache: 'no-store' })
        .then((res) => (res.ok ? (res.json() as Promise<{ products: Product[] }>) : { products: [] }))
        .then(({ products: list }) => setProducts((prev) => ({ ...prev, [id]: list })))
        .catch(() => requested.current.delete(id));
    }
  }, []);

  useEffect(() => {
    if (!token || draft) return;
    let cancelled = false;
    setPhase('loading');
    (async () => {
      const res = await fetch(pageUrl, { headers: { authorization: `Bearer ${token}` }, cache: 'no-store' });
      if (cancelled) return;
      if (!res.ok) {
        setStatus({ kind: 'error', text: await errorText(res) });
        setPhase('failed');
        return;
      }
      const rev = (await res.json()) as Revision;
      // A failed theme read only costs the canvas its colours: the page itself still edits and saves.
      const themeRes = await fetch(themeUrl, { headers: { authorization: `Bearer ${token}` }, cache: 'no-store' }).catch(() => null);
      const themeBody = themeRes?.ok ? ((await themeRes.json().catch(() => null)) as { theme?: Record<string, string> } | null) : null;
      if (cancelled) return;
      setTheme(themeBody?.theme ?? null);
      ensureProducts(rev.data as Data);
      setDraft(rev.data as Data);
      setPhase('ready');
    })().catch(() => {
      if (cancelled) return;
      setStatus({ kind: 'error', text: 'Не вдалося завантажити чернетку.' });
      setPhase('failed');
    });
    return () => {
      cancelled = true;
    };
  }, [token, draft, pageUrl, themeUrl, ensureProducts]);

  const save = useCallback(
    async (data: Data): Promise<boolean> => {
      setStatus({ kind: 'busy', text: 'Зберігаємо…' });
      try {
        const res = await fetch(pageUrl, {
          method: 'PUT',
          headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
          body: JSON.stringify({ data: toPage(data), source: 'editor' }),
        });
        if (!res.ok) {
          setStatus({ kind: 'error', text: await errorText(res, toPage(data)) });
          return false;
        }
        setStatus({ kind: 'ok', text: 'Чернетку збережено' });
        return true;
      } catch {
        setStatus({ kind: 'error', text: 'Не вдалося зберегти чернетку.' });
        return false;
      }
    },
    [pageUrl, token],
  );

  const publish = useCallback(
    async (data: Data) => {
      if (!(await save(data))) return;
      setStatus({ kind: 'busy', text: 'Публікуємо…' });
      try {
        const res = await fetch(publishUrl, { method: 'POST', headers: { authorization: `Bearer ${token}` } });
        setStatus(res.ok ? { kind: 'ok', text: 'Опубліковано' } : { kind: 'error', text: await errorText(res) });
      } catch {
        setStatus({ kind: 'error', text: 'Не вдалося опублікувати.' });
      }
    },
    [save, publishUrl, token],
  );

  const config = useMemo(() => buildPuckConfig({ products: (id) => products[id] ?? [], editor: true }), [products]);

  const busy = status.kind === 'busy';
  const overrides = useMemo<Partial<Overrides>>(
    () => withCanvasFrame({
      headerActions: () => <HeaderActions onSave={save} onPublish={publish} busy={busy} />,
      drawerItem: DrawerCard,
    }),
    [save, publish, busy],
  );

  if (phase === 'no-parent') {
    return <p className={styles.notice}>Відкрийте редактор з Meta4: ця сторінка працює лише вбудованою в Meta4.</p>;
  }
  if (phase === 'waiting' || phase === 'loading') {
    return (
      // The waiting text is also in the server HTML; this marker only appears once the message listener is attached.
      <p className={styles.notice} data-bridge={listening ? 'listening' : undefined}>
        {phase === 'waiting' ? 'Очікуємо авторизацію від Meta4…' : 'Завантажуємо чернетку…'}
      </p>
    );
  }
  if (phase === 'failed' || !draft) {
    return (
      <p role="alert" className={styles.notice}>
        {status.text}
      </p>
    );
  }

  return (
    <CanvasTheme value={theme ?? {}}>
      <Puck
        config={config}
        data={draft}
        onPublish={save}
        onChange={ensureProducts}
        overrides={overrides}
        viewports={VIEWPORTS}
        ui={EDITOR_UI}
        headerTitle={`${storeId} / ${slug}`}
      />
      <p role={status.kind === 'error' ? 'alert' : 'status'} className={styles.status} data-kind={status.kind}>
        {status.text}
      </p>
    </CanvasTheme>
  );
}
