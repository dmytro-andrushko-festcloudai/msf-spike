#!/bin/bash
# Installs @puckeditor/core 0.24.2 next to the harness for PUCK=024 runs (the workspace pins 0.23.0). Needs network access; idempotent.
set -e
cd "$(dirname "$0")"
if [ -d .puck-0.24.2/node_modules/@puckeditor/core ]; then exit 0; fi
mkdir -p .puck-0.24.2
echo '{"name":"puck-0.24.2","private":true}' > .puck-0.24.2/package.json
(cd .puck-0.24.2 && npm install --no-audit --no-fund @puckeditor/core@0.24.2)
