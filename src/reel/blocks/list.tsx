import {useCurrentFrame, useVideoConfig} from 'remotion';
import {MaskReveal} from '../../components/MaskReveal';
import {BRAND} from '../../lib/brand';
import {EASE, prog} from '../../lib/easing';
import {SPRING, springAt, TIMING} from '../../lib/springs';
import {fitFont, TYPE, useLayout, useReel} from '../layout';
import {SceneFrame} from '../SceneFrame';

type S = Record<string, unknown>;
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const arr = <T,>(v: unknown) => (Array.isArray(v) ? (v as T[]) : []);

/** A tick drawn with a stroke, so it animates without a font glyph. */
const Tick: React.FC<{size: number; p: number; color: string}> = ({size, p, color}) => (
  <svg width={size} height={size} viewBox="0 0 24 24">
    <path d="M4 12.5l5 5L20 6.5" fill="none" stroke={color} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={26} strokeDashoffset={26 * (1 - p)} />
  </svg>
);
const Cross: React.FC<{size: number; p: number; color: string}> = ({size, p, color}) => (
  <svg width={size} height={size} viewBox="0 0 24 24">
    <path d="M6 6l12 12M18 6L6 18" fill="none" stroke={color} strokeWidth={3.2} strokeLinecap="round" strokeDasharray={34} strokeDashoffset={34 * (1 - p)} />
  </svg>
);

/** item: one entry of a listicle or countdown. */
export const Item: React.FC<{s: S}> = ({s}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const {box, u} = useLayout();
  const {nth, first} = useReel();
  const f = first ? frame + fps : frame;
  const n = str(s.n) || String(nth).padStart(2, '0');
  const title = str(s.title);
  const body = str(s.body);
  const numSize = Math.min(BRAND.type.statPx * u * 0.85, box.height * 0.22);
  const titleSize = fitFont(title, {base: BRAND.type.displayPx * u * 0.8, width: box.width, height: box.height * 0.32});
  const bodySize = body ? fitFont(body, {base: BRAND.type.bodyPx * u * 1.25, width: box.width, height: box.height * 0.22, charW: 0.52}) : 0;
  const pop = springAt(f, fps, 0, SPRING.pop);
  const bodyIn = prog(f, 0.45 * fps, 1.0 * fps);
  return (
    <SceneFrame>
      <div style={{...TYPE.mono(numSize), fontWeight: 700, color: BRAND.colors.accent, transform: `scale(${0.6 + 0.4 * pop})`, transformOrigin: 'left bottom', marginBottom: 24 * u}}>{n}</div>
      <MaskReveal text={title} preroll={first ? 0.9 : 0} style={{...TYPE.display(titleSize, 800), width: '100%'}} />
      {body ? <div style={{...TYPE.body(bodySize), color: BRAND.colors.muted, marginTop: 28 * u, opacity: bodyIn, transform: `translateY(${(1 - bodyIn) * 16 * u}px)`}}>{body}</div> : null}
    </SceneFrame>
  );
};

/** list: steps, checklists and bullets arrive one by one. */
export const List: React.FC<{s: S}> = ({s}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const {box, u} = useLayout();
  const title = str(s.title);
  const items = arr<string>(s.items);
  const style = str(s.style) || 'numbered';
  const titleSize = title ? fitFont(title, {base: BRAND.type.titlePx * u * 1.1, width: box.width, height: box.height * 0.2}) : 0;
  const avail = box.height - (title ? titleSize * 2.3 : 0);
  const longest = items.reduce((a, b) => (b.length > a.length ? b : a), '');
  const rowH = avail / Math.max(items.length, 1);
  const fs = Math.min(fitFont(longest, {base: BRAND.type.titlePx * u * 0.8, width: box.width - 120 * u, height: rowH * 0.82, charW: 0.52}), rowH * 0.45);
  const marker = Math.max(56 * u, fs * 1.25);
  return (
    <SceneFrame>
      {title ? <div style={{...TYPE.display(titleSize, 700), marginBottom: titleSize * 0.8}}>{title}</div> : null}
      <div style={{display: 'flex', flexDirection: 'column', gap: Math.min(26 * u, rowH * 0.18), width: '100%'}}>
        {items.map((it, i) => {
          const at = (0.35 + i * TIMING.staggerItem) * fps;
          const p = prog(frame, at, at + 0.55 * fps, EASE.enter);
          const pop = springAt(frame, fps, 0.35 + i * TIMING.staggerItem, SPRING.pop);
          const markerEl =
            style === 'check' ? (
              <div style={{width: marker, height: marker, borderRadius: 14 * u, backgroundColor: BRAND.colors.accent, display: 'flex', alignItems: 'center', justifyContent: 'center', transform: `scale(${pop})`}}>
                <Tick size={marker * 0.72} p={prog(frame, at + 0.15 * fps, at + 0.5 * fps)} color={BRAND.colors.bg} />
              </div>
            ) : style === 'bullet' ? (
              <div style={{width: marker, height: marker, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
                <div style={{width: 22 * u, height: 22 * u, borderRadius: 11 * u, backgroundColor: BRAND.colors.accent, transform: `scale(${pop})`}} />
              </div>
            ) : (
              <div style={{width: marker, height: marker, borderRadius: marker / 2, border: `${3 * u}px solid ${BRAND.colors.accent}`, display: 'flex', alignItems: 'center', justifyContent: 'center', transform: `scale(${pop})`, ...TYPE.mono(marker * 0.44), color: BRAND.colors.accent, fontWeight: 700}}>
                {i + 1}
              </div>
            );
          return (
            <div key={i} style={{display: 'flex', alignItems: 'center', gap: 28 * u, opacity: p, transform: `translateX(${(1 - p) * -24 * u}px)`}}>
              <div style={{flexShrink: 0}}>{markerEl}</div>
              <div style={{...TYPE.body(fs, 600)}}>{it}</div>
            </div>
          );
        })}
      </div>
    </SceneFrame>
  );
};

const VARIANT_MARK: Record<string, [string, string]> = {
  'myth-fact': ['cross', 'tick'],
  'do-dont': ['cross', 'tick'],
  'before-after': ['none', 'none'],
  vs: ['none', 'none'],
};

/** compare: two panels; side by side on landscape, stacked on portrait. */
export const Compare: React.FC<{s: S}> = ({s}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const {box, u, landscape} = useLayout();
  const variant = str(s.variant) || 'vs';
  const sides = [s.left, s.right] as {label: string; items: string[]}[];
  const gap = 36 * u;
  const panelW = landscape ? (box.width - gap) / 2 : box.width;
  const panelH = landscape ? box.height * 0.86 : (box.height - gap) / 2;
  const all = sides.flatMap((x) => x?.items ?? []);
  const maxItems = Math.max(...sides.map((x) => x?.items?.length ?? 0), 1);
  const longest = all.reduce((a, b) => (b.length > a.length ? b : a), '');
  const labelSize = Number(TYPE.label(u * 1.15).fontSize);
  const rowH = (panelH - 2 * 36 * u - labelSize * 2.2) / maxItems;
  const fs = Math.min(fitFont(longest, {base: BRAND.type.titlePx * u * 0.72, width: panelW - 2 * 40 * u - 60 * u, height: rowH * 0.86, charW: 0.52, lineHeight: 1.25}), rowH * 0.56);
  const marks = VARIANT_MARK[variant] ?? VARIANT_MARK.vs;
  const vs = springAt(frame, fps, 0.55, SPRING.pop);
  return (
    <SceneFrame>
      <div style={{display: 'flex', flexDirection: landscape ? 'row' : 'column', gap, width: '100%', position: 'relative'}}>
        {sides.map((side, k) => {
          const start = 0.1 + k * 0.3;
          const p = prog(frame, start * fps, (start + 0.6) * fps, EASE.enter);
          const good = k === 1;
          const mark = marks[k];
          return (
            <div
              key={k}
              style={{
                width: panelW,
                height: panelH,
                borderRadius: 28 * u,
                padding: 36 * u,
                backgroundColor: BRAND.colors.surface,
                border: `${3 * u}px solid ${good ? BRAND.colors.accent : BRAND.colors.line}`,
                opacity: p,
                transform: landscape ? `translateX(${(1 - p) * (k ? 40 : -40) * u}px)` : `translateY(${(1 - p) * (k ? 40 : -40) * u}px)`,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                gap: 18 * u,
              }}
            >
              <div style={{...TYPE.label(u * 1.15, good ? BRAND.colors.accent : BRAND.colors.muted), marginBottom: 8 * u}}>{side?.label}</div>
              {(side?.items ?? []).map((it, i) => {
                const at = start + 0.35 + i * 0.12;
                const q = prog(frame, at * fps, (at + 0.45) * fps, EASE.enter);
                return (
                  <div key={i} style={{display: 'flex', alignItems: 'center', gap: 16 * u, opacity: q}}>
                    {mark === 'tick' ? <Tick size={fs * 0.9} p={q} color={BRAND.colors.accent} /> : mark === 'cross' ? <Cross size={fs * 0.9} p={q} color={BRAND.colors.muted} /> : null}
                    <div style={{...TYPE.body(fs, good ? 600 : 500), color: good ? BRAND.colors.text : BRAND.colors.muted, textDecoration: mark === 'cross' && variant === 'myth-fact' ? 'line-through' : undefined, textDecorationColor: BRAND.colors.muted}}>
                      {it}
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })}
        {variant === 'vs' ? (
          <div
            style={{
              position: 'absolute',
              left: landscape ? panelW + gap / 2 : box.width / 2,
              top: landscape ? panelH / 2 : panelH + gap / 2,
              width: 110 * u,
              height: 110 * u,
              marginLeft: -55 * u,
              marginTop: -55 * u,
              borderRadius: 55 * u,
              backgroundColor: BRAND.colors.accent,
              color: BRAND.colors.bg,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              ...TYPE.display(46 * u, 900),
              transform: `scale(${vs})`,
            }}
          >
            VS
          </div>
        ) : null}
      </div>
    </SceneFrame>
  );
};

/** timeline: dated events along a vertical line that draws itself. */
export const Timeline: React.FC<{s: S}> = ({s}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const {box, u} = useLayout();
  const title = str(s.title);
  const events = arr<{when: string; what: string}>(s.events);
  const titleSize = title ? fitFont(title, {base: BRAND.type.titlePx * u * 1.1, width: box.width, height: box.height * 0.18}) : 0;
  const avail = box.height - (title ? titleSize * 2.2 : 0);
  const rowH = avail / Math.max(events.length, 1);
  const longest = events.map((e) => e.what).reduce((a, b) => (b.length > a.length ? b : a), '');
  const fs = Math.min(fitFont(longest, {base: BRAND.type.bodyPx * u * 1.35, width: box.width - 80 * u, height: rowH * 0.5, charW: 0.52}), rowH * 0.3);
  const whenSize = Math.min(BRAND.type.labelPx * u * 1.6, rowH * 0.26);
  const per = 0.35;
  const line = prog(frame, 0.3 * fps, (0.3 + per * events.length + 0.3) * fps, EASE.move);
  return (
    <SceneFrame>
      {title ? <div style={{...TYPE.display(titleSize, 700), marginBottom: titleSize * 0.7}}>{title}</div> : null}
      <div style={{position: 'relative', width: '100%', height: rowH * events.length}}>
        <div style={{position: 'absolute', left: 14 * u, top: rowH * 0.3, width: 4 * u, height: (rowH * (events.length - 1)) * line, backgroundColor: BRAND.colors.line}} />
        {events.map((e, i) => {
          const at = 0.3 + per * i + 0.15;
          const p = springAt(frame, fps, at, SPRING.pop);
          const q = prog(frame, at * fps, (at + 0.5) * fps, EASE.enter);
          const isLast = i === events.length - 1;
          return (
            <div key={i} style={{position: 'absolute', top: rowH * i, left: 0, right: 0, height: rowH, display: 'flex', gap: 36 * u}}>
              <div style={{marginTop: rowH * 0.3 - 16 * u, width: 32 * u, height: 32 * u, borderRadius: 16 * u, flexShrink: 0, backgroundColor: isLast ? BRAND.colors.accent : BRAND.colors.bg, border: `${4 * u}px solid ${BRAND.colors.accent}`, transform: `scale(${p})`}} />
              <div style={{opacity: q, transform: `translateX(${(1 - q) * 20 * u}px)`, marginTop: rowH * 0.3 - whenSize * 0.6}}>
                <div style={{...TYPE.mono(whenSize), color: BRAND.colors.accent, marginBottom: 10 * u}}>{e.when}</div>
                <div style={{...TYPE.body(fs, 600)}}>{e.what}</div>
              </div>
            </div>
          );
        })}
      </div>
    </SceneFrame>
  );
};

/** tiers: a tier list; each row's chips drop in, top tier in the accent. */
export const Tiers: React.FC<{s: S}> = ({s}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const {box, u} = useLayout();
  const title = str(s.title);
  const rows = arr<{tier: string; items: string[]}>(s.rows);
  const titleSize = title ? fitFont(title, {base: BRAND.type.titlePx * u, width: box.width, height: box.height * 0.16}) : 0;
  const rowH = (box.height - (title ? titleSize * 2.2 : 0)) / Math.max(rows.length, 1) - 14 * u;
  const tagW = Math.min(rowH, 130 * u);
  const chips = rows.flatMap((r) => r.items);
  const longest = chips.reduce((a, b) => (b.length > a.length ? b : a), '');
  const maxPerRow = Math.max(...rows.map((r) => r.items.length), 1);
  const chipW = (box.width - tagW - 24 * u - (maxPerRow - 1) * 12 * u) / maxPerRow;
  // Chips may wrap to two lines ("Sticky / notes"), so fit by area, not one line.
  const fs = fitFont(longest, {base: BRAND.type.bodyPx * u * 1.4, width: chipW - 24 * u, height: rowH * 0.7 * 0.85, charW: 0.55, lineHeight: 1.1});
  let k = 0;
  return (
    <SceneFrame>
      {title ? <div style={{...TYPE.display(titleSize, 700), marginBottom: titleSize * 0.6}}>{title}</div> : null}
      <div style={{display: 'flex', flexDirection: 'column', gap: 14 * u, width: '100%'}}>
        {rows.map((r, i) => {
          const rowIn = prog(frame, (0.2 + i * 0.1) * fps, (0.6 + i * 0.1) * fps);
          return (
            <div key={i} style={{display: 'flex', gap: 24 * u, height: rowH, alignItems: 'center', opacity: rowIn}}>
              <div style={{width: tagW, height: rowH, borderRadius: 16 * u, flexShrink: 0, backgroundColor: i === 0 ? BRAND.colors.accent : BRAND.colors.surface, color: i === 0 ? BRAND.colors.bg : BRAND.colors.text, display: 'flex', alignItems: 'center', justifyContent: 'center', ...TYPE.display(Math.min(rowH * 0.5, 72 * u), 900)}}>
                {r.tier}
              </div>
              <div style={{display: 'flex', gap: 12 * u, flexWrap: 'nowrap'}}>
                {r.items.map((c) => {
                  const at = 0.6 + k++ * 0.2;
                  const p = springAt(frame, fps, at, SPRING.pop);
                  return (
                    <div key={c} style={{width: chipW, height: rowH * 0.7, borderRadius: 14 * u, border: `${2 * u}px solid ${BRAND.colors.line}`, backgroundColor: BRAND.colors.surface, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: `0 ${10 * u}px`, ...TYPE.body(fs, 600), lineHeight: 1.1, opacity: Math.min(1, p), transform: `translateY(${(1 - p) * -30 * u}px)`}}>
                      {c}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </SceneFrame>
  );
};

/** flow: 2-5 nodes joined by arrows; one node can be marked as the focus. */
export const Flow: React.FC<{s: S}> = ({s}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const {box, u, landscape} = useLayout();
  const title = str(s.title);
  const nodes = arr<string>(s.nodes);
  const focus = typeof s.focus === 'number' ? s.focus : -1;
  const titleSize = title ? fitFont(title, {base: BRAND.type.titlePx * u, width: box.width, height: box.height * 0.16}) : 0;
  const n = Math.max(nodes.length, 1);
  const arrow = 56 * u;
  const availMain = (landscape ? box.width : box.height - (title ? titleSize * 2.2 : 0)) - arrow * (n - 1);
  const nodeMain = availMain / n;
  const nodeW = landscape ? nodeMain : box.width * 0.86;
  const nodeH = landscape ? Math.min(box.height * 0.45, nodeMain * 0.9) : Math.min(nodeMain, 170 * u);
  const longest = nodes.reduce((a, b) => (b.length > a.length ? b : a), '');
  const fs = Math.min(fitFont(longest, {base: BRAND.type.bodyPx * u * 1.35, width: nodeW - 48 * u, height: nodeH * 0.7, charW: 0.55}), nodeH * 0.4);
  return (
    <SceneFrame align={landscape ? 'left' : 'center'}>
      {title ? <div style={{...TYPE.display(titleSize, 700), marginBottom: titleSize * 0.6, alignSelf: 'flex-start'}}>{title}</div> : null}
      <div style={{display: 'flex', flexDirection: landscape ? 'row' : 'column', alignItems: 'center'}}>
        {nodes.map((label, i) => {
          const at = 0.3 + i * 0.4;
          const p = springAt(frame, fps, at, SPRING.default);
          const a = prog(frame, (at + 0.25) * fps, (at + 0.55) * fps, EASE.enter);
          const isFocus = i === focus;
          return (
            <div key={i} style={{display: 'flex', flexDirection: landscape ? 'row' : 'column', alignItems: 'center'}}>
              <div
                style={{
                  width: nodeW,
                  height: nodeH,
                  borderRadius: 24 * u,
                  backgroundColor: isFocus ? BRAND.colors.accent : BRAND.colors.surface,
                  border: `${3 * u}px solid ${isFocus ? BRAND.colors.accent : BRAND.colors.line}`,
                  color: isFocus ? BRAND.colors.bg : BRAND.colors.text,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  textAlign: 'center',
                  padding: 20 * u,
                  ...TYPE.body(fs, 700),
                  opacity: Math.min(1, p),
                  transform: `scale(${0.85 + 0.15 * p})`,
                }}
              >
                <span style={{color: isFocus ? BRAND.colors.bg : BRAND.colors.text}}>{label}</span>
              </div>
              {i < nodes.length - 1 ? (
                <svg width={landscape ? arrow : 40 * u} height={landscape ? 40 * u : arrow} viewBox={landscape ? '0 0 56 40' : '0 0 40 56'}>
                  <path
                    d={landscape ? 'M6 20 H46 M36 10 L48 20 L36 30' : 'M20 6 V46 M10 36 L20 48 L30 36'}
                    fill="none"
                    stroke={BRAND.colors.accent}
                    strokeWidth={4}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray={70}
                    strokeDashoffset={70 * (1 - a)}
                  />
                </svg>
              ) : null}
            </div>
          );
        })}
      </div>
    </SceneFrame>
  );
};
