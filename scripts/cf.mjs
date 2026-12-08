// Runs the project's local wrangler with every config / cache / log / temp path inside the repo folder (never C:).
// Usage: npm run cf -- <wrangler args>   e.g.  npm run cf -- login   ·   npm run cf -- pages project list
// The login token is stored in ./.wrangler/config (gitignored). Secrets are entered at wrangler's own prompt,
// never passed on the command line and never committed.
import { spawnSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dir = (...p) => {
  const d = join(root, ...p)
  mkdirSync(d, { recursive: true })
  return d
}
const env = {
  ...process.env,
  XDG_CONFIG_HOME: dir('.wrangler', 'config'),
  XDG_CACHE_HOME: dir('.wrangler', 'cache'),
  WRANGLER_CACHE_DIR: dir('.wrangler', 'cache'),
  WRANGLER_LOG_PATH: dir('.wrangler', 'logs'),
  WRANGLER_REGISTRY_PATH: dir('.wrangler', 'registry'),
  TMP: dir('tmp'),
  TEMP: dir('tmp'),
  TMPDIR: dir('tmp'),
  WRANGLER_SEND_METRICS: 'false',
  WRANGLER_SEND_ERROR_REPORTS: 'false',
  npm_config_cache: dir('.npm-cache'),
}
const bin = join(root, 'node_modules', 'wrangler', 'bin', 'wrangler.js')
const r = spawnSync(process.execPath, [bin, ...process.argv.slice(2)], { stdio: 'inherit', env, cwd: root })
process.exit(r.status ?? 1)
