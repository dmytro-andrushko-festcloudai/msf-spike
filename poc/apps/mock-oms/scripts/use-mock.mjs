import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [mode = 'mock', dir = '../meta4/apps/shell/config/page-overrides/pim'] = process.argv.slice(2);
const MOCK_URL = 'http://localhost:3210/v1/graphql';
const HASURA = 'app.env.GRAPHQL_URL';

for (const name of readdirSync(dir).filter((file) => file.endsWith('.json'))) {
  const path = join(dir, name);
  let text = readFileSync(path, 'utf8');

  text = mode === 'mock'
    ? text.replaceAll(`export const GRAPHQL_URL = ${HASURA};`, `export const GRAPHQL_URL = '${MOCK_URL}';`)
    : text.replaceAll(`export const GRAPHQL_URL = '${MOCK_URL}';`, `export const GRAPHQL_URL = ${HASURA};`);
  text = text.replace(/, \\"x-hasura-admin-secret\\": \\"[^"\\]*\\"/g, '').replace(/, "x-hasura-admin-secret": "[^"]*"/g, '');
  writeFileSync(path, text);
  console.log(name, mode);
}
