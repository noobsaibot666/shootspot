import { Platform } from 'react-native';
import { useOrientation, type CameraOrientation } from 'react-native-vision-camera';

/**
 * How the phone is held: 'left' means its top edge points to the holder's left. The camera
 * library says so on iOS but names the two sides the other way round on Android (5.2.3), where
 * its value is only right for the camera's own outputs. Everything drawn on screen uses this.
 */
export function useHeld(): CameraOrientation | undefined {
  const now = useOrientation('device');
  if (Platform.OS !== 'android') return now;
  return now === 'left' ? 'right' : now === 'right' ? 'left' : now;
}
