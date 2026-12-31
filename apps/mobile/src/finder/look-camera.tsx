import type { CharacterParams, LookTable } from '@shootspot/shared/gear';
import { Skia } from '@shopify/react-native-skia';
import { useCallback, useMemo, type Ref } from 'react';
import { StyleSheet } from 'react-native';
import type { CameraDevice, CameraPhotoOutput, Frame } from 'react-native-vision-camera';
import {
  SkiaCamera,
  type SkiaCameraProps,
  type SkiaCameraRef,
} from 'react-native-vision-camera-skia';
import { characterParts, drawDeveloped, lookParts } from './skia';

/** Enough for a phone screen, and 4:3 like the photo, so framing matches the plain preview. */
const RESOLUTION = { width: 768, height: 1024 };

/** The live image with a look or lens character. Slower than the plain preview. */
export function LookCamera(props: {
  cameraRef?: Ref<SkiaCameraRef>;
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
  onStarted(): void;
  onError?(): void;
}) {
  const { table, strength, character, frame: lens, sideways } = props;
  const look = useMemo(() => (table ? { table, strength } : null), [table, strength]);
  const paint = useMemo(() => Skia.Paint(), []);
  const parts = useMemo(
    () => ({ paint, ...lookParts(look), ...characterParts(character, look) }),
    [paint, look, character],
  );
  const { x, y } = lens;

  const onFrame = useCallback<SkiaCameraProps['onFrame']>(
    (frame: Frame, render) => {
      'worklet';
      try {
        render(({ canvas, frameTexture }) => {
          // The texture may lie on its side, but its long side is always the long side of the
          // screen: that is the frame's horizontal while the phone is held sideways.
          const w = frameTexture.width();
          const h = frameTexture.height();
          const level = w > h === sideways;
          const extent = level
            ? { x: (x * w) / 2, y: (y * h) / 2 }
            : { x: (y * w) / 2, y: (x * h) / 2 };
          drawDeveloped(canvas, frameTexture, extent, level, parts);
        });
      } finally {
        frame.dispose();
      }
    },
    [parts, sideways, x, y],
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
