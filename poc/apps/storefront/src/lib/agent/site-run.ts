import { validatePage, type PageData, contrastRatio, parseColor } from '@msf/block-schema';
import { ConflictError, DEFAULT_THEME_COLORS, NotFoundError, ValidationError, MAX_THEME_KEYS, PLATFORM_TENANT, themeEntryError, type DataStore, type Job, type JobsApi } from '@msf/data';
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
/** `planned`: the plan is shown and nothing is created until `startSiteRun`. */
export type RunStatus = 'planned' | 'running' | 'done' | 'failed' | 'cancelled';

export interface SiteRunStep {
  name: string;
  status: StepStatus;
  error?: string;
}

export interface SiteRunPage {
  slug: string;
  title: string;
  /** `draft`: the agent wrote the draft; `failed` or `skipped`: the page keeps what it had before (the template's page or an empty one). */
  status: 'pending' | 'running' | 'draft' | 'failed' | 'skipped';
  error?: string;
}

export interface SiteRunView {
  id: string;
  status: RunStatus;
  steps: SiteRunStep[];
  plan: SitePlan;
  storeId?: string;
  pages: SiteRunPage[];
  /**
   * Pages without an agent draft, colours that were not applied (`Colour <key> ignored: <reason>`), low contrast
   * (`Low contrast: <pair> <ratio>:1`, colours still applied) and SEO that was not applied (`SEO settings ignored:
   * <reason>`). A failed page does not fail the run, even `home`: the site exists with the template's page.
   * Colours and SEO never fail it.
   */
  warnings: string[];
  error?: string;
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

interface SiteRun extends SiteRunView {
  tenantId: string;
  controller: AbortController;
  deps: SiteRunDeps;
  createdAt: number;
}

/** More runs than this per tenant (planned or running, plans still being made included) answer 429. */
export const MAX_ACTIVE_RUNS = 3;
/** A plan nobody started is dropped after this long. */
export const PLAN_TTL_MS = 30 * 60_000;
const MAX_RUNS = 200;
export const TOO_MANY_RUNS = 'Too many active runs: wait for them to finish or cancel earlier ones (at most 3)';
export const PLAN_EXPIRED = 'The plan has expired, make a new one';

export class TooManyRunsError extends Error {}

const g = globalThis as { __pocSiteRuns?: Map<string, SiteRun>; __pocSitePlanning?: Map<string, number> };
const registry = () => (g.__pocSiteRuns ??= new Map());
const planning = () => (g.__pocSitePlanning ??= new Map());

const view = ({ tenantId: _t, controller: _c, deps: _d, createdAt: _a, ...rest }: SiteRun): SiteRunView => structuredClone(rest);

function expire(): void {
  const now = Date.now();
  for (const run of registry().values()) {
    if (run.status === 'planned' && now - run.createdAt >= PLAN_TTL_MS) {
      run.status = 'cancelled';
      run.error = PLAN_EXPIRED;
      skipPending(run);
    }
  }
}

function remember(run: SiteRun): void {
  const runs = registry();
  runs.set(run.id, run);
  for (const [id, r] of runs) {
    if (runs.size <= MAX_RUNS) break;
    if (r.status !== 'running' && r.status !== 'planned') runs.delete(id);
  }
}

function active(tenantId: string): number {
  expire();
  let n = planning().get(tenantId) ?? 0;
  for (const r of registry().values()) if (r.tenantId === tenantId && (r.status === 'running' || r.status === 'planned')) n++;
  return n;
}

/** Takes a slot for a plan that is being made (it takes a CLI call), so parallel requests cannot pass the cap together. Call the result when planning ends. */
export function reserveSiteRunSlot(tenantId: string): () => void {
  if (active(tenantId) >= MAX_ACTIVE_RUNS) throw new TooManyRunsError(TOO_MANY_RUNS);
  planning().set(tenantId, (planning().get(tenantId) ?? 0) + 1);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const left = (planning().get(tenantId) ?? 1) - 1;
    if (left > 0) planning().set(tenantId, left);
    else planning().delete(tenantId);
  };
}

function owned(tenantId: string, runId: string): SiteRun {
  expire();
  const run = registry().get(runId);
  if (!run || run.tenantId !== tenantId) throw new NotFoundError('Run not found');
  return run;
}

/** A run of another tenant is not found: its id says nothing. */
export function getSiteRun(tenantId: string, runId: string): SiteRunView {
  return view(owned(tenantId, runId));
}

export function cancelSiteRun(tenantId: string, runId: string): SiteRunView {
  const run = owned(tenantId, runId);
  if (run.status === 'running') run.controller.abort();
  else if (run.status === 'planned') {
    run.status = 'cancelled';
    skipPending(run);
  }
  return view(run);
}

/** Registers a plan for confirmation. Nothing is created and no model is called until `startSiteRun`. */
export function planSiteRun(deps: SiteRunDeps, plan: SitePlan): SiteRunView {
  const run: SiteRun = {
    id: crypto.randomUUID(),
    tenantId: deps.tenantId,
    controller: new AbortController(),
    deps,
    createdAt: Date.now(),
    status: 'planned',
    plan,
    pages: plan.pages.map((p) => ({ slug: p.slug, title: p.title, status: 'pending' })),
    warnings: [],
    steps: [
      { name: 'plan', status: 'done' },
      { name: 'create_site', status: 'pending' },
      { name: 'apply_theme', status: 'pending' },
      { name: 'apply_settings', status: 'pending' },
      ...plan.pages.map((p) => ({ name: `generate_page:${p.slug}`, status: 'pending' as const })),
      { name: 'validate', status: 'pending' },
    ],
  };
  remember(run);
  return view(run);
}

/** Starts the background steps of a planned run; a run that already started, finished or was cancelled answers 409. */
export function startSiteRun(tenantId: string, runId: string): SiteRunView {
  const run = owned(tenantId, runId);
  if (run.status !== 'planned') throw new ConflictError('Run already started or cancelled');
  run.status = 'running';
  void execute(run, run.deps).catch((e) => {
    console.error('[agent] site run crashed', e);
    run.status = 'failed';
    run.error = 'Internal error';
    skipPending(run);
  });
  return view(run);
}

type ColorKey = keyof typeof DEFAULT_THEME_COLORS;
const CONTRAST_PAIRS: [ColorKey, ColorKey, number][] = [['text', 'bg', 4.5], ['primary', 'bg', 3], ['secondary', 'bg', 3]];

function measure(a: string, b: string): number | undefined {
  const x = parseColor(a);
  const y = parseColor(b);
  return x && y ? contrastRatio(x, y) : undefined;
}

const step = (run: SiteRun, name: string) => run.steps.find((s) => s.name === name)!;

function skipPending(run: SiteRun): void {
  for (const s of run.steps) if (s.status === 'pending' || s.status === 'running') s.status = 'skipped';
  for (const p of run.pages) if (p.status === 'pending' || p.status === 'running') p.status = 'skipped';
}

function pageWarning(slug: string, error: string): string {
  const tail = slug === 'home' ? ' The home page stays as in the template.' : '';
  return `Page "${slug}": ${error}.${tail}`;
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
    // A shop starts with the catalog its template shows.
    const [shown] = await data.shop.products(PLATFORM_TENANT, plan.templateId!);
    const job = await jobs.start(tenantId, {
      name: plan.name,
      subdomain: plan.subdomain,
      templateId: plan.templateId!,
      ...(shown?.catalogId ? { catalogId: shown.catalogId } : {}),
      createdBy: actor,
    });
    run.storeId = job.storeId;
    try {
      deps.onJob?.(job);
    } catch {
      // Cache invalidation is best effort: outside a request scope it may throw, and the site exists either way.
    }
    if (job.status !== 'done') {
      return fail(create, job.steps.find((s) => s.status === 'failed')?.error ?? 'Could not create the site');
    }
  } catch (e) {
    return fail(create, e instanceof Error ? e.message : 'Could not create the site');
  }
  create.status = 'done';
  const storeId = run.storeId!;

  if (cancelled()) return;
  const themeStep = step(run, 'apply_theme');
  themeStep.status = 'running';
  const colors: Record<string, string> = {};
  for (const [key, value] of Object.entries(plan.colors ?? {})) {
    const reason = themeEntryError(key, value);
    if (reason) run.warnings.push(`Colour ${key} ignored: ${reason}`);
    else colors[key] = value;
  }
  const existing = Object.keys(colors).length === 0 ? {} : (await data.stores.get(tenantId, storeId)).theme;
  if (Object.keys(colors).length === 0) {
    themeStep.status = 'skipped';
  } else if (Object.keys({ ...existing, ...colors }).length > MAX_THEME_KEYS) {
    themeStep.status = 'skipped';
    run.warnings.push(`Colours ignored: the theme would have more than ${MAX_THEME_KEYS} keys`);
  } else {
    try {
      // Merged over the template's theme: the plan names a few colours, not the whole palette.
      await data.stores.updateTheme(tenantId, storeId, colors, actor, { merge: true });
      themeStep.status = 'done';
    } catch (e) {
      console.error('[agent] theme step failed', e);
      themeStep.status = 'failed';
      themeStep.error = 'Could not apply the colours';
      run.warnings.push(themeStep.error);
    }
    if (themeStep.status === 'done') {
      // Only a warning: the colours are applied whatever happens here.
      try {
        const theme = (await data.stores.get(tenantId, storeId)).theme;
        for (const [fg, bg, min] of CONTRAST_PAIRS) {
          // A pair the plan did not touch is the template's own choice, not the agent's.
          if (!(fg in colors) && !(bg in colors)) continue;
          const ratio = measure(theme[fg] ?? DEFAULT_THEME_COLORS[fg], theme[bg] ?? DEFAULT_THEME_COLORS[bg]);
          if (ratio !== undefined && ratio < min) run.warnings.push(`Low contrast: ${fg} on ${bg} ${(Math.floor(ratio * 100) / 100).toFixed(2)}:1`);
        }
      } catch (e) {
        console.error('[agent] contrast check failed', e);
      }
    }
  }

  if (cancelled()) return;
  const settingsStep = step(run, 'apply_settings');
  if (!plan.seo) {
    settingsStep.status = 'skipped';
  } else {
    settingsStep.status = 'running';
    try {
      await data.stores.updateSettings(tenantId, storeId, { seo: plan.seo }, actor);
      settingsStep.status = 'done';
    } catch (e) {
      console.error('[agent] settings step failed', e);
      settingsStep.status = 'failed';
      settingsStep.error = e instanceof ValidationError ? e.message : 'Could not apply the SEO settings';
      run.warnings.push(`SEO settings ignored: ${settingsStep.error}`);
    }
  }

  const generated: string[] = [];
  const previous = new Map<string, PageData>();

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
        run.warnings.push(pageWarning(page.slug, s.error));
        continue;
      }
      const before = await data.pages.getDraft(tenantId, storeId, page.slug, DEFAULT_LOCALE).catch(async (e: unknown) => {
        if (!(e instanceof NotFoundError)) throw e;
        await data.pages.create(tenantId, storeId, { slug: page.slug, locale: DEFAULT_LOCALE, title: page.title }, actor);
        return data.pages.getDraft(tenantId, storeId, page.slug, DEFAULT_LOCALE);
      });
      previous.set(page.slug, before.data);
      await data.pages.saveDraft(tenantId, storeId, page.slug, DEFAULT_LOCALE, result.data, 'agent_generated', actor, {
        setsLayout: page.slug === 'home',
      });
      // The template may open on another page; a generated site opens on its generated home.
      if (page.slug === 'home') await data.pages.setHome(tenantId, storeId, page.slug, actor);
      generated.push(page.slug);
      s.status = 'done';
      state.status = 'draft';
    } catch (e) {
      if (e instanceof AgentAbortedError) {
        cancelled();
        return;
      }
      const message = e instanceof AgentUnavailableError ? e.message : 'Could not create the page';
      if (!(e instanceof AgentUnavailableError)) console.error('[agent] page step failed', e);
      state.status = 'failed';
      return fail(s, message);
    }
  }

  if (cancelled()) return;
  const check = step(run, 'validate');
  check.status = 'running';
  const invalid: string[] = [];
  for (const slug of generated) {
    const draft = await data.pages.getDraft(tenantId, storeId, slug, DEFAULT_LOCALE);
    const v = validatePage(draft.data);
    if (!v.ok) {
      const state = run.pages.find((p) => p.slug === slug)!;
      state.status = 'failed';
      state.error = issueText(v.issues);
      const gen = step(run, `generate_page:${slug}`);
      gen.status = 'failed';
      gen.error = state.error;
      // The stored draft failed the check: put back what the page had, so a failed page never keeps agent data.
      await data.pages.saveDraft(tenantId, storeId, slug, DEFAULT_LOCALE, previous.get(slug)!, 'restore', actor);
      run.warnings.push(pageWarning(slug, state.error));
      invalid.push(slug);
    }
  }
  check.status = invalid.length > 0 ? 'failed' : 'done';
  if (invalid.length > 0) check.error = `Failed validation: ${invalid.join(', ')}`;
  run.status = 'done';
}
