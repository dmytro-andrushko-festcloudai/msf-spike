import { validatePage } from '@poc/block-schema';
import { NotFoundError, type DataStore, type Job, type JobsApi } from '@poc/data';
import { DEFAULT_LOCALE } from '../http';
import { AgentAbortedError, AgentUnavailableError, runAgent, type AgentModel } from './index';
import type { SitePlan } from './site-plan';

/**
 * Runs of "create a site from a description". The registry is in memory, a PoC choice: it lives in the Node
 * process, so a restart loses the run list and an unfinished run stops where it was. The site and the drafts
 * the run wrote are in the data store and persist normally.
 *
 * Nothing here publishes (ADR 0008): the provision job publishes the untouched template once, and every page
 * the agent writes stays a draft until a person publishes through the normal route.
 */
export type StepStatus = 'pending' | 'running' | 'done' | 'failed' | 'skipped';
export type RunStatus = 'running' | 'done' | 'failed' | 'cancelled';

export interface SiteRunStep {
  name: string;
  status: StepStatus;
  error?: string;
}

export interface SiteRunPage {
  slug: string;
  status: 'pending' | 'running' | 'done' | 'failed' | 'skipped';
  error?: string;
}

export interface SiteRunView {
  id: string;
  status: RunStatus;
  steps: SiteRunStep[];
  plan: SitePlan;
  storeId?: string;
  pages: SiteRunPage[];
  /** Pages that failed validation after retries; the run still ends `done`. */
  warnings: string[];
  error?: string;
}

interface SiteRun extends SiteRunView {
  tenantId: string;
  controller: AbortController;
}

const MAX_RUNS = 200;
const g = globalThis as { __pocSiteRuns?: Map<string, SiteRun> };
const registry = () => (g.__pocSiteRuns ??= new Map());

const view = ({ tenantId: _t, controller: _c, ...rest }: SiteRun): SiteRunView => structuredClone(rest);

function remember(run: SiteRun): void {
  const runs = registry();
  runs.set(run.id, run);
  for (const [id, r] of runs) {
    if (runs.size <= MAX_RUNS) break;
    if (r.status !== 'running') runs.delete(id);
  }
}

/** A run of another tenant is not found: its id says nothing. */
export function getSiteRun(tenantId: string, runId: string): SiteRunView {
  const run = registry().get(runId);
  if (!run || run.tenantId !== tenantId) throw new NotFoundError('Run not found');
  return view(run);
}

export function cancelSiteRun(tenantId: string, runId: string): SiteRunView {
  const run = registry().get(runId);
  if (!run || run.tenantId !== tenantId) throw new NotFoundError('Run not found');
  if (run.status === 'running') run.controller.abort();
  return view(run);
}

export interface SiteRunDeps {
  data: DataStore;
  jobs: JobsApi;
  model: AgentModel;
  tenantId: string;
  actor: string;
  /** Called with the finished provision job, so cached public renders of the new store can be dropped. */
  onJob?(job: Job): void;
}

export function startSiteRun(deps: SiteRunDeps, plan: SitePlan): SiteRunView {
  const run: SiteRun = {
    id: crypto.randomUUID(),
    tenantId: deps.tenantId,
    controller: new AbortController(),
    status: 'running',
    plan,
    pages: plan.pages.map((p) => ({ slug: p.slug, status: 'pending' })),
    warnings: [],
    steps: [
      { name: 'plan', status: 'done' },
      { name: 'create_site', status: 'pending' },
      ...plan.pages.map((p) => ({ name: `generate_page:${p.slug}`, status: 'pending' as const })),
      { name: 'validate', status: 'pending' },
    ],
  };
  remember(run);
  void execute(run, deps).catch((e) => {
    console.error('[agent] site run crashed', e);
    run.status = 'failed';
    run.error = 'Internal error';
    skipPending(run);
  });
  return view(run);
}

const step = (run: SiteRun, name: string) => run.steps.find((s) => s.name === name)!;

function skipPending(run: SiteRun): void {
  for (const s of run.steps) if (s.status === 'pending' || s.status === 'running') s.status = 'skipped';
  for (const p of run.pages) if (p.status === 'pending' || p.status === 'running') p.status = 'skipped';
}

function issueText(issues: { path: string; message: string }[]): string {
  return issues.slice(0, 3).map((i) => (i.path ? `${i.path}: ${i.message}` : i.message)).join('; ');
}

async function execute(run: SiteRun, deps: SiteRunDeps): Promise<void> {
  const { data, jobs, model, tenantId, actor } = deps;
  const { plan } = run;
  const { signal } = run.controller;
  const cancelled = () => {
    if (!signal.aborted) return false;
    run.status = 'cancelled';
    skipPending(run);
    return true;
  };
  const fail = (s: SiteRunStep, error: string) => {
    s.status = 'failed';
    s.error = error;
    run.status = 'failed';
    run.error = error;
    skipPending(run);
  };

  if (cancelled()) return;
  const create = step(run, 'create_site');
  create.status = 'running';
  try {
    const job = await jobs.start(tenantId, {
      name: plan.name,
      subdomain: plan.subdomain,
      templateId: plan.templateId!,
      createdBy: actor,
    });
    run.storeId = job.storeId;
    try {
      deps.onJob?.(job);
    } catch {
      // Cache invalidation is best effort: outside a request scope it may throw, and the site exists either way.
    }
    if (job.status !== 'done') {
      return fail(create, job.steps.find((s) => s.status === 'failed')?.error ?? 'Не вдалося створити сайт');
    }
  } catch (e) {
    return fail(create, e instanceof Error ? e.message : 'Не вдалося створити сайт');
  }
  create.status = 'done';
  const storeId = run.storeId!;
  const generated: string[] = [];

  for (const page of plan.pages) {
    if (cancelled()) return;
    const s = step(run, `generate_page:${page.slug}`);
    const state = run.pages.find((p) => p.slug === page.slug)!;
    s.status = 'running';
    state.status = 'running';
    try {
      const prompt = [
        `Site: ${plan.name}`,
        `Other pages: ${plan.pages.filter((p) => p.slug !== page.slug).map((p) => p.title).join(', ') || 'none'}`,
        `Page: ${page.title} (/${page.slug})`,
        `Page brief: ${page.brief}`,
      ].join('\n');
      const result = await runAgent(model, prompt, { signal });
      if (!result.ok) {
        s.status = 'failed';
        state.status = 'failed';
        s.error = state.error = issueText(result.issues);
        run.warnings.push(`Сторінка «${page.slug}»: ${s.error}`);
        continue;
      }
      await data.pages.getDraft(tenantId, storeId, page.slug, DEFAULT_LOCALE).catch(async (e: unknown) => {
        if (!(e instanceof NotFoundError)) throw e;
        await data.pages.create(tenantId, storeId, { slug: page.slug, locale: DEFAULT_LOCALE, title: page.title }, actor);
      });
      await data.pages.saveDraft(tenantId, storeId, page.slug, DEFAULT_LOCALE, result.data, 'agent_generated', actor);
      generated.push(page.slug);
      s.status = 'done';
      state.status = 'done';
    } catch (e) {
      if (e instanceof AgentAbortedError) {
        cancelled();
        return;
      }
      const message = e instanceof AgentUnavailableError ? e.message : 'Не вдалося створити сторінку';
      if (!(e instanceof AgentUnavailableError)) console.error('[agent] page step failed', e);
      state.status = 'failed';
      return fail(s, message);
    }
  }

  if (cancelled()) return;
  const check = step(run, 'validate');
  check.status = 'running';
  for (const slug of generated) {
    const draft = await data.pages.getDraft(tenantId, storeId, slug, DEFAULT_LOCALE);
    const v = validatePage(draft.data);
    if (!v.ok) {
      const state = run.pages.find((p) => p.slug === slug)!;
      state.status = 'failed';
      state.error = issueText(v.issues);
      run.warnings.push(`Сторінка «${slug}»: ${state.error}`);
    }
  }
  check.status = 'done';
  run.status = 'done';
}
