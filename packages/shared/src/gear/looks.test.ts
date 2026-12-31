import { describe, expect, it } from 'vitest';
import { BUILT_IN_LOOKS, lookLayout, makeLook, parseCube, type LookTable, type Rgb } from './looks';

const cube = (size: number, fn: (c: Rgb) => Rgb, head = '') => {
  const rows = [`TITLE "test"`, '# comment', `LUT_3D_SIZE ${size}`, head];
  for (let b = 0; b < size; b++)
    for (let g = 0; g < size; g++)
      for (let r = 0; r < size; r++)
        rows.push(fn([r / (size - 1), g / (size - 1), b / (size - 1)]).join(' '));
  return rows.join('\r\n');
};
const at = (t: LookTable, r: number, g: number, b: number) => {
  const x = (b % t.cols) * t.size + r;
  const y = Math.floor(b / t.cols) * t.size + g;
  return [...t.rgba.slice((y * t.width + x) * 4, (y * t.width + x) * 4 + 4)];
};

describe('looks', () => {
  it('lays the slices out within a common texture size', () => {
    for (const size of [2, 17, 33, 64, 65]) {
      const l = lookLayout(size);
      expect(l.cols * (l.height / size)).toBeGreaterThanOrEqual(size);
      expect(Math.max(l.width, l.height)).toBeLessThanOrEqual(1024);
    }
  });
  it('reads a cube with red running fastest', () => {
    const t = parseCube(cube(3, ([r, g, b]) => [r, g * 0.5, 1 - b]));
    expect(at(t, 2, 0, 0)).toEqual([255, 0, 255, 255]);
    expect(at(t, 0, 2, 2)).toEqual([0, 128, 0, 255]);
  });
  it('keeps an identity table unchanged', () => {
    const id = (c: Rgb): Rgb => c;
    expect(parseCube(cube(17, id)).rgba).toEqual(makeLook(17, id).rgba);
  });
  it('applies the input domain', () => {
    const t = parseCube(cube(3, (c) => c, 'DOMAIN_MIN 0 0 0\nDOMAIN_MAX 2 2 2'));
    expect(at(t, 2, 1, 0)).toEqual([128, 64, 0, 255]);
  });
  it('explains files it cannot use', () => {
    expect(() => parseCube('LUT_1D_SIZE 4\n0 0 0')).toThrow(/1D/);
    expect(() => parseCube('LUT_3D_SIZE 129')).toThrow(/65/);
    expect(() => parseCube('hello')).toThrow(/not a 3D/);
    expect(() => parseCube('LUT_3D_SIZE 2\n0 0 0\n1 1 1')).toThrow(/damaged/);
    expect(() => parseCube(cube(2, () => [Number.NaN, 0, 0]))).toThrow();
  });
  it('built-in looks keep greys in order', () => {
    for (const look of BUILT_IN_LOOKS) {
      let last = -1;
      for (let i = 0; i <= 32; i++) {
        const v = i / 32;
        const sum = look.fn([v, v, v]).reduce((a, b) => a + b, 0);
        expect(sum, `${look.id} at ${v}`).toBeGreaterThan(last);
        last = sum;
      }
    }
  });
});
