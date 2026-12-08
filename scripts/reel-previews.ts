// Gallery previews for every format example (library/formats/<id>.json):
//   sheet  -> site/public/previews/<id>.sheet.png  (contact sheet, also the QA image)
//   poster -> site/public/previews/<id>.jpg         (frame 0 at 360 px: the card thumbnail)
//   clip   -> site/public/previews/<id>.mp4         (muted 360 px loop for hover-to-play)
//
//   npx tsx scripts/reel-previews.ts [sheet,poster,clip] [--only id,id]
import {existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {planTimeline, type Reel} from '../src/reel/spec';
import {CACHE, ensureBundle, rel, ROOT, run} from './reel-lib';

const kinds = (process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'sheet,poster').split(',');
const onlyArg = process.argv.indexOf('--only');
const only = onlyArg > 0 ? process.argv[onlyArg + 1].split(',') : undefined;
const OUT = join(ROOT, 'site/public/previews');
mkdirSync(OUT, {recursive: true});
const bundle = ensureBundle();
const ids = readdirSync(join(ROOT, 'library/formats')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).filter((id) => !only || only.includes(id));
for (const id of ids) {
  const reel = JSON.parse(readFileSync(join(ROOT, 'library/formats', `${id}.json`), 'utf8')) as Reel;
  const props = join(CACHE, 'props', `${id}.json`);
  mkdirSync(join(CACHE, 'props'), {recursive: true});
  writeFileSync(props, JSON.stringify({reel, timeline: planTimeline(reel)}));
  const t0 = Date.now();
  if (kinds.includes('sheet')) run(`prev-sheet-${id}`, 'npx', ['remotion', 'still', bundle, 'ReelSheet', join(OUT, `${id}.sheet.png`), `--props=${props}`, '--log=error']);
  if (kinds.includes('poster')) run(`prev-poster-${id}`, 'npx', ['remotion', 'still', bundle, 'Reel', join(OUT, `${id}.jpg`), `--props=${props}`, '--frame=0', '--scale=0.3333', '--image-format=jpeg', '--jpeg-quality=85', '--log=error']);
  if (kinds.includes('clip')) run(`prev-clip-${id}`, 'npx', ['remotion', 'render', bundle, 'Reel', join(OUT, `${id}.mp4`), `--props=${props}`, '--scale=0.3333', '--muted', '--crf=30', '--codec=h264', '--log=error']);
  console.log(`${id} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
}
console.log(`previews in ${rel(OUT)}${existsSync(OUT) ? '' : ' (none)'}`);
