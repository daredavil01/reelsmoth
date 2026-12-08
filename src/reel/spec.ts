// Express-lane core: the reel.json shape, its validator and the auto-timing
// planner. Pure TypeScript (no React), shared by the Reel composition, the
// `reel` CLI and the PostToolUse validation hook. The rules themselves live
// in blocks.json so the Python planner skill reads the same numbers.
import audioIndex from '../../public/audio/index.json';
import spec from './blocks.json';
import {TIMING} from '../lib/springs';
import type {MusicCue, SfxCue, Timeline} from '../lib/timeline';

export type Aspect = '9:16' | '16:9' | '1:1' | '4:5';
export type BlockType = keyof typeof spec.blocks;
export const BLOCK_TYPES = Object.keys(spec.blocks) as BlockType[];
export const ASPECTS = spec.aspects as Record<Aspect, {width: number; height: number; label: string}>;
export const DESTINATIONS = spec.destinations as Record<string, {aspects: Aspect[]; maxSeconds?: number; minSeconds?: number}>;

/** One scene: a block type plus its fields (see blocks.json). */
export type Scene = {type: BlockType; id?: string; hero?: boolean; seconds?: number; source?: string} & Record<string, unknown>;

export type Reel = {
  $schema?: string;
  format: string;
  title?: string;
  aspect?: Aspect;
  destinations?: string[];
  fps?: number;
  idea?: string;
  music?: string;
  sfx?: boolean;
  exampleData?: boolean;
  sources?: string[];
  scenes: Scene[];
};

/** Scenes overlap by this much so one leaves while the next arrives. */
export const OVERLAP = 0.25;

type FieldSpec = {
  type: string;
  required?: boolean;
  max?: number;
  min?: number;
  itemMax?: number;
  values?: string[];
  default?: unknown;
  hint?: string;
  fields?: Record<string, FieldSpec>;
};
type TimingSpec = {
  enter: number;
  read?: string[];
  min: number;
  fixed?: number;
  perItem?: number;
  items?: string[];
  perChar?: number;
  chars?: string;
  perStep?: number;
  countdown?: string;
};
type SfxSpec = {src: string; offset?: number; gain: number; each?: string; step?: number; at?: string};
type BlockSpec = {use: string; fields: Record<string, FieldSpec>; timing: TimingSpec; sfx?: SfxSpec[]};

export const blockSpec = (type: BlockType): BlockSpec => (spec.blocks as Record<string, BlockSpec>)[type];

// ---------------------------------------------------------------- helpers

/** Values at a dotted path; `items.label` maps over arrays. */
const at = (obj: unknown, path: string): unknown[] => {
  let cur: unknown[] = [obj];
  for (const key of path.split('.')) {
    const next: unknown[] = [];
    for (const c of cur) {
      for (const x of Array.isArray(c) ? c : [c]) {
        if (x && typeof x === 'object') next.push((x as Record<string, unknown>)[key]);
      }
    }
    cur = next;
  }
  return cur.flatMap((x) => (Array.isArray(x) ? x : [x])).filter((x) => x !== undefined && x !== null);
};

const words = (vals: unknown[]): number =>
  vals.map((v) => String(v).trim().split(/\s+/).filter(Boolean).length).reduce((a, b) => a + b, 0);

const count = (vals: unknown[]): number => vals.length;

/** Reading hold for a word count, the house rule (springs.ts readingHold). */
export const holdFor = (n: number, finalHook = false): number => {
  const h = TIMING.minHold + Math.max(0, n - 3) * TIMING.holdPerExtraWord;
  return finalHook ? Math.max(h, TIMING.finalHookHold) : h;
};

const round2 = (x: number) => Math.round(x * 100) / 100;

// ---------------------------------------------------------------- ids, hero

/** Beat id per scene: explicit id, else the type, with -2, -3 for repeats. */
export const sceneIds = (reel: Reel): string[] => {
  const seen = new Map<string, number>();
  return reel.scenes.map((s) => {
    if (s.id) return s.id;
    const n = (seen.get(s.type) ?? 0) + 1;
    seen.set(s.type, n);
    return n === 1 ? s.type : `${s.type}-${n}`;
  });
};

/** Blocks that are fully readable on their first frame, so they can open a video. */
export const FRAME0_OK: BlockType[] = ['hook', 'title', 'text', 'stat', 'item', 'quote', 'poster', 'quiz', 'cta'];

const HERO_TYPES: BlockType[] = ['stat', 'poster', 'race', 'quiz', 'bars', 'kpis', 'chart', 'breakdown', 'tiers'];

/** Index of the hero scene: the one marked, else the first big-number scene, else scene 2. */
export const heroIndex = (reel: Reel): number => {
  const marked = reel.scenes.findIndex((s) => s.hero);
  if (marked >= 0) return marked;
  const auto = reel.scenes.findIndex((s, i) => i > 0 && HERO_TYPES.includes(s.type));
  return auto >= 0 ? auto : Math.min(1, reel.scenes.length - 1);
};

// ---------------------------------------------------------------- timing

/** Seconds a scene needs: entrance + reading hold + per-item / per-char time. */
export const sceneSeconds = (s: Scene, isLast: boolean): number => {
  if (typeof s.seconds === 'number' && s.seconds > 0) return s.seconds;
  const t = blockSpec(s.type).timing;
  const read = words((t.read ?? []).flatMap((p) => at(s, p)));
  let sec = t.enter + holdFor(read, isLast) + (t.fixed ?? 0);
  if (t.perItem) {
    const lists = t.items ?? ['items', 'events'];
    const n = Math.max(...lists.map((p) => count(at(s, p))), 0);
    sec += t.perItem * n;
  }
  if (t.perChar && t.chars) sec += t.perChar * String(s[t.chars] ?? '').length;
  if (t.perStep) sec += (Number(s.stepSec ?? 1) || 1) * count(at(s, 'steps'));
  if (t.countdown) sec += Number(s[t.countdown] ?? 3);
  if (isLast) sec += 0.6; // the end card holds still a little longer
  return round2(Math.max(t.min, sec));
};

// ---------------------------------------------------------------- audio

type AudioIndex = {
  sfx: Record<string, {src: string; peak: number}>;
  music: Record<string, {src: string; dropAt: number; length: number; mood: string[]}>;
  defaultMusic: string;
};
const AUDIO = audioIndex as AudioIndex;

/** Moment inside a scene (seconds from its start) for `at:` cues. */
/** Prompt block: typing starts at 0.2 s, submit 0.35 s after the last character. */
export const promptMoments = (s: Scene) => {
  const chars = String(s.prompt ?? '').length;
  const delay = 0.2;
  const pause = 0.35;
  return {delay, pause, submit: delay + chars * TIMING.typePerChar + pause};
};

/** Quiz block: when the countdown starts and when the answer is revealed (seconds into the scene). */
export const quizMoments = (s: Scene) => {
  const t = blockSpec('quiz').timing;
  const read = words([s.question, ...((s.options as string[]) ?? [])]);
  const countFrom = round2(t.enter + Math.min(2.4, holdFor(read) * 0.7));
  const n = Number(s.countdown ?? 3);
  return {countFrom, count: n, reveal: countFrom + n};
};

const cueMoment = (s: Scene, which: string): number[] => {
  if (s.type === 'prompt' && which === 'submit') return [promptMoments(s).submit];
  if (s.type === 'quiz') {
    const q = quizMoments(s);
    if (which === 'countdown') return Array.from({length: q.count}, (_, i) => q.countFrom + i);
    if (which === 'reveal') return [q.reveal];
  }
  return [];
};

const sfxCues = (reel: Reel, ids: string[], hero: number): SfxCue[] => {
  if (reel.sfx === false) return [];
  const cues: SfxCue[] = [];
  const peak = (k: string) => AUDIO.sfx[k];
  reel.scenes.forEach((s, i) => {
    for (const c of blockSpec(s.type).sfx ?? []) {
      const lib = peak(c.src);
      if (!lib) continue;
      const base = {beat: ids[i], src: lib.src, peak: lib.peak, gain: c.gain};
      if (c.at) {
        for (const m of cueMoment(s, c.at)) cues.push({...base, offset: round2(m)});
      } else if (c.each) {
        const n = count(at(s, c.each));
        for (let k = 0; k < n; k++) cues.push({...base, offset: round2((c.offset ?? 0) + k * (c.step ?? 0.2))});
      } else {
        cues.push({...base, offset: c.offset ?? 0});
      }
    }
    if (i === hero && i > 0) {
      const riser = peak('riser');
      const impact = peak('impact');
      if (riser) cues.push({beat: ids[i], src: riser.src, peak: riser.peak, gain: 0.16, offset: 0});
      if (impact) cues.push({beat: ids[i], src: impact.src, peak: impact.peak, gain: 0.3, offset: 0});
    }
  });
  return cues;
};

const musicCue = (reel: Reel, ids: string[], hero: number): MusicCue | undefined => {
  const pick = reel.music ?? 'auto';
  if (pick === 'none') return undefined;
  const id = pick === 'auto' ? AUDIO.defaultMusic : pick;
  const track = AUDIO.music[id];
  if (!track) return undefined;
  return {src: track.src, dropAt: track.dropAt, dropOn: ids[hero], volume: 0.55, fadeIn: 0.3, fadeOut: 1.2};
};

// ---------------------------------------------------------------- plan

/** The timeline for a reel: beats from scene timings, audio from the block spec. */
export const planTimeline = (reel: Reel, aspect: Aspect = reel.aspect ?? '9:16'): Timeline => {
  const {width, height} = ASPECTS[aspect];
  const ids = sceneIds(reel);
  const hero = heroIndex(reel);
  let start = 0;
  const beats = reel.scenes.map((s, i) => {
    const duration = sceneSeconds(s, i === reel.scenes.length - 1);
    const b = {id: ids[i], start: round2(start), duration, label: s.type, ...(i === hero ? {hero: true} : {})};
    start += duration - OVERLAP;
    return b;
  });
  const music = musicCue(reel, ids, hero);
  const sfx = sfxCues(reel, ids, hero);
  return {
    fps: reel.fps ?? 30,
    width,
    height,
    beats,
    ...(music || sfx.length ? {audio: {...(music ? {music} : {}), ...(sfx.length ? {sfx} : {})}} : {}),
  };
};

export const totalSeconds = (t: Timeline): number => Math.max(...t.beats.map((b) => b.start + b.duration));

// ---------------------------------------------------------------- validate

export type Issue = {path: string; msg: string; level: 'error' | 'warn'};

const typeOk = (f: FieldSpec, v: unknown): boolean => {
  switch (f.type) {
    case 'string':
      return typeof v === 'string';
    case 'number':
      return typeof v === 'number' && Number.isFinite(v);
    case 'integer':
      return Number.isInteger(v);
    case 'boolean':
      return typeof v === 'boolean';
    case 'enum':
      return typeof v === 'string' && (f.values ?? []).includes(v);
    case 'words':
      return typeof v === 'string' || (Array.isArray(v) && v.every((x) => typeof x === 'string'));
    case 'string[]':
      return Array.isArray(v) && v.every((x) => typeof x === 'string');
    case 'number[]':
      return Array.isArray(v) && v.every((x) => typeof x === 'number' && Number.isFinite(x));
    case 'object[]':
      return Array.isArray(v) && v.every((x) => x && typeof x === 'object' && !Array.isArray(x));
    case 'object':
      return !!v && typeof v === 'object' && !Array.isArray(v);
    default:
      return true;
  }
};

const checkFields = (fields: Record<string, FieldSpec>, obj: Record<string, unknown>, path: string, out: Issue[], extra: string[] = []) => {
  for (const k of Object.keys(obj)) {
    if (!(k in fields) && !extra.includes(k)) {
      out.push({path: `${path}.${k}`, level: 'error', msg: `unknown field; allowed: ${[...Object.keys(fields), ...extra].join(', ')}`});
    }
  }
  for (const [k, f] of Object.entries(fields)) {
    const v = obj[k];
    const p = `${path}.${k}`;
    if (v === undefined || v === null) {
      if (f.required) out.push({path: p, level: 'error', msg: `required (${f.type}${f.hint ? `: ${f.hint}` : ''})`});
      continue;
    }
    if (!typeOk(f, v)) {
      out.push({path: p, level: 'error', msg: `must be ${f.type === 'enum' ? `one of ${f.values!.join(' | ')}` : f.type}, got ${JSON.stringify(v).slice(0, 40)}`});
      continue;
    }
    if (f.type === 'string' && f.max && (v as string).length > f.max) {
      out.push({path: p, level: 'error', msg: `${(v as string).length} chars > ${f.max}; cut ${(v as string).length - f.max} ("${(v as string).slice(0, 40)}")`});
    }
    if (f.type === 'words' && Array.isArray(v) && f.max && v.length > f.max) {
      out.push({path: p, level: 'error', msg: `${v.length} words > ${f.max}; one accent that means something`});
    }
    if (f.type.endsWith('[]')) {
      const arr = v as unknown[];
      if (f.min && arr.length < f.min) out.push({path: p, level: 'error', msg: `${arr.length} items < ${f.min} minimum`});
      if (f.max && arr.length > f.max) out.push({path: p, level: 'error', msg: `${arr.length} items > ${f.max}; split into two scenes`});
      if (f.itemMax) {
        arr.forEach((x, i) => {
          if (typeof x === 'string' && x.length > f.itemMax!) {
            out.push({path: `${p}[${i}]`, level: 'error', msg: `${x.length} chars > ${f.itemMax}; cut ${x.length - f.itemMax!} ("${x.slice(0, 40)}")`});
          }
        });
      }
      if (f.type === 'object[]' && f.fields) arr.forEach((x, i) => checkFields(f.fields!, x as Record<string, unknown>, `${p}[${i}]`, out));
    }
    if (f.type === 'object' && f.fields) checkFields(f.fields, v as Record<string, unknown>, p, out);
  }
};

/** Block-specific rules the field spec can't express. */
const semantic = (s: Scene, p: string, out: Issue[]) => {
  const bare = (w: string) => w.replace(/[^\p{L}\p{N}]/gu, '');
  const words = (x: unknown) => (typeof x === 'string' ? x.split(/\s+/).map(bare) : []);
  for (const key of ['accent']) {
    const acc = s[key];
    const list = Array.isArray(acc) ? (acc as string[]) : typeof acc === 'string' ? [acc] : [];
    const text = s.type === 'quote' || s.type === 'title' || s.type === 'hook' || s.type === 'text' ? s.text : undefined;
    for (const a of list) {
      if (!words(text).some((w) => w === bare(a))) {
        out.push({path: `${p}.accent`, level: 'warn', msg: `"${a}" is not a word of text; it won't be coloured`});
      }
    }
  }
  if (s.type === 'quiz') {
    const n = (s.options as string[] | undefined)?.length ?? 0;
    if (typeof s.answer === 'number' && (s.answer < 0 || s.answer >= n)) {
      out.push({path: `${p}.answer`, level: 'error', msg: `answer ${s.answer} is not an option index (0..${n - 1})`});
    }
  }
  if (s.type === 'race') {
    const steps = (s.steps as string[] | undefined)?.length ?? 0;
    (s.series as {label: string; values: number[]}[] | undefined)?.forEach((x, i) => {
      if (x.values?.length !== steps) out.push({path: `${p}.series[${i}].values`, level: 'error', msg: `${x.values?.length} values for ${steps} steps`});
    });
  }
  if (s.type === 'stat' && typeof s.value === 'number' && s.value < 0) {
    out.push({path: `${p}.value`, level: 'error', msg: 'negative numbers are not supported; put the sign in prefix'});
  }
};

export const validateReel = (reel: Reel, opts: {formats?: string[]} = {}): Issue[] => {
  const out: Issue[] = [];
  if (!reel || typeof reel !== 'object') return [{path: '$', level: 'error', msg: 'not a JSON object'}];
  const top = spec.reel.fields as Record<string, FieldSpec>;
  const {scenes, ...rest} = reel;
  checkFields({...top, scenes: {type: 'object[]'}}, {...rest, scenes: scenes ?? []}, '$', out, ['$schema']);
  if (!Array.isArray(scenes) || scenes.length < 2) out.push({path: '$.scenes', level: 'error', msg: 'needs at least 2 scenes (hook ... cta)'});
  if (Array.isArray(scenes) && scenes.length > 14) out.push({path: '$.scenes', level: 'error', msg: `${scenes.length} scenes > 14; make two videos`});
  if (opts.formats && reel.format && !opts.formats.includes(reel.format)) {
    out.push({path: '$.format', level: 'warn', msg: `unknown format "${reel.format}" (see \`reel formats\`)`});
  }
  const common = spec.common as Record<string, FieldSpec>;
  (scenes ?? []).forEach((s, i) => {
    const p = `$.scenes[${i}]`;
    if (!s || typeof s !== 'object') return out.push({path: p, level: 'error', msg: 'scene must be an object'});
    if (!BLOCK_TYPES.includes(s.type)) {
      return out.push({path: `${p}.type`, level: 'error', msg: `unknown block "${String(s.type)}"; one of ${BLOCK_TYPES.join(', ')}`});
    }
    const {type: _t, ...fields} = s;
    checkFields({...common, ...blockSpec(s.type).fields}, fields, p, out);
    semantic(s, p, out);
    if (s.id !== undefined && !/^[a-z][a-z0-9-]*$/.test(String(s.id))) out.push({path: `${p}.id`, level: 'error', msg: 'kebab-case only'});
  });
  if (out.some((x) => x.level === 'error')) return out;

  // Whole-video rules (only once the scenes are well formed).
  const ids = sceneIds(reel);
  const dup = ids.find((id, i) => ids.indexOf(id) !== i);
  if (dup) out.push({path: '$.scenes', level: 'error', msg: `duplicate scene id "${dup}"`});
  if (reel.scenes.filter((s) => s.hero).length > 1) out.push({path: '$.scenes', level: 'error', msg: 'more than one hero scene (one hero moment per video)'});
  if (!FRAME0_OK.includes(reel.scenes[0].type)) {
    out.push({path: '$.scenes[0]', level: 'warn', msg: `${reel.scenes[0].type} is not readable on frame 0 (the feed thumbnail); open on ${FRAME0_OK.slice(0, 4).join(', ')}...`});
  }
  const last = reel.scenes.at(-1)!;
  if (last.type !== 'cta' && !(reel.destinations ?? []).includes('web-loop')) {
    out.push({path: `$.scenes[${reel.scenes.length - 1}]`, level: 'warn', msg: 'no cta end card'});
  }
  const t = planTimeline(reel);
  const total = totalSeconds(t);
  const aspect = reel.aspect ?? '9:16';
  for (const d of reel.destinations ?? []) {
    const ds = DESTINATIONS[d];
    if (!ds) {
      out.push({path: '$.destinations', level: 'error', msg: `unknown destination "${d}"; one of ${Object.keys(DESTINATIONS).join(', ')}`});
      continue;
    }
    if (ds.maxSeconds && total > ds.maxSeconds) out.push({path: '$.destinations', level: 'error', msg: `${d}: ${total.toFixed(1)} s > ${ds.maxSeconds} s`});
    if (ds.minSeconds && total < ds.minSeconds) out.push({path: '$.destinations', level: 'error', msg: `${d}: ${total.toFixed(1)} s < ${ds.minSeconds} s`});
    if (!ds.aspects.includes(aspect)) out.push({path: '$.destinations', level: 'warn', msg: `${d} needs ${ds.aspects[0]}; it will be rendered as a second aspect`});
  }
  const dataScene = reel.scenes.some((s) => ['stat', 'bars', 'race', 'kpis', 'poster', 'chart', 'breakdown'].includes(s.type));
  if (dataScene && !reel.exampleData && !(reel.sources?.length) && !reel.scenes.some((s) => s.source)) {
    out.push({path: '$.sources', level: 'warn', msg: 'numbers with no source: add sources[] or set exampleData: true'});
  }
  return out;
};

/** Aspects to render: the reel's own, plus any a destination needs. */
export const aspectsFor = (reel: Reel): Aspect[] => {
  const primary = reel.aspect ?? '9:16';
  const set = new Set<Aspect>([primary]);
  for (const d of reel.destinations ?? []) {
    const ds = DESTINATIONS[d];
    if (ds && !ds.aspects.includes(primary)) set.add(ds.aspects[0]);
  }
  return [...set];
};

/** Destinations served by each aspect. */
export const destinationsByAspect = (reel: Reel): Record<string, string[]> => {
  const primary = reel.aspect ?? '9:16';
  const out: Record<string, string[]> = {};
  for (const d of reel.destinations ?? []) {
    const ds = DESTINATIONS[d];
    const a = !ds || ds.aspects.includes(primary) ? primary : ds.aspects[0];
    (out[a] ??= []).push(d);
  }
  return out;
};

export const aspectTag = (a: Aspect) => a.replace(':', 'x');
