// reel: the express-lane CLI. Claude writes videos/<slug>/reel.json (data
// only); everything else is deterministic and prints a few lines.
//
//   reel formats | format <id> | blocks [type] | hooks
//   reel ideas [--niche x] [--format y] [--hook z] [--q words] [--limit n] [--seed s]
//   reel idea <idea-id>
//   reel new <slug> --format <id> [--idea <idea-id>] [--aspect 9:16]
//   reel check <slug|reel.json> [--json]       validate, plan timing, write timeline.json
//   reel sheet <slug> [--aspect a|all]         one contact-sheet PNG (frame 0 + every beat)
//   reel draft <slug>                          540p draft + flash scan
//   reel ship <slug> [--fast] [--presets a,b]  masters, loudness, exports, checks, README
//   reel plan [list|add|set|show] ...          content planner (planner/queue.json)
//   reel batch [--status approved] [--sheets]  sheet or ship every planner item with that status
//   reel hook                                  PostToolUse hook: validate a reel.json Claude just wrote
//
// Full logs go to node_modules/.cache/reel/logs/; only summaries are printed.
import {spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, renameSync, writeFileSync} from 'node:fs';
import {basename, dirname, join, relative, resolve} from 'node:path';
import {
  ASPECTS,
  aspectsFor,
  aspectTag,
  BLOCK_TYPES,
  blockSpec,
  destinationsByAspect,
  heroIndex,
  planTimeline,
  sceneIds,
  totalSeconds,
  validateReel,
  type Aspect,
  type Reel,
} from '../src/reel/spec';
import {findIdeas, ideaById, ideaBrief, LIBRARY, type Idea} from '../src/reel/ideas';
import {ensureBundle, rel, ROOT, run} from './reel-lib';

const PLAN = join(ROOT, 'planner/queue.json');

// `reel ideas | head` closes the pipe early: stop quietly instead of crashing.
process.stdout.on('error', (e: NodeJS.ErrnoException) => process.exit(e.code === 'EPIPE' ? 0 : 1));

// ------------------------------------------------------------------ args

const FLAGS_WITH_VALUE = new Set(['--niche', '--format', '--hook', '--q', '--limit', '--seed', '--idea', '--aspect', '--presets', '--status', '--date', '--title', '--slug', '--platform']);
const argv = process.argv.slice(2);
const cmd = argv[0] ?? 'help';
const positional: string[] = [];
for (let i = 1; i < argv.length; i++) {
  const a = argv[i];
  if (a.startsWith('--')) {
    if (!a.includes('=') && FLAGS_WITH_VALUE.has(a)) i++;
    continue;
  }
  positional.push(a);
}
const flag = (name: string): string | undefined => {
  const i = argv.indexOf(`--${name}`);
  if (i >= 0 && FLAGS_WITH_VALUE.has(`--${name}`)) return argv[i + 1];
  const eq = argv.find((a) => a.startsWith(`--${name}=`));
  return eq ? eq.slice(name.length + 3) : undefined;
};
const has = (name: string) => argv.includes(`--${name}`);

const die = (msg: string, code = 1): never => {
  console.error(`error: ${msg}`);
  process.exit(code);
};

// ------------------------------------------------------------------ helpers

const readJson = <T>(p: string): T => JSON.parse(readFileSync(p, 'utf8')) as T;
const writeJson = (p: string, v: unknown) => {
  mkdirSync(dirname(p), {recursive: true});
  writeFileSync(p, JSON.stringify(v, null, 2) + '\n');
};

type Loaded = {slug: string; dir: string; file: string; reel: Reel};

const load = (arg: string | undefined): Loaded => {
  if (!arg) die('which video? give a slug (videos/<slug>/reel.json) or a path');
  const file = arg!.endsWith('.json') ? resolve(arg!) : join(ROOT, 'videos', arg!, 'reel.json');
  if (!existsSync(file)) die(`no ${rel(file)} (start one with: reel new <slug> --format <id>)`);
  let reel: Reel;
  try {
    reel = readJson<Reel>(file);
  } catch (e) {
    return die(`${rel(file)} is not valid JSON: ${(e as Error).message}`);
  }
  const dir = dirname(file);
  const slug = relative(join(ROOT, 'videos'), dir);
  return {slug: slug.startsWith('..') ? basename(dir) : slug, dir, file, reel};
};

const formatIds = () => LIBRARY.formats.map((f) => f.id);

/** Render props for one aspect: the reel plus its timeline. */
const propsFor = (l: Loaded, aspect: Aspect): string => {
  const primary = l.reel.aspect ?? '9:16';
  const tlFile = join(l.dir, 'timeline.json');
  const timeline = existsSync(tlFile) ? readJson<ReturnType<typeof planTimeline>>(tlFile) : planTimeline(l.reel, primary);
  const p = join(l.dir, `.props-${aspectTag(aspect)}.json`);
  writeJson(p, {reel: l.reel, timeline, ...(aspect !== primary ? {aspect} : {})});
  return p;
};

// ------------------------------------------------------------------ check

type CheckResult = {ok: boolean; errors: string[]; warnings: string[]; seconds: number; beats: number};

const check = (l: Loaded, quiet = false): CheckResult => {
  const issues = validateReel(l.reel, {formats: formatIds()});
  const errors = issues.filter((i) => i.level === 'error').map((i) => `${i.path}: ${i.msg}`);
  const warnings = issues.filter((i) => i.level === 'warn').map((i) => `${i.path}: ${i.msg}`);
  if (errors.length) {
    if (!quiet) {
      console.log(`${rel(l.file)}: ${errors.length} error(s)`);
      for (const e of errors) console.log(`  ERR  ${e}`);
      for (const w of warnings) console.log(`  WARN ${w}`);
    }
    return {ok: false, errors, warnings, seconds: 0, beats: 0};
  }
  const aspect = l.reel.aspect ?? '9:16';
  const t = planTimeline(l.reel, aspect);
  // Keep a hand-tuned music cue (find-drop --write) if the beats still match.
  const tlFile = join(l.dir, 'timeline.json');
  const inVideos = !relative(join(ROOT, 'videos'), l.dir).startsWith('..');
  if (inVideos) writeJson(tlFile, {$schema: relative(l.dir, join(ROOT, 'src/lib/timeline.schema.json')), ...t});
  const secs = totalSeconds(t);
  if (!quiet) {
    const ids = sceneIds(l.reel);
    const hero = heroIndex(l.reel);
    console.log(`${l.slug} · ${l.reel.format} · ${aspect} · ${secs.toFixed(1)} s · ${t.beats.length} scenes · hero: ${ids[hero]}`);
    t.beats.forEach((b, i) => {
      const s = l.reel.scenes[i];
      const gist = String(s.text ?? s.title ?? s.label ?? s.question ?? s.line ?? s.prompt ?? s.figure ?? '').slice(0, 48);
      console.log(`  ${String(i + 1).padStart(2)} ${b.id.padEnd(12)} ${b.start.toFixed(2).padStart(6)} +${b.duration.toFixed(2)}${b.hero ? ' *' : '  '} ${gist}`);
    });
    const by = destinationsByAspect(l.reel);
    const aspects = aspectsFor(l.reel).map((a) => `${a}${by[a] ? ` (${by[a].join(', ')})` : ''}`);
    const music = t.audio?.music ? `music ${basename(t.audio.music.src)} drop on ${t.audio.music.dropOn}` : 'no music';
    console.log(`  aspects: ${aspects.join(' + ')} · ${music} · ${t.audio?.sfx?.length ?? 0} sfx cues`);
    for (const w of warnings) console.log(`  WARN ${w}`);
    console.log(inVideos ? `OK ${rel(tlFile)} written` : 'OK');
  }
  return {ok: true, errors, warnings, seconds: secs, beats: t.beats.length};
};

// ------------------------------------------------------------------ render steps

const sheet = (l: Loaded, which?: string) => {
  const r = check(l, true);
  if (!r.ok) {
    check(l);
    process.exit(1);
  }
  const bundle = ensureBundle();
  const primary = l.reel.aspect ?? '9:16';
  const aspects: Aspect[] = which === 'all' ? aspectsFor(l.reel) : which ? [which as Aspect] : [primary];
  const files: string[] = [];
  for (const a of aspects) {
    if (!ASPECTS[a]) die(`unknown aspect ${a}`);
    const out = join(l.dir, a === primary ? 'sheet.png' : `sheet-${aspectTag(a)}.png`);
    run(`sheet-${l.slug}-${aspectTag(a)}`, 'npx', ['remotion', 'still', bundle, 'ReelSheet', out, `--props=${propsFor(l, a)}`, '--log=error']);
    const probe = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', out], {encoding: 'utf8'}).stdout.trim();
    const [w, h] = probe.split(',').map(Number);
    const tokens = Math.ceil(Math.min(w, 2576) / 28) * Math.ceil(Math.min(h, 2576) / 28);
    files.push(out);
    console.log(`sheet ${rel(out)} ${w}x${h} (~${(tokens / 1000).toFixed(1)}k image tokens)`);
  }
  return files;
};

const draft = (l: Loaded) => {
  const r = check(l, true);
  if (!r.ok) {
    check(l);
    process.exit(1);
  }
  const bundle = ensureBundle();
  const primary = l.reel.aspect ?? '9:16';
  run(`draft-${l.slug}`, 'bash', ['scripts/master.sh', 'Reel', l.slug, '--draft', '--', `--props=${propsFor(l, primary)}`], {REMOTION_ENTRY: bundle});
  const file = join(l.dir, 'draft.mp4');
  const scan = spawnSync('bash', ['scripts/flash-scan.sh', file, join(l.dir, 'timeline.json')], {cwd: ROOT, encoding: 'utf8'});
  const lines = `${scan.stdout}${scan.stderr}`.trim().split('\n');
  console.log(`draft ${rel(file)} ${r.seconds.toFixed(1)} s`);
  console.log(`  flash-scan: ${scan.status === 0 ? 'clean' : 'JUMPS FOUND'} · ${lines.at(-1)}`);
  if (scan.status !== 0) for (const x of lines.filter((x) => /unexplained|jump|flag/i.test(x)).slice(0, 8)) console.log(`  ${x}`);
  return scan.status === 0;
};

const defaultPresets = (a: Aspect): string[] => (a === '9:16' ? ['shorts'] : a === '16:9' ? ['youtube'] : ['linkedin']);

type ExportRow = {aspect: string; preset: string; file: string; mb: string; secs: string; result: string};

const ship = (l: Loaded) => {
  const r = check(l, true);
  if (!r.ok) {
    check(l);
    process.exit(1);
  }
  const bundle = ensureBundle();
  const primary = l.reel.aspect ?? '9:16';
  const by = destinationsByAspect(l.reel);
  const override = flag('presets')?.split(',').filter(Boolean);
  const presets = readJson<{presets: Record<string, {outputs: {file: string; poster?: boolean}[]}>}>(join(ROOT, 'presets/render.json')).presets;
  const rows: ExportRow[] = [];
  for (const a of aspectsFor(l.reel)) {
    const sub = a === primary ? l.slug : `${l.slug}/${aspectTag(a)}`;
    const dir = join(ROOT, 'videos', sub);
    const list = override ?? by[a] ?? defaultPresets(a);
    const scale = !has('fast') && list.some((p) => p === 'youtube' || p === 'web') && ASPECTS[a].width >= ASPECTS[a].height ? ['--scale=2'] : [];
    const t0 = Date.now();
    run(`master-${sub}`, 'bash', ['scripts/master.sh', 'Reel', sub, ...scale, '--', `--props=${propsFor(l, a)}`], {REMOTION_ENTRY: bundle});
    const master = join(dir, 'master.mov');
    const hasAudio = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', master], {encoding: 'utf8'}).stdout.trim() !== '';
    if (hasAudio) {
      run(`audio-${sub}`, 'bash', ['scripts/audio-master.sh', master, join(dir, 'm.mov')]);
      renameSync(join(dir, 'm.mov'), master);
    }
    console.log(`master ${rel(master)} ${a}${scale.length ? ' @2x' : ''} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    run(`encode-${sub}`, 'bash', ['scripts/encode.sh', sub, ...list]);
    for (const p of list) {
      for (const o of presets[p]?.outputs ?? []) {
        const f = join(dir, 'exports', o.file);
        if (!existsSync(f)) continue;
        const c = spawnSync('bash', ['scripts/check.sh', f, ...(o.poster || /\.(jpg|png|webm)$/.test(o.file) ? [] : [p])], {cwd: ROOT, encoding: 'utf8'});
        const out = c.stdout ?? '';
        const info = out.match(/\.\.\s+(\d+x\d+) @ [\d.]+ fps, \S+ \S+, ([\d.]+) s, ([\d.]+) MB/);
        const fails = out.split('\n').filter((x) => x.includes('FAIL')).map((x) => x.replace(/^\s*FAIL\s+/, ''));
        rows.push({aspect: a, preset: p, file: rel(f), mb: info?.[3] ?? '-', secs: info?.[2] ?? '-', result: c.status === 0 ? 'ok' : `FAIL ${fails.join('; ')}`});
      }
    }
  }
  writeReadme(l, rows);
  console.log('| preset | file | MB | s | check |');
  console.log('| --- | --- | --- | --- | --- |');
  for (const x of rows) console.log(`| ${x.preset} | ${x.file} | ${x.mb} | ${x.secs} | ${x.result} |`);
  const failed = rows.filter((x) => x.result !== 'ok');
  console.log(failed.length ? `${failed.length} export(s) failed checks` : `shipped ${rows.length} file(s); README ${rel(join(l.dir, 'README.md'))}`);
  if (failed.length) process.exit(1);
};

const writeReadme = (l: Loaded, rows: ExportRow[]) => {
  const t = planTimeline(l.reel);
  const ids = sceneIds(l.reel);
  const audio = readJson<{music: Record<string, {src: string; licence: string}>; sfx: Record<string, {src: string}>}>(join(ROOT, 'public/audio/index.json'));
  const used = new Set([t.audio?.music?.src, ...(t.audio?.sfx ?? []).map((c) => c.src)].filter(Boolean) as string[]);
  const fmt = LIBRARY.formats.find((f) => f.id === l.reel.format);
  const md = `# ${l.reel.title ?? l.slug}

Made with the express lane (\`/reelsmith:reel\`): format **${l.reel.format}**${fmt ? ` (${fmt.title})` : ''}${l.reel.idea ? `, idea \`${l.reel.idea}\`` : ''}. Source of truth: \`reel.json\`; \`timeline.json\` is generated by \`reel check\`.

## Brief
- Destinations: ${(l.reel.destinations ?? []).join(', ') || 'default for the aspect'}
- Aspect: ${l.reel.aspect ?? '9:16'}${aspectsFor(l.reel).length > 1 ? ` (+ ${aspectsFor(l.reel).slice(1).join(', ')})` : ''}
- Length: ${totalSeconds(t).toFixed(1)} s, ${t.beats.length} scenes, hero: \`${ids[heroIndex(l.reel)]}\`
- Example data: ${l.reel.exampleData ? 'yes (labelled on screen)' : 'no'}

## Scenes (blocks)
| # | Beat | Block | Start | Length |
| --- | --- | --- | --- | --- |
${t.beats.map((b, i) => `| ${i + 1} | ${b.id} | \`${l.reel.scenes[i].type}\` (src/reel/blocks) | ${b.start.toFixed(2)} | ${b.duration.toFixed(2)} |`).join('\n')}

## Exports
| Preset | File | MB | Seconds | Check |
| --- | --- | --- | --- | --- |
${rows.map((x) => `| ${x.preset} | \`${x.file}\` | ${x.mb} | ${x.secs} | ${x.result} |`).join('\n') || '| - | not shipped yet | | | |'}

## Sources
${(l.reel.sources ?? []).map((s) => `- ${s}`).join('\n') || (l.reel.exampleData ? '- Example data, labelled on screen.' : '- (none given)')}

## Assets and licences
| Asset | Source | Licence |
| --- | --- | --- |
${[...used].map((src) => `| \`public/${src}\` | ${Object.values(audio.music).some((m) => m.src === src) ? 'scripts/sfx.py pulse_bed()' : 'scripts/sfx.py'} | CC0 (own work), see public/audio/LICENCES.md |`).join('\n') || '| (no audio) | | |'}
| Fonts: ${'Inter, JetBrains Mono'} | system install | SIL OFL 1.1 |
`;
  writeFileSync(join(l.dir, 'README.md'), md);
};

// ------------------------------------------------------------------ library

const printFormats = () => {
  for (const f of LIBRARY.formats) {
    const flagx = f.express ? '' : ' [custom: use video-director]';
    console.log(`${f.id.padEnd(20)} ${f.length.padEnd(7)} ${f.scenes.join('>')}  · ${f.useWhen}${flagx}`);
  }
};

const printFormat = (id?: string) => {
  const f = LIBRARY.formats.find((x) => x.id === id) ?? die(`unknown format "${id}"; see reel formats`);
  console.log(`${f.id}: ${f.title} · ${f.length} · ${f.platforms.join(', ')} · aspect ${f.aspect}`);
  console.log(`use when: ${f.useWhen}`);
  console.log(`beats: ${f.beats}`);
  console.log(`hooks: ${f.hooks.join(', ')}`);
  if (f.notes) console.log(`notes: ${f.notes}`);
  const ex = join(ROOT, 'library/formats', `${f.id}.json`);
  if (existsSync(ex)) {
    console.log(`example (${rel(ex)}):`);
    console.log(readFileSync(ex, 'utf8').trim());
  }
};

const printBlocks = (type?: string) => {
  const types = type ? [type] : BLOCK_TYPES;
  for (const t of types) {
    if (!BLOCK_TYPES.includes(t as never)) die(`unknown block ${t}`);
    const b = blockSpec(t as never);
    const fields = Object.entries(b.fields)
      .map(([k, f]) => {
        const lim = f.max ? (f.type.endsWith('[]') ? `${f.min ?? 0}-${f.max}${f.itemMax ? `x${f.itemMax}c` : ''}` : `${f.max}c`) : '';
        const sub = f.fields ? `{${Object.entries(f.fields).map(([k2, f2]) => `${k2}${f2.required ? '' : '?'}${f2.max ? `:${f2.max}c` : ''}`).join(',')}}` : '';
        return `${k}${f.required ? '' : '?'}${f.type === 'enum' ? `=${f.values!.join('|')}` : `:${f.type}`}${sub}${lim ? `(${lim})` : ''}`;
      })
      .join(' ');
    console.log(`${t.padEnd(9)} ${fields}\n          ${b.use}`);
  }
  if (!type) console.log(`any scene: id? hero? seconds? source?(60c)`);
};

const printIdeas = (ideas: Idea[]) => {
  for (const i of ideas) console.log(`${i.id}\n   ${i.line}  [${i.format}, ${i.nicheName}]`);
};

// ------------------------------------------------------------------ planner

type PlanItem = {
  id: string;
  title: string;
  status: 'idea' | 'drafted' | 'approved' | 'shipped' | 'posted' | 'dropped';
  date?: string;
  idea?: string;
  format?: string;
  slug?: string;
  destinations?: string[];
  notes?: string;
  updated?: string;
};
type Plan = {$schema?: string; items: PlanItem[]};
const STATUSES = ['idea', 'drafted', 'approved', 'shipped', 'posted', 'dropped'];
const SETTABLE = ['title', 'status', 'date', 'idea', 'format', 'slug', 'destinations', 'notes'];

const loadPlan = (): Plan => (existsSync(PLAN) ? readJson<Plan>(PLAN) : {$schema: './planner.schema.json', items: []});
const savePlan = (p: Plan) => writeJson(PLAN, p);
const today = () => new Date().toISOString().slice(0, 10);

const planCmd = () => {
  const sub = positional[0] ?? 'list';
  const plan = loadPlan();
  if (sub === 'list') {
    const st = flag('status');
    const items = plan.items.filter((i) => !st || i.status === st).sort((a, b) => (a.date ?? '9').localeCompare(b.date ?? '9'));
    if (!items.length) return console.log(`planner empty${st ? ` for status ${st}` : ''} (${rel(PLAN)})`);
    for (const i of items) console.log(`${(i.date ?? '----------').padEnd(10)} ${i.status.padEnd(8)} ${i.id.padEnd(28)} ${i.title}${i.slug ? `  → videos/${i.slug}` : ''}`);
    return;
  }
  if (sub === 'add') {
    const ideaId = flag('idea');
    const idea = ideaId ? ideaById(ideaId) : undefined;
    if (ideaId && !idea) die(`unknown idea ${ideaId}`);
    const title = flag('title') ?? idea?.line ?? positional.slice(1).join(' ');
    if (!title) die('reel plan add --title "..." [--idea id] [--date YYYY-MM-DD] [--format id] [--slug s]');
    // Whole words only, at most 5 of them: "what-small-daily-spending-stat-reveal".
    const slugify = (x: string) => x.toLowerCase().replace(/\{\w+\}/g, '').split(/[^a-z0-9]+/).filter(Boolean).slice(0, 5).join('-');
    const slug = flag('slug') ?? (idea ? `${slugify(idea.angleTitle).split('-').slice(0, 4).join('-')}-${idea.format}` : slugify(title));
    const item: PlanItem = {
      id: slug,
      title,
      status: 'idea',
      date: flag('date'),
      idea: idea?.id,
      format: flag('format') ?? idea?.format,
      slug,
      destinations: flag('platform')?.split(','),
      updated: today(),
    };
    if (plan.items.some((i) => i.id === item.id)) die(`planner already has ${item.id}`);
    plan.items.push(JSON.parse(JSON.stringify(item)));
    savePlan(plan);
    return console.log(`added ${item.id} (${item.status}${item.date ? `, ${item.date}` : ''})`);
  }
  if (sub === 'set') {
    const id = positional[1];
    const item = plan.items.find((i) => i.id === id) ?? die(`no planner item ${id}`);
    for (const kv of positional.slice(2)) {
      const [k, ...v] = kv.split('=');
      const val = v.join('=');
      if (!SETTABLE.includes(k)) die(`can set ${SETTABLE.join(', ')} (got "${k}")`);
      if (k === 'status' && !STATUSES.includes(val)) die(`status must be one of ${STATUSES.join(', ')}`);
      (item as Record<string, unknown>)[k] = k === 'destinations' ? val.split(',') : val;
    }
    item.updated = today();
    savePlan(plan);
    return console.log(`${item.id}: ${item.status}${item.date ? `, ${item.date}` : ''}`);
  }
  if (sub === 'show') {
    const item = plan.items.find((i) => i.id === positional[1]) ?? die(`no planner item ${positional[1]}`);
    return console.log(JSON.stringify(item, null, 2));
  }
  die(`reel plan list|add|set|show`);
};

const batch = () => {
  const status = flag('status') ?? 'approved';
  const plan = loadPlan();
  const items = plan.items.filter((i) => i.status === status && i.slug && existsSync(join(ROOT, 'videos', i.slug, 'reel.json')));
  if (!items.length) return console.log(`nothing to do: no planner items with status ${status} and a videos/<slug>/reel.json`);
  let failed = 0;
  for (const i of items) {
    console.log(`== ${i.id}`);
    const r = spawnSync('npx', ['tsx', 'scripts/reel.ts', has('sheets') ? 'sheet' : 'ship', i.slug!, ...(has('fast') ? ['--fast'] : [])], {cwd: ROOT, encoding: 'utf8'});
    process.stdout.write(r.stdout ?? '');
    if (r.status !== 0) {
      failed++;
      process.stdout.write(r.stderr ?? '');
    } else if (!has('sheets')) {
      i.status = 'shipped';
      i.updated = today();
    } else if (i.status === 'idea') {
      i.status = 'drafted';
    }
  }
  savePlan(plan);
  console.log(`${items.length - failed}/${items.length} done${failed ? `, ${failed} failed` : ''}`);
  if (failed) process.exit(1);
};

// ------------------------------------------------------------------ hook

/** PostToolUse hook: when Claude writes a reel.json, validate it and send errors back (exit 2). */
const hook = () => {
  let input = '';
  try {
    input = readFileSync(0, 'utf8');
  } catch {
    process.exit(0);
  }
  let file = '';
  try {
    const j = JSON.parse(input);
    file = j?.tool_input?.file_path ?? j?.tool_input?.path ?? '';
  } catch {
    process.exit(0);
  }
  if (!/reel\.json$/.test(file) || !existsSync(file)) process.exit(0);
  let reel: Reel;
  try {
    reel = readJson<Reel>(file);
  } catch (e) {
    console.error(`${file}: invalid JSON: ${(e as Error).message}`);
    process.exit(2);
  }
  const errors = validateReel(reel!, {formats: formatIds()}).filter((i) => i.level === 'error');
  if (!errors.length) process.exit(0);
  console.error(`reel.json has ${errors.length} error(s); fix before rendering:\n${errors.map((e) => `  ${e.path}: ${e.msg}`).join('\n')}`);
  process.exit(2);
};

// ------------------------------------------------------------------ new

const newReel = () => {
  const slug = positional[0] ?? die('reel new <slug> --format <id> [--idea <idea-id>]');
  const ideaId = flag('idea');
  const idea = ideaId ? (ideaById(ideaId) ?? die(`unknown idea ${ideaId}`)) : undefined;
  const format = flag('format') ?? idea?.format ?? die('which format? --format <id> (see reel formats)');
  const ex = join(ROOT, 'library/formats', `${format}.json`);
  if (!existsSync(ex)) die(`no example for format ${format}`);
  const file = join(ROOT, 'videos', slug!, 'reel.json');
  if (existsSync(file)) die(`${rel(file)} exists`);
  const reel = readJson<Reel>(ex);
  reel.$schema = '../../src/reel/reel.schema.json';
  if (idea) reel.idea = idea.id;
  if (flag('aspect')) reel.aspect = flag('aspect') as Aspect;
  writeJson(file, reel);
  console.log(`${rel(file)} from format ${format} (example copy: replace every string and number)`);
  if (idea) console.log(ideaBrief(idea));
};

// ------------------------------------------------------------------ main

const HELP = readFileSync(import.meta.filename, 'utf8').split('\n').filter((l) => l.startsWith('//')).slice(0, 18).map((l) => l.replace(/^\/\/ ?/, '')).join('\n');

switch (cmd) {
  case 'formats':
    printFormats();
    break;
  case 'format':
    printFormat(positional[0]);
    break;
  case 'blocks':
    printBlocks(positional[0]);
    break;
  case 'hooks':
    for (const h of LIBRARY.hooks) console.log(`${h.id.padEnd(18)} ${h.template}  · ${h.formats.join(', ')}`);
    break;
  case 'ideas': {
    const ideas = findIdeas({niche: flag('niche'), format: flag('format'), hook: flag('hook'), q: flag('q'), platform: flag('platform'), seed: flag('seed'), limit: Number(flag('limit') ?? 10)});
    printIdeas(ideas.items);
    console.log(`(${ideas.items.length} of ${ideas.total} matching; library has ${LIBRARY.ideaCount} ideas)`);
    break;
  }
  case 'idea': {
    const idea = ideaById(positional[0] ?? '') ?? die(`unknown idea "${positional[0]}"`);
    console.log(ideaBrief(idea));
    break;
  }
  case 'new':
    newReel();
    break;
  case 'check': {
    const r = check(load(positional[0]));
    if (has('json')) console.log(JSON.stringify(r));
    if (!r.ok) process.exit(1);
    break;
  }
  case 'sheet':
    sheet(load(positional[0]), flag('aspect'));
    break;
  case 'draft':
    if (!draft(load(positional[0]))) process.exit(1);
    break;
  case 'ship':
    ship(load(positional[0]));
    break;
  case 'plan':
    planCmd();
    break;
  case 'batch':
    batch();
    break;
  case 'hook':
    hook();
    break;
  default:
    console.log(HELP);
}
