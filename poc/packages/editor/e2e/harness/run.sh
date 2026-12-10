#!/bin/bash
# usage: [PUCK=024] [PORT=3114] ./run.sh [playwright args]
set -e
cd "$(dirname "$0")"
[ "${PUCK:-023}" != "024" ] || ./provision.sh
../../../../node_modules/.bin/playwright test --config playwright.config.ts "$@"
