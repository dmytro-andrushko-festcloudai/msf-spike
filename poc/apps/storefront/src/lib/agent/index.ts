import { blocksJsonSchema, validatePage, type PageData, type ValidationIssue } from '@poc/block-schema';
import { AgentUnavailableError, claudeCliAgentModel } from './claude-cli-model';
import { claudeAgentModel } from './claude-model';
import { mockAgentModel } from './mock-model';

export interface AgentModel {
  generate(input: {
    prompt: string;
    blocks: Record<string, object>;
    feedback?: ValidationIssue[];
  }): Promise<unknown>;
}

export type AgentResult =
  | { ok: true; data: PageData; attempts: number }
  | { ok: false; issues: ValidationIssue[]; attempts: number };

const MAX_FEEDBACK_ISSUES = 20;
const MAX_ISSUE_TEXT = 200;

function boundIssues(issues: ValidationIssue[]): ValidationIssue[] {
  return issues.slice(0, MAX_FEEDBACK_ISSUES).map((i) => ({
    path: i.path.slice(0, MAX_ISSUE_TEXT),
    message: i.message.slice(0, MAX_ISSUE_TEXT),
  }));
}

export async function runAgent(
  model: AgentModel,
  prompt: string,
  opts: { maxRetries?: number } = {},
): Promise<AgentResult> {
  const maxAttempts = (opts.maxRetries ?? 2) + 1;
  const blocks = blocksJsonSchema();
  let feedback: ValidationIssue[] | undefined;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    let issues: ValidationIssue[];
    try {
      const raw = await model.generate({ prompt, blocks, feedback });
      const v = validatePage(raw);
      if (v.ok && v.data.content.length === 0) {
        issues = [{ path: 'content', message: 'Сторінка має містити хоча б один блок' }];
      } else if (v.ok) {
        return { ok: true, data: v.data, attempts: attempt };
      } else {
        issues = v.issues;
      }
    } catch (e) {
      if (e instanceof AgentUnavailableError) throw e;
      issues = [{ path: '', message: 'Модель не повернула коректну відповідь' }];
    }
    feedback = boundIssues(issues);
    if (attempt === maxAttempts) return { ok: false, issues: feedback, attempts: attempt };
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

export { mockAgentModel, claudeAgentModel, claudeCliAgentModel, AgentUnavailableError };
