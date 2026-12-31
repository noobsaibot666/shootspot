import type { LookTable } from '@shootspot/shared/gear';
import {
  AlphaType,
  ColorType,
  FilterMode,
  ImageFormat,
  MipmapMode,
  Skia,
  TileMode,
  matchFont,
  type SkImage,
} from '@shopify/react-native-skia';
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

/**
 * Everything that draws with Skia. Loaded only when a look is on or a shot is exported, so the
 * plain viewfinder never pays for it.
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

/** Writes the look into a photo; returns the new file. */
export async function applyLook(uri: string, table: LookTable, strength: number) {
  const image = await decode(uri);
  const w = image.width();
  const h = image.height();
  const surface = Skia.Surface.MakeOffscreen(w, h);
  if (!surface) throw new Error('surface');
  const paint = Skia.Paint();
  paint.setShader(
    LOOK_EFFECT.makeShaderWithChildren(
      [table.size, table.cols, strength],
      [
        image.makeShaderOptions(
          TileMode.Clamp,
          TileMode.Clamp,
          FilterMode.Nearest,
          MipmapMode.None,
        ),
        tableImage(table).makeShaderOptions(
          TileMode.Clamp,
          TileMode.Clamp,
          FilterMode.Linear,
          MipmapMode.None,
        ),
      ],
    ),
  );
  surface.getCanvas().drawRect(Skia.XYWHRect(0, 0, w, h), paint);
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
  const fontFamily = Platform.select({ ios: 'Helvetica', default: 'sans-serif' });
  const strong = matchFont({ fontFamily, fontSize: size, fontWeight: 'bold' });
  const regular = matchFont({ fontFamily, fontSize: size });
  const ink = Skia.Paint();
  ink.setAntiAlias(true);
  lines.forEach((line, i) => {
    const font = i === 0 ? strong : regular;
    ink.setColor(Skia.Color(i === 0 ? '#FFFFFF' : '#B4B4B4'));
    let text = line;
    while (text.length > 4 && font.measureText(text).width > width - pad * 2) {
      text = `${text.replace(/…$/, '').slice(0, -1)}…`;
    }
    canvas.drawText(text, pad, height + pad + size + i * lead, ink, font);
  });
  surface.flush();
  return saveJpeg(surface.makeImageSnapshot().makeNonTextureImage()!, name);
}
