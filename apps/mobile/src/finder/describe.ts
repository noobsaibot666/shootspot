import { formatBearing } from '@shootspot/shared';
import type { Shot } from './shots';
import { mm } from './store';

/** "35 mm", "50 mm 2× anamorphic" */
export const focalText = (s: Shot) =>
  `${mm(s.focal)} mm${s.squeeze > 1 ? ` ${s.squeeze}× anamorphic` : ''}`;

export const aspectText = (s: Shot) => `${s.aspect.toFixed(2)}:1`;

/** The facts of a shot, in the order they are read on set; `mono` marks measurements. */
export function shotFacts(s: Shot): [label: string, value: string, mono?: boolean][] {
  const out: [string, string, boolean?][] = [
    ['Camera', s.camera],
    ['Format', s.format],
    ['Lens', s.lens],
    ['Focal length', focalText(s), true],
    ['Frame', aspectText(s), true],
    ['Angle of view', `${s.hDeg.toFixed(1)}° × ${s.vDeg.toFixed(1)}°`, true],
  ];
  if (s.character) out.push(['Character', `${s.character} (simulated)`]);
  if (s.look) out.push(['Look', s.look]);
  if (s.bearingDeg != null) out.push(['Direction', formatBearing(s.bearingDeg), true]);
  out.push([
    'Taken',
    new Date(s.takenAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }),
  ]);
  return out;
}
