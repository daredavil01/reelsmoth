import {useCurrentFrame, useVideoConfig} from 'remotion';
import {HookOpen} from '../../components/HookOpen';
import {MaskReveal} from '../../components/MaskReveal';
import {BRAND} from '../../lib/brand';
import {EASE, prog} from '../../lib/easing';
import {SPRING, springAt} from '../../lib/springs';
import {bare, fitFont, TYPE, useLayout, useReel} from '../layout';
import {SceneFrame} from '../SceneFrame';

type S = Record<string, unknown>;
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const strs = (v: unknown) => (Array.isArray(v) ? (v as string[]) : typeof v === 'string' ? [v] : []);

/** hook: the claim, readable on frame 0 when it opens the video. */
export const Hook: React.FC<{s: S}> = ({s}) => {
  const {box, u} = useLayout();
  const {first} = useReel();
  const text = str(s.text);
  const fontSize = fitFont(text, {base: BRAND.type.displayPx * u * 1.05, width: box.width, height: box.height * 0.62});
  return (
    <SceneFrame>
      <div style={{width: '100%'}}>
        <HookOpen claim={text} accentWords={strs(s.accent).map(bare)} kicker={str(s.kicker) || undefined} kickerSize={Number(TYPE.label(u).fontSize)} preroll={first ? 0.9 : 0} fontSize={fontSize} />
      </div>
    </SceneFrame>
  );
};

/** title: kicker, title, one sub line, with a slow push. */
export const Title: React.FC<{s: S}> = ({s}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const {box, u} = useLayout();
  const {first} = useReel();
  const text = str(s.text);
  const sub = str(s.sub);
  const accent = bare(strs(s.accent)[0] ?? '');
  const f = first ? frame + fps : frame;
  const fontSize = fitFont(text, {base: BRAND.type.displayPx * u, width: box.width, height: box.height * 0.5});
  const push = 1 + 0.04 * prog(frame, 0, durationInFrames, EASE.linear);
  const kick = prog(f, 0, 0.7 * fps);
  const rise = prog(f, 0.1 * fps, 0.9 * fps);
  const subIn = prog(f, 0.5 * fps, 1.1 * fps);
  return (
    <SceneFrame align="center">
      <div style={{transform: `scale(${push})`, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 32 * u}}>
        {s.kicker ? <div style={{...TYPE.label(u, BRAND.colors.accent), opacity: 0.3 + 0.7 * kick}}>{str(s.kicker)}</div> : null}
        <div style={{...TYPE.display(fontSize, 700), opacity: 0.3 + 0.7 * rise, transform: `translateY(${(1 - rise) * 30 * u}px)`}}>
          {text.split(' ').map((w, i, all) => (
            <span key={i} style={{color: accent && bare(w) === accent ? BRAND.colors.accent : undefined}}>
              {w}
              {i < all.length - 1 ? ' ' : ''}
            </span>
          ))}
        </div>
        {sub ? (
          <div style={{...TYPE.body(BRAND.type.bodyPx * u * 1.25), color: BRAND.colors.muted, maxWidth: box.width * 0.9, opacity: subIn}}>{sub}</div>
        ) : null}
      </div>
    </SceneFrame>
  );
};

/** text: one statement, words rising out of a mask. */
export const Text: React.FC<{s: S}> = ({s}) => {
  const {box, u} = useLayout();
  const {first} = useReel();
  const text = str(s.text);
  const fontSize = fitFont(text, {base: BRAND.type.titlePx * u * 1.25, width: box.width, height: box.height * 0.7});
  return (
    <SceneFrame>
      <MaskReveal
        text={text}
        accentWords={strs(s.accent).map(bare)}
        accentColor={BRAND.colors.accent}
        preroll={first ? 0.9 : 0}
        style={{...TYPE.display(fontSize, 700), lineHeight: 1.12, width: '100%'}}
      />
    </SceneFrame>
  );
};

/** quote: serif quote, accent word, attribution after it lands. */
export const Quote: React.FC<{s: S}> = ({s}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const {box, u} = useLayout();
  const {first} = useReel();
  const text = str(s.text);
  const fontSize = fitFont(text, {base: BRAND.type.titlePx * u * 1.2, width: box.width, height: box.height * 0.6, charW: 0.48});
  const f = first ? frame + fps * 2 : frame;
  const mark = prog(f, 0, 0.6 * fps);
  const done = (text.split(' ').length * 0.06 + 0.6) * fps;
  const attr = prog(f, done, done + 0.6 * fps);
  return (
    <SceneFrame>
      <div style={{fontFamily: BRAND.fonts.serif, fontSize: fontSize * 2.4, lineHeight: 0.6, color: BRAND.colors.accent, opacity: 0.3 + 0.7 * mark, transform: `translateY(${(1 - mark) * 24 * u}px)`}}>
        “
      </div>
      <MaskReveal
        text={text}
        accentWords={strs(s.accent).map(bare)}
        accentColor={BRAND.colors.accent}
        stagger={0.06}
        preroll={first ? 2 : 0}
        style={{fontFamily: BRAND.fonts.serif, fontSize, lineHeight: 1.15, color: BRAND.colors.text, width: '100%'}}
      />
      <div style={{...TYPE.label(u), marginTop: 40 * u, opacity: attr, transform: `translateX(${(1 - attr) * -20 * u}px)`}}>— {str(s.by)}</div>
    </SceneFrame>
  );
};

/** cta: one line and a URL or handle, held still. */
export const Cta: React.FC<{s: S}> = ({s}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const {box, u} = useLayout();
  const line = str(s.line);
  const url = str(s.url);
  const lineSize = fitFont(line, {base: BRAND.type.displayPx * u * 0.8, width: box.width, height: box.height * 0.4});
  const urlSize = Math.min(BRAND.type.bodyPx * u * 1.2, (box.width - 100 * u) / (Math.max(1, url.length) * 0.62));
  const lineIn = prog(frame, 0, 0.7 * fps);
  const pill = springAt(frame, fps, 0.3, SPRING.pop);
  const underline = prog(frame, 0.6 * fps, 1.2 * fps, EASE.enter);
  return (
    <SceneFrame align="center">
      <div style={{...TYPE.display(lineSize, 700), opacity: 0.3 + 0.7 * lineIn, transform: `translateY(${(1 - lineIn) * 24 * u}px)`, marginBottom: 56 * u}}>{line}</div>
      <div style={{padding: `${22 * u}px ${44 * u}px`, borderRadius: 999, border: `${3 * u}px solid ${BRAND.colors.accent}`, transform: `scale(${pill})`, position: 'relative'}}>
        <span style={{...TYPE.mono(urlSize), color: BRAND.colors.accent}}>{url}</span>
        <div
          style={{
            position: 'absolute',
            left: 44 * u,
            right: 44 * u,
            bottom: 12 * u,
            height: 3 * u,
            backgroundColor: BRAND.colors.accent,
            transform: `scaleX(${underline})`,
            transformOrigin: 'left',
          }}
        />
      </div>
    </SceneFrame>
  );
};
