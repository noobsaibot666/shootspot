import { describe, expect, it } from 'vitest';
import {
  CAMERAS,
  GENERIC_CAMERA,
  LENSES,
  calibrationFactor,
  cropToAspect,
  degToTan,
  characterOf,
  frameOnPhone,
  placeFrame,
  sceneFocal,
  fullFrameEquivalent,
  tanToDeg,
  viewTan,
} from './index';

const FF = GENERIC_CAMERA.f[0]!;
/** Like an iPhone virtual camera: zoom 1 = ultra-wide, 4:3 live image. */
const phone = { at1: { x: degToTan(106), y: degToTan(106) * 0.75 }, minZoom: 1, maxZoom: 20 };

describe('viewTan', () => {
  it('matches published full-frame angles of view', () => {
    expect(tanToDeg(viewTan(FF, 50).x)).toBeCloseTo(39.6, 1);
    expect(tanToDeg(viewTan(FF, 24).x)).toBeCloseTo(73.7, 1);
    expect(tanToDeg(viewTan(FF, 50).y)).toBeCloseTo(27.0, 1);
  });
  it('widens only the horizontal view for anamorphic lenses', () => {
    const s = viewTan(FF, 50);
    const a = viewTan(FF, 50, 2);
    expect(a.x).toBeCloseTo(s.x * 2);
    expect(a.y).toBe(s.y);
    expect(fullFrameEquivalent(a)).toBeCloseTo(25);
  });
});

describe('cropToAspect', () => {
  it('trims height for wide frame lines and width for tall ones', () => {
    const v = viewTan(FF, 50);
    const wide = cropToAspect(v, 2.39);
    expect([wide.x, wide.x / wide.y]).toEqual([v.x, expect.closeTo(2.39)]);
    const tall = cropToAspect(v, 9 / 16);
    expect([tall.y, tall.x / tall.y]).toEqual([v.y, expect.closeTo(9 / 16)]);
    expect(cropToAspect(v, null)).toBe(v);
  });
});

describe('frameOnPhone', () => {
  it('fills the live image when the phone can reach the view', () => {
    const f = frameOnPhone(viewTan(FF, 35), phone);
    expect(Math.max(f.x, f.y)).toBeCloseTo(1);
    expect([f.tooWide, f.tooLong]).toEqual([false, false]);
    // 3:2 is wider than the 4:3 live image, so the width decides.
    expect(f.zoom).toBeCloseTo(degToTan(106) / (18 / 35));
  });
  it('reports a view wider than the phone, with the true oversize', () => {
    const f = frameOnPhone(viewTan(FF, 8), phone);
    expect(f.zoom).toBe(1);
    expect(f.tooWide).toBe(true);
    expect(f.x).toBeCloseTo(36 / 16 / degToTan(106));
  });
  it('draws a small frame when the zoom runs out', () => {
    const f = frameOnPhone(viewTan(FF, 600), phone);
    expect(f.zoom).toBe(20);
    expect(f.tooLong).toBe(true);
    expect(f.x).toBeLessThan(1);
  });
});

describe('placeFrame', () => {
  const box = { width: 300, height: 400 };
  it('turns the frame with the phone', () => {
    const view = viewTan(FF, 35);
    const up = placeFrame(view, phone, false, box);
    expect(up.frame.width).toBeCloseTo(300);
    expect(up.frame.height).toBeCloseTo(200);
    const side = placeFrame(view, phone, true, box);
    expect(side.frame.height).toBeCloseTo(400);
    expect(side.frame.width).toBeCloseTo(400 / 1.5);
    // Upright, the phone sees less across, so it has to be zoomed out further.
    expect(up.zoom).toBeLessThan(side.zoom);
  });
  it('shrinks the live image when the lens sees more than the phone', () => {
    const p = placeFrame(viewTan(FF, 8), phone, true, box, { fill: 0.8 });
    expect(p.tooWide).toBe(true);
    expect(p.live.height).toBeLessThan(320);
    expect(p.frame.height).toBeCloseTo(320);
    expect(p.frame.width).toBeLessThanOrEqual(300);
  });
  it('fills a wide box and lets the live image reach past it', () => {
    const wide = { width: 300, height: 700 };
    const p = placeFrame(viewTan(FF, 35), phone, true, wide);
    expect(p.frame.width).toBeCloseTo(300);
    expect(p.frame.height).toBeCloseTo(450);
    expect(p.live.width).toBeGreaterThan(300);
    // The share of the photo and the share of the screen describe the same crop.
    expect(p.frame.height / p.live.height).toBeCloseTo(p.x);
    expect(p.frame.width / p.live.width).toBeCloseTo(p.y);
  });
  it('zooms out to fill the box with the live image, the frame unchanged', () => {
    const wide = { width: 300, height: 700 };
    const plain = placeFrame(viewTan(FF, 50), phone, true, wide);
    const p = placeFrame(viewTan(FF, 50), phone, true, wide, { cover: true });
    expect(p.frame).toEqual(plain.frame);
    expect(p.live.width).toBeGreaterThanOrEqual(299.9);
    expect(p.live.height).toBeGreaterThanOrEqual(699.9);
    expect(p.frame.height / p.live.height).toBeCloseTo(p.x);
  });
  it('keeps the scene still while the frame changes with the lens', () => {
    const at = (f: number) =>
      placeFrame(viewTan(FF, f), phone, true, box, { scene: viewTan(FF, sceneFocal(28, f)) });
    expect(at(35).zoom).toBeCloseTo(at(50).zoom);
    expect(at(35).live.height).toBeCloseTo(at(50).live.height);
    expect(at(50).frame.height / at(35).frame.height).toBeCloseTo(35 / 50);
  });
  it('steps closer when the frame would get too small, never past the lens', () => {
    for (const f of [12, 18, 35, 85, 300]) {
      const s = sceneFocal(12, f);
      expect(s).toBeLessThanOrEqual(f);
      expect(s / f).toBeGreaterThanOrEqual(0.45);
    }
    expect(sceneFocal(24, 18)).toBe(18);
  });
});

describe('characterOf', () => {
  it('changes nothing for clean, and bends wide lenses more', () => {
    expect(characterOf('clean', 0.5)).toBe(null);
    const wide = characterOf('vintage', 0.9)!;
    const tele = characterOf('vintage', 0.1)!;
    expect(wide.distort).toBeGreaterThan(tele.distort);
    expect(characterOf('anamorphic', 0.5)!.streak).toBeGreaterThan(0);
  });
});

describe('calibrationFactor', () => {
  it('is 1 for a perfect phone, and refuses nonsense', () => {
    const fraction = 0.5;
    const distanceM = 3;
    const widthM = 2 * distanceM * fraction * phone.at1.x;
    expect(calibrationFactor(phone, { widthM, distanceM, fraction, zoom: 1 })).toBeCloseTo(1);
    expect(calibrationFactor(phone, { widthM: widthM * 2, distanceM, fraction, zoom: 1 })).toBe(
      null,
    );
    expect(calibrationFactor(phone, { widthM: 0, distanceM, fraction, zoom: 1 })).toBe(null);
  });
});

describe('gear data', () => {
  it('has plausible sizes and unique cameras and formats', () => {
    expect(CAMERAS.length).toBeGreaterThan(300);
    const ids = CAMERAS.map((c) => `${c.b} ${c.m}`.toLowerCase());
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of CAMERAS) {
      expect(c.f.length, c.m).toBeGreaterThan(0);
      expect(new Set(c.f.map((f) => f.n)).size, c.m).toBe(c.f.length);
      for (const f of c.f) {
        expect(f.w, `${c.m} ${f.n}`).toBeGreaterThanOrEqual(2);
        expect(f.w, `${c.m} ${f.n}`).toBeLessThanOrEqual(75);
        expect(f.w / f.h).toBeGreaterThan(0.85);
        expect(f.w / f.h).toBeLessThan(3.2);
      }
    }
  });
  it('lists lenses in order with a source', () => {
    expect(new Set(LENSES.map((l) => l.id)).size).toBe(LENSES.length);
    for (const l of LENSES) {
      expect(!!l.mm !== !!l.zoom, l.id).toBe(true);
      if (l.mm) expect(l.mm, l.id).toEqual([...new Set(l.mm)].sort((a, b) => a - b));
      for (const [wide, tele] of l.zoom ?? []) expect(wide, l.id).toBeLessThan(tele);
      if (l.b !== 'Generic') expect(l.src, l.id).toMatch(/^https:/);
    }
  });
});
