# Storefront PoC

npm-workspaces monorepo: `packages/{block-schema,blocks,editor,data}` and `apps/storefront`. Ports, env vars, seed and tests: [docs/operations/local-dev.md](../docs/operations/local-dev.md). Architecture and the Meta4 low-code pages: [docs/architecture.md](../docs/architecture.md). All docs: [docs/README.md](../docs/README.md).

```
npm install
npm test                        # Vitest across all workspaces
npm run typecheck               # tsc --noEmit in each package
npm run dev -w apps/storefront  # http://store-a.localhost:3100, state in poc/.data/state.json
npm run dev:reset -w apps/storefront
npm run e2e -w apps/storefront  # builds, then needs ports 3100-3103 free
npm run e2e -w packages/editor  # the editor against its Vite harness, port 3114
```
