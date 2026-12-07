# Storefront PoC

npm-workspaces monorepo: `packages/{block-schema,data,blocks}` and `apps/storefront`.

```
npm install
npm test          # Vitest across all workspaces
npm run typecheck # tsc --noEmit in each package
```

## Embedding in Meta4

The storefront only lets Meta4 embed it from exact origins listed in `META4_ORIGIN` (comma-separated, no wildcards). The default is `http://localhost:4209`. `nx serve` of Meta4 uses the dev host, so run the storefront with, for example:

```
META4_ORIGIN=http://ui.internal-dev.festcloud.ai:4209 npm run dev -w apps/storefront
```

On the Meta4 side, the storefront URL comes from `localStorage['storefront-url']` (default `http://localhost:3100`); see `apps/storefront-cms/README.md` in the Meta4 repo.
