import { SUBMISSION_STATUSES, type DataStore, type FormSubmission, type SubmissionStatus } from '@msf/data';
import { BadRequest, handle, json, noContent } from './http';

const CSV_PAGE = 200;

const isStatus = (v: unknown): v is SubmissionStatus => typeof v === 'string' && (SUBMISSION_STATUSES as readonly string[]).includes(v);

function formKeyOf(url: URL): string {
  const key = url.searchParams.get('formKey');
  if (!key) throw new BadRequest('Choose a form');
  return key;
}

function numberParam(url: URL, name: string): number | undefined {
  const raw = url.searchParams.get(name);
  if (raw === null) return undefined;
  if (!/^\d{1,6}$/.test(raw)) throw new BadRequest(`Invalid ${name}`);
  return Number(raw);
}

// The data layer refuses anything but `true`, so an unconfirmed request is passed on as it is.
const confirmed = (url: URL) => (url.searchParams.get('confirm') === 'true') as true;

// A cell that starts with one of these is read as a formula by a spreadsheet.
const FORMULA_START = /^[=+\-@\t\r]/;

function cell(value: string): string {
  const safe = FORMULA_START.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function csvOf(items: Pick<FormSubmission, 'createdAt' | 'status' | 'content'>[]): string {
  const columns: string[] = [];
  for (const item of items) for (const name of Object.keys(item.content)) if (!columns.includes(name)) columns.push(name);
  const lines = [['Received', 'Status', ...columns].map(cell).join(',')];
  for (const item of items) {
    const content = item.content as Record<string, unknown>;
    lines.push([item.createdAt, item.status, ...columns.map((name) => String(content[name] ?? ''))].map(cell).join(','));
  }
  return `﻿${lines.join('\r\n')}\r\n`;
}

export const listForms = (data: DataStore, tenantId: string, storeId: string, url: URL): Promise<Response> =>
  handle(async () => {
    const status = url.searchParams.get('status');
    if (status !== null && !isStatus(status)) throw new BadRequest('Choose New, Read, Archived or Spam');
    const result = await data.forms.list(tenantId, storeId, {
      formKey: url.searchParams.get('formKey') ?? undefined,
      status: status ?? undefined,
      limit: numberParam(url, 'limit'),
      offset: numberParam(url, 'offset'),
    });
    return json(result);
  });

export const setStatusOf = (data: DataStore, tenantId: string, storeId: string, id: string, body: Record<string, unknown>): Promise<Response> =>
  handle(async () => {
    if (!isStatus(body.status)) throw new BadRequest('Choose New, Read, Archived or Spam');
    return json(await data.forms.setStatus(tenantId, storeId, id, body.status));
  });

export const exportForm = (data: DataStore, tenantId: string, storeId: string, url: URL): Promise<Response> =>
  handle(async () => {
    const formKey = formKeyOf(url);
    const items: FormSubmission[] = [];
    for (let offset = 0; ; offset += CSV_PAGE) {
      const page = await data.forms.list(tenantId, storeId, { formKey, limit: CSV_PAGE, offset });
      items.push(...page.items);
      if (offset + CSV_PAGE >= page.total) break;
    }
    const name = formKey.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 60) || 'messages';
    return new Response(csvOf(items.reverse()), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${name}.csv"`,
        'Cache-Control': 'no-store',
      },
    });
  });

export const removeOne = (data: DataStore, tenantId: string, storeId: string, id: string, url: URL): Promise<Response> =>
  handle(async () => {
    await data.forms.remove(tenantId, storeId, id, confirmed(url));
    return noContent();
  });

export const removeAllOf = (data: DataStore, tenantId: string, storeId: string, url: URL): Promise<Response> =>
  handle(async () => {
    await data.forms.removeForm(tenantId, storeId, formKeyOf(url), confirmed(url));
    return noContent();
  });
