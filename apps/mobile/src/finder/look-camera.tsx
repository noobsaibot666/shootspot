import type { CharacterParams, LookTable } from '@shootspot/shared/gear';
import {
  AlphaType,
  ColorType,
  FilterMode,
  MipmapMode,
  Skia,
  SkiaPictureView,
  type SkCanvas,
  type SkImage,
  type SkImageFilter,
  type SkPaint,
  type SkSurface,
} from '@shopify/react-native-skia';
import { useCallback, useEffect, useImperativeHandle, useMemo, useState, type Ref } from 'react';
import { Platform, StyleSheet } from 'react-native';
import {
  VisionCamera,
  useCamera,
  useFrameOutput,
  useOrientation,
  type CameraDevice,
  type CameraOrientation,
  type CameraPhotoOutput,
  type Frame,
  type TargetVideoPixelFormat,
} from 'react-native-vision-camera';
import { renderToTexture } from 'react-native-vision-camera-skia';
import { createSynchronizable } from 'react-native-worklets';
import { tooEarly } from '../capture/camera-error';
import { characterFilter, characterParts, drawDeveloped, lookParts } from './skia';

/** Enough for a phone screen, and 4:3 like the photo, so framing matches the plain preview. */
const RESOLUTION = { width: 768, height: 1024 };

/**
 * What to ask the camera for, best first. 'native' stays in graphics memory, but not every Android
 * phone offers it here; 'rgb' is copied from ordinary memory (see pixelsToTexture), which always
 * works. What worked is kept until the app restarts.
 */
const FORMATS: readonly TargetVideoPixelFormat[] =
  Platform.OS === 'ios' ? ['yuv'] : ['native', 'rgb'];
let format = 0;
/** A camera that runs but shows nothing for this long does not work with the format. */
const PATIENCE = 4000;

// Local copy, so the frame function carries the native object with it to the camera thread.
const { SkiaViewApi } = globalThis as unknown as {
  SkiaViewApi: {
    setJsiProperty(view: number, name: string, value: unknown): void;
  };
};

/** Kept between frames on the camera thread, so a frame creates as little as possible. */
interface Kept {
  __finderKept?: { key: string; paint: SkPaint; filter: SkImageFilter | null };
  __finderSurface?: SkSurface | null;
}

let settings = 0;

export interface LookCameraRef {
  focusTo(point: { x: number; y: number }): Promise<void>;
}

/**
 * The live image with a look or lens character. Slower than the plain preview.
 *
 * It draws straight from the camera thread into the view. The library's own SkiaCamera passes
 * every frame through the app thread and the interface thread; each of them counts the 3 MB
 * picture against its memory until the system ends the app after about a minute (build 25).
 */
export function LookCamera(props: {
  cameraRef?: Ref<LookCameraRef>;
  device: CameraDevice;
  outputs: CameraPhotoOutput[];
  active: boolean;
  zoom: number;
  exposure?: number;
  table: LookTable | null;
  strength: number;
  character: CharacterParams | null;
  /** Share of the photo the lens frame takes, as the person holding the phone sees it. */
  frame: { x: number; y: number };
  sideways: boolean;
  /** Size on screen. */
  size: { width: number; height: number };
  onStarted(): void;
  onError?(): void;
  /** No format works: the plain image has to do. */
  onFailed(): void;
}) {
  const { table, strength, character, frame: lens, sideways, outputs } = props;
  const parts = useMemo(() => {
    const look = table ? { table, strength } : null;
    return {
      id: ++settings,
      ...lookParts(look),
      ...characterParts(character, look),
    };
  }, [table, strength, character]);
  const { x, y } = lens;
  const { width, height } = props.size;
  const [view, setView] = useState<number | null>(null);
  const attach = useCallback((v: SkiaPictureView | null) => setView(v ? v.nativeId : null), []);
  const [attempt, setAttempt] = useState(format);
  const [running, setRunning] = useState(false);
  const drawn = useMemo(() => createSynchronizable(-1), []);
  const turned = useMemo(() => createSynchronizable<CameraOrientation | undefined>(undefined), []);

  const copied = FORMATS[attempt] === 'rgb';
  const onFrame = useCallback(
    (frame: Frame) => {
      'worklet';
      try {
        if (view == null) return;
        const kept = globalThis as Kept;
        const render = copied ? pixelsToTexture : renderToTexture;
        const picture = render(frame, ({ canvas, frameTexture }) => {
          // The texture may lie on its side, but its long side is always the long side of the
          // screen: that is the frame's horizontal while the phone is held sideways.
          const w = frameTexture.width();
          const h = frameTexture.height();
          if (!copied && Platform.OS !== 'ios' && drawn.getBlocking() !== attempt) {
            // Some phones hand over a picture their own graphics chip cannot read. A real one is
            // never pure black all over, so wait for the first that is not.
            if (isBlack(frameTexture)) throw new Error('Black picture');
          }
          const level = w > h === sideways;
          const key = [parts.id, w, h, level, x, y].join();
          let k = kept.__finderKept;
          if (k?.key !== key) {
            k?.filter?.dispose();
            const extent = level
              ? { x: (x * w) / 2, y: (y * h) / 2 }
              : { x: (y * w) / 2, y: (x * h) / 2 };
            k = {
              key,
              paint: k?.paint ?? Skia.Paint(),
              filter: parts.character
                ? characterFilter({ w, h }, extent, level, parts.character)
                : null,
            };
            kept.__finderKept = k;
            turned.setBlocking(frame.orientation);
          }
          drawDeveloped(canvas, frameTexture, k.paint, parts.look, k.filter);
        });
        // Out of the graphics memory of this thread, so the screen's thread can draw it.
        const still = picture.makeNonTextureImage();
        picture.dispose();
        if (!still) return;
        const w = still.width();
        const h = still.height();
        const scale = Math.max(width / w, height / h);
        const recorder = Skia.PictureRecorder();
        recorder
          .beginRecording(Skia.XYWHRect(0, 0, width, height))
          .drawImageRectOptions(
            still,
            Skia.XYWHRect(0, 0, w, h),
            Skia.XYWHRect((width - w * scale) / 2, (height - h * scale) / 2, w * scale, h * scale),
            FilterMode.Linear,
            MipmapMode.None,
          );
        const drawing = recorder.finishRecordingAsPicture();
        SkiaViewApi.setJsiProperty(view, 'picture', drawing);
        if (drawn.getBlocking() !== attempt) drawn.setBlocking(attempt);
        // The view holds the picture now.
        drawing.dispose();
        still.dispose();
        recorder.dispose();
      } catch {
        // Nothing drawn: if that lasts, the next format gets its turn.
      } finally {
        frame.dispose();
      }
    },
    [view, parts, sideways, x, y, width, height, turned, drawn, attempt, copied],
  );

  const { onFailed } = props;
  const next = useCallback(() => {
    if (attempt + 1 >= FORMATS.length) return onFailed();
    format = attempt + 1;
    setAttempt(format);
  }, [attempt, onFailed]);
  useEffect(() => {
    if (!running || !props.active) return;
    const id = setTimeout(() => {
      if (drawn.getBlocking() !== attempt) next();
    }, PATIENCE);
    return () => clearTimeout(id);
  }, [running, props.active, attempt, drawn, next]);

  const frameOutput = useFrameOutput({
    pixelFormat: FORMATS[attempt]!,
    dropFramesWhileBusy: true,
    allowDeferredStart: false,
    targetResolution: RESOLUTION,
    onFrame,
    onFrameDropped: ignore,
  });
  const all = useMemo(() => [...outputs, frameOutput], [outputs, frameOutput]);
  const camera = useCamera({
    isActive: props.active,
    device: props.device,
    outputs: all,
    orientationSource: 'custom',
    zoom: props.zoom,
    exposure: props.exposure,
    onStarted: () => {
      setRunning(true);
      props.onStarted();
    },
    onStopped: () => setRunning(false),
    onError: (e) => {
      if (tooEarly(e)) return;
      if (drawn.getBlocking() === attempt) props.onError?.();
      else next();
    },
  });
  // The photo follows the phone, the live image the screen, which never turns.
  const held = useOrientation('device') ?? 'up';
  useEffect(() => {
    for (const output of outputs) output.outputOrientation = held;
    frameOutput.outputOrientation = 'up';
  }, [outputs, frameOutput, held]);

  useImperativeHandle(
    props.cameraRef,
    () => ({
      async focusTo(point) {
        const orientation = turned.getBlocking();
        if (!camera || !orientation) return;
        const at = toSensor({ x: point.x / width, y: point.y / height }, orientation);
        await camera.focusTo(VisionCamera.createNormalizedMeteringPoint(at.x, at.y), {});
      },
    }),
    [camera, turned, width, height],
  );

  return <SkiaPictureView ref={attach} style={StyleSheet.absoluteFill} opaque />;
}

/** Skipping a frame while the last one is drawn is expected here. */
const ignore = () => {};

/** A point in the upright image (0 to 1) as a point on the camera's own, turned image. */
function toSensor({ x, y }: { x: number; y: number }, orientation: CameraOrientation) {
  switch (orientation) {
    case 'down':
      return { x: 1 - x, y: 1 - y };
    case 'left':
      return { x: y, y: 1 - x };
    case 'right':
      return { x: 1 - y, y: x };
    default:
      return { x, y };
  }
}

/** True if a few points across the image are all exactly black. */
function isBlack(image: SkImage) {
  'worklet';
  for (const at of [0.15, 0.3, 0.5, 0.7, 0.85]) {
    const px = image.readPixels(image.width() * at, image.height() * at, {
      width: 1,
      height: 1,
      alphaType: AlphaType.Opaque,
      colorType: ColorType.RGBA_8888,
    });
    if (!px || px[0] || px[1] || px[2]) return false;
  }
  return true;
}

/** Does what the library's renderToTexture does, for frames that are not in graphics memory. */
function pixelsToTexture(
  frame: Frame,
  draw: (on: { canvas: SkCanvas; frameTexture: SkImage }) => void,
): SkImage {
  'worklet';
  const { width, height, orientation } = frame;
  const side = orientation === 'left' || orientation === 'right';
  const w = side ? height : width;
  const h = side ? width : height;
  const kept = globalThis as Kept;
  let surface = kept.__finderSurface;
  if (!surface || surface.width() !== w || surface.height() !== h) {
    surface?.dispose();
    surface = kept.__finderSurface = Skia.Surface.MakeOffscreen(w, h);
  }
  const plane = frame.getPlanes()[0];
  if (!surface || !plane) throw new Error('Nothing to draw with');
  const data = Skia.Data.fromBytes(new Uint8Array(plane.getPixelBuffer()));
  const image = Skia.Image.MakeImage(
    {
      width,
      height,
      alphaType: AlphaType.Opaque,
      colorType: ColorType.RGBA_8888,
    },
    data,
    plane.bytesPerRow,
  );
  data.dispose();
  plane.dispose();
  if (!image) throw new Error('No image from the frame');
  const turn = { up: 0, left: 90, down: 180, right: -90 }[orientation];
  const canvas = surface.getCanvas();
  canvas.save();
  canvas.translate(w / 2, h / 2);
  if (frame.isMirrored) canvas.scale(-1, 1);
  canvas.rotate(turn, 0, 0);
  canvas.translate(-width / 2, -height / 2);
  draw({ canvas, frameTexture: image });
  canvas.restore();
  image.dispose();
  return surface.makeImageSnapshot();
}
