// Generates everything that is derived from src/reel/blocks.json, so the
// spec stays the single source of truth:
//   src/reel/reel.schema.json   JSON Schema for videos/<slug>/reel.json (editor hints)
//   docs/reel-blocks.md         the block reference for people
//   library/schemas/*.json      schemas for formats, hooks and niches
// and checks the library: every angle and hook names formats that exist,
// every express format has a valid example, every hook slot is fillable.
//
//   npx tsx scripts/reel-docs.ts          write files + check (exit 1 on problems)
//   npx tsx scripts/reel-docs.ts --check  check only, write nothing
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import spec from '../src/reel/blocks.json';
import {LIBRARY} from '../src/reel/ideas';
import {validateReel, type Reel} from '../src/reel/spec';
import {ROOT} from './reel-lib';

type Field = {
  type: string;
  required?: boolean;
  max?: number;
  min?: number;
  itemMax?: number;
  values?: string[];
  default?: unknown;
  hint?: string;
  fields?: Record<string, Field>;
};
type Block = {use: string; fields: Record<string, Field>};
const S = spec as unknown as {
  version: number;
  aspects: Record<string, {width: number; height: number}>;
  destinations: Record<string, {aspects: string[]; maxSeconds?: number; minSeconds?: number}>;
  reel: {fields: Record<string, Field>};
  common: Record<string, Field>;
  blocks: Record<string, Block>;
};

const checkOnly = process.argv.includes('--check');
const problems: string[] = [];
const write = (rel: string, body: string) => {
  if (checkOnly) return;
  const p = join(ROOT, rel);
  mkdirSync(dirname(p), {recursive: true});
  writeFileSync(p, body.endsWith('\n') ? body : body + '\n');
  console.log(`wrote ${rel}`);
};

// ------------------------------------------------------------------ JSON Schema

const describe = (f: Field) => [f.hint, f.max && !f.type.endsWith('[]') ? `max ${f.max} chars` : '', f.itemMax ? `each item max ${f.itemMax} chars` : ''].filter(Boolean).join('; ') || undefined;

const toSchema = (f: Field): Record<string, unknown> => {
  const d = describe(f);
  const base: Record<string, unknown> = d ? {description: d} : {};
  if (f.default !== undefined) base.default = f.default;
  switch (f.type) {
    case 'string':
      return {...base, type: 'string', ...(f.max ? {maxLength: f.max} : {})};
    case 'number':
      return {...base, type: 'number'};
    case 'integer':
      return {...base, type: 'integer'};
    case 'boolean':
      return {...base, type: 'boolean'};
    case 'enum':
      return {...base, enum: f.values};
    case 'words':
      return {...base, oneOf: [{type: 'string'}, {type: 'array', items: {type: 'string'}, maxItems: f.max ?? 2}]};
    case 'string[]':
      return {...base, type: 'array', items: {type: 'string', ...(f.itemMax ? {maxLength: f.itemMax} : {})}, ...(f.min ? {minItems: f.min} : {}), ...(f.max ? {maxItems: f.max} : {})};
    case 'number[]':
      return {...base, type: 'array', items: {type: 'number'}, ...(f.min ? {minItems: f.min} : {}), ...(f.max ? {maxItems: f.max} : {})};
    case 'object':
      return {...base, ...objectSchema(f.fields ?? {})};
    case 'object[]':
      return {...base, type: 'array', items: objectSchema(f.fields ?? {}), ...(f.min ? {minItems: f.min} : {}), ...(f.max ? {maxItems: f.max} : {})};
    default:
      problems.push(`blocks.json: unknown field type ${f.type}`);
      return base;
  }
};

const objectSchema = (fields: Record<string, Field>, extra: Record<string, unknown> = {}) => ({
  type: 'object',
  properties: {...extra, ...Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, toSchema(f)]))},
  required: Object.entries(fields).filter(([, f]) => f.required).map(([k]) => k),
  additionalProperties: false,
});

const sceneSchemas = Object.entries(S.blocks).map(([type, b]) => {
  const o = objectSchema({...S.common, ...b.fields}, {type: {const: type, description: b.use}});
  return {...o, required: ['type', ...o.required], title: type};
});

const reelFields = {...S.reel.fields};
delete (reelFields as Record<string, Field>).scenes;
const reelSchema = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  $id: 'reelsmith/reel.schema.json',
  title: 'Reelsmith reel',
  description: `Generated from src/reel/blocks.json (v${S.version}) by scripts/reel-docs.ts. Do not edit. The validator (reel check) is stricter: it also checks accent words, quiz answers, durations per destination and sources.`,
  ...objectSchema(reelFields, {
    $schema: {type: 'string'},
    format: {type: 'string', enum: LIBRARY.formats.filter((f) => f.express).map((f) => f.id), description: 'format id (reel formats)'},
    destinations: {type: 'array', items: {type: 'string', enum: Object.keys(S.destinations)}},
    scenes: {type: 'array', minItems: S.reel.fields.scenes.min, maxItems: S.reel.fields.scenes.max, items: {oneOf: sceneSchemas}},
  }),
};
reelSchema.required = ['format', 'scenes'];
write('src/reel/reel.schema.json', JSON.stringify(reelSchema, null, 2));

// ------------------------------------------------------------------ library schemas

const str = {type: 'string'};
const strs = {type: 'array', items: str};
const formatIds = LIBRARY.formats.map((f) => f.id);
const hookIds = LIBRARY.hooks.map((h) => h.id);
const lib = (title: string, key: string, item: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
  JSON.stringify(
    {
      $schema: 'http://json-schema.org/draft-07/schema#',
      title,
      description: 'Generated by scripts/reel-docs.ts.',
      type: 'object',
      properties: {$schema: str, [key]: {type: 'array', items: item}, ...extra},
      required: [key],
    },
    null,
    2,
  );
write(
  'library/schemas/formats.schema.json',
  lib('Reelsmith formats', 'formats', {
    type: 'object',
    required: ['id', 'title', 'shelf', 'express', 'length', 'aspect', 'platforms', 'scenes', 'beats', 'useWhen', 'hooks'],
    properties: {
      id: {type: 'string', pattern: '^[a-z0-9-]+$'},
      title: str,
      shelf: str,
      express: {type: 'boolean', description: 'true: built from blocks by the express lane; false: custom, routed to the video-director skill'},
      length: str,
      aspect: str,
      platforms: strs,
      scenes: {type: 'array', items: {type: 'string', enum: [...Object.keys(S.blocks), 'custom']}},
      beats: str,
      useWhen: str,
      hooks: {type: 'array', items: {type: 'string', enum: hookIds}},
      notes: str,
    },
    additionalProperties: false,
  }),
);
write(
  'library/schemas/hooks.schema.json',
  lib(
    'Reelsmith hooks',
    'hooks',
    {
      type: 'object',
      required: ['id', 'template', 'example', 'formats'],
      properties: {id: str, template: {type: 'string', description: '{slot} placeholders; data slots are filled with a sourced number'}, example: str, formats: {type: 'array', items: {type: 'string', enum: formatIds}}, note: str},
      additionalProperties: false,
    },
    {dataSlots: strs},
  ),
);
write(
  'library/schemas/niches.schema.json',
  lib('Reelsmith niches', 'niches', {
    type: 'object',
    required: ['id', 'name', 'angles'],
    properties: {
      id: str,
      name: str,
      angles: {
        type: 'array',
        items: {
          type: 'object',
          required: ['id', 'title', 'formats', 'slots'],
          properties: {id: str, title: str, formats: {type: 'array', items: {type: 'string', enum: formatIds}}, slots: {type: 'object', additionalProperties: {type: 'string'}}},
          additionalProperties: false,
        },
      },
    },
    additionalProperties: false,
  }, {$comment: str, slotFormats: {type: 'object', description: 'angle slot -> formats it implies', additionalProperties: {type: 'array', items: {type: 'string', enum: formatIds}}}}),
);

// ------------------------------------------------------------------ docs/reel-blocks.md

const fieldLine = (k: string, f: Field, indent = ''): string[] => {
  const lim = f.type.endsWith('[]') ? [f.min || f.max ? `${f.min ?? 0}-${f.max ?? 'n'} items` : '', f.itemMax ? `≤${f.itemMax} chars each` : ''].filter(Boolean).join(', ') : f.max ? `≤${f.max} chars` : '';
  const type = f.type === 'enum' ? f.values!.map((v) => `\`${v}\``).join(' \\| ') : `${f.type}`;
  const row = `| ${indent}\`${k}\`${f.required ? '' : '?'} | ${type} | ${lim} | ${[f.hint, f.default !== undefined ? `default \`${JSON.stringify(f.default)}\`` : ''].filter(Boolean).join('; ')} |`;
  return [row, ...Object.entries(f.fields ?? {}).flatMap(([k2, f2]) => fieldLine(k2, f2, `${indent}${k}.`))];
};

const md = [
  '# Reel blocks',
  '',
  `Generated from \`src/reel/blocks.json\` (v${S.version}) by \`npx tsx scripts/reel-docs.ts\`. Do not edit by hand.`,
  '',
  'A reel is `videos/<slug>/reel.json`: a format, an aspect and 2-14 scenes. Each scene is one block. Durations, music, SFX and safe areas are computed; `reel check` validates and prints how much to cut. `?` marks an optional field.',
  '',
  '## Reel fields',
  '',
  '| Field | Type | Limit | Notes |',
  '| --- | --- | --- | --- |',
  ...Object.entries(S.reel.fields).flatMap(([k, f]) => fieldLine(k, f)),
  '',
  '## Fields on every scene',
  '',
  '| Field | Type | Limit | Notes |',
  '| --- | --- | --- | --- |',
  ...Object.entries(S.common).flatMap(([k, f]) => fieldLine(k, f)),
  '',
  '## Aspects and destinations',
  '',
  '| Destination | Aspects | Length |',
  '| --- | --- | --- |',
  ...Object.entries(S.destinations).map(([k, d]) => `| \`${k}\` | ${d.aspects.join(', ')} | ${d.minSeconds ? `${d.minSeconds}-` : '≤ '}${d.maxSeconds ?? '-'} s |`),
  '',
  ...Object.entries(S.blocks).flatMap(([type, b]) => [
    `## \`${type}\``,
    '',
    b.use,
    '',
    '| Field | Type | Limit | Notes |',
    '| --- | --- | --- | --- |',
    ...Object.entries(b.fields).flatMap(([k, f]) => fieldLine(k, f)),
    '',
    `Used by: ${LIBRARY.formats.filter((f) => f.scenes.includes(type)).map((f) => f.id).join(', ') || '-'}`,
    '',
  ]),
].join('\n');
write('docs/reel-blocks.md', md);

// ------------------------------------------------------------------ library check

const blockTypes = new Set(Object.keys(S.blocks));
const dataSlots = new Set(JSON.parse(readFileSync(join(ROOT, 'library/hooks.json'), 'utf8')).dataSlots as string[]);
for (const f of LIBRARY.formats) {
  for (const h of f.hooks) if (!hookIds.includes(h)) problems.push(`formats.json ${f.id}: unknown hook ${h}`);
  if (!f.express) continue;
  for (const s of f.scenes) if (!blockTypes.has(s)) problems.push(`formats.json ${f.id}: unknown block ${s}`);
  const ex = join(ROOT, 'library/formats', `${f.id}.json`);
  if (!existsSync(ex)) {
    problems.push(`library/formats/${f.id}.json missing (every express format needs an example)`);
    continue;
  }
  const reel = JSON.parse(readFileSync(ex, 'utf8')) as Reel;
  if (reel.format !== f.id) problems.push(`library/formats/${f.id}.json: format is "${reel.format}"`);
  for (const i of validateReel(reel, {formats: formatIds}).filter((x) => x.level === 'error')) problems.push(`library/formats/${f.id}.json ${i.path}: ${i.msg}`);
}
for (const h of LIBRARY.hooks) for (const fid of h.formats) if (!formatIds.includes(fid)) problems.push(`hooks.json ${h.id}: unknown format ${fid}`);
const angleIds = new Set<string>();
for (const n of LIBRARY.niches)
  for (const a of n.angles) {
    if (angleIds.has(a.id)) problems.push(`niches.json: duplicate angle id ${a.id}`);
    angleIds.add(a.id);
    for (const fid of a.formats) if (!formatIds.includes(fid)) problems.push(`niches.json ${a.id}: unknown format ${fid}`);
    for (const [k, v] of Object.entries(a.slots)) if (dataSlots.has(k)) problems.push(`niches.json ${a.id}: slot ${k} is a data slot (fill it per video from a source, not in the library): "${v}"`);
  }
const ideasPerFormat = new Map<string, number>();
for (const i of LIBRARY.ideas) ideasPerFormat.set(i.format, (ideasPerFormat.get(i.format) ?? 0) + 1);
const orphan = LIBRARY.formats.filter((f) => f.express && !ideasPerFormat.get(f.id)).map((f) => f.id);
if (orphan.length) console.log(`note: express formats with no generated ideas: ${orphan.join(', ')}`);

console.log(`library: ${LIBRARY.formats.length} formats (${LIBRARY.formats.filter((f) => f.express).length} express), ${LIBRARY.hooks.length} hooks, ${LIBRARY.niches.length} niches, ${angleIds.size} angles, ${LIBRARY.ideaCount} ideas`);
if (problems.length) {
  for (const p of problems) console.log(`  PROBLEM ${p}`);
  process.exit(1);
}
console.log('OK');
