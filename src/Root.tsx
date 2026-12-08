import {Composition, Folder} from 'remotion';
import {CATALOG_DEMOS, PREVIEW} from './catalog/demos';
import {Demo, demoTimeline} from './compositions/Demo';
import {Hello, helloTimeline} from './compositions/Hello';
import {totalFrames, type Timeline} from './lib/timeline';
import {calculateReelMetadata, Reel} from './reel/Reel';
import {calculateSheetMetadata, ReelSheet} from './reel/ReelSheet';
import {EXAMPLES} from './reel/examples.generated';

const fromTimeline = (t: Timeline) => ({
  durationInFrames: totalFrames(t),
  fps: t.fps,
  width: t.width,
  height: t.height,
});

export const RemotionRoot: React.FC = () => (
  <>
    <Folder name="smoke">
      <Composition id="Hello" component={Hello} {...fromTimeline(helloTimeline)} />
      <Composition id="Demo" component={Demo} {...fromTimeline(demoTimeline)} />
    </Folder>
    <Folder name="express">
      {/* The express lane: one composition, props are data (videos/<slug>/reel.json). */}
      <Composition id="Reel" component={Reel} calculateMetadata={calculateReelMetadata} defaultProps={{reel: EXAMPLES[0].reel}} width={1080} height={1920} fps={30} durationInFrames={300} />
      <Composition id="ReelSheet" component={ReelSheet} calculateMetadata={calculateSheetMetadata} defaultProps={{reel: EXAMPLES[0].reel}} width={1080} height={1920} fps={30} durationInFrames={1} />
    </Folder>
    <Folder name="formats">
      {EXAMPLES.map((e) => (
        <Composition key={e.id} id={`fmt-${e.id}`} component={Reel} calculateMetadata={calculateReelMetadata} defaultProps={{reel: e.reel}} width={1080} height={1920} fps={30} durationInFrames={300} />
      ))}
    </Folder>
    <Folder name="catalog">
      {CATALOG_DEMOS.map((d) => (
        <Composition
          key={d.id}
          id={`catalog-${d.id}`}
          component={d.component}
          durationInFrames={PREVIEW.fps * PREVIEW.seconds}
          fps={PREVIEW.fps}
          width={d.width ?? 1920}
          height={d.height ?? 1080}
        />
      ))}
    </Folder>
  </>
);
