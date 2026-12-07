import { describe, expect, it } from 'vitest';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from './errors';

describe('errors', () => {
  it('match instanceof by kind, so a copy of the class from another bundle chunk still matches', () => {
    const foreign = (kind: string) => Object.assign(new Error('x'), { kind });
    expect(foreign('NotFoundError') instanceof NotFoundError).toBe(true);
    expect(foreign('ValidationError') instanceof ValidationError).toBe(true);
    expect(foreign('NotFoundError') instanceof ForbiddenError).toBe(false);
    expect(new Error('x') instanceof ConflictError).toBe(false);
    expect(('NotFoundError' as unknown as object) instanceof NotFoundError).toBe(false);
  });

  it('keep message and issues', () => {
    const e = new ValidationError('bad', [{ path: 'a', message: 'm' }]);
    expect(e.message).toBe('bad');
    expect(e.issues).toHaveLength(1);
    expect(e instanceof Error).toBe(true);
  });
});
