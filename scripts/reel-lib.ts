// Shared by scripts/reel.ts and scripts/reel-previews.ts: quiet command
// runner and a cached Remotion bundle.
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync} from 'node:fs';
import {join, relative, resolve} from 'node:path';

export const ROOT = resolve(import.meta.dirname, '..');
export const CACHE = join(ROOT, 'node_modules/.cache/reel');
const LOGS = join(CACHE, 'logs');
export const rel = (p: string) => relative(ROOT, p) || '.';

/** Run a command with output to a log file; on failure print its tail and exit. */
export const run = (label: string, command: string, args: string[], env: Record<string, string> = {}): string => {
  mkdirSync(LOGS, {recursive: true});
  const log = join(LOGS, `${label.replace(/[^a-z0-9-]+/gi, '_')}.log`);
  const t0 = Date.now();
  const r = spawnSync(command, args, {cwd: ROOT, env: {...process.env, ...env}, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024});
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  writeFileSync(log, `$ ${command} ${args.join(' ')}\n${out}`);
  if (r.status !== 0) {
    console.error(`FAIL ${label} (${((Date.now() - t0) / 1000).toFixed(0)} s), last lines of ${rel(log)}:`);
    console.error(out.trim().split('\n').slice(-15).join('\n'));
    process.exit(1);
  }
  return out;
};

/** Hash of everything the bundle depends on; rebundle only when it changes. */
const sourceHash = (): string => {
  const h = createHash('sha1');
  const walk = (d: string) => {
    for (const name of readdirSync(d).sort()) {
      const p = join(d, name);
      const st = statSync(p);
      if (st.isDirectory()) walk(p);
      else h.update(`${rel(p)}:${st.size}:${st.mtimeMs}`);
    }
  };
  for (const d of ['src', 'library/formats', 'public']) if (existsSync(join(ROOT, d))) walk(join(ROOT, d));
  for (const f of ['presets/brand.json', 'package.json', 'remotion.config.ts']) {
    const st = statSync(join(ROOT, f));
    h.update(`${f}:${st.size}:${st.mtimeMs}`);
  }
  return h.digest('hex').slice(0, 12);
};

/** Bundle the Remotion project once and reuse it until a source file changes. */
export const ensureBundle = (): string => {
  const out = join(CACHE, 'bundle');
  const stamp = join(CACHE, 'bundle.hash');
  const hash = sourceHash();
  if (existsSync(join(out, 'index.html')) && existsSync(stamp) && readFileSync(stamp, 'utf8') === hash) return out;
  run('bundle', 'npx', ['remotion', 'bundle', 'src/index.ts', '--out-dir', out, '--log=error']);
  writeFileSync(stamp, hash);
  return out;
};

