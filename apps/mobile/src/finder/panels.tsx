import {
  BUILT_IN_LOOKS,
  CAMERAS,
  CHARACTERS,
  FRAME_LINES,
  GENERIC_CAMERA,
  LENSES,
  LookError,
  frameOnSensor,
  type CameraFormat,
  type GearCamera,
} from '@shootspot/shared/gear';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useCameraPrefs } from '../capture/camera-ui';
import { camera as c, space, type, useTheme } from '../theme/tokens';
import {
  Chip,
  Heading,
  IconButton,
  ListRow,
  Mono,
  Sheet,
  SheetAction,
  SheetScope,
  Tap,
} from '../ui';
import { Icon } from '../ui/icon';
import { CharacterGlyph, GlassGlyph, GuideGlyph, RatioGlyph, SensorGlyph } from './glyphs';
import { deleteLook, importLook, lookSwatch } from './looks';
import { Group, Hint, PickRow, Segments, Tile, Tiles } from './panel-ui';
import {
  activeKit,
  activeLens,
  cameraOf,
  gearOf,
  lensRange,
  lensType,
  lensesOf,
  mm,
  mountLens,
  setFinder,
  updateKit,
  useFinder,
  type Guide,
  type KitLens,
} from './store';

export type PanelName = 'camera' | 'lens' | 'character' | 'look' | 'frame' | 'options';

const TITLES: Record<PanelName, string> = {
  camera: 'Camera',
  lens: 'Lens',
  character: 'Lens character',
  look: 'Look',
  frame: 'Frame lines',
  options: 'Viewfinder options',
};
/** These are judged on the image, so it stays bright behind them. */
const CLEAR: PanelName[] = ['character', 'look', 'frame'];

/**
 * The viewfinder's settings. Upright they come up as a sheet; sideways as a panel on the right,
 * inside the turned layer, because a system sheet would open lying on its side.
 */
export function Panel(props: {
  name: PanelName | null;
  onClose(): void;
  sideways: boolean;
  /** Free edges in the turned layer. */
  edge: { right: number };
  maxHeight: number;
  factor: number | undefined;
}) {
  const { name, onClose } = props;
  const t = useTheme();
  const body =
    name === 'camera' ? (
      <CameraPanel />
    ) : name === 'lens' ? (
      <LensPanel />
    ) : name === 'character' ? (
      <CharacterPanel />
    ) : name === 'look' ? (
      <LookPanel />
    ) : name === 'frame' ? (
      <FramePanel />
    ) : name === 'options' ? (
      <OptionsPanel factor={props.factor} />
    ) : null;
  if (!props.sideways) {
    return (
      <Sheet visible={!!name} onClose={onClose} clear={!!name && CLEAR.includes(name)}>
        {name ? <Title>{TITLES[name]}</Title> : null}
        <ScrollView key={name} style={{ maxHeight: props.maxHeight }}>
          {body}
        </ScrollView>
      </Sheet>
    );
  }
  if (!name) return null;
  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable
        accessibilityLabel="Close"
        accessibilityRole="button"
        style={StyleSheet.absoluteFill}
        onPress={onClose}
      />
      <View
        accessibilityViewIsModal
        style={[
          styles.side,
          { backgroundColor: t.surface, width: 372 + props.edge.right },
          { paddingRight: props.edge.right },
        ]}
      >
        <View style={styles.head}>
          <Heading>{TITLES[name]}</Heading>
          <IconButton icon="close" label="Close panel" onPress={onClose} />
        </View>
        <SheetScope
          close={(then) => {
            onClose();
            then?.();
          }}
        >
          <ScrollView contentContainerStyle={{ paddingBottom: space.lg }}>{body}</ScrollView>
        </SheetScope>
      </View>
    </View>
  );
}

/** Marked focal lengths on a zoom, as on the real barrel. */
const MARKS = [12, 14, 16, 18, 21, 24, 28, 35, 40, 50, 65, 75, 85, 100, 135, 180, 200, 300, 400];

function focalsOf(l: KitLens): number[] {
  if (!l.zoom) return l.mm ?? [];
  const [from, to] = l.zoom;
  return [from, ...MARKS.filter((v) => v > from && v < to), to];
}

/** One focal length with its gap: the row opens near the one in use. */
const FOCAL = 60;

const lensFacts = (l: KitLens) => `${lensType(l)} · ${lensRange(l)}`;
const glass = (l: { squeeze: number }) => (color: string) => (
  <GlassGlyph anamorphic={l.squeeze > 1} color={color} />
);

/** What is on the camera, what is in the kit, and everything else by type: in that order. */
function LensPanel() {
  const t = useTheme();
  const finder = useFinder();
  const kit = activeKit(finder);
  const lens = activeLens(finder);
  const [anamorphic, setAnamorphic] = useState((lens?.squeeze ?? 1) > 1);
  const [zoom, setZoom] = useState(!!lens?.zoom);
  const more = useMemo(() => {
    const own = new Set(kit.lenses.map((l) => l.id));
    return LENSES.flatMap(lensesOf).filter(
      (l) => l.squeeze > 1 === anamorphic && !!l.zoom === zoom && !own.has(l.id),
    );
  }, [kit.lenses, anamorphic, zoom]);
  const focals = lens ? focalsOf(lens) : [];
  return (
    <>
      {lens ? (
        <Group icon="ruler" title="Focal length" detail="mm">
          <ScrollView
            key={lens.id}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentOffset={{ x: Math.max(0, focals.indexOf(finder.focal) - 2) * FOCAL, y: 0 }}
            contentContainerStyle={{ gap: space.sm }}
          >
            {focals.map((v) => {
              const on = v === finder.focal;
              return (
                <Tap
                  key={v}
                  accessibilityRole="radio"
                  accessibilityLabel={`${mm(v)} millimetres`}
                  accessibilityState={{ selected: on }}
                  onPress={() => setFinder({ focal: v })}
                  scaleTo={0.95}
                  style={[styles.focal, { backgroundColor: on ? t.ink : t.raised }]}
                >
                  <Mono style={{ color: on ? t.onInk : t.ink, fontSize: 16, fontWeight: '700' }}>
                    {mm(v)}
                  </Mono>
                </Tap>
              );
            })}
          </ScrollView>
        </Group>
      ) : null}
      <Group
        icon="bag"
        title="In your kit"
        detail={kit.lenses.length === 1 ? '1 lens set' : `${kit.lenses.length} lens sets`}
      >
        {kit.lenses.map((l) => (
          <PickRow
            key={l.id}
            art={glass(l)}
            title={l.name}
            sub={lensFacts(l)}
            selected={l.id === lens?.id}
            onPress={() => mountLens(l)}
          />
        ))}
      </Group>
      <Group icon="add" title="Add to your kit">
        <Segments
          label="Glass"
          value={anamorphic ? 'a' : 's'}
          onChange={(v) => setAnamorphic(v === 'a')}
          options={[
            {
              id: 's',
              label: 'Spherical',
              art: (color) => <GlassGlyph anamorphic={false} color={color} size={18} />,
            },
            {
              id: 'a',
              label: 'Anamorphic',
              art: (color) => <GlassGlyph anamorphic color={color} size={18} />,
            },
          ]}
        />
        <Segments
          label="Primes or zooms"
          value={zoom ? 'z' : 'p'}
          onChange={(v) => setZoom(v === 'z')}
          options={[
            {
              id: 'p',
              label: 'Primes',
              art: (color) => <Icon name="aperture" size={18} color={color} />,
            },
            {
              id: 'z',
              label: 'Zooms',
              art: (color) => <Icon name="zoom" size={18} color={color} />,
            },
          ]}
        />
        {more.length ? (
          more.map((l) => (
            <PickRow
              key={l.id}
              art={glass(l)}
              title={l.name}
              sub={lensRange(l)}
              trailing="add"
              onPress={() => mountLens(l)}
            />
          ))
        ) : (
          <Hint>All lenses of this type are in your kit.</Hint>
        )}
      </Group>
      <View style={styles.actions}>
        <SheetAction icon="edit" label="Edit kit" onPress={() => router.push('/finder/kit')} />
        <SheetAction
          icon="search"
          label="Search or add your own"
          onPress={() => router.push('/finder/lens')}
        />
      </View>
    </>
  );
}

/** The makes most sets use first; the rest by name. */
const MAKES = (() => {
  const first = ['ARRI', 'Sony', 'RED', 'Canon', 'Blackmagic', 'Panasonic', 'Fujifilm', 'Nikon'];
  const all = [...new Set(CAMERAS.map((cam) => cam.b))];
  return [...first, ...all.filter((b) => !first.includes(b)).sort()];
})();

/** Camera, recording format and kit, without leaving the image. */
function CameraPanel() {
  const t = useTheme();
  const finder = useFinder();
  const kit = activeKit(finder);
  const used = useMemo(() => gearOf(kit.camera), [kit.camera]);
  const [make, setMake] = useState(used?.cam.b ?? MAKES[0]!);
  const choose = (cam: GearCamera, format: CameraFormat) =>
    updateKit(kit.id, { camera: cameraOf(cam, format) });
  return (
    <>
      <Group icon="video" title={kit.camera.name}>
        <View style={[styles.sensor, { backgroundColor: t.raised }]}>
          <SensorGlyph
            sensor={SUPER35}
            used={kit.camera}
            width={84}
            height={56}
            color={t.ink}
            muted={t.muted}
          />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[type.bodyStrong, { color: t.ink }]}>{kit.camera.format}</Text>
            <Mono style={{ color: t.muted }}>
              {mm(kit.camera.w)} × {mm(kit.camera.h)} mm
            </Mono>
            <Text style={[type.caption, { color: t.muted }]}>Dashed: Super 35</Text>
          </View>
        </View>
      </Group>
      {used && used.cam.f.length > 1 ? (
        <Group icon="frame" title="Recording format" detail="mm">
          {used.cam.f.map((f) => (
            <PickRow
              key={f.n}
              title={f.n}
              sub={`${mm(f.w)} × ${mm(f.h)} mm`}
              selected={f === used.format}
              onPress={() => choose(used.cam, f)}
            />
          ))}
        </Group>
      ) : null}
      {finder.kits.length > 1 ? (
        <Group icon="bag" title="Your kits">
          {finder.kits.map((k) => (
            <PickRow
              key={k.id}
              title={k.name.trim() || 'Unnamed kit'}
              sub={k.camera.name}
              selected={k.id === kit.id}
              onPress={() => setFinder({ kitId: k.id })}
            />
          ))}
        </Group>
      ) : null}
      <Group icon="camera" title="Change camera">
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: space.sm, paddingVertical: 2 }}
        >
          {MAKES.map((b) => (
            <Chip key={b} label={b} selected={b === make} onPress={() => setMake(b)} />
          ))}
        </ScrollView>
        {CAMERAS.filter((cam) => cam.b === make).map((cam) => (
          <PickRow
            key={cam.m}
            title={cam === GENERIC_CAMERA ? 'Sensor size' : cam.m}
            sub={
              cam.f.length > 1
                ? `${cam.f.length} formats`
                : `${mm(cam.f[0]!.w)} × ${mm(cam.f[0]!.h)} mm`
            }
            selected={cam === used?.cam}
            onPress={() => choose(cam, cam.f[0]!)}
          />
        ))}
      </Group>
      <View style={styles.actions}>
        <SheetAction icon="edit" label="Edit kit" onPress={() => router.push('/finder/kit')} />
        <SheetAction
          icon="search"
          label="Search or enter a sensor size"
          onPress={() => router.push('/finder/camera')}
        />
      </View>
    </>
  );
}
/** A size every crew knows, to compare the chosen format with. */
const SUPER35 = { w: 24.89, h: 18.66 };

function CharacterPanel() {
  const { character } = useFinder();
  const chosen = CHARACTERS.find((x) => x.id === character);
  return (
    <Group icon="aperture" title="How the glass draws">
      <Tiles columns={3}>
        {CHARACTERS.map((x) => (
          <Tile
            key={x.id}
            title={x.name}
            selected={x.id === character}
            onPress={() => setFinder({ character: x.id })}
            art={(color) => <CharacterGlyph id={x.id} color={color} />}
            accessibilityLabel={`${x.name}. ${x.text}`}
          />
        ))}
      </Tiles>
      <Hint>{chosen?.text}</Hint>
      <Hint>
        Simulated and saved in the photo. It shows a type of lens, not a measurement of the lens in
        your kit.
      </Hint>
    </Group>
  );
}

const FRAME_GROUPS = [
  { id: 'cinema', title: 'Cinema', icon: 'film' },
  { id: 'screen', title: 'TV and photo', icon: 'video' },
  { id: 'social', title: 'Social', icon: 'phone' },
] as const;

function FramePanel() {
  const t = useTheme();
  const finder = useFinder();
  const { camera } = activeKit(finder);
  const squeeze = activeLens(finder)?.squeeze ?? 1;
  const own = (camera.w * squeeze) / camera.h;
  const line = FRAME_LINES.find((f) => f.ratio === finder.ratio);
  const used = frameOnSensor(camera, squeeze, finder.ratio);
  return (
    <>
      <View style={[styles.sensor, styles.sensorTop, { backgroundColor: t.raised }]}>
        <SensorGlyph
          sensor={camera}
          used={used}
          width={104}
          height={64}
          color={t.ink}
          muted={t.muted}
        />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[type.headline, { color: t.ink }]}>
            {(finder.ratio ?? own).toFixed(2)}:1
          </Text>
          <Text numberOfLines={2} style={[type.caption, { color: t.muted }]}>
            {line?.use ?? 'Own shape'}
          </Text>
          <Mono style={{ color: t.muted }}>
            {mm(used.w)} × {mm(used.h)} mm
          </Mono>
          <Text style={[type.caption, { color: t.muted }]}>
            {Math.round(used.share * 100)}% of the sensor area
          </Text>
        </View>
      </View>
      {FRAME_GROUPS.map((g) => (
        <Group key={g.id} icon={g.icon} title={g.title}>
          <Tiles columns={3}>
            {FRAME_LINES.filter((f) => f.group === g.id).map((f) => (
              <Tile
                key={f.label}
                title={f.label}
                sub={f.use}
                selected={f.ratio === finder.ratio}
                onPress={() => setFinder({ ratio: f.ratio })}
                art={(color) => <RatioGlyph ratio={f.ratio ?? own} color={color} />}
              />
            ))}
          </Tiles>
        </Group>
      ))}
    </>
  );
}

const STRENGTHS = [
  { id: '0.25', label: '25%' },
  { id: '0.5', label: '50%' },
  { id: '0.75', label: '75%' },
  { id: '1', label: '100%' },
] as const;

function LookPanel() {
  const { look, looks } = useFinder();
  const own = looks.find((l) => l.id === look?.id);
  const strength = look?.strength ?? 1;

  async function add() {
    try {
      const added = await importLook();
      if (added) setFinder({ look: { id: added.id, strength: 1 } });
    } catch (e) {
      Alert.alert(
        'This look could not be added',
        e instanceof LookError ? e.message : 'The file could not be read.',
      );
    }
  }
  const remove = (id: string, name: string) =>
    Alert.alert(`Delete ${name}?`, 'Shots already saved with it keep their look.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteLook(id) },
    ]);
  const tile = (l: { id: string | null; name: string }) => (
    <Tile
      key={l.id ?? 'none'}
      title={l.name}
      selected={l.id === (look?.id ?? null)}
      onPress={() => setFinder({ look: l.id ? { id: l.id, strength } : null })}
      artHeight={34}
      art={() => (
        <View style={styles.swatch}>
          {lookSwatch(l.id).map((color, i) => (
            <View key={i} style={{ flex: 1, backgroundColor: color }} />
          ))}
        </View>
      )}
    />
  );

  return (
    <>
      <Group icon="palette" title="Looks">
        <Tiles columns={2}>{[{ id: null, name: 'No look' }, ...BUILT_IN_LOOKS].map(tile)}</Tiles>
      </Group>
      {look ? (
        <Group icon="filters" title="Strength">
          <Segments
            label="Strength"
            options={STRENGTHS}
            value={String(strength) as (typeof STRENGTHS)[number]['id']}
            onChange={(v) => setFinder({ look: { id: look.id, strength: Number(v) } })}
          />
        </Group>
      ) : null}
      <Group icon="folder" title="Your own">
        {looks.length ? <Tiles columns={2}>{looks.map(tile)}</Tiles> : null}
        <PickRow
          title="Add a .cube file"
          sub="Made for normal (Rec.709) video"
          trailing="add"
          onPress={() => void add()}
        />
        {own ? (
          <PickRow
            title={`Delete ${own.name}`}
            trailing="trash"
            onPress={() => remove(own.id, own.name)}
          />
        ) : null}
      </Group>
    </>
  );
}

const GUIDES: readonly { id: Guide; name: string }[] = [
  { id: 'none', name: 'None' },
  { id: 'thirds', name: 'Thirds' },
  { id: 'golden', name: 'Golden' },
  { id: 'spiral', name: 'Spiral' },
];

function OptionsPanel({ factor }: { factor: number | undefined }) {
  const finder = useFinder();
  const [prefs, setPrefs] = useCameraPrefs();
  return (
    <>
      <Group icon="grid" title="Composition lines">
        <Tiles columns={4}>
          {GUIDES.map((g) => (
            <Tile
              key={g.id}
              title={g.name}
              selected={g.id === finder.guide}
              artHeight={30}
              // A second tap on the spiral turns it into the next corner.
              onPress={() =>
                setFinder(
                  g.id === 'spiral' && finder.guide === 'spiral'
                    ? { spiral: (finder.spiral + 1) % 4 }
                    : { guide: g.id },
                )
              }
              art={(color) => <GuideGlyph guide={g.id} corner={finder.spiral} color={color} />}
            />
          ))}
        </Tiles>
        {finder.guide === 'golden' ? <Hint>Golden ratio: lines at 38% and 62%.</Hint> : null}
        {finder.guide === 'spiral' ? <Hint>Tap Spiral again to turn it.</Hint> : null}
      </Group>
      <Group icon="viewfinder" title="On the image">
        <View style={styles.rows}>
          <ListRow
            icon="cross"
            label="Centre cross"
            on={finder.cross}
            onPress={() => setFinder({ cross: !finder.cross })}
          />
          <ListRow
            icon="safe"
            label="Safe areas"
            on={finder.safeAreas}
            onPress={() => setFinder({ safeAreas: !finder.safeAreas })}
          />
          <ListRow
            icon="level"
            label="Level"
            on={prefs.level}
            onPress={() => setPrefs({ level: !prefs.level })}
          />
          <ListRow
            icon="sun"
            label="Sun path"
            on={prefs.compass}
            onPress={() => setPrefs({ compass: !prefs.compass })}
          />
          <ListRow
            icon="surround"
            label="Show surroundings"
            on={finder.surround}
            onPress={() => setFinder({ surround: !finder.surround })}
          />
        </View>
      </Group>
      <Group icon="camera" title="Shots and phone">
        <View style={styles.rows}>
          <ListRow
            icon="gallery"
            label="Save to camera roll"
            on={finder.cameraRoll}
            onPress={() => setFinder({ cameraRoll: !finder.cameraRoll })}
          />
        </View>
      </Group>
      <SheetAction
        icon="ruler"
        label="Calibrate this phone"
        value={factor ? 'Done' : undefined}
        onPress={() => router.push('/finder/calibrate')}
      />
      <View style={{ paddingHorizontal: space.lg }}>
        <Hint>
          Framing follows the camera and lens data. Depth of field is the phone’s, and lens
          character is simulated.
        </Hint>
      </View>
    </>
  );
}

function Title({ children }: { children: string }) {
  return (
    <View style={{ paddingHorizontal: space.xl, paddingVertical: space.sm }}>
      <Heading>{children}</Heading>
    </View>
  );
}

const styles = StyleSheet.create({
  side: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    borderTopLeftRadius: 24,
    borderBottomLeftRadius: 24,
    overflow: 'hidden',
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderColor: c.panelEdge,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: space.lg + space.xs,
    paddingRight: space.sm,
    paddingTop: space.sm,
  },
  focal: {
    width: FOCAL - space.sm,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The rows bring their own side padding.
  rows: { marginHorizontal: -space.sm },
  actions: { paddingTop: space.md },
  sensor: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    padding: space.md,
    borderRadius: 12,
  },
  sensorTop: { marginHorizontal: space.lg, marginTop: space.md },
  swatch: {
    flexDirection: 'row',
    alignSelf: 'stretch',
    height: 34,
    borderRadius: 8,
    overflow: 'hidden',
  },
});
