import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';

export function openStore({ file, seedFile }) {
  const load = () => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : JSON.parse(readFileSync(seedFile, 'utf8')));
  let data = load();

  if (existsSync(file)) {
    const seeds = JSON.parse(readFileSync(seedFile, 'utf8'));
    const missing = Object.keys(seeds).filter((table) => !(table in data));

    for (const table of missing) data[table] = seeds[table];
    if (missing.length > 0) writeFileSync(file, JSON.stringify(data, null, 2));
  }

  const save = () => {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(data, null, 2));
  };

  if (!existsSync(file)) save();

  return {
    rows: (table) => (data[table] ??= []),
    save,
    reset() {
      data = JSON.parse(readFileSync(seedFile, 'utf8'));
      save();
    },
    newId: randomUUID,
  };
}
