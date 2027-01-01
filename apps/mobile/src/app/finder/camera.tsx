import { CAMERAS, GENERIC_CAMERA, type GearCamera } from '@shootspot/shared/gear';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SearchField, matches } from '../../finder/search';
import {
  activeKit,
  cameraOf,
  mm,
  parseNumber,
  updateKit,
  useFinder,
  type KitCamera,
} from '../../finder/store';
import { space, type, useTheme } from '../../theme/tokens';
import { Body, Button, Field, ListRow, Row } from '../../ui';
import { Icon } from '../../ui/icon';

const key = (cam: GearCamera) => `${cam.b} ${cam.m}`;
const inUse = (camera: KitCamera) => CAMERAS.find((cam) => key(cam) === camera.name);

/** Pick a camera, then its recording format; or type a sensor size. */
export default function CameraPicker() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const kit = activeKit(useFinder());
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string | null>(() => key(inUse(kit.camera) ?? GENERIC_CAMERA));
  const [w, setW] = useState('');
  const [h, setH] = useState('');

  const found = useMemo(() => {
    if (query.trim()) return CAMERAS.filter((cam) => matches(query, key(cam)));
    // The camera in use comes first, so changing its recording format takes one tap.
    const own = inUse(kit.camera);
    return own ? [own, ...CAMERAS.filter((cam) => cam !== own)] : CAMERAS;
  }, [query, kit.camera]);

  function choose(camera: KitCamera) {
    updateKit(kit.id, { camera });
    router.back();
  }

  const width = parseNumber(w);
  const height = parseNumber(h);
  const customOk =
    !!width && !!height && width >= 2 && width <= 100 && height >= 1 && height <= 100;

  return (
    <FlatList
      style={{ backgroundColor: t.canvas }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={{
        paddingBottom: 60,
        paddingLeft: insets.left,
        paddingRight: insets.right,
      }}
      data={found}
      extraData={open}
      keyExtractor={key}
      ListHeaderComponent={
        <SearchField value={query} onChange={setQuery} placeholder="Search cameras" />
      }
      renderItem={({ item: cam }) => {
        const id = key(cam);
        const expanded = open === id;
        return (
          <View>
            <ListRow
              label={cam === GENERIC_CAMERA ? 'Sensor size' : id}
              trailing={<Icon name={expanded ? 'up' : 'down'} size={16} color={t.muted} />}
              onPress={() => setOpen(expanded ? null : id)}
            />
            {expanded
              ? cam.f.map((f) => {
                  const next = cameraOf(cam, f);
                  const on = kit.camera.name === next.name && kit.camera.format === next.format;
                  return (
                    <ListRow
                      key={f.n}
                      label={f.n}
                      value={`${mm(f.w)} × ${mm(f.h)}`}
                      mono
                      selected={on}
                      onPress={() => choose(next)}
                    />
                  );
                })
              : null}
          </View>
        );
      }}
      ListFooterComponent={
        <View style={{ padding: space.lg, gap: space.md }}>
          {found.length === 0 ? (
            <Body muted>No camera with that name. Enter its sensor size below.</Body>
          ) : null}
          <Text style={[type.headline, { color: t.ink }]}>Your own sensor size</Text>
          <Row>
            <View style={{ flex: 1 }}>
              <Field
                label="Width (mm)"
                value={w}
                onChangeText={setW}
                keyboardType="decimal-pad"
                placeholder="36"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Height (mm)"
                value={h}
                onChangeText={setH}
                keyboardType="decimal-pad"
                placeholder="24"
              />
            </View>
          </Row>
          <Button
            label="Use this size"
            kind="secondary"
            disabled={!customOk}
            onPress={() =>
              choose({
                name: 'Custom sensor',
                format: `${mm(width!)} × ${mm(height!)} mm`,
                w: width!,
                h: height!,
              })
            }
          />
        </View>
      }
    />
  );
}
