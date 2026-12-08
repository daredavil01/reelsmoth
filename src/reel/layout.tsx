import {createContext, useContext} from 'react';
import {useVideoConfig} from 'remotion';
import {BRAND} from '../lib/brand';
import type {Reel, Scene} from './spec';

// Blocks read the canvas from this context rather than useVideoConfig(), so
// the same scene renders full size in <Reel> and scaled down inside a
// <ReelSheet> tile (whose own video config is the sheet's).
export type Canvas = {width: number; height: number; fps: number};
const CanvasCtx = createContext<Canvas | null>(null);
export const CanvasProvider = CanvasCtx.Provider;

export const useCanvas = (): Canvas => {
  const own = useContext(CanvasCtx);
  const v = useVideoConfig();
  return own ?? {width: v.width, height: v.height, fps: v.fps};
};

export type Box = {top: number; left: number; width: number; height: number};

/**
 * Where text may go. 9:16 uses the box that is safe on Shorts, Reels and
 * TikTok at once (x 120-960, y 288-1248 on 1080x1920: TikTok's 120 px
 * sides, YouTube's 288 px top, Meta's 35% bottom); the other aspects use a
 * generous margin, never within 60 px of an edge. `u` scales brand type
 * sizes, which are set for a 1080 px short side.
 */
export const useLayout = () => {
  const {width, height} = useCanvas();
  const u = Math.min(width, height) / 1080;
  const ratio = height / width;
  const tall = ratio >= 1.7;
  const portrait = ratio > 1.1;
  const landscape = ratio < 0.9;
  const side = Math.max(60, tall ? (120 / 1080) * width : landscape ? 0.075 * width : 0.085 * width);
  const top = tall ? 0.15 * height : Math.max(60, (landscape ? 0.1 : 0.085) * height);
  const bottom = tall ? 0.35 * height : Math.max(60, (landscape ? 0.1 : 0.085) * height);
  const box: Box = {top, left: side, width: width - 2 * side, height: height - top - bottom};
  return {width, height, u, tall, portrait, landscape, box};
};

/**
 * Font size so `text` fits a width x height area: min(base, area fit,
 * longest-word fit). Char widths are em fractions for the brand faces
 * (display bold ~0.58, body ~0.52, mono 0.6). Deterministic: no DOM
 * measuring, so the CLI and the render agree.
 */
export const fitFont = (
  text: string,
  o: {base: number; width: number; height: number; charW?: number; lineHeight?: number; min?: number},
): number => {
  const charW = o.charW ?? 0.58;
  const lh = o.lineHeight ?? 1.08;
  const n = Math.max(1, text.length);
  const longest = Math.max(1, ...text.split(/\s+/).map((w) => w.length));
  const area = Math.sqrt((o.width * o.height) / (n * charW * 1.22 * lh));
  const word = o.width / (longest * charW * 1.04);
  return Math.max(o.min ?? 18, Math.floor(Math.min(o.base, area, word)));
};

// Approximate advance widths (em) of the bold display face, for figures
// whose glyphs vary a lot in width ('%' vs '1'). Deterministic, no DOM.
const EM: Record<string, number> = {' ': 0.26, '.': 0.28, ',': 0.28, ':': 0.28, ';': 0.28, '!': 0.3, "'": 0.25, '’': 0.25, '-': 0.42, '/': 0.42, '(': 0.36, ')': 0.36, '%': 0.94, '$': 0.66, '€': 0.66, '£': 0.66, '+': 0.64, '×': 0.6, '?': 0.52, '1': 0.48, I: 0.32, M: 0.9, W: 1.0, m: 0.9, w: 0.84, i: 0.27, l: 0.27, j: 0.27, f: 0.38, t: 0.4, r: 0.4};
const emOf = (c: string) => EM[c] ?? (/\p{N}/u.test(c) ? 0.66 : /\p{Lu}/u.test(c) ? 0.72 : /\p{Ll}/u.test(c) ? 0.58 : 0.62);
/** Width of `text` in em, including letter spacing (em per character). */
export const emWidth = (text: string, tracking = 0) => [...text].reduce((a, c) => a + emOf(c) + tracking, 0);

/** Lines `text` wraps to at `size` px in `width` px (greedy, by words). */
export const lineCount = (text: string, size: number, width: number, tracking = 0) => {
  let lines = 1;
  let x = 0;
  for (const w of text.split(/\s+/).filter(Boolean)) {
    const ww = emWidth(w, tracking) * size;
    const sp = x ? emWidth(' ') * size : 0;
    if (x && x + sp + ww > width) {
      lines++;
      x = ww;
    } else x += sp + ww;
  }
  return lines;
};

/** What a block knows about its place in the reel. */
export type ReelCtxValue = {
  reel: Reel;
  scene: Scene;
  index: number;
  id: string;
  first: boolean;
  last: boolean;
  hero: boolean;
  /** 1-based position among scenes of the same type. */
  nth: number;
};
const ReelCtx = createContext<ReelCtxValue | null>(null);
export const ReelProvider = ReelCtx.Provider;
export const useReel = (): ReelCtxValue => {
  const v = useContext(ReelCtx);
  if (!v) throw new Error('useReel outside a reel scene');
  return v;
};

// Shared type styles, all from brand tokens.
export const TYPE = {
  display: (fontSize: number, weight = 800): React.CSSProperties => ({
    fontFamily: BRAND.fonts.display,
    fontWeight: weight,
    fontSize,
    letterSpacing: BRAND.type.displayTracking,
    lineHeight: 1.04,
    color: BRAND.colors.text,
  }),
  body: (fontSize: number, weight = 500): React.CSSProperties => ({
    fontFamily: BRAND.fonts.body,
    fontWeight: weight,
    fontSize,
    lineHeight: 1.25,
    color: BRAND.colors.text,
  }),
  label: (u: number, color: string = BRAND.colors.muted): React.CSSProperties => ({
    fontFamily: BRAND.fonts.mono,
    // Labels on a phone-first reel: 1.3x the brand size (36 px on a 1080
    // canvas, ~12 px on a 360 px phone), never smaller.
    fontSize: BRAND.type.labelPx * u * 1.3,
    letterSpacing: BRAND.type.labelTracking,
    textTransform: 'uppercase',
    color,
  }),
  mono: (fontSize: number): React.CSSProperties => ({
    fontFamily: BRAND.fonts.mono,
    fontSize,
    fontVariantNumeric: 'tabular-nums',
    lineHeight: 1,
  }),
};

/** Accent matching that ignores punctuation, the same way MaskReveal does. */
export const bare = (w: string) => w.replace(/[^\p{L}\p{N}]/gu, '');
