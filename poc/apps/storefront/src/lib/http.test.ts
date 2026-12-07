import { describe, expect, it } from 'vitest';
import { errorResponse } from './http';

describe('errorResponse', () => {
  it('maps a structurally matching foreign AuthError to 401', async () => {
    const foreign = Object.assign(new Error('Invalid token'), { kind: 'AuthError' });
    const res = errorResponse(foreign);
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'Unauthorized' });
  });
});
