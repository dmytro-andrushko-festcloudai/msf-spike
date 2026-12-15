import type { PageNode, ValidationIssue } from '@msf/block-schema';
import { ValidationError } from './errors';
import type { FormField, FormSpec, FormSubmissionMetadata, FormValues } from './types';

/** A message is kept this long, then erased. */
export const FORM_RETENTION_DAYS = 365;
export const FORM_TEXT_MAX = 2000;
export const FORM_LONG_TEXT_MAX = 5000;
const FIELD_TYPES: ReadonlySet<string> = new Set(['Input', 'Select', 'Checkbox', 'Switcher']);

const text = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);

function kindOf(node: PageNode): FormField['kind'] {
  switch (node.type) {
    case 'Select':
      return 'select';
    case 'Switcher':
      return 'switcher';
    case 'Checkbox':
      return 'checkbox';
    default:
      return node.props.multiline === true ? 'multiline' : node.props.type === 'email' || node.props.type === 'tel' || node.props.type === 'number' ? node.props.type : 'text';
  }
}

function fieldsOf(nodes: unknown, out: FormField[]): FormField[] {
  if (!Array.isArray(nodes)) return out;
  for (const node of nodes as PageNode[]) {
    if (node.type === 'Form') continue;
    if (FIELD_TYPES.has(node.type)) {
      const name = text(node.props.name);
      if (name !== undefined) {
        out.push({
          name,
          label: text(node.props.label)?.trim() || name,
          kind: kindOf(node),
          required: node.props.required === true,
          ...(Array.isArray(node.props.options) ? { options: node.props.options.filter((o): o is string => typeof o === 'string') } : {}),
          ...(typeof node.props.min === 'number' ? { min: node.props.min } : {}),
          ...(typeof node.props.max === 'number' ? { max: node.props.max } : {}),
        });
      }
    }
    fieldsOf(node.props.children, out);
  }
  return out;
}

/** What the forms of a page accept, read from the page itself: the visitor's request never says which fields exist. */
export function formSpecsOf(content: PageNode[], pageSlug: string, locale: string): FormSpec[] {
  const out: FormSpec[] = [];
  const visit = (nodes: unknown) => {
    if (!Array.isArray(nodes)) return;
    for (const node of nodes as PageNode[]) {
      if (node.type === 'Form') {
        out.push({
          formKey: node.props.id,
          formName: text(node.props.displayName)?.trim() ?? '',
          pageSlug,
          locale,
          successMessage: text(node.props.successMessage) ?? '',
          errorMessage: text(node.props.errorMessage) ?? '',
          ...(text(node.props.redirectTo) ? { redirectTo: text(node.props.redirectTo)! } : {}),
          fields: fieldsOf(node.props.children, []),
        });
      }
      visit(node.props.children);
    }
  };
  visit(content);
  return out;
}

const SINGLE_LINE_BAD = /[\u0000-\u001f\u007f-\u009f]/;
const MULTI_LINE_BAD = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/;
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
const PHONE = /^[+()\d\s.-]{5,30}$/;
const NUMBER = /^-?\d{1,15}(?:\.\d{1,10})?$/;
const TICKED: ReadonlySet<unknown> = new Set([true, 'on', 'true', '1']);

function numberMessage(field: FormField): string {
  if (field.min !== undefined && field.max !== undefined) return `Enter a number from ${field.min} to ${field.max}`;
  if (field.min !== undefined) return `Enter a number of at least ${field.min}`;
  if (field.max !== undefined) return `Enter a number up to ${field.max}`;
  return 'Enter a number';
}

/** One field's answer: the value to keep, `undefined` when it was left empty, or a message for the visitor. */
function check(field: FormField, raw: unknown): { value?: string | boolean } | { error: string } {
  if (field.kind === 'checkbox') {
    const ticked = TICKED.has(raw);
    return field.required && !ticked ? { error: 'Tick this box to continue' } : { value: ticked };
  }
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (value === '') return field.required ? { error: field.kind === 'select' || field.kind === 'switcher' ? 'Choose one of the options' : 'Fill in this field' } : {};
  const limit = field.kind === 'multiline' ? FORM_LONG_TEXT_MAX : FORM_TEXT_MAX;
  if ((field.kind === 'multiline' ? MULTI_LINE_BAD : SINGLE_LINE_BAD).test(value)) return { error: 'This field has characters that cannot be sent' };
  if (value.length > limit) return { error: `Use at most ${limit} characters` };
  switch (field.kind) {
    case 'email':
      return EMAIL.test(value) && value.length <= 254 ? { value } : { error: 'Enter an email like name@example.com' };
    case 'tel':
      return PHONE.test(value) && value.replace(/\D/g, '').length >= 5 ? { value } : { error: 'Enter a phone number like +380 50 123 45 67' };
    case 'number': {
      const n = Number(value);
      return NUMBER.test(value) && Number.isFinite(n) && (field.min === undefined || n >= field.min) && (field.max === undefined || n <= field.max)
        ? { value }
        : { error: numberMessage(field) };
    }
    case 'select':
    case 'switcher':
      return field.options?.includes(value) ? { value } : { error: 'Choose one of the options' };
    default:
      return { value };
  }
}

/** The answers the form accepts; a value for a field it does not have is dropped. Throws a message per field. */
export function checkValues(spec: FormSpec, values: unknown): FormValues {
  if (typeof values !== 'object' || values === null || Array.isArray(values)) throw new ValidationError('Fill in the form and send it again');
  const content: FormValues = {};
  const issues: ValidationIssue[] = [];
  for (const field of spec.fields) {
    const raw = Object.hasOwn(values, field.name) ? (values as Record<string, unknown>)[field.name] : undefined;
    const result = check(field, raw);
    if ('error' in result) issues.push({ path: field.name, message: result.error });
    else if (result.value !== undefined) content[field.name] = result.value;
  }
  if (issues.length > 0) throw new ValidationError('Check the highlighted fields', issues);
  return content;
}

/** The page the visitor came from, without its query and fragment; anything that is not a web address is dropped. */
export function cleanReferrer(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined;
    return `${url.origin}${url.pathname}`.slice(0, 200);
  } catch {
    return undefined;
  }
}

export function cleanMetadata(input: unknown): FormSubmissionMetadata {
  const raw = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
  const referrer = cleanReferrer(raw.referrer);
  const userAgent = typeof raw.userAgent === 'string' && raw.userAgent !== '' ? raw.userAgent.replace(SINGLE_LINE_BAD, ' ').slice(0, 200) : undefined;
  return { ...(referrer ? { referrer } : {}), ...(userAgent ? { userAgent } : {}) };
}

export const retentionCutoff = (now: number): string => new Date(now - FORM_RETENTION_DAYS * 86_400_000).toISOString();
