# Editor e2e harness

A Vite page that mounts `PuckEditorShell` inside a Meta4-style host (MUI `CssBaseline`, `ThemeProvider` typography and emotion global styles), plus a server-rendered "site" mode of the same tree. The Playwright specs in `e2e/` run against it.

```
cd poc && npm install
cd packages/editor/e2e/harness
./run.sh                 # Puck 0.23.0 (default), port 3114
PUCK=024 ./run.sh        # Puck 0.24.2, the version in poc/node_modules
PORT=3120 ./run.sh canvas-isolation
```

- Puck 0.23.0 is installed by `provision.sh` into the gitignored `.puck-0.23.0/` (network needed once); `run.sh` calls it.
- MUI, emotion and Playwright are devDependencies of `@msf/editor`.
- `.generated/` (the storefront's sections plugin, copied because Vite cannot serve the `%5Feditor` folder) and `.vite-*` are written by the run and gitignored.
- Query switches of the page: `?mode=site` (no editor), `?host=scoped|important` (extra host rules the reset cannot beat), `?tokens=scoped` (no `:root` tokens: only `canvas-tokens.css`), `?primary=#rrggbb` (non-default theme colour).
- Specs: `ISOLATION_DUMP=1` prints every difference of the isolation comparison.
