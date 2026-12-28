#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_DIR"
PORT="${PORT:-3000}"
export PORT

run_timed() {
  /usr/bin/time -p "$@"
}

run_timed test -f package.json
run_timed test -f package-lock.json
run_timed test -d public
run_timed npm ci --no-audit --no-fund
run_timed npm run build --if-present

# The vanilla frontend is already its deployable static build in public/.
DEPLOYMENT_OUTPUT="${OPENCODE_WEB_DIR:-/home/runner/work/_temp/omgithub-web}/deployment-output.json"
run_timed mkdir -p "$(dirname "$DEPLOYMENT_OUTPUT")"
run_timed node - "$PROJECT_DIR" "$PROJECT_DIR/public" "$DEPLOYMENT_OUTPUT" <<'NODE'
const fs = require('node:fs');
const path = require('node:path');
const [project, directory, output] = process.argv.slice(2).map(value => path.resolve(value));
if (!directory.startsWith(`${project}${path.sep}`) || !fs.statSync(directory).isDirectory()) {
  throw new Error('Static build directory must be inside the project.');
}
fs.writeFileSync(output, `${JSON.stringify({ project, directory }, null, 2)}\n`);
NODE

# Keep the server attached to this process so the runtime can supervise it.
exec /usr/bin/time -p node server.js
