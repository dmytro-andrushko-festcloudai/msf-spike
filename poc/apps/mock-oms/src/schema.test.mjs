import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { RELATIONS, TABLES } from './schema.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const hasura = JSON.parse(readFileSync(join(here, 'hasura-fields.json'), 'utf8'));
const seeds = JSON.parse(readFileSync(join(here, '../seeds.json'), 'utf8'));

describe('mock-oms follows the Hasura schema', () => {
  for (const [root, key] of Object.entries(TABLES)) {
    describe(root, () => {
      const fields = new Set(hasura[root]);

      it('exists in Hasura', () => {
        expect(hasura[root], 'no snapshot for the table').toBeDefined();
      });

      it('seeds only use columns Hasura has', () => {
        const used = new Set((seeds[key] ?? []).flatMap((row) => Object.keys(row)));

        expect([...used].filter((name) => !fields.has(name))).toEqual([]);
      });

      it('relations only use names Hasura has', () => {
        expect(Object.keys(RELATIONS[key] ?? {}).filter((name) => !fields.has(name))).toEqual([]);
      });
    });
  }
});
