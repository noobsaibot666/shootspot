import { router } from 'expo-router';
import { Alert, Text, View } from 'react-native';
import {
  activeKit,
  getFinder,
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
  IconButton,
  Label,
  ListRow,
  Mono,
  Row,
  Screen,
} from '../../ui';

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
        label="Kit name"
        value={kit.name}
        maxLength={40}
        onChangeText={(name) => updateKit(kit.id, { name })}
      />

      <View style={{ gap: space.sm }}>
        <Label>Camera</Label>
        <Card style={{ padding: 0 }}>
          <ListRow label={kit.camera.name} onPress={() => router.push('/finder/camera')} />
        </Card>
        <Mono style={{ color: t.muted }}>
          {kit.camera.format} · {mm(kit.camera.w)} × {mm(kit.camera.h)} mm
        </Mono>
        {kit.camera.assumed ? (
          <Text style={[type.caption, { color: t.muted }]}>
            Full sensor width assumed. A cropped recording mode frames tighter.
          </Text>
        ) : null}
      </View>

      <View style={{ gap: space.sm }}>
        <Label>Lenses</Label>
        {kit.lenses.length === 0 ? <Body muted>Add a lens set to start framing.</Body> : null}
        {kit.lenses.map((l) => (
          <Card key={l.id} style={{ gap: space.sm }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <View style={{ flex: 1 }}>
                <Text style={[type.bodyStrong, { color: t.ink }]}>{l.name}</Text>
                <Text style={[type.caption, { color: t.muted }]}>
                  {l.squeeze > 1 ? `Anamorphic ${l.squeeze}×` : 'Spherical'}
                  {l.zoom ? ` · ${mm(l.zoom[0])}–${mm(l.zoom[1])} mm zoom` : ''}
                </Text>
              </View>
              <IconButton
                icon="remove"
                label={`Remove ${l.name}`}
                onPress={() =>
                  updateKit(kit.id, { lenses: kit.lenses.filter((x) => x.id !== l.id) })
                }
              />
            </Row>
            {l.all && l.all.length > 1 ? (
              <Row wrap>
                {l.all.map((v) => (
                  <Chip
                    key={v}
                    label={`${mm(v)} mm`}
                    selected={l.mm!.includes(v)}
                    onPress={() => toggleFocal(l, v)}
                  />
                ))}
              </Row>
            ) : null}
          </Card>
        ))}
        <Button
          label="Add lenses"
          icon="add"
          kind="secondary"
          onPress={() => router.push('/finder/lens')}
        />
      </View>

      {finder.kits.length > 1 ? (
        <Button label="Delete this kit" kind="ghost" onPress={removeKit} />
      ) : null}
    </Screen>
  );
}
