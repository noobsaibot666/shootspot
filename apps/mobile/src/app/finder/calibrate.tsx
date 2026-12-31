import { calibrationFactor } from '@shootspot/shared/gear';
import { router, useIsFocused } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { PanResponder, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCameraDevice, useCameraPermission } from 'react-native-vision-camera';
import { BACK_CAMERA, CameraPermission, FinderCamera } from '../../finder/camera-view';
import { mainZoom, readPhoneView, type PhoneView } from '../../finder/optics';
import { getFinder, parseNumber, setFinder } from '../../finder/store';
import { camera as c, space, useTheme } from '../../theme/tokens';
import { Body, Button, ErrorNote, Field, Row } from '../../ui';

/**
 * Corrects the phone's reported angle of view with one measurement: something of known width at
 * a known distance, marked between two lines on the live image.
 */
export default function Calibrate() {
  const { hasPermission } = useCameraPermission();
  return hasPermission ? <Measure /> : <CameraPermission />;
}

const NO_OUTPUTS: never[] = [];

function Measure() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { width: screenW } = useWindowDimensions();
  const focused = useIsFocused();
  const device = useCameraDevice('back', BACK_CAMERA);
  // Measured without the earlier correction, so calibrating twice does not multiply them.
  const [phone, setPhone] = useState<PhoneView | null>(null);
  const [fraction, setFraction] = useState(0.6);
  const [width, setWidth] = useState('');
  const [distance, setDistance] = useState('');
  const [error, setError] = useState<string | null>(null);
  const onStarted = useCallback(() => {
    if (device) setPhone(readPhoneView(device));
  }, [device]);

  const boxW = Math.round(screenW * 0.75);
  const boxH = Math.round((boxW * 4) / 3);

  const latest = useRef(fraction);
  latest.current = fraction;
  const start = useRef({ fraction, side: 1 });
  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => {
          const side = e.nativeEvent.locationX > boxW / 2 ? 1 : -1;
          start.current = { fraction: latest.current, side };
        },
        onPanResponderMove: (_, g) => {
          const next = start.current.fraction + (2 * g.dx * start.current.side) / boxW;
          setFraction(Math.min(0.98, Math.max(0.1, next)));
        },
      }),
    [boxW],
  );

  if (!device) return <Body>No camera found on this device.</Body>;
  const zoom = mainZoom(device);
  const calibrated = getFinder().calibration[device.id] != null;

  function save() {
    const widthM = (parseNumber(width) ?? 0) / 100;
    const distanceM = (parseNumber(distance) ?? 0) / 100;
    if (!phone || !device) return;
    // The phone is held upright, so the measured direction is the short side of the image.
    const upright = { ...phone, at1: { x: phone.at1.y, y: phone.at1.x } };
    const factor = calibrationFactor(upright, { widthM, distanceM, fraction, zoom });
    if (factor == null) {
      setError(
        'These numbers are too far from what this phone can see. Check both measurements and the lines.',
      );
      return;
    }
    setFinder({ calibration: { ...getFinder().calibration, [device.id]: factor } });
    router.back();
  }

  function reset() {
    const next = { ...getFinder().calibration };
    delete next[device!.id];
    setFinder({ calibration: next });
    router.back();
  }

  const edge = ((1 - fraction) / 2) * boxW;
  return (
    <ScrollView
      style={{ backgroundColor: t.canvas }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={{
        padding: space.lg,
        paddingRight: space.lg + insets.right,
        gap: space.lg,
        paddingBottom: 80,
      }}
    >
      <Body>
        Hold the phone upright and point it straight at a wall, door or poster you can measure. Two
        metres away or more works best. Drag the lines onto its left and right edges.
      </Body>
      <View style={{ width: boxW, height: boxH, alignSelf: 'center', backgroundColor: '#000' }}>
        <FinderCamera
          device={device}
          outputs={NO_OUTPUTS}
          active={focused}
          zoom={zoom}
          onStarted={onStarted}
        />
        <View
          style={StyleSheet.absoluteFill}
          {...responder.panHandlers}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Distance between the lines"
          accessibilityValue={{ text: `${Math.round(fraction * 100)} percent of the image` }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) =>
            setFraction((f) =>
              Math.min(
                0.98,
                Math.max(0.1, f + (e.nativeEvent.actionName === 'increment' ? 1 : -1) * 0.01),
              ),
            )
          }
        >
          <View pointerEvents="none" style={[styles.line, { left: edge }]} />
          <View pointerEvents="none" style={[styles.line, { right: edge }]} />
        </View>
      </View>
      <Row>
        <View style={{ flex: 1 }}>
          <Field
            label="Its width (cm)"
            value={width}
            onChangeText={setWidth}
            keyboardType="decimal-pad"
            placeholder="90"
          />
        </View>
        <View style={{ flex: 1 }}>
          <Field
            label="Distance (cm)"
            value={distance}
            onChangeText={setDistance}
            keyboardType="decimal-pad"
            placeholder="200"
          />
        </View>
      </Row>
      {error ? <ErrorNote>{error}</ErrorNote> : null}
      <Button
        label="Save calibration"
        disabled={!phone || !parseNumber(width) || !parseNumber(distance)}
        onPress={save}
      />
      {calibrated ? <Button label="Remove calibration" kind="ghost" onPress={reset} /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  line: { position: 'absolute', top: 0, bottom: 0, width: 2, backgroundColor: c.accent },
});
