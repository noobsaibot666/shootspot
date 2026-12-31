import { BUILT_IN_LOOKS, CHARACTERS, FRAME_LINES, LENSES, LookError } from '@shootspot/shared/gear';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useCameraPrefs } from '../capture/camera-ui';
import { camera as c, space, type, useTheme } from '../theme/tokens';
import { Chip, Heading, IconButton, Label, ListRow, Sheet, SheetAction, SheetScope } from '../ui';
import { Icon } from '../ui/icon';
import { deleteLook, importLook } from './looks';
import {
  activeKit,
  activeLens,
  lensRange,
  lensType,
  lensesOf,
  mm,
  mountLens,
  setFinder,
  useFinder,
  type KitLens,
} from './store';

export type PanelName = 'lens' | 'character' | 'look' | 'frame' | 'options';

const TITLES: Record<PanelName, string> = {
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
    name === 'lens' ? (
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
        <ScrollView style={{ maxHeight: props.maxHeight }}>{body}</ScrollView>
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
          { backgroundColor: t.surface, width: 340 + props.edge.right },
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

/** About one focal length chip with its gap: the row opens near the one in use. */
const FOCAL_CHIP = 84;

function LensPanel() {
  const finder = useFinder();
  const kit = activeKit(finder);
  const lens = activeLens(finder);
  const [anamorphic, setAnamorphic] = useState((lens?.squeeze ?? 1) > 1);
  const [zoom, setZoom] = useState(!!lens?.zoom);
  // The kit first, then everything else of this type; a tap puts it on the camera.
  const sets = useMemo(() => {
    const fits = (l: KitLens) => l.squeeze > 1 === anamorphic && !!l.zoom === zoom;
    const own = kit.lenses.filter(fits);
    const ids = new Set(kit.lenses.map((l) => l.id));
    return { own, more: LENSES.flatMap(lensesOf).filter((l) => fits(l) && !ids.has(l.id)) };
  }, [kit.lenses, anamorphic, zoom]);
  const focals = lens ? focalsOf(lens) : [];
  const row = (l: KitLens) => (
    <ListRow
      key={l.id}
      label={l.name}
      value={[l.squeeze > 1 ? `${l.squeeze}×` : null, l.zoom ? null : lensRange(l)]
        .filter(Boolean)
        .join('  ')}
      mono
      selected={l.id === lens?.id}
      onPress={() => mountLens(l)}
    />
  );
  return (
    <>
      <Section title="Lens type">
        <View style={styles.chips}>
          <Chip label="Spherical" selected={!anamorphic} onPress={() => setAnamorphic(false)} />
          <Chip label="Anamorphic" selected={anamorphic} onPress={() => setAnamorphic(true)} />
          <View style={styles.gap} />
          <Chip label="Primes" selected={!zoom} onPress={() => setZoom(false)} />
          <Chip label="Zooms" selected={zoom} onPress={() => setZoom(true)} />
        </View>
      </Section>
      {lens ? (
        <Section title={`${lens.name} · ${lensRange(lens)}`}>
          <ScrollView
            key={lens.id}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentOffset={{ x: Math.max(0, focals.indexOf(finder.focal) - 1) * FOCAL_CHIP, y: 0 }}
            contentContainerStyle={[styles.chips, { flexWrap: 'nowrap' }]}
          >
            {focals.map((v) => (
              <Chip
                key={v}
                label={`${mm(v)} mm`}
                selected={v === finder.focal}
                onPress={() => setFinder({ focal: v })}
              />
            ))}
          </ScrollView>
        </Section>
      ) : null}
      {sets.own.length ? (
        <Section title="In your kit">
          <View style={styles.rows}>{sets.own.map(row)}</View>
        </Section>
      ) : null}
      <Section title={sets.own.length ? 'More lenses' : 'Lenses'}>
        <View style={styles.rows}>
          {sets.more.length ? (
            sets.more.map(row)
          ) : (
            <Text style={styles.text}>No others of this type in the list.</Text>
          )}
        </View>
      </Section>
      <SheetAction
        icon="add"
        label="Edit kit or add your own lens"
        onPress={() => router.push('/finder/kit')}
      />
    </>
  );
}

function CharacterPanel() {
  const t = useTheme();
  const { character } = useFinder();
  return (
    <>
      {CHARACTERS.map((x) => {
        const on = x.id === character;
        return (
          <Pressable
            key={x.id}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${x.name}. ${x.text}`}
            onPress={() => setFinder({ character: x.id })}
            style={({ pressed }) => [styles.character, pressed && { opacity: 0.6 }]}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[type.bodyStrong, { color: t.ink }]}>{x.name}</Text>
              <Text style={[type.caption, { color: t.muted }]}>{x.text}</Text>
            </View>
            {on ? <Icon name="done.fill" size={20} color={t.ink} /> : null}
          </Pressable>
        );
      })}
      <Text style={styles.disclaimer}>
        Simulated and saved in the photo. It shows a type of lens, not a measurement of the lens in
        your kit.
      </Text>
    </>
  );
}

function FramePanel() {
  const { ratio } = useFinder();
  return (
    <>
      <View style={styles.chips}>
        {FRAME_LINES.map((f) => (
          <Chip
            key={f.label}
            label={f.label}
            selected={f.ratio === ratio}
            onPress={() => setFinder({ ratio: f.ratio })}
          />
        ))}
      </View>
      <Text style={styles.disclaimer}>Full shows the whole recording format.</Text>
    </>
  );
}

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

  return (
    <>
      <View style={styles.chips}>
        {[{ id: null, name: 'No look' }, ...looks, ...BUILT_IN_LOOKS].map((l) => (
          <Chip
            key={l.id ?? 'none'}
            label={l.name}
            selected={l.id === (look?.id ?? null)}
            onPress={() => setFinder({ look: l.id ? { id: l.id, strength } : null })}
          />
        ))}
      </View>
      {look ? (
        <Section title="Strength">
          <View style={styles.chips}>
            {[0.25, 0.5, 0.75, 1].map((v) => (
              <Chip
                key={v}
                label={`${v * 100}%`}
                selected={strength === v}
                onPress={() => setFinder({ look: { id: look.id, strength: v } })}
              />
            ))}
          </View>
        </Section>
      ) : null}
      {own ? (
        <SheetAction
          icon="trash"
          label={`Delete ${own.name}`}
          onPress={() => remove(own.id, own.name)}
        />
      ) : null}
      <SheetAction icon="add" label="Add a .cube file" onPress={() => void add()} />
      <Text style={styles.disclaimer}>
        Use looks made for normal (Rec.709) video. Tables made for log footage look too strong here.
      </Text>
    </>
  );
}

function OptionsPanel({ factor }: { factor: number | undefined }) {
  const finder = useFinder();
  const [prefs, setPrefs] = useCameraPrefs();
  return (
    <>
      <View style={styles.rows}>
        <ListRow
          label="Save to camera roll"
          on={finder.cameraRoll}
          onPress={() => setFinder({ cameraRoll: !finder.cameraRoll })}
        />
        <ListRow
          label="Show surroundings"
          on={finder.surround}
          onPress={() => setFinder({ surround: !finder.surround })}
        />
        <ListRow label="Grid" on={prefs.grid} onPress={() => setPrefs({ grid: !prefs.grid })} />
        <ListRow
          label="Safe areas"
          on={finder.safeAreas}
          onPress={() => setFinder({ safeAreas: !finder.safeAreas })}
        />
        <ListRow label="Level" on={prefs.level} onPress={() => setPrefs({ level: !prefs.level })} />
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
        Framing follows the camera and lens data. Depth of field is the phone’s, and lens character
        is simulated.
      </Text>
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

function Section(props: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ paddingTop: space.md }}>
      <View style={{ paddingHorizontal: space.xl }}>
        <Label>{props.title}</Label>
      </View>
      {props.children}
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
    paddingLeft: space.xl,
    paddingRight: space.sm,
    paddingTop: space.sm,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.xl,
    paddingVertical: space.sm,
  },
  gap: { width: space.sm },
  rows: { paddingHorizontal: space.sm },
  character: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.xl,
    paddingVertical: space.md,
  },
  text: { ...type.caption, color: '#8C8C8C', paddingHorizontal: space.lg, paddingTop: space.sm },
  disclaimer: {
    ...type.caption,
    color: '#8C8C8C',
    paddingHorizontal: space.xl,
    paddingTop: space.sm,
  },
});
