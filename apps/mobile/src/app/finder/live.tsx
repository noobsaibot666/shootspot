import {
  CHARACTERS,
  FRAME_LINES,
  characterOf,
  cropToAspect,
  fullFrameEquivalent,
  placeFrame,
  sceneFocal,
  tanToDeg,
  viewTan,
} from '@shootspot/shared/gear';
import { Image } from 'expo-image';
import { useKeepAwake } from 'expo-keep-awake';
import { router, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  AppState,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  useCameraDevice,
  useCameraPermission,
  usePhotoOutput,
  type CameraRef,
} from 'react-native-vision-camera';
import { FocusSquare, Level, panelStyle, useCameraPrefs } from '../../capture/camera-ui';
import { iconRotation, isSideways } from '../../capture/crop';
import { useHeld } from '../../capture/held';
import { toFileUri } from '../../capture/process';
import { useFieldSensors } from '../../capture/sensors';
import { cameraBearing, useTilt } from '../../finder/aim';
import { BACK_CAMERA, CameraPermission, FinderCamera } from '../../finder/camera-view';
import { saveToCameraRoll } from '../../finder/camera-roll';
import { cropToFrame } from '../../finder/capture';
import { LiveLook } from '../../finder/live-look';
import { loadLook, lookName } from '../../finder/looks';
import { isSoft, readPhoneView, type PhoneView } from '../../finder/optics';
import { Panel, type PanelName } from '../../finder/panels';
import {
  FrameMask,
  LensTags,
  MAX_TEXT,
  ModeSwitch,
  RoundButton,
  Setting,
  Stepper,
  Upright,
  uprightSize,
} from '../../finder/parts';
import { endSession, sessionRunning, syncSession } from '../../finder/session';
import { addShot, currentList, getShots, shotPhoto, useShots } from '../../finder/shots';
import {
  activeKit,
  activeLens,
  lensType,
  mm,
  setFinder,
  stepFocal,
  useFinder,
} from '../../finder/store';
import { SunPath } from '../../finder/sun';
import { useReportTurn } from '../../finder/turn';
import { haptics } from '../../lib/device';
import { AlwaysDark, camera as c, font } from '../../theme/tokens';
import { Icon } from '../../ui/icon';

const TOP_BAR = 52;
/** Height of the controls: one bar when held sideways, a panel when held upright. */
const BAR = 80;
/** On short screens the settings get a row of their own, so their values stay readable. */
const BAR_TWO_ROWS = 126;
const SHORT = 700;
const PANEL = 272;
/** Compared with others, even the widest lens leaves a strip of the scene around its frame. */
const COMPARE_FILL = 0.92;
const EV_PER_POINT = 1 / 120;
/** The camera returns to continuous focus by itself after 5 s; the square goes with it. */
const FOCUS_SHOWN = 5000;

/**
 * Director's viewfinder (2.1): shows how the chosen camera and lens frame what the phone sees.
 * Made to be held sideways: a large image and one bar of controls. The screen itself stays
 * portrait, so everything but the live image sits in a layer that turns with the phone (D-48).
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
  // Screens on top of this one may lie on their side; this one never does.
  const win = useWindowDimensions();
  const screenW = Math.min(win.width, win.height);
  const screenH = Math.max(win.width, win.height);
  const focused = useIsFocused();
  const device = useCameraDevice('back', BACK_CAMERA);
  const photoOutput = usePhotoOutput({
    containerFormat: 'jpeg',
    qualityPrioritization: 'balanced',
  });
  const outputs = useMemo(() => [photoOutput], [photoOutput]);
  const orientation = useHeld();
  const cameraRef = useRef<CameraRef>(null);
  const [prefs] = useCameraPrefs();
  const { tilt, above } = useTilt();
  const sensors = useFieldSensors(focused);
  const finder = useFinder();
  const shots = useShots();
  useReportTurn(orientation);
  const aim = cameraBearing(sensors.headingDeg, orientation, above);

  const [phone, setPhone] = useState<PhoneView | null>(null);
  const [exposure, setExposure] = useState(0);
  const [focus, setFocus] = useState<{ x: number; y: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const blink = useRef(new Animated.Value(0)).current;
  const [message, setMessage] = useState<string | null>(null);
  const [sheet, setSheet] = useState<PanelName | null>(null);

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
  useEffect(
    () => setFocus(null),
    [finder.focal, finder.surround, finder.ratio, finder.mode, orientation],
  );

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
    setMessage('The live effect does not work on this phone. Saved shots still get it.');
  }, []);

  const kit = activeKit(finder);
  const lens = activeLens(finder);
  const sideways = isSideways(orientation);
  const view = cropToAspect(viewTan(kit.camera, finder.focal, lens?.squeeze), finder.ratio);
  const aspect = view.x / view.y;
  const across = Math.round(view.x * 20) / 20;
  const character = useMemo(
    () => characterOf(finder.character, across),
    [finder.character, across],
  );

  // The free edges as the person holding the phone sees them; cut-outs can be on any side.
  const edge =
    orientation === 'left'
      ? { left: insets.top, right: insets.bottom, top: insets.right, bottom: insets.left }
      : { left: insets.bottom, right: insets.top, top: insets.left, bottom: insets.right };
  const twoRows = screenH - insets.top - insets.bottom < SHORT;
  const bar = (twoRows ? BAR_TWO_ROWS : BAR) + edge.bottom;
  // The bar lies at the holder's bottom edge, which is a side of the portrait screen.
  const stage = sideways
    ? {
        left: orientation === 'left' ? bar : 0,
        top: insets.top,
        width: screenW - bar,
        height: screenH - insets.top - insets.bottom,
      }
    : {
        left: 0,
        top: insets.top + TOP_BAR,
        width: screenW,
        height: Math.max(200, screenH - insets.top - TOP_BAR - PANEL - insets.bottom),
      };

  const compare = finder.mode === 'compare' && !!lens;
  // Compare: a scene that stands still, never wider than the phone can show.
  const base = (() => {
    if (!compare || !phone) return finder.focal;
    const seen = sideways ? phone.at1 : { x: phone.at1.y, y: phone.at1.x };
    const phoneWidest = finder.focal * phone.minZoom * Math.max(view.x / seen.x, view.y / seen.y);
    return sceneFocal(Math.max(lens.zoom?.[0] ?? lens.mm?.[0] ?? 0, phoneWidest), finder.focal);
  })();
  const placed = phone
    ? placeFrame(view, phone, sideways, stage, {
        fill: compare ? COMPARE_FILL : 1,
        scene: { x: (view.x * finder.focal) / base, y: (view.y * finder.focal) / base },
        cover: finder.surround,
      })
    : null;
  const live = placed?.live ?? stage;
  const upright = uprightSize(orientation, stage);
  const frame = placed ? uprightSize(orientation, placed.frame) : null;
  const wider = lens ? stepFocal(lens, finder.focal, -1) : finder.focal;
  const longer = lens ? stepFocal(lens, finder.focal, 1) : finder.focal;
  // A zoom has no neighbours; its two ends show the range instead.
  const others =
    compare && frame && finder.surround
      ? (lens.zoom ?? [wider, longer])
          .filter((f) => f !== finder.focal)
          .map((f) => ({
            focal: f,
            frame: {
              width: (frame.width * finder.focal) / f,
              height: (frame.height * finder.focal) / f,
            },
          }))
          .filter(
            (o) =>
              o.frame.width <= upright.width &&
              o.frame.height <= upright.height &&
              o.frame.width > 90,
          )
      : [];

  const evMin = device?.supportsExposureBias ? device.minExposureBias : 0;
  const evMax = device?.supportsExposureBias ? device.maxExposureBias : 0;

  const pick = (focal: number) => {
    if (focal === finder.focal) return;
    haptics.selection();
    setFinder({ focal, lensTried: true });
  };
  const step = (d: 1 | -1) => pick(d === 1 ? longer : wider);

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
    const bearing = aim;
    try {
      const file = await photoOutput.capturePhotoToFile(
        { flashMode: 'off', enableShutterSound: true },
        {},
      );
      const photo = await cropToFrame(toFileUri(file.filePath), placed, aspect);
      let uri = photo.uri;
      if (table || character) {
        const { develop } = require('../../finder/skia') as typeof import('../../finder/skia');
        uri = await develop(uri, table ? { table, strength } : null, character, photo.cover);
      }
      const shot = await addShot(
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
          ...(character ? { character: characterName } : {}),
        },
        uri,
      );
      if (mounted.current) sessionRef.current();
      if (finder.cameraRoll) void copyToCameraRoll(shotPhoto(shot.id).uri);
    } catch {
      setMessage('Could not save the shot. Try again.');
    } finally {
      setBusy(false);
    }
  }

  /** The shot is already safe in the app; this copy may fail without losing anything. */
  async function copyToCameraRoll(uri: string) {
    const result = await saveToCameraRoll(uri);
    if (result === 'denied') {
      // Asking again after every shot would only be in the way.
      setFinder({ cameraRoll: false });
      setMessage('Shot saved in the app only. Allow photo access in Settings to save copies.');
    } else {
      setMessage(
        result === 'saved' ? 'Saved to camera roll' : 'Shot saved in the app, not the camera roll.',
      );
    }
  }

  const list = currentList(shots);
  const lastId = list.shotIds[list.shotIds.length - 1];
  const frameLabel = FRAME_LINES.find((f) => f.ratio === finder.ratio)?.label ?? 'Full';
  const characterName = CHARACTERS.find((x) => x.id === finder.character)?.name ?? 'Clean';
  const angle = `${tanToDeg(view.x).toFixed(1)}° × ${tanToDeg(view.y).toFixed(1)}°`;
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

  const openLens = () => setSheet('lens');
  const settings = {
    camera: (
      <Setting
        name="Camera"
        value={kit.camera.name}
        grow={1.4}
        onPress={() => setSheet('camera')}
      />
    ),
    lens: (
      <Setting
        name={lens ? `Lens · ${lensType(lens)}` : 'Lens'}
        value={lens?.name ?? 'Add a lens'}
        grow={1.7}
        onPress={openLens}
      />
    ),
    character: (
      <Setting
        name="Character"
        value={characterName}
        grow={1.2}
        onPress={() => setSheet('character')}
      />
    ),
    look: (
      <Setting
        name="Look"
        value={lookId ? lookName(lookId) : 'None'}
        onPress={() => setSheet('look')}
      />
    ),
    frame: <Setting name="Frame" value={frameLabel} grow={0.8} onPress={() => setSheet('frame')} />,
  };
  const stepper = (
    <Stepper
      focal={finder.focal}
      detail={sideways ? angle : `${angle} · ${Math.round(fullFrameEquivalent(view))} mm FF`}
      wide={!sideways}
      wider={wider}
      longer={longer}
      onStep={step}
      onPress={openLens}
    />
  );
  const modeSwitch = <ModeSwitch mode={finder.mode} onChange={(mode) => setFinder({ mode })} />;
  const closeButton = (
    <RoundButton icon="close" label="Close viewfinder" onPress={() => router.back()} />
  );
  const optionsButton = (
    <RoundButton icon="filters" label="Viewfinder options" onPress={() => setSheet('options')} />
  );
  const thumb = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Shots in ${list.name}: ${list.shotIds.length}`}
      onPress={() => router.push(`/finder/list/${list.id}`)}
      style={styles.thumb}
    >
      {lastId ? (
        <Image
          source={{ uri: shotPhoto(lastId).uri }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
        />
      ) : (
        <Icon name="film" size={22} color={c.controlMuted} />
      )}
      {list.shotIds.length ? (
        <Text allowFontScaling={false} style={styles.count}>
          {list.shotIds.length}
        </Text>
      ) : null}
    </Pressable>
  );
  const shutterSize = sideways ? 62 : 74;
  const shutter = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Save this shot"
      disabled={busy || !placed || !lens}
      onPress={() => void shoot()}
      style={({ pressed }) => [
        styles.shutter,
        { width: shutterSize, height: shutterSize },
        (pressed || busy) && { transform: [{ scale: 0.94 }] },
      ]}
    >
      <View style={[styles.shutterInner, (busy || !lens) && { opacity: lens ? 0.6 : 0.25 }]} />
    </Pressable>
  );
  const barSettings = (
    <View style={[styles.settings, twoRows ? { height: 48 } : { flex: 1 }]}>
      {settings.lens}
      {settings.character}
      {settings.look}
      {settings.frame}
    </View>
  );
  const panel = (
    <Panel
      name={sheet}
      onClose={() => setSheet(null)}
      sideways={sideways}
      edge={edge}
      maxHeight={screenH * 0.55}
      factor={factor}
    />
  );
  return (
    <View style={styles.root}>
      {sideways ? <StatusBar hidden /> : null}
      <View style={[styles.stage, stage]}>
        <View style={{ width: live.width, height: live.height }}>
          {device && (table || character) && !liveLookFailed ? (
            <LiveLook
              cameraRef={cameraRef}
              device={device}
              outputs={outputs}
              active={focused}
              zoom={placed?.zoom ?? device.minZoom}
              exposure={exposure}
              table={table}
              strength={strength}
              character={character}
              frame={placed ?? FULL}
              sideways={sideways}
              size={live}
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
        <Upright orientation={orientation} box={stage}>
          {frame ? (
            <FrameMask
              box={upright}
              frame={frame}
              others={others}
              guide={finder.guide}
              spiral={finder.spiral}
              cross={finder.cross}
              safeAreas={finder.safeAreas}
              solid={!finder.surround}
            />
          ) : null}
          {prefs.compass && phone ? (
            <SunPath
              size={upright}
              sensors={sensors}
              bearing={aim}
              tilt={tilt}
              scale={
                sideways
                  ? (live.height * (placed?.zoom ?? 1)) / (2 * phone.at1.x)
                  : (live.width * (placed?.zoom ?? 1)) / (2 * phone.at1.y)
              }
              // Held sideways, the corners of the image belong to the buttons.
              top={sideways ? edge.top + 60 : prefs.level ? 34 : 12}
            />
          ) : null}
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
                style={[styles.mono, styles.note]}
              >
                {`${ev > 0 ? '+' : '−'}${Math.abs(ev).toFixed(1)} EV`}
              </Text>
            ) : null}
            {!finder.lensTried && !message && longer !== wider ? (
              <Text maxFontSizeMultiplier={MAX_TEXT} style={styles.note}>
                {lens?.zoom
                  ? 'Swipe sideways or pinch to zoom the lens'
                  : 'Swipe sideways to change lens'}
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
          </View>
        </Upright>
        {frame && others.length ? (
          <Upright touch orientation={orientation} box={stage}>
            <LensTags box={upright} frame={frame} others={others} onPick={pick} />
          </Upright>
        ) : null}
        {focus ? (
          // Over the mask, which would dim it; the tap was measured inside the live image.
          <FocusSquare
            at={{
              x: focus.x + (stage.width - live.width) / 2,
              y: focus.y + (stage.height - live.height) / 2,
            }}
            exposure={exposure}
            turn={iconRotation(orientation)}
          />
        ) : null}
      </View>

      {sideways ? (
        <Upright touch orientation={orientation} box={{ width: screenW, height: screenH }}>
          <View
            pointerEvents="box-none"
            style={[
              styles.corners,
              { top: edge.top + 10, left: edge.left + 10, right: edge.right + 10 },
            ]}
          >
            <View style={[styles.cluster, { flexShrink: 1 }]}>
              {closeButton}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Camera: ${kit.camera.name}, ${kit.camera.format}`}
                onPress={() => setSheet('camera')}
                style={({ pressed }) => [styles.camera, pressed && { opacity: 0.6 }]}
              >
                <Text numberOfLines={1} maxFontSizeMultiplier={MAX_TEXT} style={styles.cameraName}>
                  {kit.camera.name}
                </Text>
                <Text
                  numberOfLines={1}
                  maxFontSizeMultiplier={MAX_TEXT}
                  style={styles.cameraFormat}
                >
                  {kit.camera.format}
                </Text>
              </Pressable>
            </View>
            <View style={styles.cluster}>
              {modeSwitch}
              {optionsButton}
            </View>
          </View>
          <View
            style={[
              styles.bar,
              {
                height: bar,
                paddingLeft: Math.max(16, edge.left),
                paddingRight: Math.max(16, edge.right),
                paddingBottom: edge.bottom,
              },
            ]}
          >
            {twoRows ? barSettings : null}
            <View style={styles.barRow}>
              {thumb}
              {twoRows ? null : barSettings}
              {stepper}
              {shutter}
            </View>
          </View>
          {panel}
        </Upright>
      ) : (
        <>
          <View
            style={[
              styles.topBar,
              { top: insets.top, paddingLeft: 12 + insets.left, paddingRight: 12 + insets.right },
            ]}
          >
            {closeButton}
            {modeSwitch}
            {optionsButton}
          </View>
          <View
            style={[
              panelStyle,
              styles.panel,
              { height: PANEL + insets.bottom, paddingBottom: insets.bottom },
            ]}
          >
            <View style={styles.settingsRow}>
              {settings.camera}
              {settings.lens}
            </View>
            <View style={styles.settingsRow}>
              {settings.character}
              {settings.look}
              {settings.frame}
            </View>
            <View style={styles.center}>{stepper}</View>
            <View style={styles.mainRow}>
              {thumb}
              {shutter}
              <View style={styles.thumbSpacer} />
            </View>
          </View>
          {panel}
        </>
      )}
    </View>
  );
}

/** Used until the camera has reported its angle of view. */
const FULL = { x: 1, y: 1 };

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: c.background },
  stage: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  none: { color: c.controlMuted, textAlign: 'center', marginTop: 80 },
  center: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  level: { position: 'absolute', top: 16, alignSelf: 'center' },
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
  mono: { fontFamily: font.mono, fontVariant: ['tabular-nums'] },
  corners: {
    position: 'absolute',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  cluster: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: c.panel,
  },
  barRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14,
  },
  settings: { flexDirection: 'row', gap: 12 },
  camera: {
    flexShrink: 1,
    height: 40,
    borderRadius: 20,
    paddingHorizontal: 16,
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  cameraName: { color: c.control, fontSize: 13, fontWeight: '600' },
  cameraFormat: { color: c.controlMuted, fontSize: 11 },
  topBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: TOP_BAR,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  panel: { flex: 0, position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 8 },
  settingsRow: { flexDirection: 'row', gap: 16, paddingHorizontal: 24 },
  mainRow: {
    height: 96,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 28,
  },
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
  count: {
    position: 'absolute',
    right: 3,
    bottom: 3,
    minWidth: 16,
    textAlign: 'center',
    color: c.control,
    fontSize: 11,
    fontWeight: '700',
    backgroundColor: 'rgba(0,0,0,0.65)',
    borderRadius: 6,
    overflow: 'hidden',
    paddingHorizontal: 3,
  },
  thumbSpacer: { width: 52, height: 52 },
  shutter: {
    borderRadius: 37,
    borderWidth: 3,
    borderColor: c.control,
    padding: 4,
  },
  shutterInner: { flex: 1, borderRadius: 30, backgroundColor: c.control },
});
