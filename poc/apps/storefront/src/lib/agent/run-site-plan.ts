import type { ValidationIssue } from '@poc/block-schema';
import { AgentAbortedError, AgentUnavailableError, type AgentModel } from './index';
import { TAKEN_SUBDOMAIN_MESSAGE, validatePlannerAnswer, type PlanContext, type SitePlan } from './site-plan';

export type SitePlanResult =
  | { ok: true; plan: SitePlan; attempts: number }
  | { ok: true; clarify: string; attempts: number }
  | { ok: false; issues: ValidationIssue[]; attempts: number; subdomainTaken: boolean };

const MAX_FEEDBACK_ISSUES = 20;
const MAX_ISSUE_TEXT = 200;
const DEFAULT_BUDGET_MS = 150_000;
const MIN_ATTEMPT_MS = 250;
const NO_PLANNER = 'Ця модель агента не вміє планувати сайти';

const bound = (issues: ValidationIssue[]) =>
  issues.slice(0, MAX_FEEDBACK_ISSUES).map((i) => ({ path: i.path.slice(0, MAX_ISSUE_TEXT), message: i.message.slice(0, MAX_ISSUE_TEXT) }));

const onlyTaken = (issues: ValidationIssue[]) => issues.length > 0 && issues.every((i) => i.message === TAKEN_SUBDOMAIN_MESSAGE);

/**
 * Plan, validate, retry with the issues as feedback, like `runAgent`. A taken subdomain gets one retry only:
 * if the model proposes another taken one the caller answers 409.
 */
export async function runSitePlan(
  model: AgentModel,
  prompt: string,
  ctx: PlanContext,
  opts: { maxRetries?: number; budgetMs?: number; signal?: AbortSignal } = {},
): Promise<SitePlanResult> {
  if (!model.plan) throw new AgentUnavailableError(NO_PLANNER);
  const maxAttempts = (opts.maxRetries ?? 2) + 1;
  const deadline = Date.now() + (opts.budgetMs ?? DEFAULT_BUDGET_MS);
  const { signal } = opts;
  let feedback: ValidationIssue[] | undefined;
  let takenSeen = false;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const remaining = deadline - Date.now();
    if (attempt > 1 && remaining < MIN_ATTEMPT_MS) break;
    if (signal?.aborted) throw new AgentAbortedError('Agent run aborted');
    let issues: ValidationIssue[];
    try {
      const raw = await model.plan({ prompt, templates: ctx.templates, feedback, signal, timeoutMs: remaining });
      if (signal?.aborted) throw new AgentAbortedError('Agent run aborted');
      const v = await validatePlannerAnswer(raw, ctx);
      if (v.ok) return 'clarify' in v ? { ok: true, clarify: v.clarify, attempts: attempt } : { ok: true, plan: v.data, attempts: attempt };
      issues = v.issues;
    } catch (e) {
      if (e instanceof AgentUnavailableError || e instanceof AgentAbortedError) throw e;
      if (signal?.aborted) throw new AgentAbortedError('Agent run aborted');
      issues = [{ path: '', message: 'Модель не повернула коректний план' }];
    }
    feedback = bound(issues);
    if (onlyTaken(feedback)) {
      if (takenSeen) return { ok: false, issues: feedback, attempts: attempt, subdomainTaken: true };
      takenSeen = true;
    }
    if (attempt === maxAttempts) return { ok: false, issues: feedback, attempts: attempt, subdomainTaken: onlyTaken(feedback) };
  }
  return { ok: false, issues: feedback ?? [], attempts: maxAttempts, subdomainTaken: false };
}
