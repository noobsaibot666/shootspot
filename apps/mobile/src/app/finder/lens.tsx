import { LENSES, type LensSeries } from '@shootspot/shared/gear';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SearchField, matches } from '../../finder/search';
import {
  activeKit,
  lensRange,
  lensesOf,
  mm,
  parseNumber,
  updateKit,
  useFinder,
  type KitLens,
} from '../../finder/store';
import { space, useTheme } from '../../theme/tokens';
import { Body, Button, Chip, Field, Heading, ListRow, Row } from '../../ui';
import { Icon } from '../../ui/icon';

const SQUEEZES = [1, 1.3, 1.33, 1.5, 1.6, 1.8, 2];

/** Add lens sets to the kit, or a lens of your own. */
export default function LensPicker() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const kit = activeKit(useFinder());
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<'all' | 'spherical' | 'anamorphic' | 'zoom'>('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [squeeze, setSqueeze] = useState(1);

  const found = useMemo(
    () =>
      LENSES.filter((s: LensSeries) => {
        if (kind === 'spherical' && (s.squeeze ?? 1) > 1) return false;
        if (kind === 'anamorphic' && (s.squeeze ?? 1) === 1) return false;
        if (kind === 'zoom' && !s.zoom) return false;
        return matches(query, `${s.b} ${s.n}`);
      }).flatMap(lensesOf),
    [query, kind],
  );

  function toggle(lens: KitLens) {
    const has = kit.lenses.some((l) => l.id === lens.id);
    updateKit(kit.id, {
      lenses: has ? kit.lenses.filter((l) => l.id !== lens.id) : [...kit.lenses, lens],
    });
  }

  const wide = parseNumber(from);
  const tele = to.trim() ? parseNumber(to) : wide;
  const customOk = !!wide && !!tele && wide >= 2 && tele <= 2000 && tele >= wide;

  function addCustom() {
    const zoom = tele! > wide!;
    const label = zoom ? `${mm(wide!)}–${mm(tele!)} mm` : `${mm(wide!)} mm`;
    const id = `custom-${wide}-${tele}-${squeeze}`;
    if (!kit.lenses.some((l) => l.id === id)) {
      toggle({
        id,
        name: `Custom ${label}`,
        squeeze,
        ...(zoom ? { zoom: [wide!, tele!] } : { all: [wide!], mm: [wide!] }),
      });
    }
    router.back();
  }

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
      extraData={kit}
      keyExtractor={(l) => l.id}
      ListHeaderComponent={
        <View>
          <SearchField value={query} onChange={setQuery} placeholder="Search lenses" />
          <Row wrap style={{ paddingHorizontal: space.lg, paddingBottom: space.sm }}>
            {(['all', 'spherical', 'anamorphic', 'zoom'] as const).map((k) => (
              <Chip
                key={k}
                label={
                  { all: 'All', spherical: 'Spherical', anamorphic: 'Anamorphic', zoom: 'Zooms' }[k]
                }
                selected={kind === k}
                onPress={() => setKind(k)}
              />
            ))}
          </Row>
        </View>
      }
      ListEmptyComponent={
        <View style={{ paddingHorizontal: space.lg }}>
          <Body muted>No lens with that name. Enter its focal length below.</Body>
        </View>
      }
      renderItem={({ item: l }) => {
        const on = kit.lenses.some((x) => x.id === l.id);
        return (
          <ListRow
            label={l.name}
            value={[l.squeeze > 1 ? `${l.squeeze}×` : null, l.zoom ? null : lensRange(l)]
              .filter(Boolean)
              .join('  ')}
            mono
            trailing={
              <Icon name={on ? 'done.fill' : 'add'} size={20} color={on ? t.ink : t.muted} />
            }
            onPress={() => toggle(l)}
          />
        );
      }}
      ListFooterComponent={
        <View style={{ padding: space.lg, gap: space.md }}>
          <Heading>Your own lens</Heading>
          <Row>
            <View style={{ flex: 1 }}>
              <Field
                label="Focal length (mm)"
                value={from}
                onChangeText={setFrom}
                keyboardType="decimal-pad"
                placeholder="35"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="To (zooms only)"
                value={to}
                onChangeText={setTo}
                keyboardType="decimal-pad"
                placeholder="70"
              />
            </View>
          </Row>
          <Row wrap>
            {SQUEEZES.map((s) => (
              <Chip
                key={s}
                label={s === 1 ? 'Spherical' : `${s}×`}
                selected={squeeze === s}
                onPress={() => setSqueeze(s)}
              />
            ))}
          </Row>
          <Button label="Add this lens" kind="secondary" disabled={!customOk} onPress={addCustom} />
        </View>
      }
    />
  );
}
