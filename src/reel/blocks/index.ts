import type {BlockType} from '../spec';
import {Bars, Breakdown, Chart, Kpis, Poster, Race, Stat} from './data';
import {Prompt, Quiz, Screen} from './demo';
import {Compare, Flow, Item, List, Tiers, Timeline} from './list';
import {Cta, Hook, Quote, Text, Title} from './text';

type Block = React.FC<{s: Record<string, unknown>}>;

// One component per block type in blocks.json. Adding a block: write the
// component, add it here and to blocks.json, then `npm run reel:docs`.
export const BLOCKS: Record<BlockType, Block> = {
  hook: Hook,
  title: Title,
  text: Text,
  stat: Stat,
  item: Item,
  list: List,
  compare: Compare,
  quote: Quote,
  bars: Bars,
  race: Race,
  timeline: Timeline,
  prompt: Prompt,
  screen: Screen,
  quiz: Quiz,
  poster: Poster,
  kpis: Kpis,
  breakdown: Breakdown,
  chart: Chart,
  tiers: Tiers,
  flow: Flow,
  cta: Cta,
};
