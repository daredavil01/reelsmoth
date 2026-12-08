// Builds the Reelsmith library site (a headless recipe CMS with a gallery
// and planner on top) into site/dist:
//   index.html                  the app (site/index.html)
//   api/library.json            formats, hooks, niches, blocks, planner, counts
//   api/ideas.json              every generated idea, one record per line
//   api/recipes/<format>.json   the example reel.json of each format
//   previews/<format>.jpg|.sheet.jpg   poster frame and contact sheet
// Previews come from `npm run previews` (site/public/previews); missing ones
// show as placeholders.
//
//   npx tsx site/build.ts [--serve]   (serves site/dist on http://localhost:4321)
import {spawnSync} from 'node:child_process';
import {copyFileSync, createReadStream, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {extname, join, normalize} from 'node:path';
import blocks from '../src/reel/blocks.json';
import {LIBRARY} from '../src/reel/ideas';
import {ROOT} from '../scripts/reel-lib';

const SITE = join(ROOT, 'site');
const DIST = join(SITE, 'dist');
const PREV = join(SITE, 'public/previews');

rmSync(DIST, {recursive: true, force: true});
for (const d of ['api/recipes', 'previews']) mkdirSync(join(DIST, d), {recursive: true});

const json = (p: string, v: unknown) => writeFileSync(join(DIST, p), JSON.stringify(v));
const B = blocks as unknown as {version: number; destinations: Record<string, {aspects: string[]; maxSeconds?: number}>; blocks: Record<string, {use: string; fields: Record<string, {type: string; required?: boolean; max?: number; itemMax?: number}>}>};

// Recipes and previews per format.
let posters = 0;
let sheets = 0;
for (const f of LIBRARY.formats) {
  const ex = join(ROOT, 'library/formats', `${f.id}.json`);
  if (existsSync(ex)) copyFileSync(ex, join(DIST, 'api/recipes', `${f.id}.json`));
  const poster = join(PREV, `${f.id}.jpg`);
  if (existsSync(poster)) copyFileSync(poster, join(DIST, 'previews', `${f.id}.jpg`)), posters++;
  const sheet = join(PREV, `${f.id}.sheet.png`);
  if (existsSync(sheet)) {
    const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', sheet, '-vf', 'scale=900:-2', '-q:v', '4', join(DIST, 'previews', `${f.id}.sheet.jpg`)]);
    if (r.status === 0) sheets++;
  }
}

const planFile = join(ROOT, 'planner/queue.json');
const planner = existsSync(planFile) ? JSON.parse(readFileSync(planFile, 'utf8')).items : [];
const ideasPer = new Map<string, number>();
for (const i of LIBRARY.ideas) ideasPer.set(i.format, (ideasPer.get(i.format) ?? 0) + 1);

json('api/library.json', {
  version: B.version,
  counts: {formats: LIBRARY.formats.length, express: LIBRARY.formats.filter((f) => f.express).length, hooks: LIBRARY.hooks.length, niches: LIBRARY.niches.length, angles: LIBRARY.niches.reduce((a, n) => a + n.angles.length, 0), ideas: LIBRARY.ideaCount, blocks: Object.keys(B.blocks).length},
  formats: LIBRARY.formats.map((f) => ({...f, ideas: ideasPer.get(f.id) ?? 0, recipe: existsSync(join(DIST, 'api/recipes', `${f.id}.json`)), poster: existsSync(join(DIST, 'previews', `${f.id}.jpg`)), sheet: existsSync(join(DIST, 'previews', `${f.id}.sheet.jpg`))})),
  hooks: LIBRARY.hooks,
  niches: LIBRARY.niches.map((n) => ({id: n.id, name: n.name, angles: n.angles.length})),
  destinations: B.destinations,
  blocks: Object.entries(B.blocks).map(([type, b]) => ({type, use: b.use, fields: Object.entries(b.fields).map(([k, f]) => `${k}${f.required ? '' : '?'}${f.max && !f.type.endsWith('[]') ? ` ≤${f.max}` : ''}${f.itemMax ? ` ≤${f.itemMax} each` : ''}`)})),
  planner,
});
// One record per line, so a diff or a grep stays readable.
writeFileSync(join(DIST, 'api/ideas.json'), `[\n${LIBRARY.ideas.map((i) => JSON.stringify({id: i.id, niche: i.niche, nicheName: i.nicheName, angleTitle: i.angleTitle, format: i.format, hook: i.hook, line: i.line, platforms: i.platforms})).join(',\n')}\n]\n`);
copyFileSync(join(SITE, 'index.html'), join(DIST, 'index.html'));

const kb = (p: string) => Math.round(statSync(join(DIST, p)).size / 1024);
console.log(`site/dist: ${LIBRARY.formats.length} formats (${posters} posters, ${sheets} sheets), ${LIBRARY.ideaCount} ideas (api/ideas.json ${kb('api/ideas.json')} KB), library.json ${kb('api/library.json')} KB`);
if (posters < LIBRARY.formats.filter((f) => f.express).length) console.log('  some previews missing: run npm run previews');

if (process.argv.includes('--serve')) {
  const types: Record<string, string> = {'.html': 'text/html; charset=utf-8', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png'};
  createServer((req, res) => {
    const path = normalize(decodeURIComponent((req.url ?? '/').split('?')[0])).replace(/^(\.\.[/\\])+/, '');
    const file = join(DIST, path.endsWith('/') ? `${path}index.html` : path);
    if (!file.startsWith(DIST) || !existsSync(file) || statSync(file).isDirectory()) return res.writeHead(404).end('not found');
    res.writeHead(200, {'content-type': types[extname(file)] ?? 'application/octet-stream'});
    createReadStream(file).pipe(res);
  }).listen(4321, () => console.log('serving http://localhost:4321'));
}
