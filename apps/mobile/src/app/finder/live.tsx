import {
  BUILT_IN_LOOKS,
  FRAME_LINES,
  LookError,
  cropToAspect,
  fullFrameEquivalent,
  placeFrame,
  tanToDeg,
  viewTan,
} from '@shootspot/shared/gear';
import { Image } from 'expo-image';
import { useKeepAwake } from 'expo-keep-awake';
import { router, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  AppState,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  useCameraDevice,
  useCameraPermission,
  useOrientation,
  usePhotoOutput,
  type CameraOrientation,
  type CameraRef,
} from 'react-native-vision-camera';
import { FocusSquare, Grid, Level, panelStyle, useCameraPrefs } from '../../capture/camera-ui';
import { iconRotation, isSideways } from '../../capture/crop';
import { toFileUri } from '../../capture/process';
import { ScoutCompassOverlay } from '../../capture/scout-compass';
import { useFieldSensors } from '../../capture/sensors';
import { BACK_CAMERA, CameraPermission, FinderCamera } from '../../finder/camera-view';
import { cropToFrame } from '../../finder/capture';
import { FocalStrip } from '../../finder/focal';
import { LiveLook } from '../../finder/live-look';
import { deleteLook, importLook, loadLook, lookName } from '../../finder/looks';
import { isSoft, readPhoneView, type PhoneView } from '../../finder/optics';
import { endSession, sessionRunning, syncSession } from '../../finder/session';
import { addShot, currentList, getShots, shotPhoto, useShots } from '../../finder/shots';
import {
  activeKit,
  activeLens,
  lensRange,
  mm,
  setFinder,
  snapFocal,
  stepFocal,
  useFinder,
} from '../../finder/store';
import { haptics } from '../../lib/device';
import { AlwaysDark, camera as c, font, space, type } from '../../theme/tokens';
import { Chip, Heading, ListRow, Sheet, SheetAction, SheetOption } from '../../ui';
import { Icon } from '../../ui/icon';

const TOP_BAR = 52;
const READOUT = 34;
const PANEL_MIN = 206;
/** The controls around the image have a fixed height; larger system text stops here. */
const MAX_TEXT = 1.3;
/** Share of the live image the frame takes when the surroundings are shown. */
const SURROUND_FILL = 0.84;
const EV_PER_POINT = 1 / 120;
/** The camera returns to continuous focus by itself after 5 s; the square goes with it. */
const FOCUS_SHOWN = 5000;
/** Action and title safe areas, as a share of the frame (SMPTE ST 2046-1). */
const SAFE_AREAS = [0.93, 0.9];

/**
 * Director's viewfinder (2.1): shows how the chosen camera and lens frame what the phone sees.
 * It previews framing only, not depth of field, distortion or flare. The screen stays portrait
 * and the frame stays level: turn the phone and the frame turns with it.
 */
export default function LiveFinder() {
  const { hasPermission } = useCameraPermission();
  const focused = useIsFocused();
  return (
    <AlwaysDark.Provider value>
      {/* Only while in front: the kit and list screens over it follow the system theme. */}
      {focused ? <StatusBar style="light" /> : null}
      {focused && hasPermission ? <KeepAwake /> : null}
      {hasPermission ? <Finder /> : <CameraPermission />}
    </AlwaysDark.Provider>
  );
}

/** Framing takes time without touching the screen, so the phone must not lock meanwhile. */
function KeepAwake() {
  useKeepAwake('viewfinder', { suppressDeactivateWarnings: true });
  return null;
}

function Finder() {
  const insets = useSafeAreaInsets();
  const { width: screenW, height: screenH } = useWindowDimensions();
  const focused = useIsFocused();
  const device = useCameraDevice('back', BACK_CAMERA);
  const photoOutput = usePhotoOutput({
    containerFormat: 'jpeg',
    qualityPrioritization: 'balanced',
  });
  const outputs = useMemo(() => [photoOutput], [photoOutput]);
  const orientation = useOrientation('device');
  const cameraRef = useRef<CameraRef>(null);
  const [prefs, setPrefs] = useCameraPrefs();
  const sensors = useFieldSensors(focused);
  const finder = useFinder();
  const shots = useShots();

  const [phone, setPhone] = useState<PhoneView | null>(null);
  const [exposure, setExposure] = useState(0);
  const [focus, setFocus] = useState<{ x: number; y: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const blink = useRef(new Animated.Value(0)).current;
  const [message, setMessage] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'frame' | 'lens' | 'look' | 'options' | null>(null);

  const factor = device ? finder.calibration[device.id] : undefined;
  const onStarted = useCallback(() => {
    if (device) setPhone(readPhoneView(device, factor));
  }, [device, factor]);
  // A new calibration applies at once, also when the camera kept running.
  useEffect(() => {
    if (device) setPhone((p) => (p ? readPhoneView(device, factor) : p));
  }, [device, factor]);
  const onError = useCallback(() => setMessage('The camera stopped. Close and reopen it.'), []);
  useEffect(() => {
    if (!message) return;
    const id = setTimeout(() => setMessage(null), 3500);
    return () => clearTimeout(id);
  }, [message]);

  // Restarts while the brightness is dragged, so the square stays until the finger rests.
  useEffect(() => {
    if (!focus) return;
    const id = setTimeout(() => setFocus(null), FOCUS_SHOWN);
    return () => clearTimeout(id);
  }, [focus, exposure]);
  // After a lens change or a turn the square would mark a different spot.
  useEffect(() => setFocus(null), [finder.focal, finder.surround, finder.ratio, orientation]);

  const lookId = finder.look?.id;
  const table = useMemo(() => (lookId ? loadLook(lookId) : null), [lookId]);
  const strength = finder.look?.strength ?? 1;
  // A look whose file is gone must not stay on by name while the image shows no change.
  useEffect(() => {
    if (!lookId || table) return;
    setFinder({ look: null });
    setMessage('That look could not be opened. Add its .cube file again.');
  }, [lookId, table]);
  const [liveLookFailed, setLiveLookFailed] = useState(false);
  const onLookFailed = useCallback(() => {
    setLiveLookFailed(true);
    setMessage('The live look does not work on this phone. Saved shots still get it.');
  }, []);

  const kit = activeKit(finder);
  const lens = activeLens(finder);
  const sideways = isSideways(orientation);
  const rotate = { transform: [{ rotate: `${iconRotation(orientation)}deg` }] };

  const view = cropToAspect(viewTan(kit.camera, finder.focal, lens?.squeeze), finder.ratio);
  const aspect = view.x / view.y;
  const room = screenH - insets.top - TOP_BAR - READOUT - PANEL_MIN - insets.bottom;
  const imageAspect = phone ? phone.at1.x / phone.at1.y : 4 / 3;
  const boxH = Math.round(Math.max(200, Math.min(screenW * imageAspect, room)));
  const box = { width: Math.round(boxH / imageAspect), height: boxH };
  const placed = phone
    ? placeFrame(view, phone, sideways, box, finder.surround ? SURROUND_FILL : 1)
    : null;
  const live = placed?.live ?? box;

  const evMin = device?.supportsExposureBias ? device.minExposureBias : 0;
  const evMax = device?.supportsExposureBias ? device.maxExposureBias : 0;

  const step = (d: 1 | -1) => {
    if (!lens) return;
    const next = stepFocal(lens, finder.focal, d);
    if (next === finder.focal) return;
    haptics.selection();
    setFinder({ focal: next });
  };

  // Created once and reads the latest values from a ref (see the camera screen: rebuilding it
  // mid-gesture made drags jump).
  const latest = useRef({ exposure, evMin, evMax, orientation, focal: finder.focal, step });
  latest.current = { exposure, evMin, evMax, orientation, focal: finder.focal, step };
  const gesture = useRef({ ev0: 0, focal0: 35, dist0: 0, kind: '' });
  const responder = useMemo(() => {
    /** Finger travel as the person holding the phone sees it: right and up are positive. */
    const travel = (dx: number, dy: number) => {
      switch (latest.current.orientation) {
        case 'left':
          return { right: dy, up: dx };
        case 'right':
          return { right: -dy, up: -dx };
        case 'down':
          return { right: -dx, up: dy };
        default:
          return { right: dx, up: -dy };
      }
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        const l = latest.current;
        gesture.current = { ev0: l.exposure, focal0: l.focal, dist0: 0, kind: '' };
      },
      onPanResponderMove: (e, gs) => {
        const g = gesture.current;
        const [a, b] = e.nativeEvent.touches;
        if (a && b) {
          const dist = Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);
          if (!g.dist0) g.dist0 = dist;
          g.kind = 'pinch';
          // Snaps to the lens in setFinder: primes click over, zooms run freely.
          setFinder({ focal: Math.round(g.focal0 * (dist / g.dist0) * 10) / 10 });
          return;
        }
        const t = travel(gs.dx, gs.dy);
        if (!g.kind && Math.hypot(gs.dx, gs.dy) > 10) {
          g.kind = Math.abs(t.up) > Math.abs(t.right) ? 'exposure' : 'swipe';
        }
        const { evMin: lo, evMax: hi } = latest.current;
        if (g.kind === 'exposure' && hi > lo) {
          setExposure(Math.min(hi, Math.max(lo, g.ev0 + t.up * EV_PER_POINT)));
        }
      },
      onPanResponderRelease: (e, gs) => {
        const { kind } = gesture.current;
        if (kind === 'swipe') {
          const { right } = travel(gs.dx, gs.dy);
          if (Math.abs(right) > 40) latest.current.step(right < 0 ? 1 : -1);
        } else if (!kind) {
          const { locationX: x, locationY: y } = e.nativeEvent;
          setFocus({ x, y });
          setExposure(0);
          void cameraRef.current?.focusTo({ x, y }).catch(() => {});
          haptics.selection();
        }
      },
    });
  }, []);

  // Dynamic Island and Lock Screen (iOS): from the first shot until the viewfinder is closed.
  const mounted = useRef(true);
  const session = () => {
    const l = currentList(getShots());
    syncSession({
      list: l.name,
      shots: l.shotIds.length,
      camera: kit.camera.name,
      lens: lens?.name ?? '',
      focal: `${mm(finder.focal)} mm`,
    });
  };
  const sessionRef = useRef(session);
  sessionRef.current = session;
  useEffect(() => {
    mounted.current = true;
    // It is only seen outside the app, so leaving is early enough to catch up with the lens.
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active' && sessionRunning()) sessionRef.current();
    });
    return () => {
      mounted.current = false;
      sub.remove();
      endSession();
    };
  }, []);

  async function shoot() {
    if (busy || !placed || !lens) return;
    setBusy(true);
    haptics.light();
    Animated.sequence([
      Animated.timing(blink, { toValue: 1, duration: 50, useNativeDriver: true }),
      Animated.timing(blink, { toValue: 0, duration: 160, useNativeDriver: true }),
    ]).start();
    const bearing = sensors.headingDeg;
    try {
      const file = await photoOutput.capturePhotoToFile(
        { flashMode: 'off', enableShutterSound: true },
        {},
      );
      const photo = await cropToFrame(toFileUri(file.filePath), placed, aspect);
      let uri = photo.uri;
      if (table) {
        const { applyLook } = require('../../finder/skia') as typeof import('../../finder/skia');
        uri = await applyLook(uri, table, strength);
      }
      await addShot(
        {
          takenAt: new Date().toISOString(),
          title: '',
          note: '',
          camera: kit.camera.name,
          format: kit.camera.format,
          lens: lens.name,
          focal: finder.focal,
          squeeze: lens.squeeze,
          aspect,
          cover: photo.cover,
          hDeg: tanToDeg(view.x),
          vDeg: tanToDeg(view.y),
          bearingDeg: bearing == null ? null : Math.round(bearing) % 360,
          ...(table && lookId ? { look: lookName(lookId) } : {}),
        },
        uri,
      );
      if (mounted.current) sessionRef.current();
    } catch {
      setMessage('Could not save the shot. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function addLook() {
    try {
      const look = await importLook();
      if (look) setFinder({ look: { id: look.id, strength: 1 } });
    } catch (e) {
      Alert.alert(
        'This look could not be added',
        e instanceof LookError ? e.message : 'The file could not be read.',
      );
    }
  }

  const ownLook = finder.looks.find((l) => l.id === lookId);
  const confirmDeleteLook = (id: string, name: string) =>
    Alert.alert(`Delete ${name}?`, 'Shots already saved with it keep their look.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteLook(id) },
    ]);

  const list = currentList(shots);
  const lastId = list.shotIds[list.shotIds.length - 1];
  const frameLabel = FRAME_LINES.find((f) => f.ratio === finder.ratio)?.label ?? 'Full';
  const readout = [
    `${mm(finder.focal)} mm${lens && lens.squeeze > 1 ? ` ${lens.squeeze}×` : ''}`,
    `${tanToDeg(view.x).toFixed(1)}° × ${tanToDeg(view.y).toFixed(1)}°`,
    `${Math.round(fullFrameEquivalent(view))} mm FF`,
  ].join('  ·  ');
  const ev = Math.round(exposure * 10) / 10;
  const note = placed?.tooWide
    ? 'Wider than this phone sees. The frame goes past the image.'
    : placed?.tooLong
      ? 'Longer than this phone can zoom. The frame is drawn smaller.'
      : phone?.estimated && factor == null
        ? 'This phone does not report its angle of view. Calibrate for exact framing.'
        : placed && device && isSoft(device, placed.zoom)
          ? 'Digital zoom: the image looks softer here than through the real lens.'
          : null;

  return (
    <View style={styles.root}>
      <View
        style={[
          styles.topBar,
          {
            paddingTop: insets.top,
            height: insets.top + TOP_BAR,
            paddingLeft: 12 + insets.left,
            paddingRight: 12 + insets.right,
          },
        ]}
      >
        <TopButton icon="close" label="Close viewfinder" onPress={() => router.back()} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Kit ${kit.name}: ${kit.camera.name}, ${kit.camera.format}. Change camera or lenses`}
          onPress={() => router.push('/finder/kit')}
          style={styles.camera}
        >
          <Text numberOfLines={1} maxFontSizeMultiplier={MAX_TEXT} style={styles.cameraName}>
            {kit.camera.name}
          </Text>
          <Text numberOfLines={1} maxFontSizeMultiplier={MAX_TEXT} style={styles.cameraFormat}>
            {kit.camera.format}
          </Text>
        </Pressable>
        <TopButton icon="filters" label="Viewfinder options" onPress={() => setSheet('options')} />
      </View>

      <View style={[styles.stage, { height: boxH }]}>
        <View style={live}>
          {device && table && !liveLookFailed ? (
            <LiveLook
              cameraRef={cameraRef}
              device={device}
              outputs={outputs}
              active={focused}
              zoom={placed?.zoom ?? device.minZoom}
              exposure={exposure}
              table={table}
              strength={strength}
              onStarted={onStarted}
              onError={onError}
              onFailed={onLookFailed}
            />
          ) : device ? (
            <FinderCamera
              cameraRef={cameraRef}
              device={device}
              outputs={outputs}
              active={focused}
              zoom={placed?.zoom ?? device.minZoom}
              exposure={exposure}
              onStarted={onStarted}
              onError={onError}
            />
          ) : (
            <Text style={styles.none}>No camera found on this device.</Text>
          )}
          {prefs.compass && phone ? (
            <Upright orientation={orientation} box={live}>
              <ScoutCompassOverlay
                preview={{ x: 0, y: 0, ...uprightSize(orientation, live) }}
                fix={sensors.fix}
                headingDeg={sensors.headingDeg}
                headingAccuracy={sensors.headingAccuracy}
                viewDeg={tanToDeg((sideways ? phone.at1.x : phone.at1.y) / (placed?.zoom ?? 1))}
              />
            </Upright>
          ) : null}
          <Animated.View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: blink }]}
          />
          <View
            style={StyleSheet.absoluteFill}
            {...responder.panHandlers}
            accessible
            accessibilityLabel="Viewfinder. Tap to focus, swipe sideways to change lens, drag up or down for brightness."
          />
        </View>
        {placed ? (
          <FrameMask
            box={{ width: screenW, height: boxH }}
            frame={placed.frame}
            grid={prefs.grid}
            safeAreas={finder.safeAreas}
            solid={!finder.surround}
          />
        ) : null}
        {focus ? (
          // Over the mask, which would dim it; the tap was measured inside the live image.
          <FocusSquare
            at={{
              x: focus.x + (screenW - live.width) / 2,
              y: focus.y + (boxH - live.height) / 2,
            }}
            exposure={exposure}
            turn={iconRotation(orientation)}
          />
        ) : null}
        <Upright orientation={orientation} box={{ width: screenW, height: boxH }}>
          {prefs.level ? (
            <View style={styles.level}>
              <Level />
            </View>
          ) : null}
          <View style={styles.noteWrap}>
            {ev !== 0 ? (
              <Text
                accessibilityLabel={`Brightness ${ev.toFixed(1)}. Tap the image to reset`}
                maxFontSizeMultiplier={MAX_TEXT}
                style={[styles.readoutText, styles.note]}
              >
                {`${ev > 0 ? '+' : '−'}${Math.abs(ev).toFixed(1)} EV`}
              </Text>
            ) : null}
            {note || message ? (
              <Text
                accessibilityLiveRegion="polite"
                maxFontSizeMultiplier={MAX_TEXT}
                style={styles.note}
              >
                {message ?? note}
              </Text>
            ) : null}
            {sideways ? (
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                maxFontSizeMultiplier={MAX_TEXT}
                style={[styles.readoutText, styles.note]}
              >
                {readout}
              </Text>
            ) : null}
          </View>
        </Upright>
      </View>

      {/* Held sideways, the readout moves onto the image, where it reads upright. */}
      <View style={styles.readout}>
        {sideways ? null : (
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={MAX_TEXT}
            adjustsFontSizeToFit
            style={styles.readoutText}
          >
            {readout}
          </Text>
        )}
      </View>

      <View style={[panelStyle, { paddingBottom: insets.bottom + 8 }]}>
        <View style={styles.selectors}>
          <Selector
            label={lens?.name ?? 'Add a lens'}
            hint="Lens"
            shrink
            onPress={() => (lens ? setSheet('lens') : router.push('/finder/kit'))}
          />
          <Selector
            label={lookId ? lookName(lookId) : 'No look'}
            hint="Look"
            onPress={() => setSheet('look')}
          />
          <Selector label={frameLabel} hint="Frame lines" onPress={() => setSheet('frame')} />
        </View>
        {lens ? (
          <FocalStrip
            lens={lens}
            focal={finder.focal}
            onChange={(focal) => setFinder({ focal })}
            textStyle={rotate}
          />
        ) : (
          <View style={{ height: 44 }} />
        )}
        <View style={styles.mainRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Shots in ${list.name}: ${list.shotIds.length}`}
            onPress={() => router.push(`/finder/list/${list.id}`)}
            style={styles.side}
          >
            <View style={[styles.thumb, rotate]}>
              {lastId ? (
                <Image
                  source={{ uri: shotPhoto(lastId).uri }}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                />
              ) : (
                <Icon name="film" size={22} color={c.controlMuted} />
              )}
            </View>
            <Text numberOfLines={1} maxFontSizeMultiplier={MAX_TEXT} style={styles.sideLabel}>
              {list.shotIds.length ? `${list.name} · ${list.shotIds.length}` : list.name}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Save this shot"
            disabled={busy || !placed || !lens}
            onPress={() => void shoot()}
            style={({ pressed }) => [
              styles.shutter,
              (pressed || busy) && { transform: [{ scale: 0.94 }] },
            ]}
          >
            <View
              style={[styles.shutterInner, (busy || !lens) && { opacity: lens ? 0.6 : 0.25 }]}
            />
          </Pressable>
          <Pressable
            accessibilityRole="switch"
            accessibilityLabel="Show surroundings"
            accessibilityState={{ checked: finder.surround }}
            onPress={() => {
              haptics.selection();
              setFinder({ surround: !finder.surround });
            }}
            style={styles.side}
          >
            <View style={styles.thumbSpacer}>
              <Icon
                name="viewfinder"
                size={24}
                color={finder.surround ? c.control : c.controlOff}
                style={rotate}
              />
            </View>
            <Text numberOfLines={1} maxFontSizeMultiplier={MAX_TEXT} style={styles.sideLabel}>
              {finder.surround ? 'Surround' : 'Frame only'}
            </Text>
          </Pressable>
        </View>
      </View>

      <Sheet visible={sheet === 'lens'} onClose={() => setSheet(null)}>
        <SheetTitle>Lens</SheetTitle>
        <ScrollView style={{ maxHeight: screenH * 0.5 }}>
          {kit.lenses.map((l) => (
            <SheetOption
              key={l.id}
              label={l.name}
              value={[l.squeeze > 1 ? `${l.squeeze}×` : null, l.zoom ? null : lensRange(l)]
                .filter(Boolean)
                .join('  ')}
              selected={l.id === lens?.id}
              onPress={() => setFinder({ lensId: l.id, focal: snapFocal(l, finder.focal) })}
            />
          ))}
        </ScrollView>
        <SheetAction
          icon="add"
          label="Add or change lenses"
          onPress={() => router.push('/finder/kit')}
        />
      </Sheet>
      <Sheet clear visible={sheet === 'frame'} onClose={() => setSheet(null)}>
        <SheetTitle>Frame lines</SheetTitle>
        <View style={[styles.looks, { flexDirection: 'row', flexWrap: 'wrap' }]}>
          {FRAME_LINES.map((f) => (
            <Chip
              key={f.label}
              label={f.label}
              selected={f.ratio === finder.ratio}
              onPress={() => setFinder({ ratio: f.ratio })}
            />
          ))}
        </View>
        <Text style={styles.disclaimer}>Full shows the whole recording format.</Text>
      </Sheet>
      <Sheet clear visible={sheet === 'look'} onClose={() => setSheet(null)}>
        <SheetTitle>Look</SheetTitle>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.looks}
        >
          {/* Own looks first: at the end of the row they would start out of sight. */}
          {[{ id: null, name: 'No look' }, ...finder.looks, ...BUILT_IN_LOOKS].map((l) => (
            <Chip
              key={l.id ?? 'none'}
              label={l.name}
              selected={l.id === (lookId ?? null)}
              onPress={() => setFinder({ look: l.id ? { id: l.id, strength } : null })}
            />
          ))}
        </ScrollView>
        {finder.look ? (
          <View style={styles.strength}>
            <Text style={styles.strengthLabel}>Strength</Text>
            {[0.25, 0.5, 0.75, 1].map((v) => (
              <Chip
                key={v}
                label={`${v * 100}%`}
                selected={strength === v}
                onPress={() => setFinder({ look: { id: finder.look!.id, strength: v } })}
              />
            ))}
          </View>
        ) : null}
        {ownLook ? (
          <SheetAction
            icon="trash"
            label={`Delete ${ownLook.name}`}
            onPress={() => confirmDeleteLook(ownLook.id, ownLook.name)}
          />
        ) : null}
        <SheetAction icon="add" label="Add a .cube file" onPress={() => void addLook()} />
        <Text style={styles.disclaimer}>
          Use looks made for normal (Rec.709) video. Tables made for log footage look too strong
          here.
        </Text>
      </Sheet>
      <Sheet visible={sheet === 'options'} onClose={() => setSheet(null)}>
        <SheetTitle>Viewfinder options</SheetTitle>
        <View style={{ paddingHorizontal: space.sm }}>
          <ListRow label="Grid" on={prefs.grid} onPress={() => setPrefs({ grid: !prefs.grid })} />
          <ListRow
            label="Safe areas"
            on={finder.safeAreas}
            onPress={() => setFinder({ safeAreas: !finder.safeAreas })}
          />
          <ListRow
            label="Level"
            on={prefs.level}
            onPress={() => setPrefs({ level: !prefs.level })}
          />
          <ListRow
            label="Sun compass"
            on={prefs.compass}
            onPress={() => setPrefs({ compass: !prefs.compass })}
          />
        </View>
        <SheetAction
          icon="ruler"
          label="Calibrate this phone"
          value={factor ? 'Calibrated' : undefined}
          onPress={() => router.push('/finder/calibrate')}
        />
        <Text style={styles.disclaimer}>
          Previews framing only. Depth of field, distortion and flare depend on the real lens.
        </Text>
      </Sheet>
    </View>
  );
}

/**
 * Lays its children out for the person holding the phone: the screen stays portrait, so this
 * turns the whole layer when the phone is held sideways.
 */
function Upright(props: {
  orientation: CameraOrientation | undefined;
  box: { width: number; height: number };
  children: React.ReactNode;
}) {
  const { width, height } = uprightSize(props.orientation, props.box);
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: (props.box.width - width) / 2,
        top: (props.box.height - height) / 2,
        width,
        height,
        transform: [{ rotate: `${iconRotation(props.orientation)}deg` }],
      }}
    >
      {props.children}
    </View>
  );
}

const uprightSize = (
  orientation: CameraOrientation | undefined,
  box: { width: number; height: number },
) => (isSideways(orientation) ? { width: box.height, height: box.width } : box);

function SheetTitle({ children }: { children: string }) {
  return (
    <View style={{ paddingHorizontal: space.xl, paddingVertical: space.sm }}>
      <Heading>{children}</Heading>
    </View>
  );
}

function TopButton(props: { icon: 'close' | 'filters'; label: string; onPress(): void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.label}
      onPress={props.onPress}
      hitSlop={8}
      style={styles.topButton}
    >
      <Icon name={props.icon} size={22} color={c.control} />
    </Pressable>
  );
}

function Selector(props: { label: string; hint: string; shrink?: boolean; onPress(): void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${props.hint}: ${props.label}`}
      onPress={props.onPress}
      hitSlop={6}
      style={[styles.selector, props.shrink ? { flexShrink: 1 } : { maxWidth: '34%' }]}
    >
      <Text numberOfLines={1} maxFontSizeMultiplier={MAX_TEXT} style={styles.selectorText}>
        {props.label}
      </Text>
      <Icon name="down" size={12} color={c.controlMuted} />
    </Pressable>
  );
}

/** Darkens what the camera would not record and outlines the frame. */
function FrameMask(props: {
  box: { width: number; height: number };
  frame: { width: number; height: number };
  grid: boolean;
  safeAreas: boolean;
  /** Hide what lies outside the frame instead of darkening it. */
  solid: boolean;
}) {
  const left = (props.box.width - props.frame.width) / 2;
  const top = (props.box.height - props.frame.height) / 2;
  const { width, height } = props.frame;
  const mask = [styles.mask, props.solid && { backgroundColor: c.background }];
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={[mask, { left: 0, right: 0, top: 0, height: top }]} />
      <View style={[mask, { left: 0, right: 0, bottom: 0, height: top }]} />
      <View style={[mask, { left: 0, width: left, top, height }]} />
      <View style={[mask, { right: 0, width: left, top, height }]} />
      <View style={[styles.frame, { left, top, width, height }]} />
      {props.safeAreas
        ? SAFE_AREAS.map((k) => (
            <View
              key={k}
              style={[
                styles.safe,
                {
                  left: left + (width * (1 - k)) / 2,
                  top: top + (height * (1 - k)) / 2,
                  width: width * k,
                  height: height * k,
                },
              ]}
            />
          ))
        : null}
      {props.grid ? <Grid rect={{ left, top, width, height }} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: c.background },
  topBar: { flexDirection: 'row', alignItems: 'center' },
  topButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  camera: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 44 },
  cameraName: { color: c.control, fontSize: 15, fontWeight: '600' },
  cameraFormat: { color: c.controlMuted, fontSize: 12 },
  stage: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  none: { color: c.controlMuted, textAlign: 'center', marginTop: 80 },
  mask: { position: 'absolute', backgroundColor: c.mask },
  frame: { position: 'absolute', borderWidth: 1, borderColor: c.guide },
  safe: {
    position: 'absolute',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.controlMuted,
  },
  level: { position: 'absolute', top: 12, alignSelf: 'center' },
  noteWrap: {
    position: 'absolute',
    bottom: 10,
    left: 16,
    right: 16,
    alignItems: 'center',
    gap: 6,
  },
  note: {
    color: c.control,
    fontSize: 13,
    textAlign: 'center',
    backgroundColor: 'rgba(0,0,0,0.65)',
    borderRadius: 10,
    overflow: 'hidden',
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  readout: { height: READOUT, alignItems: 'center', justifyContent: 'center' },
  readoutText: {
    color: c.control,
    fontSize: 12,
    fontFamily: font.mono,
    fontVariant: ['tabular-nums'],
  },
  selectors: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 16,
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 4,
  },
  selector: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32 },
  selectorText: { color: c.control, fontSize: 14, fontWeight: '600', flexShrink: 1 },
  mainRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  side: { width: 92, alignItems: 'center', gap: 4 },
  sideLabel: { color: c.controlMuted, fontSize: 12, maxWidth: 92 },
  thumb: {
    width: 52,
    height: 52,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbSpacer: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },
  shutter: {
    width: 74,
    height: 74,
    borderRadius: 37,
    borderWidth: 3,
    borderColor: c.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: { width: 60, height: 60, borderRadius: 30, backgroundColor: c.control },
  looks: { gap: space.sm, paddingHorizontal: space.xl, paddingVertical: space.sm },
  strength: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.xl,
    paddingVertical: space.sm,
  },
  strengthLabel: { ...type.caption, color: '#8C8C8C', flex: 1 },
  disclaimer: {
    ...type.caption,
    color: '#8C8C8C',
    paddingHorizontal: space.xl,
    paddingTop: space.sm,
  },
});
