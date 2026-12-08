import {useCurrentFrame, useVideoConfig} from 'remotion';
import {RollingNumber} from '../../components/RollingNumber';
import {BRAND} from '../../lib/brand';
import {EASE, prog} from '../../lib/easing';
import {SPRING, springAt, TIMING} from '../../lib/springs';
import {emWidth, fitFont, lineCount, TYPE, useLayout, useReel} from '../layout';
import {SceneFrame} from '../SceneFrame';

type S = Record<string, unknown>;
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const fmt = (v: number, decimals = 0) =>
  v.toLocaleString('en-US', {minimumFractionDigits: decimals, maximumFractionDigits: decimals});
const CURRENCY = new Set(['$', '€', '£', '¥', '₹']);
/** One decimal count for a whole set of values: money with cents shows 2 ($2.60, not $2.6). */
const decimalsFor = (values: number[], prefix: string) => {
  const d = Math.min(2, Math.max(0, ...values.map((v) => (String(v).split('.')[1] ?? '').length)));
  return d > 0 && CURRENCY.has(prefix.trim()) ? 2 : d;
};

/** stat: one number counts up and lands; label under it. */
export const Stat: React.FC<{s: S}> = ({s}) => {
  const {box, u} = useLayout();
  const {first} = useReel();
  const value = num(s.value);
  const decimals = num(s.decimals);
  const prefix = str(s.prefix);
  const suffix = str(s.suffix);
  const label = str(s.label);
  const chars = prefix.length + suffix.length + fmt(value, decimals).length;
  const fontSize = Math.min(BRAND.type.statPx * u * 1.2, (box.width * 0.96) / (chars * 0.62));
  const labelSize = fitFont(label, {base: BRAND.type.bodyPx * u * 1.2, width: box.width, height: box.height * 0.25, charW: 0.52});
  return (
    <SceneFrame align="center">
      <RollingNumber
        to={value}
        from={num(s.from)}
        decimals={decimals}
        prefix={prefix}
        suffix={suffix}
        duration={1.6}
        preroll={first ? 1.6 : 0}
        style={{fontSize, fontWeight: 700, color: BRAND.colors.accent}}
      />
      <div style={{...TYPE.body(labelSize, 600), marginTop: 36 * u, maxWidth: box.width}}>{label}</div>
    </SceneFrame>
  );
};

/** bars: 2-6 values at one moment; bars grow in turn, the leader takes the accent. */
export const Bars: React.FC<{s: S}> = ({s}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const {box, u, portrait} = useLayout();
  const items = (Array.isArray(s.items) ? s.items : []) as {label: string; value: number}[];
  const title = str(s.title);
  const unit = str(s.unit);
  const prefix = str(s.prefix);
  const max = Math.max(...items.map((i) => i.value), 1e-9);
  const leader = items.reduce((a, b) => (b.value > a.value ? b : a), items[0]);
  const titleSize = title ? fitFont(title, {base: BRAND.type.titlePx * u, width: box.width, height: box.height * 0.18}) : 0;
  const avail = box.height - (title ? titleSize * 2.4 : 0) - 60 * u;
  const rowH = Math.min(portrait ? 190 * u : 120 * u, avail / Math.max(items.length, 1));
  const labelSize = Math.min(BRAND.type.bodyPx * u * 1.3, rowH * (portrait ? 0.3 : 0.42));
  const dec = decimalsFor(items.map((i) => i.value), prefix);
  const labelW = portrait ? 0 : box.width * 0.26;
  const valueW = box.width * 0.18;
  const barMax = box.width - labelW - valueW - 24 * u;
  return (
    <SceneFrame>
      {title ? <div style={{...TYPE.display(titleSize, 700), marginBottom: titleSize * 0.8}}>{title}</div> : null}
      <div style={{width: '100%'}}>
        {items.map((it, i) => {
          const p = prog(frame, (0.35 + i * 0.15) * fps, (1.25 + i * 0.15) * fps, EASE.enter);
          const isLead = it === leader;
          const bar = (
            <div style={{display: 'flex', alignItems: 'center', gap: 20 * u}}>
              <div
                style={{
                  height: rowH * (portrait ? 0.34 : 0.56),
                  width: Math.max(6 * u, (it.value / max) * barMax * p),
                  borderRadius: 10 * u,
                  backgroundColor: isLead ? BRAND.colors.accent : BRAND.colors.surface,
                  border: isLead ? undefined : `${2 * u}px solid ${BRAND.colors.line}`,
                }}
              />
              <div style={{...TYPE.mono(labelSize * 0.95), color: isLead ? BRAND.colors.accent : BRAND.colors.muted, opacity: Math.min(1, p * 2)}}>
                {prefix}
                {fmt(it.value * p, dec)}
                {unit}
              </div>
            </div>
          );
          return (
            <div key={i} style={{height: rowH, display: 'flex', flexDirection: portrait ? 'column' : 'row', justifyContent: 'center', alignItems: portrait ? 'flex-start' : 'center', gap: portrait ? 10 * u : 0}}>
              <div style={{...TYPE.body(labelSize, 600), width: portrait ? undefined : labelW, opacity: 0.4 + 0.6 * Math.min(1, p * 3)}}>{it.label}</div>
              {bar}
            </div>
          );
        })}
      </div>
    </SceneFrame>
  );
};

/** race: a ranking that changes over time (bar chart race), responsive. */
export const Race: React.FC<{s: S}> = ({s}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const {box, u, portrait} = useLayout();
  const series = (Array.isArray(s.series) ? s.series : []) as {label: string; values: number[]}[];
  const steps = (Array.isArray(s.steps) ? s.steps : []) as string[];
  const stepSec = num(s.stepSec, 1) || 1;
  const title = str(s.title);
  const titleSize = title ? fitFont(title, {base: BRAND.type.titlePx * u, width: box.width, height: box.height * 0.16}) : 0;
  const start = 0.5;
  const last = steps.length - 1;
  const t = Math.max(0, frame / fps - start) / stepSec;
  const i = Math.min(last, Math.floor(t));
  const j = Math.min(last, i + 1);
  const f = i === last ? 0 : prog(t - i, 0, 0.6, EASE.move);
  const now = series.map((x) => ({label: x.label, value: x.values[i] + (x.values[j] - x.values[i]) * f}));
  const rank = (k: number) => {
    const order = [...series].sort((a, b) => b.values[k] - a.values[k]).map((x) => x.label);
    return (l: string) => order.indexOf(l);
  };
  const ri = rank(i);
  const rj = rank(j);
  const max = Math.max(...now.map((x) => x.value), 1e-9);
  const leader = [...now].sort((a, b) => b.value - a.value)[0]?.label;
  const avail = box.height - (title ? titleSize * 2.2 : 0) - BRAND.type.titlePx * u * 1.6;
  const rowH = Math.min(portrait ? 140 * u : 110 * u, avail / Math.max(series.length, 1));
  const fs = Math.min(BRAND.type.bodyPx * u * 1.25, rowH * 0.42);
  const labelW = portrait ? box.width * 0.3 : box.width * 0.2;
  const barW = box.width - labelW - box.width * 0.2;
  const grow = prog(frame, 0, 0.6 * fps, EASE.enter);
  return (
    <SceneFrame justify="center">
      {title ? <div style={{...TYPE.display(titleSize, 700), marginBottom: titleSize * 0.6}}>{title}</div> : null}
      <div style={{position: 'relative', width: '100%', height: rowH * series.length}}>
        {now.map((x) => {
          const y = (ri(x.label) + (rj(x.label) - ri(x.label)) * f) * rowH;
          const lead = x.label === leader;
          return (
            <div key={x.label} style={{position: 'absolute', top: y, left: 0, right: 0, height: rowH * 0.8, display: 'flex', alignItems: 'center'}}>
              <div style={{...TYPE.body(fs, 600), width: labelW, whiteSpace: 'nowrap', overflow: 'hidden'}}>{x.label}</div>
              <div
                style={{
                  height: '78%',
                  width: Math.max(4 * u, (x.value / max) * barW * grow),
                  borderRadius: 8 * u,
                  backgroundColor: lead ? BRAND.colors.accent : BRAND.colors.surface,
                  border: lead ? undefined : `${2 * u}px solid ${BRAND.colors.line}`,
                }}
              />
              <div style={{...TYPE.mono(fs * 0.85), marginLeft: 16 * u, color: BRAND.colors.muted}}>{fmt(x.value)}</div>
            </div>
          );
        })}
      </div>
      <div style={{...TYPE.mono(BRAND.type.titlePx * u * 1.1), color: BRAND.colors.text, alignSelf: 'flex-end', marginTop: 20 * u}}>
        {steps[f > 0.5 ? j : i] ?? ''}
      </div>
    </SceneFrame>
  );
};

/** kpis: 2-4 numbers at a glance, cards pop in turn. */
export const Kpis: React.FC<{s: S}> = ({s}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const {box, u, landscape} = useLayout();
  const items = (Array.isArray(s.items) ? s.items : []) as {value: string; label: string}[];
  const title = str(s.title);
  const cols = landscape ? Math.min(4, items.length) : items.length === 3 ? 1 : 2;
  const rows = Math.ceil(items.length / cols);
  const gap = 28 * u;
  const titleSize = title ? fitFont(title, {base: BRAND.type.titlePx * u, width: box.width, height: box.height * 0.16}) : 0;
  const cardW = (box.width - gap * (cols - 1)) / cols;
  const cardH = Math.min((box.height - (title ? titleSize * 2 : 0) - gap * (rows - 1)) / rows, cardW * 0.9);
  const maxEm = Math.max(...items.map((i) => emWidth(i.value, -0.02)), 0.5);
  const valueSize = Math.min(BRAND.type.statPx * u * 0.6, (cardW - 64 * u) / maxEm, cardH * 0.42);
  return (
    <SceneFrame>
      {title ? <div style={{...TYPE.display(titleSize, 700), marginBottom: titleSize * 0.7}}>{title}</div> : null}
      <div style={{display: 'grid', gridTemplateColumns: `repeat(${cols}, ${cardW}px)`, gap}}>
        {items.map((it, i) => {
          const p = springAt(frame, fps, 0.3 + i * 0.2, SPRING.pop);
          return (
            <div
              key={i}
              style={{
                height: cardH,
                borderRadius: 24 * u,
                backgroundColor: BRAND.colors.surface,
                border: `${2 * u}px solid ${i === 0 ? BRAND.colors.accent : BRAND.colors.line}`,
                padding: 28 * u,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                gap: 14 * u,
                opacity: Math.min(1, p),
                transform: `scale(${0.9 + 0.1 * p})`,
              }}
            >
              <div style={{...TYPE.display(valueSize, 800), color: i === 0 ? BRAND.colors.accent : BRAND.colors.text}}>{it.value}</div>
              <div style={{...TYPE.label(u), lineHeight: 1.25}}>{it.label}</div>
            </div>
          );
        })}
      </div>
    </SceneFrame>
  );
};

/** poster: editorial opener, one huge figure and a short headline. */
export const Poster: React.FC<{s: S}> = ({s}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const {box, u, landscape} = useLayout();
  const {first} = useReel();
  const f = first ? frame + fps * 1.2 : frame;
  const figure = str(s.figure);
  const lines = (Array.isArray(s.lines) ? s.lines : []) as string[];
  const kicker = str(s.kicker);
  const figW = landscape ? box.width * 0.45 : box.width;
  // Rotated -6deg about its left foot, so leave ~8% for the lean.
  const figSize = Math.min(BRAND.type.statPx * u * 1.7, (figW * 0.9) / Math.max(0.5, emWidth(figure, -0.05)), box.height * (landscape ? 0.6 : 0.36));
  const lineW = landscape ? box.width * 0.5 : box.width;
  const lineSize = Math.min(...lines.map((l) => fitFont(l, {base: BRAND.type.titlePx * u * 1.05, width: lineW, height: BRAND.type.titlePx * u * 1.3, charW: 0.46})), BRAND.type.titlePx * u * 1.05);
  const rule = prog(f, 0, 0.7 * fps);
  const drop = springAt(f, fps, 0.2, SPRING.heavy);
  return (
    <SceneFrame>
      <div style={{display: 'flex', flexDirection: landscape ? 'row' : 'column', alignItems: landscape ? 'center' : 'flex-start', gap: 60 * u, width: '100%'}}>
        <div
          style={{
            fontFamily: BRAND.fonts.display,
            fontWeight: 900,
            fontSize: figSize,
            letterSpacing: '-0.05em',
            lineHeight: 0.9,
            color: BRAND.colors.accent,
            opacity: 0.25 + 0.75 * Math.min(1, drop),
            transform: `translateY(${(1 - drop) * -120 * u}px) rotate(${-6 * drop}deg)`,
            transformOrigin: 'left bottom',
          }}
        >
          {figure}
        </div>
        <div style={{width: lineW}}>
          {kicker ? <div style={{...TYPE.label(u, BRAND.colors.accent), marginBottom: 18 * u}}>{kicker}</div> : null}
          <div style={{height: 4 * u, backgroundColor: BRAND.colors.text, transform: `scaleX(${rule})`, transformOrigin: 'left', marginBottom: 30 * u}} />
          {lines.map((line, i) => {
            const p = prog(f, (0.45 + i * TIMING.staggerItem) * fps, (1.15 + i * TIMING.staggerItem) * fps, EASE.enter);
            return (
              <div key={i} style={{overflow: 'hidden'}}>
                <div style={{fontFamily: BRAND.fonts.serif, fontSize: lineSize, lineHeight: 1.12, color: BRAND.colors.text, transform: `translateY(${(1 - p) * 110}%)`}}>{line}</div>
              </div>
            );
          })}
        </div>
      </div>
    </SceneFrame>
  );
};

/** breakdown: a total split into parts; a stacked bar fills segment by segment. */
export const Breakdown: React.FC<{s: S}> = ({s}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const {box, u} = useLayout();
  const title = str(s.title);
  const parts = (Array.isArray(s.parts) ? s.parts : []) as {label: string; value: number}[];
  const prefix = str(s.prefix);
  const unit = str(s.unit);
  const total = parts.reduce((a, b) => a + b.value, 0) || 1;
  const titleSize = title ? fitFont(title, {base: BRAND.type.titlePx * u * 1.05, width: box.width, height: box.height * 0.18}) : 0;
  const barH = 110 * u;
  const rowH = Math.min(120 * u, (box.height - (title ? titleSize * 2.2 : 0) - barH - 100 * u) / Math.max(parts.length, 1));
  const fs = Math.min(BRAND.type.bodyPx * u * 1.2, rowH * 0.46);
  const dec = decimalsFor(parts.map((p) => p.value), prefix);
  // Biggest part takes the accent; others step down in opacity of the text colour.
  const order = [...parts].map((p, i) => ({...p, i})).sort((a, b) => b.value - a.value).map((p) => p.i);
  const shade = (i: number) => (order.indexOf(i) === 0 ? 1 : 0.55 - 0.1 * Math.min(4, order.indexOf(i)));
  let acc = 0;
  return (
    <SceneFrame>
      {title ? <div style={{...TYPE.display(titleSize, 700), marginBottom: titleSize * 0.7}}>{title}</div> : null}
      <div style={{display: 'flex', width: '100%', height: barH, borderRadius: 18 * u, overflow: 'hidden', backgroundColor: BRAND.colors.surface}}>
        {parts.map((p, i) => {
          const at = 0.35 + i * 0.3;
          const g = prog(frame, at * fps, (at + 0.5) * fps, EASE.enter);
          return (
            <div
              key={i}
              style={{
                width: `${(p.value / total) * 100 * g}%`,
                height: '100%',
                backgroundColor: order.indexOf(i) === 0 ? BRAND.colors.accent : BRAND.colors.text,
                opacity: order.indexOf(i) === 0 ? 1 : shade(i),
                borderRight: `${3 * u}px solid ${BRAND.colors.bg}`,
              }}
            />
          );
        })}
      </div>
      <div style={{display: 'flex', flexDirection: 'column', width: '100%', marginTop: 40 * u}}>
        {parts.map((p, i) => {
          const at = 0.35 + i * 0.3;
          const q = prog(frame, (at + 0.1) * fps, (at + 0.5) * fps, EASE.enter);
          acc += p.value;
          return (
            <div key={i} style={{height: rowH, display: 'flex', alignItems: 'center', gap: 20 * u, opacity: q}}>
              <div style={{width: 28 * u, height: 28 * u, borderRadius: 6 * u, flexShrink: 0, backgroundColor: order.indexOf(i) === 0 ? BRAND.colors.accent : BRAND.colors.text, opacity: order.indexOf(i) === 0 ? 1 : shade(i)}} />
              <div style={{...TYPE.body(fs, 600), flex: 1}}>{p.label}</div>
              <div style={{...TYPE.mono(fs), color: order.indexOf(i) === 0 ? BRAND.colors.accent : BRAND.colors.muted}}>
                {prefix}
                {fmt(p.value, dec)}
                {unit}
              </div>
            </div>
          );
        })}
      </div>
    </SceneFrame>
  );
};

/** chart: one line that draws itself, with an annotated last point. */
export const Chart: React.FC<{s: S}> = ({s}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const {box, u} = useLayout();
  const title = str(s.title);
  const points = (Array.isArray(s.points) ? s.points : []) as {x: string; y: number}[];
  const note = str(s.note);
  const prefix = str(s.prefix);
  const unit = str(s.unit);
  const titleSize = title ? fitFont(title, {base: BRAND.type.titlePx * u * 1.05, width: box.width, height: box.height * 0.18}) : 0;
  const w = box.width;
  const label = Number(TYPE.label(u).fontSize);
  const noteSize = BRAND.type.bodyPx * u * 1.15;
  // Height left for the plot once every text line is paid for (title lines,
  // axis labels, note lines, footnote), so nothing overlaps or gets squeezed.
  const titleH = title ? titleSize * 1.04 * lineCount(title, titleSize, w, -0.02) + titleSize * 0.6 : 0;
  const noteH = note ? 24 * u + noteSize * 1.25 * lineCount(note, noteSize, w) : 0;
  const h = Math.min(box.height - titleH - label * 2 - noteH - 90 * u, w * 0.75);
  const ys = points.map((p) => p.y);
  const lo = Math.min(0, ...ys);
  const hi = Math.max(...ys, lo + 1e-9);
  const pad = 30 * u;
  const X = (i: number) => pad + (i / Math.max(points.length - 1, 1)) * (w - 2 * pad - 120 * u);
  const Y = (v: number) => h - pad - ((v - lo) / (hi - lo)) * (h - 2 * pad);
  const draw = prog(frame, 0.4 * fps, 2.0 * fps, EASE.move);
  const segs = points.length - 1;
  const upto = draw * segs;
  const pts: [number, number][] = [];
  points.forEach((p, i) => {
    if (i <= upto) pts.push([X(i), Y(p.y)]);
  });
  const k = Math.floor(upto);
  if (k < segs) {
    const f = upto - k;
    pts.push([X(k) + (X(k + 1) - X(k)) * f, Y(points[k].y) + (Y(points[k + 1].y) - Y(points[k].y)) * f]);
  }
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const head = pts[pts.length - 1] ?? [0, 0];
  const end = points[points.length - 1];
  const done = prog(frame, 2.0 * fps, 2.5 * fps, EASE.enter);
  return (
    <SceneFrame>
      {title ? <div style={{...TYPE.display(titleSize, 700), marginBottom: titleSize * 0.6}}>{title}</div> : null}
      <div style={{position: 'relative', width: w, height: h + label * 2, flexShrink: 0}}>
        <svg width={w} height={h} style={{position: 'absolute', left: 0, top: 0, overflow: 'visible'}}>
          {[0, 0.5, 1].map((g) => (
            <line key={g} x1={pad} x2={w - pad} y1={pad + g * (h - 2 * pad)} y2={pad + g * (h - 2 * pad)} stroke={BRAND.colors.line} strokeWidth={2 * u} />
          ))}
          <path d={d} fill="none" stroke={BRAND.colors.accent} strokeWidth={7 * u} strokeLinecap="round" strokeLinejoin="round" />
          <circle cx={head[0]} cy={head[1]} r={12 * u} fill={BRAND.colors.accent} />
        </svg>
        {end ? (
          <div style={{position: 'absolute', left: X(points.length - 1) + 24 * u, top: Y(end.y) - BRAND.type.bodyPx * u * 0.7, opacity: done, ...TYPE.mono(BRAND.type.bodyPx * u * 1.1), fontWeight: 700, color: BRAND.colors.accent}}>
            {prefix}
            {fmt(end.y, Number.isInteger(end.y) ? 0 : 1)}
            {unit}
          </div>
        ) : null}
        <div style={{position: 'absolute', left: pad, right: pad + 120 * u, top: h, display: 'flex', justifyContent: 'space-between', ...TYPE.label(u)}}>
          <span>{points[0]?.x}</span>
          <span>{end?.x}</span>
        </div>
      </div>
      {note ? <div style={{...TYPE.body(noteSize, 600), marginTop: 24 * u, opacity: done}}>{note}</div> : null}
    </SceneFrame>
  );
};
