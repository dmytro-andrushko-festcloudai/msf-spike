# Storefront PoC

npm-workspaces monorepo: `packages/{block-schema,data,blocks}` and `apps/storefront`.

```
npm install
npm test          # Vitest across all workspaces
npm run typecheck # tsc --noEmit in each package
```

## Where the mock data lives

- `npm run dev` keeps the state in `poc/.data/state.json` (and `state.json.jobs.json` for jobs), so stores, pages and publications survive a restart. The folder is git-ignored.
- `npm run dev:reset` (in `apps/storefront`) deletes both files; the next start is seeded again (`store-a`, `store-b1`, `store-b2`).
- `DATA_STATE_PATH=/path/state.json` overrides the location in every mode.
- `next start` (production) and tests without `DATA_STATE_PATH` keep the state in the process memory only.
- The data is server-side on purpose: the public sites, the editor and publishing are rendered by the Next server, so a browser store such as IndexedDB cannot hold it.

## Embedding in Meta4

The storefront only lets Meta4 embed it from exact origins listed in `META4_ORIGIN` (comma-separated, no wildcards). The default is `http://localhost:4209`. `nx serve` of Meta4 uses the dev host, so run the storefront with, for example:

```
META4_ORIGIN=http://ui.internal-dev.festcloud.ai:4209 npm run dev -w apps/storefront
```

On the Meta4 side, the storefront URL comes from `localStorage['storefront-url']` (default `http://localhost:3100`); see `apps/storefront-cms/README.md` in the Meta4 repo.
