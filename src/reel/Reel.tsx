import {AbsoluteFill, Sequence, type CalculateMetadataFunction} from 'remotion';
import {Background} from '../components/Background';
import {Grain} from '../components/Grain';
import {SafeArea} from '../components/SafeArea';
import {Soundtrack} from '../components/Soundtrack';
import {beatFrames, totalFrames, validateTimeline, type Timeline} from '../lib/timeline';
import {BLOCKS} from './blocks';
import {ReelProvider} from './layout';
import {heroIndex, planTimeline, sceneIds, type Aspect, type Reel as ReelData} from './spec';

// The express-lane composition. Props are data only: the reel (scenes and
// copy, written by Claude) and the timeline (beats and audio cues, computed
// from the reel by `reel build`). No code is written per video.
export type ReelProps = {
  reel: ReelData;
  /** From videos/<slug>/timeline.json. Omit to plan it from the reel. */
  timeline?: Timeline;
  /** Render the reel in another aspect (same scenes, new layout). */
  aspect?: Aspect;
};

export const reelTimeline = (p: ReelProps): Timeline => {
  if (p.timeline && (!p.aspect || p.aspect === p.reel.aspect)) return validateTimeline(p.timeline);
  const planned = planTimeline(p.reel, p.aspect ?? p.reel.aspect);
  // Keep beats and audio from the given timeline (they may have been tuned), take the size from the aspect.
  return validateTimeline(p.timeline ? {...p.timeline, width: planned.width, height: planned.height} : planned);
};

/** Background, every scene in its beat, grain. Shared by Reel and ReelSheet. */
export const ReelBody: React.FC<{reel: ReelData; timeline: Timeline}> = ({reel, timeline}) => {
  const ids = sceneIds(reel);
  const hero = heroIndex(reel);
  const nth = new Map<string, number>();
  return (
    <AbsoluteFill>
      <Background />
      {reel.scenes.map((s, i) => {
        const Block = BLOCKS[s.type];
        const n = (nth.get(s.type) ?? 0) + 1;
        nth.set(s.type, n);
        if (!Block) return null;
        return (
          <Sequence key={ids[i]} {...beatFrames(timeline, ids[i])} layout="none" name={`${ids[i]} (${s.type})`}>
            <ReelProvider value={{reel, scene: s, index: i, id: ids[i], first: i === 0, last: i === reel.scenes.length - 1, hero: i === hero, nth: n}}>
              <Block s={s} />
            </ReelProvider>
          </Sequence>
        );
      })}
      <Grain />
    </AbsoluteFill>
  );
};

export const Reel: React.FC<ReelProps> = (props) => {
  const timeline = reelTimeline(props);
  return (
    <AbsoluteFill>
      <ReelBody reel={props.reel} timeline={timeline} />
      <SafeArea social={timeline.height / timeline.width > 1.7} />
      <Soundtrack timeline={timeline} />
    </AbsoluteFill>
  );
};

export const calculateReelMetadata: CalculateMetadataFunction<ReelProps> = ({props}) => {
  const t = reelTimeline(props);
  return {durationInFrames: totalFrames(t), fps: t.fps, width: t.width, height: t.height};
};
