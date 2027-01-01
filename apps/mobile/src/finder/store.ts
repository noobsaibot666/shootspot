import {
  CAMERAS,
  GENERIC_CAMERA,
  LENSES,
  type CameraFormat,
  type CharacterId,
  type GearCamera,
  type LensSeries,
} from '@shootspot/shared/gear';
import * as Crypto from 'expo-crypto';
import { useSyncExternalStore } from 'react';
import { readJson, writeJson } from './json';

/**
 * Viewfinder settings: kits, the lens in use, frame lines and calibration. Everything stays on
 * this phone (D-46). Kits hold copies of the sensor size and focal lengths, so a later update of
 * the camera data never changes a kit the member already planned with.
 */
export interface KitCamera {
  name: string;
  format: string;
  w: number;
  h: number;
  /** Only the full sensor size is known; a cropped recording mode frames tighter. */
  assumed?: boolean;
}

export interface KitLens {
  id: string;
  name: string;
  squeeze: number;
  /** Primes: every focal length of the set, and the ones packed in this kit. */
  all?: number[];
  mm?: number[];
  zoom?: [number, number];
}

export interface Kit {
  id: string;
  name: string;
  camera: KitCamera;
  lenses: KitLens[];
}

/** An imported .cube; its colour table is a file of its own (looks.ts). */
export interface SavedLook {
  id: string;
  name: string;
  size: number;
}

export type Guide = 'none' | 'thirds' | 'golden' | 'spiral';

export interface FinderState {
  kits: Kit[];
  kitId: string;
  lensId: string;
  focal: number;
  /** Frame line aspect ratio; null = the format's own shape. */
  ratio: number | null;
  /** Show what lies outside the frame. */
  surround: boolean;
  /** Show the action and title safe areas. */
  safeAreas: boolean;
  /** Composition lines inside the frame. */
  guide: Guide;
  /** Which corner the spiral runs into: 0 to 3. */
  spiral: number;
  /** Small cross in the middle of the frame. */
  cross: boolean;
  looks: SavedLook[];
  /** The look in use; strength 0 to 1. */
  look: { id: string; strength: number } | null;
  /** Compare: the scene stands still and the frame shows the lens. Lens: the frame fills it. */
  mode: 'compare' | 'lens';
  /** Imitated lens character. */
  character: CharacterId;
  /** Also save every shot to the phone's photo library. */
  cameraRoll: boolean;
  /** The member has changed a lens from the viewfinder, so the hint how to do it can go. */
  lensTried: boolean;
  /** Calibration factor per phone camera id. */
  calibration: Record<string, number>;
}

export const cameraOf = (cam: GearCamera, f: CameraFormat): KitCamera => ({
  name: cam === GENERIC_CAMERA ? f.n : `${cam.b} ${cam.m}`,
  format: cam === GENERIC_CAMERA ? 'Full sensor' : f.n,
  w: f.w,
  h: f.h,
  ...(f.a ? { assumed: true } : {}),
});

export const cameraName = (cam: GearCamera) =>
  cam === GENERIC_CAMERA ? 'Sensor size' : `${cam.b} ${cam.m}`;

/** The entry in the camera list that a kit's camera was made from; custom sensors have none. */
export function gearOf(camera: KitCamera): { cam: GearCamera; format: CameraFormat } | null {
  for (const cam of CAMERAS) {
    for (const format of cam.f) {
      const k = cameraOf(cam, format);
      if (k.name === camera.name && k.format === camera.format) return { cam, format };
    }
  }
  return null;
}

/** A series as kit entries: one for its primes, one per zoom. */
export function lensesOf(s: LensSeries): KitLens[] {
  const name = s.b === 'Generic' ? s.n : `${s.b} ${s.n}`;
  const squeeze = s.squeeze ?? 1;
  const out: KitLens[] = [];
  if (s.mm?.length) out.push({ id: s.id, name, squeeze, all: s.mm, mm: s.mm });
  for (const z of s.zoom ?? []) {
    out.push({
      id: `${s.id}-${z[0]}-${z[1]}`,
      name: `${name.replace(/^Zooms$/, 'Zoom')} ${z[0]}–${z[1]}`,
      squeeze,
      zoom: z,
    });
  }
  return out;
}

export function newKit(name: string): Kit {
  return {
    id: Crypto.randomUUID(),
    name,
    camera: cameraOf(GENERIC_CAMERA, GENERIC_CAMERA.f[1]!),
    lenses: lensesOf(LENSES[0]!),
  };
}

export function activeKit(s: FinderState): Kit {
  return s.kits.find((k) => k.id === s.kitId) ?? s.kits[0]!;
}

export function activeLens(s: FinderState): KitLens | undefined {
  const { lenses } = activeKit(s);
  return lenses.find((l) => l.id === s.lensId) ?? lenses[0];
}

/** The focal length this lens can really be set to, nearest to `mm`. */
export function snapFocal(lens: KitLens | undefined, mm: number): number {
  if (!lens) return mm;
  if (lens.zoom) return Math.min(lens.zoom[1], Math.max(lens.zoom[0], mm));
  return (lens.mm ?? []).reduce(
    (best, v) => (Math.abs(v - mm) < Math.abs(best - mm) ? v : best),
    lens.mm?.[0] ?? mm,
  );
}

/** Next (1) or previous (-1) lens; a zoom moves by 10%, but always by at least 1 mm. */
export function stepFocal(lens: KitLens, focal: number, d: 1 | -1): number {
  if (!lens.zoom) {
    const list = lens.mm ?? [];
    return list[list.indexOf(focal) + d] ?? focal;
  }
  const by = Math.max(1, Math.round(focal * 0.1));
  return snapFocal(lens, Math.round(focal) + d * by);
}

const firstKit = newKit('My kit');
const DEFAULTS: FinderState = {
  kits: [firstKit],
  kitId: firstKit.id,
  lensId: firstKit.lenses[0]!.id,
  focal: 35,
  ratio: null,
  surround: true,
  safeAreas: false,
  guide: 'thirds',
  spiral: 0,
  cross: true,
  looks: [],
  look: null,
  mode: 'compare',
  character: 'clean',
  cameraRoll: true,
  lensTried: false,
  calibration: {},
};

const FILE = 'finder.json';
const listeners = new Set<() => void>();

function load(): FinderState {
  const saved = { ...DEFAULTS, ...readJson<Partial<FinderState>>(FILE) };
  return saved.kits.length ? saved : DEFAULTS;
}

let state: FinderState | null = null;
export const getFinder = (): FinderState => (state ??= load());

/** Writes are delayed a moment: dragging a zoom ring changes the focal length many times. */
let timer: ReturnType<typeof setTimeout> | null = null;
export function setFinder(patch: Partial<FinderState>) {
  const next = { ...getFinder(), ...patch };
  // The lens and focal length always belong to the active kit.
  const lens = activeLens(next);
  next.lensId = lens?.id ?? '';
  next.focal = snapFocal(lens, next.focal);
  state = next;
  listeners.forEach((fn) => fn());
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    try {
      writeJson(FILE, state);
    } catch {}
  }, 250);
}

export function updateKit(id: string, patch: Partial<Kit>) {
  const { kits } = getFinder();
  setFinder({ kits: kits.map((k) => (k.id === id ? { ...k, ...patch } : k)) });
}

export function useFinder(): FinderState {
  return useSyncExternalStore((fn) => {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }, getFinder);
}

/** "35", "27.5" */
export const mm = (v: number) => String(Math.round(v * 10) / 10);

/** "24–70 mm", or "35 mm" for a single lens. */
export function lensRange(l: KitLens): string {
  const [from, to] = l.zoom ?? [l.mm?.[0], l.mm?.at(-1)];
  if (!from || !to) return '';
  return from === to ? `${mm(from)} mm` : `${mm(from)}–${mm(to)} mm`;
}

/** "Spherical primes", "Anamorphic 2× zoom" */
export const lensType = (l: KitLens) =>
  `${l.squeeze > 1 ? `Anamorphic ${l.squeeze}×` : 'Spherical'} ${l.zoom ? 'zoom' : 'primes'}`;

/** Puts a lens on the camera, packing it into the kit if it isn't there yet. */
export function mountLens(lens: KitLens) {
  const s = getFinder();
  const kit = activeKit(s);
  const has = kit.lenses.some((l) => l.id === lens.id);
  setFinder({
    kits: has
      ? s.kits
      : s.kits.map((k) => (k.id === kit.id ? { ...k, lenses: [...k.lenses, lens] } : k)),
    lensId: lens.id,
    focal: snapFocal(lens, s.focal),
  });
}

/** Reads a typed number; accepts a decimal comma. */
export function parseNumber(text: string): number | null {
  const v = Number(text.trim().replace(',', '.'));
  return text.trim() && Number.isFinite(v) && v > 0 ? v : null;
}
