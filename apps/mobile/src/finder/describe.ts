import { formatBearing } from '@shootspot/shared';
import type { Shot } from './shots';
import { mm } from './store';

/** "35 mm", "50 mm 2× anamorphic" */
export const focalText = (s: Shot) =>
  `${mm(s.focal)} mm${s.squeeze > 1 ? ` ${s.squeeze}× anamorphic` : ''}`;

export const aspectText = (s: Shot) => `${s.aspect.toFixed(2)}:1`;

/** The facts of a shot, in the order they are read on set. */
export function shotFacts(s: Shot): [label: string, value: string][] {
  const out: [string, string][] = [
    ['Camera', s.camera],
    ['Format', s.format],
    ['Lens', s.lens],
    ['Focal length', focalText(s)],
    ['Frame', aspectText(s)],
    ['Angle of view', `${s.hDeg.toFixed(1)}° × ${s.vDeg.toFixed(1)}°`],
  ];
  if (s.look) out.push(['Look', s.look]);
  if (s.bearingDeg != null) out.push(['Direction', formatBearing(s.bearingDeg)]);
  out.push([
    'Taken',
    new Date(s.takenAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }),
  ]);
  return out;
}
