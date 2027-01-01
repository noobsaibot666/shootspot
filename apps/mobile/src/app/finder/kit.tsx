import { router } from 'expo-router';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { GlassGlyph, SensorGlyph } from '../../finder/glyphs';
import {
  activeKit,
  getFinder,
  lensRange,
  lensType,
  mm,
  newKit,
  setFinder,
  updateKit,
  useFinder,
  type KitLens,
} from '../../finder/store';
import { space, type, useTheme } from '../../theme/tokens';
import {
  Body,
  Button,
  Card,
  Chip,
  Field,
  Heading,
  IconButton,
  Mono,
  Row,
  Screen,
  Tap,
} from '../../ui';
import { Icon, type IconName } from '../../ui/icon';

/** The kit in use: its camera, its lenses, and switching between saved kits. */
export default function KitScreen() {
  const t = useTheme();
  const finder = useFinder();
  const kit = activeKit(finder);

  const setLens = (id: string, patch: Partial<KitLens>) =>
    updateKit(kit.id, { lenses: kit.lenses.map((l) => (l.id === id ? { ...l, ...patch } : l)) });

  function toggleFocal(lens: KitLens, v: number) {
    const has = lens.mm!.includes(v);
    // A set keeps at least one lens; remove the whole set instead.
    if (has && lens.mm!.length === 1) return;
    setLens(lens.id, {
      mm: has ? lens.mm!.filter((x) => x !== v) : [...lens.mm!, v].sort((a, b) => a - b),
    });
  }

  function addKit() {
    // Starts as a copy: the usual change is another camera with the same lenses.
    const k = {
      ...newKit(`Kit ${finder.kits.length + 1}`),
      camera: kit.camera,
      lenses: kit.lenses,
    };
    setFinder({ kits: [...finder.kits, k], kitId: k.id });
  }

  function removeKit() {
    Alert.alert(`Delete ${kit.name || 'this kit'}?`, 'Shots taken with it stay.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          const kits = getFinder().kits.filter((k) => k.id !== kit.id);
          setFinder({ kits, kitId: kits[0]!.id });
        },
      },
    ]);
  }

  return (
    <Screen scroll>
      <Section icon="bag" title="Kit">
        <Row wrap>
          {finder.kits.map((k) => (
            <Chip
              key={k.id}
              label={k.name || 'Unnamed kit'}
              selected={k.id === kit.id}
              onPress={() => setFinder({ kitId: k.id })}
            />
          ))}
          <Button label="New kit" icon="add" kind="ghost" size="small" onPress={addKit} />
        </Row>
        <Field
          label="Name"
          value={kit.name}
          maxLength={40}
          onChangeText={(name) => updateKit(kit.id, { name })}
        />
      </Section>

      <Section icon="video" title="Camera">
        <Card style={{ gap: space.md }}>
          <Tap
            accessibilityRole="button"
            accessibilityLabel={`Camera: ${kit.camera.name}, ${kit.camera.format}. Change`}
            onPress={() => router.push('/finder/camera')}
            scaleTo={0.98}
            style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}
          >
            <View style={[styles.art, { backgroundColor: t.raised }]}>
              <SensorGlyph
                sensor={kit.camera}
                width={60}
                height={42}
                color={t.ink}
                muted={t.muted}
              />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[type.headline, { color: t.ink }]}>{kit.camera.name}</Text>
              <Text style={[type.caption, { color: t.muted }]}>{kit.camera.format}</Text>
              <Mono style={{ color: t.muted }}>
                {mm(kit.camera.w)} × {mm(kit.camera.h)} mm
              </Mono>
            </View>
            <Icon name="forward" size={18} color={t.muted} />
          </Tap>
          {kit.camera.assumed ? (
            <Text style={[type.caption, { color: t.muted }]}>
              Full sensor width assumed. A cropped recording mode frames tighter.
            </Text>
          ) : null}
        </Card>
      </Section>

      <Section
        icon="aperture"
        title="Lenses"
        detail={kit.lenses.length ? String(kit.lenses.length) : undefined}
      >
        {kit.lenses.length === 0 ? <Body muted>Add a lens set to start framing.</Body> : null}
        {kit.lenses.map((l) => (
          <Card key={l.id} style={{ gap: space.md }}>
            <Row style={{ gap: space.lg }}>
              <View style={[styles.art, { backgroundColor: t.raised }]}>
                <GlassGlyph anamorphic={l.squeeze > 1} color={t.ink} size={36} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[type.headline, { color: t.ink }]}>{l.name}</Text>
                <Text style={[type.caption, { color: t.muted }]}>{lensType(l)}</Text>
                <Mono style={{ color: t.muted }}>{lensRange(l)}</Mono>
              </View>
              <IconButton
                icon="trash"
                label={`Remove ${l.name}`}
                onPress={() =>
                  updateKit(kit.id, { lenses: kit.lenses.filter((x) => x.id !== l.id) })
                }
              />
            </Row>
            {l.all && l.all.length > 1 ? (
              <View style={{ gap: space.sm }}>
                <Text style={[type.caption, { color: t.muted }]}>Packed, in mm</Text>
                <Row wrap>
                  {l.all.map((v) => (
                    <Chip
                      key={v}
                      label={mm(v)}
                      selected={l.mm!.includes(v)}
                      onPress={() => toggleFocal(l, v)}
                    />
                  ))}
                </Row>
              </View>
            ) : null}
          </Card>
        ))}
        <Button
          label="Add lenses"
          icon="add"
          kind="secondary"
          onPress={() => router.push('/finder/lens')}
        />
      </Section>

      {finder.kits.length > 1 ? (
        <Button label="Delete this kit" icon="trash" kind="ghost" onPress={removeKit} />
      ) : null}
    </Screen>
  );
}

function Section(props: {
  icon: IconName;
  title: string;
  detail?: string;
  children: React.ReactNode;
}) {
  const t = useTheme();
  return (
    <View style={{ gap: space.md }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.sm,
          paddingTop: space.md,
          borderTopWidth: 1,
          borderColor: t.divider,
        }}
      >
        <Icon name={props.icon} size={22} color={t.ink} />
        <View style={{ flex: 1 }}>
          <Heading>{props.title}</Heading>
        </View>
        {props.detail ? <Text style={[type.body, { color: t.muted }]}>{props.detail}</Text> : null}
      </View>
      {props.children}
    </View>
  );
}

const styles = StyleSheet.create({
  art: { width: 72, height: 56, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
