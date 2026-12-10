import { cpSync, existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'vite';

const here = import.meta.dirname;
const poc = join(here, '../../../..');
const puck = process.env.PUCK === '024' ? '0.24.2' : '0.23.0';
const puckRoot = puck === '0.23.0' ? join(poc, 'packages/editor/node_modules') : join(here, '.puck-0.24.2/node_modules');
if (!existsSync(join(puckRoot, '@puckeditor/core'))) throw new Error(`@puckeditor/core ${puck} is not installed: run ./provision.sh`);
const dist = join(puckRoot, '@puckeditor/core/dist');

// Vite cannot serve the storefront's `%5Feditor` route folder (the encoded underscore), so the sections plugin is copied out with its relative import made absolute.
const route = join(poc, 'apps/storefront/src/app/%5Feditor/[storeId]/[slug]');
const generated = join(here, '.generated');
mkdirSync(generated, { recursive: true });
cpSync(join(route, 'editor.module.css'), join(generated, 'editor.module.css'));
writeFileSync(
  join(generated, 'sections-plugin.tsx'),
  readFileSync(join(route, 'sections-plugin.tsx'), 'utf8').replace("'../../../../lib/", `'${join(poc, 'apps/storefront/src/lib')}/`),
);

export default defineConfig({
  root: here,
  server: { port: Number(process.env.PORT ?? 3114), strictPort: true, host: '127.0.0.1', fs: { strict: false } },
  esbuild: { jsx: 'automatic' },
  cacheDir: join(here, `.vite-${puck}`),
  resolve: {
    alias: [
      { find: /^@puckeditor\/core\/puck\.css$/, replacement: join(dist, 'index.css') },
      { find: /^@puckeditor\/core\/rsc$/, replacement: join(dist, 'rsc.mjs') },
      { find: /^@puckeditor\/core$/, replacement: join(dist, 'index.mjs') },
      { find: /^@msf\/editor$/, replacement: join(here, '../../src/index.ts') },
      { find: /^react$/, replacement: join(poc, 'node_modules/react') },
      { find: /^react\/(.*)$/, replacement: join(poc, 'node_modules/react/$1') },
      { find: /^react-dom$/, replacement: join(poc, 'node_modules/react-dom') },
      { find: /^react-dom\/(.*)$/, replacement: join(poc, 'node_modules/react-dom/$1') },
    ],
  },
});
