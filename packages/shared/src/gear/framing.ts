/**
 * Viewfinder geometry. Everything works in half-angle tangents, because those scale linearly
 * with zoom while angles do not.
 */

export interface Tan {
  x: number;
  y: number;
}

/** What a lens sees on a sensor area. Anamorphic squeeze widens the horizontal view only. */
export function viewTan(sensor: { w: number; h: number }, focalMm: number, squeeze = 1): Tan {
  return { x: (sensor.w * squeeze) / (2 * focalMm), y: sensor.h / (2 * focalMm) };
}

export const tanToDeg = (t: number) => (2 * Math.atan(t) * 180) / Math.PI;
export const degToTan = (deg: number) => Math.tan((deg * Math.PI) / 360);

/** Cut a view to an aspect ratio (frame line) without going outside it. */
export function cropToAspect(view: Tan, aspect: number | null): Tan {
  if (!aspect) return view;
  return view.x / view.y > aspect
    ? { x: view.y * aspect, y: view.y }
    : { x: view.x, y: view.x / aspect };
}

/** Focal length on a full-frame (36 mm wide) sensor with the same horizontal view. */
export const fullFrameEquivalent = (view: Tan) => 18 / view.x;

export interface PhoneOptics {
  /** Half-angle tangents of the preview (long side = x) at device zoom 1. */
  at1: Tan;
  minZoom: number;
  maxZoom: number;
}

export interface Framing {
  /** Device zoom to set. */
  zoom: number;
  /**
   * Frame size as a fraction of the live image. Up to 1 the frame lies inside it. Above 1 the
   * lens sees more than the phone does, and the live image has to be drawn smaller.
   */
  x: number;
  y: number;
  /** The phone's widest lens does not reach this view. */
  tooWide: boolean;
  /** Needs more zoom than the phone allows, so the frame is drawn small. */
  tooLong: boolean;
}

/** Zoom so the frame fills `fill` of the live image, as far as the phone can. */
export function frameOnPhone(view: Tan, phone: PhoneOptics, fill = 1): Framing {
  const wanted = Math.min((fill * phone.at1.x) / view.x, (fill * phone.at1.y) / view.y);
  const zoom = Math.min(Math.max(wanted, phone.minZoom), phone.maxZoom);
  const x = (view.x * zoom) / phone.at1.x;
  const y = (view.y * zoom) / phone.at1.y;
  const over = 1.001;
  return { zoom, x, y, tooWide: x > over || y > over, tooLong: wanted > phone.maxZoom };
}

export interface PlacedFrame extends Framing {
  /** Size of the live image on screen, centred in the box; it may reach past the box. */
  live: { width: number; height: number };
  /** Size of the frame on screen, centred in the box. */
  frame: { width: number; height: number };
}

/** A live image drawn larger than this times the box would only cost memory. */
const LIVE_MAX = 2;

/**
 * Lays the frame out on a portrait-locked screen. The recording frame stays level for the person
 * holding the phone: turned sideways, its width runs along the long side of the screen.
 *
 * `scene` is a wider view of the same shape that fills the box instead of the frame. While it
 * stays the same, the image stands still and only the frame changes size with the lens.
 * `cover` zooms out a little where the phone can, so the live image fills the whole box.
 */
export function placeFrame(
  view: Tan,
  phone: PhoneOptics,
  sideways: boolean,
  box: { width: number; height: number },
  { fill = 1, scene = view, cover }: { fill?: number; scene?: Tan; cover?: boolean } = {},
): PlacedFrame {
  const turn = (t: Tan): Tan => (sideways ? { x: t.y, y: t.x } : t);
  const [at1, outer, inner] = [
    sideways ? phone.at1 : { x: phone.at1.y, y: phone.at1.x },
    turn(scene),
    turn(view),
  ];
  const fit = frameOnPhone(scene, { ...phone, at1 }, fill);
  const { tooLong } = fit;
  const seen = turn(at1);
  // Screen points per unit of tangent.
  let scale = fill * Math.min(box.width / outer.x, box.height / outer.y);
  const covering = Math.min((seen.x * scale) / box.width, (seen.y * scale) / box.height);
  const zoom = cover ? Math.max(phone.minZoom, Math.min(fit.zoom, covering)) : fit.zoom;
  const x = (view.x * zoom) / at1.x;
  const y = (view.y * zoom) / at1.y;
  const over = Math.max(
    (seen.x / zoom) * (scale / box.width),
    (seen.y / zoom) * (scale / box.height),
  );
  if (tooLong && over > LIVE_MAX) scale *= LIVE_MAX / over;
  return {
    zoom,
    x,
    y,
    tooWide: x > 1.001 || y > 1.001,
    tooLong,
    live: { width: (seen.x / zoom) * scale, height: (seen.y / zoom) * scale },
    frame: { width: inner.x * scale, height: inner.y * scale },
  };
}

/** In a still scene the frame never gets smaller than this share of it. */
const SCENE_MIN = 0.45;

/**
 * The focal length whose view stands still while lenses are compared: the widest one, and twice
 * as long each time the frame would otherwise become too small to judge.
 */
export function sceneFocal(widest: number, focal: number): number {
  let s = Math.min(widest, focal);
  while (s / focal < SCENE_MIN) s *= 2;
  return s;
}

/**
 * Correction factor from a measurement: an object `widthM` wide at `distanceM`, which filled
 * `fraction` of the live image's long side at `zoom`. Multiply `at1` by it.
 */
export function calibrationFactor(
  phone: PhoneOptics,
  m: { widthM: number; distanceM: number; fraction: number; zoom: number },
): number | null {
  if (!(m.widthM > 0 && m.distanceM > 0 && m.fraction > 0.05 && m.zoom > 0)) return null;
  const real = (m.widthM / 2 / m.distanceM / m.fraction) * m.zoom;
  const factor = real / phone.at1.x;
  // More than 25% off is a measuring mistake, not a lens tolerance.
  return factor > 0.75 && factor < 1.25 ? factor : null;
}

/** Frame lines offered in the viewfinder; null = the recording format's own shape. */
export const FRAME_LINES: readonly { label: string; ratio: number | null }[] = [
  { label: 'Full', ratio: null },
  { label: '2.39', ratio: 2.39 },
  { label: '2.00', ratio: 2 },
  { label: '1.85', ratio: 1.85 },
  { label: '16:9', ratio: 16 / 9 },
  { label: '4:3', ratio: 4 / 3 },
  { label: '1:1', ratio: 1 },
  { label: '4:5', ratio: 4 / 5 },
  { label: '9:16', ratio: 9 / 16 },
];
