import type { PhoneOptics, Tan } from '@shootspot/shared/gear';
import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';
import type { CameraDevice } from 'react-native-vision-camera';

/** modules/camera-optics; null in a build made before it existed. */
const native = requireOptionalNativeModule<{ read(id: string): Tan | null }>('CameraOptics');

/** A typical main phone camera (26 mm equivalent, 4:3), used when the phone gives no angle. */
const TYPICAL: Tan = { x: 0.666, y: 0.4995 };

/**
 * The device zoom of the main ("1×") lens. Android counts from it; iOS counts from the widest
 * lens, so with an ultra-wide the main lens starts at the first switch point.
 */
export const mainZoom = (d: CameraDevice) =>
  Platform.OS === 'ios' && d.physicalDevices.some((p) => p.type === 'ultra-wide-angle')
    ? (d.zoomLensSwitchFactors[0] ?? 1)
    : 1;

/** Beyond this enlargement of the longest real lens the live image is visibly soft. */
const SOFT_FROM = 2;
export const isSoft = (d: CameraDevice, zoom: number) =>
  zoom > SOFT_FROM * Math.max(mainZoom(d), ...d.zoomLensSwitchFactors);

export interface PhoneView extends PhoneOptics {
  /** The phone did not report its angle of view: calibrating is needed for exact framing. */
  estimated: boolean;
}

/** Call once the camera runs; `factor` is the member's calibration for this camera. */
export function readPhoneView(device: CameraDevice, factor = 1): PhoneView {
  let at1: Tan | null = null;
  try {
    at1 = native?.read(device.id) ?? null;
  } catch {}
  const estimated = !at1;
  const base = at1 ?? { x: TYPICAL.x * mainZoom(device), y: TYPICAL.y * mainZoom(device) };
  return {
    at1: { x: base.x * factor, y: base.y * factor },
    minZoom: device.minZoom,
    maxZoom: device.maxZoom,
    estimated,
  };
}
