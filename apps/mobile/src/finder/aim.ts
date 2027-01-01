import { useState } from 'react';
import { Platform } from 'react-native';
import {
  SensorType,
  useAnimatedReaction,
  useAnimatedSensor,
  useDerivedValue,
  type SharedValue,
} from 'react-native-reanimated';
import type { CameraOrientation } from 'react-native-vision-camera';
import { scheduleOnRN } from 'react-native-worklets';

/** How far the camera points above (+) or below (-) the horizon, in degrees. */
export function useTilt(): { tilt: SharedValue<number>; above: boolean } {
  const gravity = useAnimatedSensor(SensorType.GRAVITY, { interval: 50 });
  const [above, setAbove] = useState(false);
  // Gravity points down; the camera looks out of the back of the phone, against its z axis.
  const tilt = useDerivedValue(() => {
    const { x, y, z } = gravity.sensor.value;
    const g = Math.hypot(x, y, z);
    return g > 1 ? (Math.asin(Math.max(-1, Math.min(1, z / g))) * 180) / Math.PI : 0;
  });
  useAnimatedReaction(
    () => (tilt.value > 2 ? true : tilt.value < -2 ? false : null),
    (now, before) => {
      if (now !== null && now !== before) scheduleOnRN(setAbove, now);
    },
  );
  return { tilt, above };
}

/**
 * The direction the camera points to. Phones report where their top edge points, which is 90
 * degrees beside the picture when the phone is held sideways. Held upright, iOS corrects this
 * itself; Android turns around as soon as the camera looks above the horizon.
 */
export function cameraBearing(
  headingDeg: number | null,
  orientation: CameraOrientation | undefined,
  above: boolean,
): number | null {
  if (headingDeg == null) return null;
  const turn =
    orientation === 'left'
      ? 90
      : orientation === 'right'
        ? -90
        : Platform.OS === 'android' && above
          ? 180
          : 0;
  return (headingDeg + turn + 360) % 360;
}
