import type { LookTable } from '@shootspot/shared/gear';
import { FilterMode, MipmapMode, Skia, TileMode } from '@shopify/react-native-skia';
import { useCallback, useMemo, type Ref } from 'react';
import { StyleSheet } from 'react-native';
import type { CameraDevice, CameraPhotoOutput, Frame } from 'react-native-vision-camera';
import {
  SkiaCamera,
  type SkiaCameraProps,
  type SkiaCameraRef,
} from 'react-native-vision-camera-skia';
import { LOOK_EFFECT, tableImage } from './skia';

/** Enough for a phone screen, and 4:3 like the photo, so framing matches the plain preview. */
const RESOLUTION = { width: 768, height: 1024 };

/** The live image with a look. Slower than the plain preview, so it is mounted only with a look. */
export function LookCamera(props: {
  cameraRef?: Ref<SkiaCameraRef>;
  device: CameraDevice;
  outputs: CameraPhotoOutput[];
  active: boolean;
  zoom: number;
  exposure?: number;
  table: LookTable;
  strength: number;
  onStarted(): void;
  onError?(): void;
}) {
  const { table, strength } = props;
  const lut = useMemo(
    () =>
      tableImage(table).makeShaderOptions(
        TileMode.Clamp,
        TileMode.Clamp,
        FilterMode.Linear,
        MipmapMode.None,
      ),
    [table],
  );
  const paint = useMemo(() => Skia.Paint(), []);
  const { size, cols } = table;
  const effect = LOOK_EFFECT;

  const onFrame = useCallback<SkiaCameraProps['onFrame']>(
    (frame: Frame, render) => {
      'worklet';
      try {
        render(({ canvas, frameTexture }) => {
          const image = frameTexture.makeShaderOptions(
            TileMode.Clamp,
            TileMode.Clamp,
            FilterMode.Linear,
            MipmapMode.None,
          );
          paint.setShader(effect.makeShaderWithChildren([size, cols, strength], [image, lut]));
          // A rectangle, not drawImage: Skia ignores a paint's shader when it draws an image.
          canvas.drawRect(
            { x: 0, y: 0, width: frameTexture.width(), height: frameTexture.height() },
            paint,
          );
        });
      } finally {
        frame.dispose();
      }
    },
    [cols, effect, lut, paint, size, strength],
  );

  return (
    <SkiaCamera
      ref={props.cameraRef}
      style={StyleSheet.absoluteFill}
      isActive={props.active}
      device={props.device}
      outputs={props.outputs}
      orientationSource="device"
      zoom={props.zoom}
      exposure={props.exposure}
      targetResolution={RESOLUTION}
      onFrame={onFrame}
      onStarted={props.onStarted}
      onError={props.onError}
    />
  );
}
