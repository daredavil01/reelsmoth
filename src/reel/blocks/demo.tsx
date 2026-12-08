import {staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {PromptType} from '../../components/PromptType';
import {UIShowcase} from '../../components/UIShowcase';
import {BRAND} from '../../lib/brand';
import {EASE, prog} from '../../lib/easing';
import {SPRING, springAt} from '../../lib/springs';
import {fitFont, lineCount, TYPE, useLayout} from '../layout';
import {SceneFrame} from '../SceneFrame';
import {promptMoments, quizMoments, type Scene} from '../spec';

type S = Record<string, unknown>;
const str = (v: unknown) => (typeof v === 'string' ? v : '');

/** prompt: a prompt is typed and sent; the answer rises in. */
export const Prompt: React.FC<{s: S}> = ({s}) => {
  const {box, u} = useLayout();
  const m = promptMoments(s as Scene);
  const result = str(s.result);
  const fs = fitFont(result, {base: BRAND.type.bodyPx * u * 1.3, width: box.width - 80 * u, height: box.height * 0.42, charW: 0.52});
  const promptSize = fitFont(str(s.prompt), {base: BRAND.type.bodyPx * u * 1.15, width: box.width - 160 * u, height: box.height * 0.3, charW: 0.6});
  return (
    <SceneFrame>
      <PromptType prompt={str(s.prompt)} delay={m.delay} pause={m.pause} width={box.width} fontSize={promptSize}>
        <div style={{borderRadius: 28 * u, padding: 40 * u, backgroundColor: BRAND.colors.surface, borderLeft: `${6 * u}px solid ${BRAND.colors.accent}`, ...TYPE.body(fs, 500)}}>{result}</div>
      </PromptType>
    </SceneFrame>
  );
};

/** screen: a screenshot rises out of a perspective tilt. */
export const Screen: React.FC<{s: S}> = ({s}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const {box, u} = useLayout();
  const raw = str(s.src);
  const src = /^https?:\/\//.test(raw) ? raw : staticFile(raw.replace(/^\/?(public\/)?/, ''));
  const ratio = typeof s.ratio === 'number' && s.ratio > 0 ? s.ratio : 1.6;
  const caption = str(s.caption);
  const capSpace = caption ? 140 * u : 0;
  const width = Math.min(box.width, (box.height - capSpace) * ratio * 0.92);
  const cap = prog(frame, 0.9 * fps, 1.4 * fps);
  return (
    <SceneFrame align="center">
      <UIShowcase src={src} width={width} aspect={ratio} tilt={8} />
      {caption ? <div style={{...TYPE.body(BRAND.type.bodyPx * u * 1.2, 600), marginTop: 48 * u, opacity: cap}}>{caption}</div> : null}
    </SceneFrame>
  );
};

const LETTERS = ['A', 'B', 'C', 'D'];

/** quiz: question, options, a countdown ring, then the answer lights up. */
export const Quiz: React.FC<{s: S}> = ({s}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const {box, u} = useLayout();
  const q = quizMoments(s as Scene);
  const t = frame / fps;
  const question = str(s.question);
  const options = (Array.isArray(s.options) ? s.options : []) as string[];
  const answer = typeof s.answer === 'number' ? s.answer : 0;
  const revealed = t >= q.reveal;
  const reveal = prog(frame, q.reveal * fps, (q.reveal + 0.4) * fps, EASE.enter);
  const qSize = fitFont(question, {base: BRAND.type.titlePx * u, width: box.width, height: box.height * 0.26});
  const qH = qSize * 1.04 * lineCount(question, qSize, box.width, -0.02) + qSize * 0.6;
  const ring = 150 * u;
  const gap = 16 * u;
  const rowH = Math.min(150 * u, (box.height - qH - ring - 40 * u - gap * (options.length - 1)) / Math.max(options.length, 1));
  const longest = options.reduce((a, b) => (b.length > a.length ? b : a), '');
  const fs = Math.min(BRAND.type.bodyPx * u * 1.3, (box.width - 140 * u) / (Math.max(longest.length, 4) * 0.55), rowH * 0.46);
  const counting = t >= q.countFrom && !revealed;
  const left = Math.max(1, Math.ceil(q.reveal - t));
  const arc = counting ? (t - q.countFrom) % 1 : revealed ? 1 : 0;
  const ringIn = prog(frame, (q.countFrom - 0.3) * fps, q.countFrom * fps);
  return (
    <SceneFrame>
      <div style={{...TYPE.display(qSize, 800), marginBottom: qSize * 0.6}}>{question}</div>
      <div style={{display: 'flex', flexDirection: 'column', gap, width: '100%'}}>
        {options.map((o, i) => {
          const p = springAt(frame, fps, 0.4 + i * 0.15, SPRING.default);
          const right = i === answer;
          const bg = revealed && right ? BRAND.colors.accent : BRAND.colors.surface;
          return (
            <div
              key={i}
              style={{
                height: rowH,
                borderRadius: rowH / 2,
                padding: `0 ${28 * u}px`,
                display: 'flex',
                alignItems: 'center',
                gap: 22 * u,
                backgroundColor: bg,
                border: `${2 * u}px solid ${revealed && right ? BRAND.colors.accent : BRAND.colors.line}`,
                opacity: Math.min(1, p) * (revealed && !right ? 1 - 0.6 * reveal : 1),
                transform: `translateX(${(1 - Math.min(1, p)) * -30 * u}px) scale(${revealed && right ? 1 + 0.03 * reveal : 1})`,
              }}
            >
              <div style={{...TYPE.mono(fs), fontWeight: 700, color: revealed && right ? BRAND.colors.bg : BRAND.colors.accent}}>{LETTERS[i]}</div>
              <div style={{...TYPE.body(fs, 600), color: revealed && right ? BRAND.colors.bg : BRAND.colors.text}}>{o}</div>
            </div>
          );
        })}
      </div>
      <div style={{marginTop: 40 * u, width: ring, height: ring, position: 'relative', opacity: ringIn, alignSelf: 'center'}}>
        <svg width={ring} height={ring} viewBox="0 0 100 100" style={{position: 'absolute', inset: 0}}>
          <circle cx="50" cy="50" r="44" fill="none" stroke={BRAND.colors.line} strokeWidth="6" />
          <circle cx="50" cy="50" r="44" fill="none" stroke={BRAND.colors.accent} strokeWidth="6" strokeLinecap="round" strokeDasharray={276.5} strokeDashoffset={276.5 * (1 - arc)} transform="rotate(-90 50 50)" />
        </svg>
        <div style={{position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', ...TYPE.mono(ring * 0.42), fontWeight: 700, color: BRAND.colors.text}}>
          {revealed ? LETTERS[answer] : counting ? left : q.count}
        </div>
      </div>
    </SceneFrame>
  );
};
