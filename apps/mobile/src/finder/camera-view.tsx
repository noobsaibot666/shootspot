import { router } from 'expo-router';
import { memo, type RefObject } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  Camera,
  useCameraPermission,
  type CameraDevice,
  type CameraPhotoOutput,
  type CameraRef,
} from 'react-native-vision-camera';
import { tooEarly } from '../capture/camera-error';
import { camera as c } from '../theme/tokens';
import { Icon } from '../ui/icon';

export const BACK_CAMERA = {
  physicalDevices: ['ultra-wide-angle', 'wide-angle', 'telephoto'],
} satisfies { physicalDevices: CameraDevice['type'][] };

/** The live image, memoised: it re-renders only when one of these props really changes. */
export const FinderCamera = memo(function FinderCamera(props: {
  cameraRef?: RefObject<CameraRef | null>;
  device: CameraDevice;
  outputs: CameraPhotoOutput[];
  active: boolean;
  zoom: number;
  exposure?: number;
  onStarted(): void;
  onError?(): void;
}) {
  return (
    <Camera
      ref={props.cameraRef}
      style={StyleSheet.absoluteFill}
      isActive={props.active}
      device={props.device}
      outputs={props.outputs}
      orientationSource="device"
      resizeMode="contain"
      zoom={props.zoom}
      exposure={props.exposure}
      onStarted={props.onStarted}
      onError={(e) => {
        if (!tooEarly(e)) props.onError?.();
      }}
    />
  );
});

/** Shown instead of the viewfinder until the member allows the camera. */
export function CameraPermission() {
  const { requestPermission, canRequestPermission } = useCameraPermission();
  return (
    <View style={styles.root}>
      <Icon name="viewfinder" size={44} color={c.controlMuted} />
      <Text style={styles.title}>Camera access</Text>
      <Text style={styles.body}>
        The viewfinder uses the camera to preview how a lens frames the location.
      </Text>
      <Pressable
        accessibilityRole="button"
        style={styles.button}
        onPress={() =>
          canRequestPermission ? void requestPermission() : void Linking.openSettings()
        }
      >
        <Text style={styles.label}>{canRequestPermission ? 'Allow camera' : 'Open Settings'}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" style={styles.button} onPress={() => router.back()}>
        <Text style={[styles.label, { color: c.controlMuted }]}>Not now</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: c.background,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: 32,
  },
  title: { color: c.control, fontSize: 20, fontWeight: '600' },
  body: { color: c.controlMuted, fontSize: 15, textAlign: 'center', lineHeight: 21 },
  button: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16 },
  label: { color: c.accent, fontSize: 17, fontWeight: '600' },
});
