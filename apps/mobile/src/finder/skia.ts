import { lookAt, type CharacterParams, type LookTable } from '@shootspot/shared/gear';
import {
  AlphaType,
  BlendMode,
  ColorType,
  FilterMode,
  FontWeight,
  ImageFormat,
  MipmapMode,
  Skia,
  TileMode,
  type SkCanvas,
  type SkImage,
  type SkImageFilter,
  type SkPaint,
  type SkRuntimeEffect,
  type SkShader,
} from '@shopify/react-native-skia';
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

/**
 * Everything that draws with Skia. Loaded only when a look or lens character is on or a shot is
 * exported, so the plain viewfinder never pays for it.
 */

/**
 * Colour table lookup. Red and green are interpolated by the texture filter inside one slice,
 * blue between two slices. The half-point inset keeps the filter from reading the next slice.
 */
export const LOOK_EFFECT = Skia.RuntimeEffect.Make(`
uniform shader image;
uniform shader table;
uniform float size;
uniform float cols;
uniform float strength;

half3 slice(half3 c, float b) {
  float2 origin = float2(mod(b, cols), floor(b / cols)) * size;
  return table.eval(origin + float2(c.rg) * (size - 1.0) + 0.5).rgb;
}

half4 main(float2 xy) {
  half4 src = image.eval(xy);
  half3 c = clamp(src.rgb, 0.0, 1.0);
  float b = float(c.b) * (size - 1.0);
  float lo = floor(b);
  float hi = min(lo + 1.0, size - 1.0);
  half3 graded = mix(slice(c, lo), slice(c, hi), half(b - lo));
  return half4(mix(src.rgb, graded, half(strength)), src.a);
}
`)!;

/**
 * Bends, softens and darkens the picture towards the corners of the lens frame. `across` is the
 * frame's horizontal direction in the picture. Everything is measured from the frame's centre in
 * half diagonals, so the corners always sit at 1 and stay where they are.
 */
const CHARACTER_EFFECT = Skia.RuntimeEffect.Make(`
uniform shader image;
uniform float2 size;
uniform float reach;
uniform float2 across;
uniform float distort;
uniform float vignette;
uniform float soft;
uniform float fringe;
uniform float lift;
uniform float oval;
uniform float3 shade;

half3 at(float2 xy) {
  return image.eval(clamp(xy, float2(0.5), size - 0.5)).rgb;
}

half4 main(float2 xy) {
  float2 middle = size * 0.5;
  float2 up = float2(-across.y, across.x);
  float2 d = (xy - middle) / reach;
  float u = dot(d, across);
  float v = dot(d, up);
  float r2 = min(u * u + v * v, 1.0);
  float k = distort * (1.0 - r2);
  float2 p = (across * u * (1.0 - k) + up * v * (1.0 - k * (1.0 - 0.75 * oval))) * reach;
  float2 q = middle + p;

  half3 c = at(q);
  float s = soft * r2 * reach;
  float e = 0.7071 * s;
  half3 ring = at(q + float2(s, 0)) + at(q - float2(s, 0)) + at(q + float2(0, s)) +
    at(q - float2(0, s)) + at(q + float2(e, e)) + at(q - float2(e, e)) +
    at(q + float2(e, -e)) + at(q - float2(e, -e));
  half3 inner = at(q + 0.5 * float2(e, e)) + at(q - 0.5 * float2(e, e)) +
    at(q + 0.5 * float2(e, -e)) + at(q - 0.5 * float2(e, -e));
  half3 soaked = (c + ring + inner) / 13.0;
  soaked.r += at(middle + p * (1.0 + fringe * r2)).r - c.r;
  soaked.b += at(middle + p * (1.0 - fringe * r2)).b - c.b;

  soaked *= half(1.0 - vignette * smoothstep(0.15, 1.05, r2));
  soaked = soaked * half(1.0 - lift) + half(lift) * half3(shade);
  return half4(clamp(soaked, 0.0, 1.0), 1.0);
}
`)!;

type Rgb = readonly [number, number, number];
const GLOW: Rgb = [1, 0.9, 0.74];
const STREAK: Rgb = [0.3, 0.55, 1];
const SHADE: Rgb = [0.95, 0.82, 0.66];

/** Alpha = how close to white a point is; the colour itself is dropped. */
const HOT = [0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 1.28, 4.29, 0.43, 0, -5];
const tinted = (c: Rgb, gain: number) =>
  Skia.ColorFilter.MakeMatrix([
    ...[0, 0, 0, 0, c[0], 0, 0, 0, 0, c[1], 0, 0, 0, 0, c[2]],
    ...[0, 0, 0, gain, 0],
  ]);

/** The colour a look turns `c` into, so flares match the picture (grey in black and white). */
function graded(c: Rgb, look: { table: LookTable; strength: number } | null): Rgb {
  if (!look) return c;
  const to = lookAt(look.table, [...c]);
  const mix = (i: 0 | 1 | 2) => c[i] + (to[i] - c[i]) * look.strength;
  return [mix(0), mix(1), mix(2)];
}

/** The fixed parts of the look, made once per setting. */
export function lookParts(look: { table: LookTable; strength: number } | null) {
  if (!look) return { look: null };
  const { table, strength } = look;
  return {
    look: {
      effect: LOOK_EFFECT,
      uniforms: [table.size, table.cols, strength],
      table: tableImage(table).makeShaderOptions(
        TileMode.Clamp,
        TileMode.Clamp,
        FilterMode.Linear,
        MipmapMode.None,
      ),
    },
  };
}

/** The fixed parts of the lens character, made once per setting. */
export function characterParts(
  params: CharacterParams | null,
  look: { table: LookTable; strength: number } | null,
) {
  if (!params) return { character: null };
  // Coloured edges fade with the look too: none in black and white.
  const red = graded([1, 0, 0], look);
  const colour = Math.min(1, Math.max(...red) - Math.min(...red));
  return {
    character: {
      effect: CHARACTER_EFFECT,
      params: { ...params, fringe: params.fringe * colour },
      shade: [...graded(SHADE, look)],
      hot: Skia.ColorFilter.MakeMatrix(HOT),
      wide: tinted([1, 1, 1], 2),
      glow: params.glow ? tinted(graded(GLOW, look), 1.6 * params.glow) : null,
      streak: params.streak ? tinted(graded(STREAK, look), 14 * params.streak) : null,
    },
  };
}

type ColorFilter = ReturnType<typeof tinted>;
export interface Developer {
  look: { effect: SkRuntimeEffect; uniforms: number[]; table: SkShader } | null;
  character: {
    effect: SkRuntimeEffect;
    params: CharacterParams;
    shade: number[];
    hot: ColorFilter;
    /** Doubles the blurred brightness, so the edge of a large bright area cancels too. */
    wide: ColorFilter;
    glow: ColorFilter | null;
    streak: ColorFilter | null;
  } | null;
}

/**
 * The lens character as one filter. It depends on the picture's size but not on its content, so
 * the live image makes it once per setting instead of for every frame. `extent` is half the lens
 * frame in pixels, `level` whether the frame's horizontal runs along the picture's x axis.
 */
export function characterFilter(
  size: { w: number; h: number },
  extent: { x: number; y: number },
  level: boolean,
  character: NonNullable<Developer['character']>,
): SkImageFilter {
  'worklet';
  const F = Skia.ImageFilter;
  const c = character.params;
  const reach = Math.hypot(extent.x, extent.y);
  const b = Skia.RuntimeShaderBuilder(character.effect);
  b.setUniform('size', [size.w, size.h]);
  b.setUniform('reach', [reach]);
  b.setUniform('across', level ? [1, 0] : [0, 1]);
  b.setUniform('distort', [c.distort]);
  b.setUniform('vignette', [c.vignette]);
  b.setUniform('soft', [c.soft]);
  b.setUniform('fringe', [c.fringe]);
  b.setUniform('lift', [c.lift]);
  b.setUniform('oval', [c.oval]);
  b.setUniform('shade', character.shade);
  const base = F.MakeRuntimeShader(b, 'image', null);
  let out: SkImageFilter = base;
  if (character.glow || character.streak) {
    const hot = F.MakeColorFilter(character.hot, base);
    // Lamps and reflections only: what is bright over a larger area cancels itself out. For the
    // streak only the height counts, or a sky would smear over the dark building beside it.
    const lights = (sx: number, sy: number) =>
      F.MakeBlend(
        BlendMode.DstOut,
        hot,
        F.MakeColorFilter(character.wide, F.MakeBlur(sx, sy, TileMode.Clamp, hot)),
      );
    const around = reach * 0.08;
    if (character.glow) {
      const halo = F.MakeBlur(reach * 0.018, reach * 0.018, TileMode.Decal, lights(around, around));
      out = F.MakeBlend(BlendMode.Screen, out, F.MakeColorFilter(character.glow, halo));
    }
    if (character.streak) {
      const long = reach * 0.16;
      const thin = reach * 0.0012;
      const line = F.MakeBlur(
        level ? long : thin,
        level ? thin : long,
        TileMode.Decal,
        level ? lights(0, around) : lights(around, 0),
      );
      out = F.MakeBlend(BlendMode.Screen, out, F.MakeColorFilter(character.streak, line));
    }
  }
  return out;
}

/**
 * Draws a picture with its look and lens character. The live image and the saved photo both go
 * through here, so they match.
 */
export function drawDeveloped(
  canvas: SkCanvas,
  image: SkImage,
  paint: SkPaint,
  look: Developer['look'],
  filter: SkImageFilter | null,
) {
  'worklet';
  const source = image.makeShaderOptions(
    TileMode.Clamp,
    TileMode.Clamp,
    FilterMode.Linear,
    MipmapMode.None,
  );
  const shader = look
    ? look.effect.makeShaderWithChildren(look.uniforms, [source, look.table])
    : source;
  paint.setShader(shader);
  paint.setImageFilter(filter);
  // A rectangle, not drawImage: Skia ignores a paint's shader when it draws an image.
  canvas.drawRect({ x: 0, y: 0, width: image.width(), height: image.height() }, paint);
  // The paint is used again and must not hold on to this picture.
  paint.setShader(null);
  if (shader !== source) shader.dispose();
  source.dispose();
}

export function tableImage(t: LookTable): SkImage {
  const image = Skia.Image.MakeImage(
    {
      width: t.width,
      height: t.height,
      alphaType: AlphaType.Opaque,
      colorType: ColorType.RGBA_8888,
    },
    Skia.Data.fromBytes(t.rgba),
    t.width * 4,
  );
  if (!image) throw new Error('look table');
  return image;
}

async function decode(uri: string): Promise<SkImage> {
  const image = Skia.Image.MakeImageFromEncoded(await Skia.Data.fromURI(uri));
  if (!image) throw new Error('decode');
  return image;
}

async function saveJpeg(image: SkImage, name: string): Promise<string> {
  const dir = new Directory(Paths.cache, 'finder');
  if (!dir.exists) dir.create({ intermediates: true });
  const f = new File(dir, name);
  f.create({ overwrite: true });
  await f.write(image.encodeToBytes(ImageFormat.JPEG, 92));
  return f.uri;
}

/** Writes the look and the lens character into a photo; returns the new file. */
export async function develop(
  uri: string,
  look: { table: LookTable; strength: number } | null,
  character: CharacterParams | null,
  cover: { x: number; y: number },
) {
  const image = await decode(uri);
  const w = image.width();
  const h = image.height();
  const surface = Skia.Surface.MakeOffscreen(w, h);
  if (!surface) throw new Error('surface');
  const parts = characterParts(character, look).character;
  const filter = parts
    ? characterFilter({ w, h }, { x: w / 2 / cover.x, y: h / 2 / cover.y }, true, parts)
    : null;
  drawDeveloped(surface.getCanvas(), image, Skia.Paint(), lookParts(look).look, filter);
  surface.flush();
  return saveJpeg(surface.makeImageSnapshot().makeNonTextureImage()!, 'look.jpg');
}

/** The shot in its frame shape with the lens data underneath, as one JPEG to share. */
export async function captionedImage(
  uri: string,
  shot: { aspect: number; cover: { x: number; y: number } },
  lines: string[],
  name: string,
): Promise<string> {
  const image = await decode(uri);
  const width = shot.aspect >= 1 ? 2048 : 1440;
  const height = Math.round(width / shot.aspect);
  const pad = Math.round(width * 0.025);
  const size = Math.round(width * 0.02);
  const lead = Math.round(size * 1.5);
  const total = height + pad * 2 + lead * lines.length;
  const surface = Skia.Surface.MakeOffscreen(width, total);
  if (!surface) throw new Error('surface');
  const canvas = surface.getCanvas();
  canvas.drawColor(Skia.Color('#000000'));
  const w = width * shot.cover.x;
  const h = height * shot.cover.y;
  canvas.drawImageRect(
    image,
    Skia.XYWHRect(0, 0, image.width(), image.height()),
    Skia.XYWHRect((width - w) / 2, (height - h) / 2, w, h),
    Skia.Paint(),
  );
  // A paragraph, not plain text: it finds a font for every script and emoji in the title.
  const fontFamilies = [Platform.select({ ios: 'Helvetica', default: 'sans-serif' })];
  lines.forEach((line, i) => {
    const text = Skia.ParagraphBuilder.Make({ maxLines: 1, ellipsis: '…' })
      .pushStyle({
        color: Skia.Color(i === 0 ? '#FFFFFF' : '#B4B4B4'),
        fontFamilies,
        fontSize: size,
        fontStyle: { weight: i === 0 ? FontWeight.Bold : FontWeight.Normal },
      })
      .addText(line)
      .build();
    text.layout(width - pad * 2);
    const baseline = text.getLineMetrics()[0]?.baseline ?? size;
    text.paint(canvas, pad, height + pad + size + i * lead - baseline);
  });
  surface.flush();
  return saveJpeg(surface.makeImageSnapshot().makeNonTextureImage()!, name);
}
