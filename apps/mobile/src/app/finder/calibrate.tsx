import { calibrationFactor } from '@shootspot/shared/gear';
import { router, useIsFocused } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
  PanResponder,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCameraDevice, useCameraPermission } from 'react-native-vision-camera';
import { useHeld } from '../../capture/held';
import { BACK_CAMERA, CameraPermission, FinderCamera } from '../../finder/camera-view';
import { mainZoom, readPhoneView, type PhoneView } from '../../finder/optics';
import { getFinder, parseNumber, setFinder } from '../../finder/store';
import { camera as c, space, type, useTheme } from '../../theme/tokens';
import { Body, Button, Chip, ErrorNote, Field, Row, Title } from '../../ui';
import { Icon, type IconName } from '../../ui/icon';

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
  const win = useWindowDimensions();
  const screenW = Math.min(win.width, win.height);
  const focused = useIsFocused();
  const device = useCameraDevice('back', BACK_CAMERA);
  // Measured without the earlier correction, so calibrating twice does not multiply them.
  const [phone, setPhone] = useState<PhoneView | null>(null);
  const [fraction, setFraction] = useState(0.6);
  const [step, setStep] = useState(0);
  const [other, setOther] = useState(false);
  const [width, setWidth] = useState(PAPERS[0]!.width);
  const [distance, setDistance] = useState('50');
  const orientation = useHeld();
  const [error, setError] = useState<string | null>(null);
  const onStarted = useCallback(() => {
    if (device) setPhone(readPhoneView(device));
  }, [device]);

  const boxW = Math.round(screenW * 0.72);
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
  const upright = orientation == null || orientation === 'up';
  const ready = [true, !!parseNumber(width) && !!parseNumber(distance), !!phone][step]!;
  const paper = PAPERS.find((p) => p.width === width);

  return (
    <ScrollView
      style={{ backgroundColor: t.canvas }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={{
        padding: space.lg,
        paddingLeft: space.lg + insets.left,
        paddingRight: space.lg + insets.right,
        gap: space.lg,
        paddingBottom: 80,
      }}
    >
      <View
        accessible
        accessibilityLabel={`Step ${step + 1} of 3`}
        style={{ flexDirection: 'row', gap: space.xs }}
      >
        {[0, 1, 2].map((i) => (
          <View
            key={i}
            style={{
              flex: 1,
              height: 4,
              borderRadius: 2,
              backgroundColor: i <= step ? t.ink : t.raised,
            }}
          />
        ))}
      </View>

      {step === 0 ? (
        <>
          <Title sub="This makes the frame on screen match the real lens. It takes two minutes and you do it once.">
            Get ready
          </Title>
          <Fact icon="sheet" title="A sheet of paper">
            Tape it to a wall at eye level, lying on its side: the long edge runs left to right.
          </Fact>
          <Fact icon="distance" title="A tape measure">
            You measure how far the phone is from the wall.
          </Fact>
          <Fact icon="phone" title="The phone upright">
            Hold it the way you hold it for a call, not sideways. The picture is measured across its
            short side.
          </Fact>
        </>
      ) : null}

      {step === 1 ? (
        <>
          <Title sub="Stand in front of the paper and measure from the back of the phone to the wall.">
            Measure
          </Title>
          <Row wrap>
            {PAPERS.map((p) => (
              <Chip
                key={p.width}
                label={p.label}
                selected={paper === p && !other}
                onPress={() => {
                  setOther(false);
                  setWidth(p.width);
                }}
              />
            ))}
            <Chip label="Something else" selected={other} onPress={() => setOther(true)} />
          </Row>
          {other ? (
            <Field
              label="Its width (cm)"
              value={width}
              onChangeText={setWidth}
              keyboardType="decimal-pad"
              placeholder="90"
            />
          ) : (
            <Body muted>The long side is {width} cm.</Body>
          )}
          <Field
            label="Distance from phone to wall (cm)"
            value={distance}
            onChangeText={setDistance}
            keyboardType="decimal-pad"
            placeholder="50"
          />
          <Body muted>
            {other
              ? 'Choose a distance at which it fills about half of the picture.'
              : '50 cm works well for paper. Measure to the centimetre: 1 cm off makes the frame 2% off.'}
          </Body>
        </>
      ) : null}

      {step === 2 ? (
        <>
          <Title
            sub={`Stay ${distance} cm from the wall and point straight at it. Drag the yellow lines onto the left and right edge.`}
          >
            Line it up
          </Title>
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
              <View pointerEvents="none" style={[styles.grip, { left: edge - 15 }]}>
                <Icon name="distance" size={18} color="#000" />
              </View>
              <View pointerEvents="none" style={[styles.grip, { right: edge - 15 }]}>
                <Icon name="distance" size={18} color="#000" />
              </View>
            </View>
            <View pointerEvents="none" style={styles.status}>
              <Icon
                name={upright ? 'done.fill' : 'rotate'}
                size={16}
                color={upright ? c.level : c.accent}
              />
              <Text maxFontSizeMultiplier={1.3} style={styles.statusText}>
                {upright ? 'Phone is upright' : 'Turn the phone upright'}
              </Text>
            </View>
          </View>
          {error ? <ErrorNote>{error}</ErrorNote> : null}
        </>
      ) : null}

      <Button
        label={step === 2 ? 'Save calibration' : 'Next'}
        disabled={!ready || (step === 2 && !upright)}
        onPress={() => (step === 2 ? save() : setStep(step + 1))}
      />
      {step > 0 ? (
        <Button label="Back" kind="ghost" onPress={() => setStep(step - 1)} />
      ) : calibrated ? (
        <Button label="Remove calibration" kind="ghost" onPress={reset} />
      ) : null}
    </ScrollView>
  );
}

/** Everyone has one of these, and they are cut exactly. Long side in cm. */
const PAPERS = [
  { label: 'A4 paper', width: '29.7' },
  { label: 'US Letter', width: '27.9' },
];

function Fact(props: { icon: IconName; title: string; children: string }) {
  const t = useTheme();
  return (
    <Row style={{ gap: space.lg }}>
      <View
        style={{
          width: 52,
          height: 52,
          borderRadius: 14,
          backgroundColor: t.surface,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name={props.icon} size={26} color={t.ink} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[type.headline, { color: t.ink }]}>{props.title}</Text>
        <Body muted>{props.children}</Body>
      </View>
    </Row>
  );
}

const styles = StyleSheet.create({
  line: { position: 'absolute', top: 0, bottom: 0, width: 2, backgroundColor: c.accent },
  grip: {
    position: 'absolute',
    top: '50%',
    width: 32,
    height: 32,
    marginTop: -16,
    borderRadius: 16,
    backgroundColor: c.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  status: {
    position: 'absolute',
    top: 10,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.65)',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  statusText: { color: c.control, fontSize: 13, fontWeight: '600' },
});
