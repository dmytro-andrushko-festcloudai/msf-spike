import type { ValidationIssue } from '@msf/block-schema';

// Next can bundle this package once per server chunk, and the store instance is shared through globalThis, so an
// error thrown by one copy must still match `instanceof` against the class imported by another.
abstract class PocError extends Error {
  abstract readonly kind: string;
  static readonly kind: string;
  static [Symbol.hasInstance](this: { kind?: string }, value: unknown): boolean {
    return value instanceof Error && (value as { kind?: unknown }).kind === this.kind;
  }
}

export class ForbiddenError extends PocError {
  static readonly kind = 'ForbiddenError';
  readonly kind = 'ForbiddenError';
}
export class NotFoundError extends PocError {
  static readonly kind = 'NotFoundError';
  readonly kind = 'NotFoundError';
}
export class ConflictError extends PocError {
  static readonly kind = 'ConflictError';
  readonly kind = 'ConflictError';
}
export class GoneError extends PocError {
  static readonly kind = 'GoneError';
  readonly kind = 'GoneError';
}
export class ValidationError extends PocError {
  static readonly kind = 'ValidationError';
  readonly kind = 'ValidationError';
  issues: ValidationIssue[];
  constructor(message: string, issues: ValidationIssue[] = []) {
    super(message);
    this.issues = issues;
  }
}
