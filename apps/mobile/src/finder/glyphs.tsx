import { goldenSpiral, type CharacterId } from '@shootspot/shared/gear';
import Svg, { Circle, Ellipse, Line, Path, Rect } from 'react-native-svg';
import type { Guide } from './store';

/** Small drawings for choices that no icon set has: what the option looks like in the picture. */

interface Props {
  color: string;
  size?: number;
}

/** Glass seen from the front: round, or the tall oval of an anamorphic lens. */
export function GlassGlyph({ anamorphic, color, size = 22 }: Props & { anamorphic: boolean }) {
  const line = { stroke: color, strokeWidth: 1.5, fill: 'none' } as const;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={10} {...line} />
      {anamorphic ? (
        <Ellipse cx={12} cy={12} rx={3.6} ry={6.4} {...line} />
      ) : (
        <Circle cx={12} cy={12} r={5.4} {...line} />
      )}
    </Svg>
  );
}

/** A frame shape, drawn to scale in a square of `size`. */
export function RatioGlyph({
  ratio,
  color,
  size = 44,
  fill,
}: Props & { ratio: number; fill?: string }) {
  const w = ratio >= 1 ? size : size * ratio;
  const h = ratio >= 1 ? size / ratio : size;
  return (
    <Svg width={size} height={size}>
      <Rect
        x={(size - w) / 2 + 1}
        y={(size - h) / 2 + 1}
        width={w - 2}
        height={h - 2}
        rx={1.5}
        stroke={color}
        strokeWidth={1.5}
        fill={fill ?? 'none'}
      />
    </Svg>
  );
}

/** The line of a spiral in a box, as an SVG path. */
export function spiralPath(width: number, height: number, corner: number): string {
  const upright = height > width;
  return goldenSpiral(corner)
    .map((p, i) => {
      const [x, y] = upright ? [p.y, p.x] : [p.x, p.y];
      return `${i ? 'L' : 'M'}${(x * width).toFixed(1)} ${(y * height).toFixed(1)}`;
    })
    .join('');
}

/** Shares of the frame where the lines of a guide run. */
export const GUIDE_AT: Record<'thirds' | 'golden', readonly [number, number]> = {
  thirds: [1 / 3, 2 / 3],
  golden: [0.382, 0.618],
};

export function GuideGlyph({ guide, corner, color }: Props & { guide: Guide; corner: number }) {
  const w = 40;
  const h = 26;
  const line = { stroke: color, strokeWidth: 1.2, fill: 'none' } as const;
  return (
    <Svg width={w} height={h}>
      <Rect x={0.75} y={0.75} width={w - 1.5} height={h - 1.5} rx={2} {...line} />
      {guide === 'thirds' || guide === 'golden'
        ? GUIDE_AT[guide].flatMap((k) => [
            <Line key={`v${k}`} x1={w * k} x2={w * k} y1={0} y2={h} {...line} />,
            <Line key={`h${k}`} y1={h * k} y2={h * k} x1={0} x2={w} {...line} />,
          ])
        : null}
      {guide === 'spiral' ? <Path d={spiralPath(w, h, corner)} {...line} /> : null}
    </Svg>
  );
}

/** What each lens character does to straight lines and lights. */
export function CharacterGlyph({ id, color }: Props & { id: CharacterId }) {
  const w = 72;
  const h = 44;
  const line = { stroke: color, strokeWidth: 1.2, fill: 'none' } as const;
  // How far the lines bow outwards: both ways, or only the verticals.
  const bow = id === 'clean' ? [0, 0] : id === 'vintage' ? [5, 4] : [8, 1];
  const v = (x: number, d: number) => `M${x} 2 Q${x + d} ${h / 2} ${x} ${h - 2}`;
  const o = (y: number, d: number) => `M2 ${y} Q${w / 2} ${y + d} ${w - 2} ${y}`;
  return (
    <Svg width={w} height={h}>
      <Path d={v(18, -bow[0]!)} {...line} opacity={0.6} />
      <Path d={v(w - 18, bow[0]!)} {...line} opacity={0.6} />
      <Path d={o(11, -bow[1]!)} {...line} opacity={0.6} />
      <Path d={o(h - 11, bow[1]!)} {...line} opacity={0.6} />
      {id === 'vintage' ? (
        <>
          <Circle cx={w / 2} cy={h / 2} r={9} fill={color} opacity={0.15} />
          <Circle cx={w / 2} cy={h / 2} r={5.5} fill={color} opacity={0.3} />
        </>
      ) : null}
      {id === 'anamorphic' ? (
        <Line
          x1={6}
          x2={w - 6}
          y1={h / 2}
          y2={h / 2}
          stroke="#5B9DFF"
          strokeWidth={2}
          strokeLinecap="round"
        />
      ) : null}
      <Circle cx={w / 2} cy={h / 2} r={2.6} fill={color} />
    </Svg>
  );
}

/** The used part of a sensor inside the whole sensor, to scale. */
export function SensorGlyph(props: {
  sensor: { w: number; h: number };
  used?: { w: number; h: number };
  width: number;
  height: number;
  color: string;
  muted: string;
}) {
  const { sensor, used, width, height } = props;
  const k = Math.min((width - 2) / sensor.w, (height - 2) / sensor.h);
  const box = (s: { w: number; h: number }) => ({
    x: (width - s.w * k) / 2,
    y: (height - s.h * k) / 2,
    width: s.w * k,
    height: s.h * k,
  });
  return (
    <Svg width={width} height={height}>
      <Rect
        {...box(sensor)}
        rx={2}
        stroke={used ? props.muted : props.color}
        strokeWidth={1.2}
        strokeDasharray={used ? '3 3' : undefined}
        fill="none"
      />
      {used ? (
        <Rect
          {...box(used)}
          rx={1}
          stroke={props.color}
          strokeWidth={1.6}
          fill={props.color}
          fillOpacity={0.12}
        />
      ) : null}
    </Svg>
  );
}
