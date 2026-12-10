# Editor e2e harness

A Vite page that mounts `PuckEditorShell` inside a Meta4-style host (MUI `CssBaseline`, `ThemeProvider` typography and emotion global styles), plus a server-rendered "site" mode of the same tree. The Playwright specs in `e2e/` run against it.

```
cd poc && npm install
cd packages/editor/e2e/harness
./run.sh                 # Puck 0.23.0 (the workspace pin, same as Meta4), port 3114
PUCK=024 ./run.sh        # Puck 0.24.2 for comparison, provisioned on demand
PORT=3120 ./run.sh canvas-isolation
```

- The default run uses Puck from the workspace root `node_modules` (0.23.0). `PUCK=024` makes `run.sh` call `provision.sh`, which installs 0.24.2 into the gitignored `.puck-0.24.2/` (network needed once).
- MUI, emotion and Playwright are devDependencies of `@msf/editor`.
- `.generated/` (the storefront's sections plugin, copied because Vite cannot serve the `%5Feditor` folder) and `.vite-*` are written by the run and gitignored.
- Query switches of the page: `?mode=site` (no editor), `?host=scoped|important` (extra host rules the reset cannot beat), `?tokens=scoped` (no `:root` tokens: only `canvas-tokens.css`), `?primary=#rrggbb` (non-default theme colour).
- Specs: `ISOLATION_DUMP=1` prints every difference of the isolation comparison.
- `native-shell.spec.ts` and `canvas-isolation.spec.ts` open the editor at 100% zoom (`openEditor` clicks `zoom:in` up to 100%), so element rects equal layout pixels; `canvas-zoom.spec.ts` keeps the fit-to-panel zoom (`openEditor(..., 'auto')`).
