import {useCurrentFrame, useVideoConfig} from 'remotion';
import {BRAND} from '../lib/brand';
import {EASE, prog} from '../lib/easing';
import {TYPE, useLayout, useReel} from './layout';
import {OVERLAP} from './spec';

const DATA_BLOCKS = new Set(['stat', 'bars', 'race', 'kpis', 'poster', 'chart', 'breakdown']);

// Places a block in the safe box and handles the scene's entrance and exit.
// Scenes overlap by OVERLAP seconds, so the outgoing one fades while the next
// rises in: no hard cuts, no gaps. The first scene has no entrance (frame 0
// is the thumbnail); the last has no exit. The hero scene lands with a small
// push. Footnotes (source, "Example data") sit under the content.
export const SceneFrame: React.FC<{
  children: React.ReactNode;
  align?: 'left' | 'center';
  /** Vertical placement inside the safe box. */
  justify?: 'center' | 'start';
}> = ({children, align = 'left', justify = 'center'}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const {box, u} = useLayout();
  const {first, last, hero, scene, reel} = useReel();
  const enter = first ? 1 : prog(frame, 0, 0.5 * fps, EASE.enter);
  const exit = last ? 0 : prog(frame, durationInFrames - OVERLAP * fps, durationInFrames, EASE.exit);
  const punch = hero ? 1 + 0.035 * (1 - prog(frame, 0, 0.7 * fps, EASE.enter)) : 1;
  const notes = [scene.source, reel.exampleData && DATA_BLOCKS.has(scene.type) ? 'Example data' : undefined].filter(Boolean);
  return (
    <div
      style={{
        position: 'absolute',
        left: box.left,
        top: box.top,
        width: box.width,
        height: box.height,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: justify === 'center' ? 'center' : 'flex-start',
        alignItems: align === 'center' ? 'center' : 'flex-start',
        textAlign: align,
        opacity: Math.min(enter, 1 - exit),
        transform: `translateY(${(1 - enter) * 36 * u - exit * 18 * u}px) scale(${punch})`,
        transformOrigin: align === 'center' ? 'center' : 'left center',
      }}
    >
      {children}
      {notes.length ? (
        <div style={{...TYPE.label(u * 0.85), marginTop: 36 * u, opacity: 0.85, color: BRAND.colors.muted}}>{notes.join(' · ')}</div>
      ) : null}
    </div>
  );
};
