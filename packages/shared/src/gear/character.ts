/**
 * Lens character, imitated. These are three looks of our own, set by eye. They are not measured
 * from any real lens, and the app says so. All sizes are relative to the frame, so the live image
 * and the full photo get the same effect.
 */
export type CharacterId = 'clean' | 'vintage' | 'anamorphic';

export interface CharacterParams {
  /** Barrel distortion; the corners of the frame stay where they are. */
  distort: number;
  /** Darkening in the corners. */
  vignette: number;
  /** Blur radius in the corners, as a share of the half diagonal. */
  soft: number;
  /** Red and blue edges towards the corners. */
  fringe: number;
  /** Lifted, warmer shadows. */
  lift: number;
  /** Round glow around bright spots. */
  glow: number;
  /** Horizontal blue streak from bright spots. */
  streak: number;
  /** 1 = bends vertical lines more than horizontal ones. */
  oval: number;
}

export const CHARACTERS: readonly { id: CharacterId; name: string; text: string }[] = [
  { id: 'clean', name: 'Clean', text: 'Modern lens: straight lines, sharp to the corners.' },
  {
    id: 'vintage',
    name: 'Vintage',
    text: 'Older spherical glass: soft, darker corners, a glow around lights, gentle contrast.',
  },
  {
    id: 'anamorphic',
    name: 'Anamorphic',
    text: 'Bent verticals, soft sides and blue horizontal streaks from bright lights.',
  },
];

/** Null means the image is left alone. `across` is the half-angle tangent of the frame width. */
export function characterOf(id: CharacterId, across: number): CharacterParams | null {
  // Wide lenses show their flaws; long ones hardly bend or darken.
  const wide = Math.min(1.5, Math.max(0.25, across / 0.5));
  switch (id) {
    case 'vintage':
      return {
        distort: 0.07 * wide,
        vignette: 0.3 + 0.2 * wide,
        soft: 0.012,
        fringe: 0.004,
        lift: 0.07,
        glow: 0.55,
        streak: 0,
        oval: 0,
      };
    case 'anamorphic':
      return {
        distort: 0.12 * wide,
        vignette: 0.15 + 0.15 * wide,
        soft: 0.01,
        fringe: 0.005,
        lift: 0.02,
        glow: 0.15,
        streak: 0.9,
        oval: 1,
      };
    default:
      return null;
  }
}
