import { walkNodes, type PageData, type ValidationIssue } from '@msf/block-schema';

export const DEFAULT_FORM_NAME = 'Contact form';

export interface SiteForm {
  id: string;
  name: string;
}

const same = (name: string) => name.trim().toLowerCase();

/** Every Form block of a page, in the order of the page. */
export function formsOf(data: PageData): (SiteForm & { path: string })[] {
  const out: (SiteForm & { path: string })[] = [];
  walkNodes(data.content, (node, info) => {
    if (node.type !== 'Form') return;
    const { id, displayName } = node.props as { id?: unknown; displayName?: unknown };
    out.push({ id: typeof id === 'string' ? id : '', name: typeof displayName === 'string' ? displayName : '', path: info.path });
  });
  return out;
}

/** "Contact form", then "Contact form 2"...: the first one nobody on the site uses. */
export function freeFormName(taken: Iterable<string>, base = DEFAULT_FORM_NAME): string {
  const used = new Set([...taken].map(same));
  let name = base;
  for (let n = 2; used.has(same(name)); n++) name = `${base} ${n}`;
  return name;
}

/**
 * A name for each form of the page that has none, and a new form that came with the stock name when another form
 * already has it, so adding a second contact form works without setup. Changes the page in place.
 */
export function nameBlankForms(data: PageData, before: PageData | undefined, others: SiteForm[]): void {
  const old = new Set((before ? formsOf(before) : []).map((f) => f.id));
  let index = -1;
  walkNodes(data.content, (node) => {
    if (node.type !== 'Form') return;
    index++;
    const props = node.props as { id?: unknown; displayName?: unknown };
    const name = typeof props.displayName === 'string' ? props.displayName.trim() : '';
    const taken = [...others, ...formsOf(data).filter((_, i) => i !== index)].map((f) => f.name);
    const stockClash = name === DEFAULT_FORM_NAME && !old.has(String(props.id)) && taken.some((n) => same(n) === same(name));
    if (name === '' || stockClash) props.displayName = freeFormName(taken);
  });
}

const messageFor = (name: string) =>
  `Another form on this site is already called "${name.trim()}". Give each form its own name so you can tell the answers apart.`;

/**
 * A form may not take the name of another form of the same site and language, nor the id of a form on another page.
 * A form that the page already had with that name and id is left alone, so a site that has duplicates keeps working
 * and is only stopped when a name is changed to a taken one or a form is added.
 */
export function formNameIssues(data: PageData, before: PageData | undefined, others: SiteForm[]): ValidationIssue[] {
  const was = new Map((before ? formsOf(before) : []).map((f) => [f.id, same(f.name)]));
  const seen = new Set(others.map((f) => same(f.name)));
  const ids = new Set(others.map((f) => f.id));
  const issues: ValidationIssue[] = [];
  for (const form of formsOf(data)) {
    const known = was.has(form.id);
    const key = same(form.name);
    if (key !== '' && seen.has(key) && !(known && was.get(form.id) === key)) {
      issues.push({ path: `${form.path}.props.displayName`, message: messageFor(form.name) });
    }
    if (form.id !== '' && ids.has(form.id) && !known) {
      issues.push({ path: `${form.path}.props.id`, message: 'This form is a copy of another form on this site. Add a new form from the block list instead.' });
    }
    seen.add(key);
    ids.add(form.id);
  }
  return issues;
}
