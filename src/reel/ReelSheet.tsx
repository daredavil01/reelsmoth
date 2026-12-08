import {AbsoluteFill, Freeze, type CalculateMetadataFunction} from 'remotion';
import {BRAND} from '../lib/brand';
import {totalFrames, type Timeline} from '../lib/timeline';
import {CanvasProvider, useLayout} from './layout';
import {ReelBody, reelTimeline, type ReelProps} from './Reel';
import {OVERLAP, sceneIds} from './spec';

// One PNG for review: frame 0 (the feed thumbnail) plus every beat at its
// settled frame (entrances done, exit not started), each tile 360 px wide
// for portrait and square (the phone check: if it reads here, it reads on
// a phone) and 480 px for landscape. The dashed box is the text-safe area.
// Rendered with a single `remotion still`, so a review costs one image.
export type SheetProps = ReelProps & {guides?: boolean};

const LABEL = 34;
const PAD = 12;

type Tile = {label: string; frame: number; hero?: boolean};

export const sheetTiles = (p: ReelProps, t: Timeline): Tile[] => {
  const ids = sceneIds(p.reel);
  const tiles: Tile[] = [{label: 'frame 0', frame: 0}];
  t.beats.forEach((b, i) => {
    const last = i === t.beats.length - 1;
    const sec = b.start + b.duration - (last ? 0.1 : OVERLAP + 0.2);
    tiles.push({label: `${i + 1} ${ids[i] ?? b.id} @${sec.toFixed(1)}s`, frame: Math.max(0, Math.round(sec * t.fps)), hero: b.hero});
  });
  return tiles;
};

const grid = (t: Timeline, n: number) => {
  const landscape = t.width > t.height * 1.1;
  const tileW = landscape ? 480 : 360;
  const tileH = Math.round((tileW * t.height) / t.width);
  const cols = landscape ? Math.min(3, n) : Math.min(4, n);
  const rows = Math.ceil(n / cols);
  return {tileW, tileH, cols, rows, width: PAD + cols * (tileW + PAD), height: PAD + rows * (tileH + LABEL + PAD)};
};

const Guides: React.FC = () => {
  const {box} = useLayout();
  return <div style={{position: 'absolute', left: box.left, top: box.top, width: box.width, height: box.height, outline: `3px dashed ${BRAND.colors.accent}`, opacity: 0.35}} />;
};

export const ReelSheet: React.FC<SheetProps> = (props) => {
  const t = reelTimeline(props);
  const tiles = sheetTiles(props, t);
  const g = grid(t, tiles.length);
  const scale = g.tileW / t.width;
  return (
    <AbsoluteFill style={{backgroundColor: BRAND.colors.black}}>
      {tiles.map((tile, i) => {
        const col = i % g.cols;
        const row = Math.floor(i / g.cols);
        return (
          <div key={i} style={{position: 'absolute', left: PAD + col * (g.tileW + PAD), top: PAD + row * (g.tileH + LABEL + PAD), width: g.tileW}}>
            <div style={{position: 'relative', width: g.tileW, height: g.tileH, overflow: 'hidden', outline: tile.hero ? `3px solid ${BRAND.colors.accent}` : undefined}}>
              <div style={{position: 'absolute', left: 0, top: 0, width: t.width, height: t.height, transform: `scale(${scale})`, transformOrigin: '0 0'}}>
                <CanvasProvider value={{width: t.width, height: t.height, fps: t.fps}}>
                  <Freeze frame={tile.frame}>
                    <ReelBody reel={props.reel} timeline={t} />
                  </Freeze>
                  {props.guides !== false ? <Guides /> : null}
                </CanvasProvider>
              </div>
            </div>
            <div style={{height: LABEL, display: 'flex', alignItems: 'center', fontFamily: BRAND.fonts.mono, fontSize: BRAND.type.labelPx * 0.62, color: tile.hero ? BRAND.colors.accent : BRAND.colors.muted, whiteSpace: 'nowrap', overflow: 'hidden'}}>
              {tile.label}
              {tile.hero ? '  hero' : ''}
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

export const calculateSheetMetadata: CalculateMetadataFunction<SheetProps> = ({props}) => {
  const t = reelTimeline(props);
  const g = grid(t, sheetTiles(props, t).length);
  // As long as the reel: Remotion clamps every <Sequence> to the composition's
  // length, so a 1-frame sheet would cut off every beat after the first.
  // Render it with `remotion still` (frame 0).
  return {durationInFrames: totalFrames(t), fps: t.fps, width: g.width + (g.width % 2), height: g.height + (g.height % 2)};
};
