export interface PageIssue {
  path: string;
  message: string;
}

type Node = { type?: unknown; props?: Record<string, unknown> };

// content.1.props.children.0.props.customCss -> "Block 2 (Stack) → Block 1 (Text)"; undefined when a node is missing.
function readablePath(path: string, data: unknown): string | undefined {
  const parts = path.split('.');
  if (parts[0] !== 'content') return undefined;
  let level: unknown = (data as { content?: unknown } | null)?.content;
  const labels: string[] = [];
  let i = 1;
  for (;;) {
    const index = Number(parts[i]);
    const node = Array.isArray(level) && Number.isInteger(index) ? (level[index] as Node | undefined) : undefined;
    if (!node || typeof node.type !== 'string') return undefined;
    labels.push(`Block ${index + 1} (${node.type})`);
    if (parts[i + 1] === 'props' && ['children', 'media'].includes(parts[i + 2]!) && parts[i + 3] !== undefined && Number.isInteger(Number(parts[i + 3]))) {
      level = node.props?.[parts[i + 2]!];
      i += 3;
      continue;
    }
    return labels.join(' → ');
  }
}

/** The first validation issue with the block it belongs to, and how many more there are. */
export function formatIssues(issues: PageIssue[], data: unknown): string {
  const first = issues[0];
  if (!first) return '';
  const where = first.path ? (readablePath(first.path, data) ?? first.path) : '';
  const text = where ? `${where}: ${first.message}` : first.message;
  return issues.length > 1 ? `${text} and ${issues.length - 1} more` : text;
}
