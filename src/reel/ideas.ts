// The idea library: niche angle x format x hook, generated (never stored), so
// thousands of ideas cost nothing until queried. `reel ideas` prints a few
// lines; Claude never reads the whole library.
import formatsJson from '../../library/formats.json';
import hooksJson from '../../library/hooks.json';
import nichesJson from '../../library/niches.json';

export type FormatMeta = {
  id: string;
  title: string;
  shelf: string;
  express: boolean;
  length: string;
  aspect: string;
  platforms: string[];
  scenes: string[];
  beats: string;
  useWhen: string;
  hooks: string[];
  notes?: string;
};
export type HookMeta = {id: string; template: string; example: string; formats: string[]; note?: string};
export type Angle = {id: string; title: string; formats: string[]; slots: Record<string, string>};
export type Niche = {id: string; name: string; angles: Angle[]};

export type Idea = {
  id: string;
  niche: string;
  nicheName: string;
  angle: string;
  angleTitle: string;
  format: string;
  hook: string;
  /** The hook template filled from the angle; {n}-style blanks are data to source. */
  line: string;
  platforms: string[];
};

const formats = (formatsJson as unknown as {formats: FormatMeta[]}).formats;
const hooks = (hooksJson as unknown as {hooks: HookMeta[]}).hooks;
const DATA = new Set((hooksJson as unknown as {dataSlots: string[]}).dataSlots);
const niches = (nichesJson as unknown as {niches: Niche[]}).niches;

/** Formats an angle fits because of the content its slots promise (a/b -> a versus, belief -> a myth...). */
const SLOT_FORMATS: Record<string, string[]> = {
  a: ['x-vs-y', 'this-or-that'],
  belief: ['myth-vs-fact'],
  term: ['definition'],
  question: ['quiz-guess'],
  item: ['cost-breakdown'],
  thing: ['top-n-countdown', 'tier-list', 'tip-list', 'carousel-video'],
  before: ['checklist'],
  action: ['mistake-fix'],
  outcome: ['step-tutorial'],
  pov: ['pov-scenario'],
  whatif: ['compound-calc'],
  product: ['feature-drop', 'news-recap'],
};

const slotsOf = (t: string) => [...t.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
const cap = (s: string) => s.replace(/^(["“]?)(\p{Ll})/u, (_, q: string, c: string) => q + c.toUpperCase());
export const fillTemplate = (t: string, slots: Record<string, string>) => cap(t.replace(/\{(\w+)\}/g, (_, k: string) => slots[k] ?? `{${k}}`));

const build = (): Idea[] => {
  const byId = new Map(formats.map((f) => [f.id, f]));
  const out: Idea[] = [];
  for (const n of niches) {
    for (const a of n.angles) {
      const slots = {topic: a.title, ...a.slots};
      const fits = new Set([...a.formats, ...Object.keys(a.slots).flatMap((k) => SLOT_FORMATS[k] ?? [])]);
      for (const fid of fits) {
        const f = byId.get(fid);
        if (!f || !f.express) continue;
        for (const h of hooks) {
          if (!h.formats.includes(fid) && !f.hooks.includes(h.id)) continue;
          if (!slotsOf(h.template).every((s) => DATA.has(s) || s in slots)) continue;
          out.push({
            id: `${a.id}.${fid}.${h.id}`,
            niche: n.id,
            nicheName: n.name,
            angle: a.id,
            angleTitle: a.title,
            format: fid,
            hook: h.id,
            line: fillTemplate(h.template, slots),
            platforms: f.platforms,
          });
        }
      }
    }
  }
  return out;
};

const IDEAS = build();

export const LIBRARY = {formats, hooks, niches, ideaCount: IDEAS.length, ideas: IDEAS};

export const ideaById = (id: string): Idea | undefined => IDEAS.find((i) => i.id === id);

/** Seeded shuffle (mulberry32) so `--seed` gives a repeatable random pick. */
const shuffle = <T>(xs: T[], seed: string): T[] => {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
  let a = h >>> 0;
  const rnd = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

export const findIdeas = (q: {niche?: string; format?: string; hook?: string; q?: string; platform?: string; seed?: string; limit?: number}) => {
  const words = (q.q ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  let xs = IDEAS.filter(
    (i) =>
      (!q.niche || i.niche === q.niche || i.nicheName.toLowerCase().includes(q.niche.toLowerCase())) &&
      (!q.format || i.format === q.format) &&
      (!q.hook || i.hook === q.hook) &&
      (!q.platform || i.platforms.includes(q.platform)) &&
      words.every((w) => `${i.line} ${i.angleTitle} ${i.nicheName}`.toLowerCase().includes(w)),
  );
  const total = xs.length;
  if (q.seed) xs = shuffle(xs, q.seed);
  else {
    // Default: spread across angles and formats rather than 12 hooks of one angle.
    const seen = new Set<string>();
    const first: Idea[] = [];
    const rest: Idea[] = [];
    for (const i of xs) (seen.has(`${i.angle}.${i.format}`) ? rest : first).push(i), seen.add(`${i.angle}.${i.format}`);
    xs = [...first, ...rest];
  }
  return {items: xs.slice(0, q.limit ?? 10), total};
};

export const ideaBrief = (i: Idea): string => {
  const f = formats.find((x) => x.id === i.format)!;
  const blanks = slotsOf(i.line).filter((s) => DATA.has(s));
  return [
    `idea ${i.id}`,
    `  ${i.nicheName} · ${i.angleTitle}`,
    `  format ${f.id} (${f.title}), ${f.length}, ${f.platforms.join(', ')}: ${f.scenes.join(' > ')}`,
    `  hook line: "${i.line}"${blanks.length ? `  (fill ${blanks.map((b) => `{${b}}`).join(', ')} with a sourced number)` : ''}`,
    `  start: reel new <slug> --idea ${i.id}`,
    `  rules: every number sourced (sources[]) or exampleData: true; write a fresh angle (YouTube and Instagram demote templated, mass-produced videos).`,
  ].join('\n');
};
