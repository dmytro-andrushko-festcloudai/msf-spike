import { blocksJsonSchema, validatePage, type PageData, type ValidationIssue } from '@poc/block-schema';
import { AgentUnavailableError, claudeCliAgentModel } from './claude-cli-model';
import { claudeAgentModel } from './claude-model';
import { MAX_PAGE_DESCRIPTION, MAX_PAGE_TITLE } from './page-schema';
import { mockAgentModel } from './mock-model';

export interface AgentModel {
  generate(input: {
    prompt: string;
    blocks: Record<string, object>;
    feedback?: ValidationIssue[];
    signal?: AbortSignal;
    /** Time left in the run's budget; a model that can bound its own call should not exceed it. */
    timeoutMs?: number;
  }): Promise<unknown>;
  /** Proposes a site (name, subdomain, template, pages) from a description; the answer is validated by `runSitePlan`. */
  plan?(input: {
    prompt: string;
    templates: { id: string; name: string; serveType: string }[];
    feedback?: ValidationIssue[];
    signal?: AbortSignal;
    timeoutMs?: number;
  }): Promise<unknown>;
}

// Counted in code points, so a surrogate pair is never cut in half.
const clamp = (s: string, max: number) => {
  const chars = [...s];
  return chars.length <= max ? s : chars.slice(0, max).join('').trim();
};

function clampRoot(data: PageData): PageData {
  const { title, description } = data.root.props;
  return {
    ...data,
    root: {
      props: {
        ...data.root.props,
        ...(title !== undefined ? { title: clamp(title, MAX_PAGE_TITLE) } : {}),
        ...(description !== undefined ? { description: clamp(description, MAX_PAGE_DESCRIPTION) } : {}),
      },
    },
  };
}

export class AgentAbortedError extends Error {}

export type AgentResult =
  | { ok: true; data: PageData; attempts: number }
  | { ok: false; issues: ValidationIssue[]; attempts: number };

const MAX_FEEDBACK_ISSUES = 20;
const MAX_ISSUE_TEXT = 200;
const DEFAULT_BUDGET_MS = 150_000;
// A retry with less time than this left cannot produce a page, so the run stops instead.
const MIN_ATTEMPT_MS = 250;
const OUT_OF_TIME: ValidationIssue = { path: '', message: 'Вичерпано час на генерацію' };

function budgetFromEnv(): number {
  const v = Number(process.env.AGENT_TIMEOUT_MS);
  return Number.isFinite(v) && v > 0 ? v : DEFAULT_BUDGET_MS;
}

function boundIssues(issues: ValidationIssue[]): ValidationIssue[] {
  return issues.slice(0, MAX_FEEDBACK_ISSUES).map((i) => ({
    path: i.path.slice(0, MAX_ISSUE_TEXT),
    message: i.message.slice(0, MAX_ISSUE_TEXT),
  }));
}

export async function runAgent(
  model: AgentModel,
  prompt: string,
  opts: { maxRetries?: number; budgetMs?: number; signal?: AbortSignal } = {},
): Promise<AgentResult> {
  const maxAttempts = (opts.maxRetries ?? 2) + 1;
  const deadline = Date.now() + (opts.budgetMs ?? budgetFromEnv());
  const { signal } = opts;
  const blocks = blocksJsonSchema();
  let feedback: ValidationIssue[] | undefined;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const remaining = deadline - Date.now();
    if (attempt > 1 && remaining < MIN_ATTEMPT_MS) {
      return { ok: false, issues: [...(feedback ?? []), OUT_OF_TIME], attempts: attempt - 1 };
    }
    if (signal?.aborted) throw new AgentAbortedError('Agent run aborted');
    let issues: ValidationIssue[];
    try {
      const raw = await model.generate({ prompt, blocks, feedback, signal, timeoutMs: remaining });
      if (signal?.aborted) throw new AgentAbortedError('Agent run aborted');
      const v = validatePage(raw);
      if (v.ok && v.data.content.length === 0) {
        issues = [{ path: 'content', message: 'Сторінка має містити хоча б один блок' }];
      } else if (v.ok) {
        return { ok: true, data: clampRoot(v.data), attempts: attempt };
      } else {
        issues = v.issues;
      }
    } catch (e) {
      if (e instanceof AgentUnavailableError || e instanceof AgentAbortedError) throw e;
      if (signal?.aborted) throw new AgentAbortedError('Agent run aborted');
      issues = [{ path: '', message: 'Модель не повернула коректну відповідь' }];
    }
    feedback = boundIssues(issues);
    if (attempt === maxAttempts) return { ok: false, issues: feedback, attempts: attempt };
    if (deadline - Date.now() < MIN_ATTEMPT_MS) return { ok: false, issues: [...feedback, OUT_OF_TIME], attempts: attempt };
  }
  return { ok: false, issues: feedback ?? [], attempts: maxAttempts };
}

let override: AgentModel | undefined;

/** Test hook; refuses to run outside NODE_ENV=test so production always picks by environment. */
export function setAgentModelForTests(model: AgentModel | undefined): void {
  if (process.env.NODE_ENV !== 'test') throw new Error('setAgentModelForTests is test-only');
  override = model;
}

export function getAgentModel(): AgentModel {
  if (override) return override;
  if (process.env.USE_CLAUDE_CLI === '1') return claudeCliAgentModel({ bin: process.env.CLAUDE_CLI_BIN || 'claude' });
  const key = process.env.ANTHROPIC_API_KEY;
  return key ? claudeAgentModel(key) : mockAgentModel;
}

export { planSiteRun, startSiteRun, getSiteRun, cancelSiteRun, reserveSiteRunSlot, TooManyRunsError } from './site-run';
export type { SiteRunView } from './site-run';
export { runSitePlan } from './run-site-plan';
export type { SitePlanResult } from './run-site-plan';
export type { SitePlan, PlanContext, PlanTemplate } from './site-plan';
export { mockAgentModel, claudeAgentModel, claudeCliAgentModel, AgentUnavailableError };
