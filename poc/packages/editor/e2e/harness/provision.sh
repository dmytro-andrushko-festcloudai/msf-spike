#!/bin/bash
# Installs @puckeditor/core 0.23.0 next to the harness (the workspace has 0.24.2). Needs network access; idempotent.
set -e
cd "$(dirname "$0")"
if [ -d .puck-0.23.0/node_modules/@puckeditor/core ]; then exit 0; fi
mkdir -p .puck-0.23.0
echo '{"name":"puck-0.23.0","private":true}' > .puck-0.23.0/package.json
(cd .puck-0.23.0 && npm install --no-audit --no-fund @puckeditor/core@0.23.0)
