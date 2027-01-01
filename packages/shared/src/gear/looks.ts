/**
 * Looks for the viewfinder. A look is a 3D colour table; it is kept as one RGBA picture with the
 * blue slices laid out in a grid, which is the form the graphics shader reads.
 */
export interface LookTable {
  /** Grid points per colour. */
  size: number;
  /** Slices per row of the picture. */
  cols: number;
  width: number;
  height: number;
  rgba: Uint8Array;
}

export type Rgb = [number, number, number];

export const LOOK_MAX_SIZE = 65;

const clamp = (v: number) => Math.min(1, Math.max(0, v));

export function lookLayout(size: number): Pick<LookTable, 'size' | 'cols' | 'width' | 'height'> {
  const cols = Math.ceil(Math.sqrt(size));
  return { size, cols, width: cols * size, height: Math.ceil(size / cols) * size };
}

/** Builds a table from a colour function. */
export function makeLook(size: number, fn: (c: Rgb) => Rgb): LookTable {
  const layout = lookLayout(size);
  const rgba = new Uint8Array(layout.width * layout.height * 4);
  const last = size - 1;
  for (let b = 0; b < size; b++) {
    const ox = (b % layout.cols) * size;
    const oy = Math.floor(b / layout.cols) * size;
    for (let g = 0; g < size; g++) {
      for (let r = 0; r < size; r++) {
        const out = fn([r / last, g / last, b / last]);
        const at = ((oy + g) * layout.width + ox + r) * 4;
        for (let k = 0; k < 3; k++) rgba[at + k] = Math.round(clamp(out[k]!) * 255);
        rgba[at + 3] = 255;
      }
    }
  }
  return { ...layout, rgba };
}

export class LookError extends Error {}

/** Reads a .cube file (3D, up to 65 points). Throws LookError with a message for the member. */
export function parseCube(text: string): LookTable {
  let size = 0;
  let min: Rgb = [0, 0, 0];
  let max: Rgb = [1, 1, 1];
  let data: Float32Array | null = null;
  let n = 0;
  for (const raw of text.split(/\r\n|\r|\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const parts = line.split(/\s+/);
    const word = parts[0]!;
    const nums = () => parts.slice(1, 4).map(Number) as Rgb;
    if (/^[-+.\d]/.test(word)) {
      if (!data) throw new LookError('This is not a 3D .cube file.');
      if (parts.length < 3 || n + 3 > data.length) {
        throw new LookError('This .cube file is damaged.');
      }
      for (let k = 0; k < 3; k++) data[n++] = Number(parts[k]);
    } else if (word === 'LUT_3D_SIZE') {
      size = Number(parts[1]);
      if (!Number.isInteger(size) || size < 2 || size > LOOK_MAX_SIZE) {
        throw new LookError(`Only .cube files with 2 to ${LOOK_MAX_SIZE} points are supported.`);
      }
      data = new Float32Array(size ** 3 * 3);
    } else if (word === 'LUT_1D_SIZE') {
      throw new LookError('This is a 1D table. Only 3D .cube files are supported.');
    } else if (word === 'DOMAIN_MIN') min = nums();
    else if (word === 'DOMAIN_MAX') max = nums();
    else if (word === 'LUT_3D_INPUT_RANGE') {
      const [lo, hi] = nums();
      min = [lo, lo, lo];
      max = [hi, hi, hi];
    }
  }
  if (!data) throw new LookError('This is not a 3D .cube file.');
  const spans = max.map((m, k) => m - min[k]!);
  if (n !== data.length || data.some(Number.isNaN) || !spans.every((s) => s > 0)) {
    throw new LookError('This .cube file is damaged.');
  }
  const table = data;
  return makeLook(size, (c) =>
    sample(table, size, c.map((v, k) => clamp((v - min[k]!) / spans[k]!)) as Rgb),
  );
}

/** Trilinear lookup in .cube order (red fastest). */
function sample(data: Float32Array, size: number, c: Rgb): Rgb {
  const at = c.map((v) => v * (size - 1));
  const lo = at.map((v) => Math.min(size - 2, Math.floor(v + 1e-6)));
  const f = at.map((v, k) => v - lo[k]!);
  const out: Rgb = [0, 0, 0];
  for (let i = 0; i < 8; i++) {
    const d = [i & 1, (i >> 1) & 1, i >> 2];
    let weight = 1;
    for (let k = 0; k < 3; k++) weight *= d[k] ? f[k]! : 1 - f[k]!;
    if (Math.abs(weight) < 1e-9) continue;
    const p = (((lo[2]! + d[2]!) * size + lo[1]! + d[1]!) * size + lo[0]! + d[0]!) * 3;
    for (let k = 0; k < 3; k++) out[k] = out[k]! + weight * data[p + k]!;
  }
  return out;
}

const luma = ([r, g, b]: Rgb) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** S-curve around middle grey; 0 leaves the value alone. */
const contrast = (v: number, amount: number) => mix(v, v * v * (3 - 2 * v), amount);
const saturate = (c: Rgb, amount: number): Rgb => {
  const y = luma(c);
  return c.map((v) => mix(y, v, amount)) as Rgb;
};
/** Tints shadows and highlights separately. */
const split = (c: Rgb, shadows: Rgb, highlights: Rgb): Rgb => {
  const y = luma(c);
  return c.map((v, k) => v + shadows[k]! * (1 - y) * (1 - y) + highlights[k]! * y * y) as Rgb;
};

/** Our own simple looks: a direction to talk about on a scout, not a finished grade. */
export const BUILT_IN_LOOKS: readonly { id: string; name: string; fn: (c: Rgb) => Rgb }[] = [
  {
    id: 'warm',
    name: 'Warm evening',
    fn: (c) => split(c, [0.02, 0, -0.02], [0.08, 0.02, -0.1]).map((v) => contrast(v, 0.25)) as Rgb,
  },
  {
    id: 'cool',
    name: 'Cool morning',
    fn: (c) =>
      split(saturate(c, 0.85), [-0.02, 0.01, 0.05], [-0.06, 0, 0.05]).map((v) =>
        contrast(v, 0.15),
      ) as Rgb,
  },
  {
    id: 'teal-orange',
    name: 'Teal shadows',
    fn: (c) =>
      split(c, [-0.06, 0.02, 0.05], [0.07, 0.02, -0.06]).map((v) => contrast(v, 0.4)) as Rgb,
  },
  {
    id: 'silver',
    name: 'Silver',
    fn: (c) => saturate(c, 0.45).map((v) => contrast(v, 0.8)) as Rgb,
  },
  {
    id: 'faded',
    name: 'Faded print',
    fn: (c) => saturate(c, 0.8).map((v, k) => 0.07 + v * 0.86 + (k === 0 ? 0.02 : 0)) as Rgb,
  },
  {
    id: 'mono',
    name: 'Black and white',
    fn: (c) => {
      const y = contrast(luma(c), 0.35);
      return [y, y, y];
    },
  },
];

/** What a look turns one colour into (each channel 0 to 1). */
export function lookAt({ rgba, size, cols, width }: LookTable, c: Rgb): Rgb {
  const [r, g, b] = c.map((v) => Math.round(v * (size - 1))) as [number, number, number];
  const at = ((Math.floor(b / cols) * size + g) * width + (b % cols) * size + r) * 4;
  return [rgba[at]! / 255, rgba[at + 1]! / 255, rgba[at + 2]! / 255];
}
