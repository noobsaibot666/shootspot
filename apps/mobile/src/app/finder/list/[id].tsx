import { Stack, router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useState } from 'react';
import { Alert, FlatList, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { focalText } from '../../../finder/describe';
import { shareShotList } from '../../../finder/export';
import { ShotImage } from '../../../finder/shot-image';
import {
  deleteList,
  deleteShot,
  setCurrentList,
  updateList,
  useShots,
} from '../../../finder/shots';
import { radius, space, type, useTheme } from '../../../theme/tokens';
import { Body, Button, Field, IconButton, Row, Tap } from '../../../ui';

/** A shot list: numbered shots in shooting order. */
export default function ShotListScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  // Held sideways there is room for two, and each frame still fits the height.
  const columns = win.width > win.height ? 2 : 1;
  const { id } = useLocalSearchParams<{ id: string }>();
  const state = useShots();
  const list = state.lists.find((l) => l.id === id);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const navigation = useNavigation();

  if (!list) return <Stack.Screen options={{ title: 'Shot list' }} />;
  const shots = list.shotIds.flatMap((x) => state.shots[x] ?? []);

  /** New shots go here from now on. Returns to an open viewfinder instead of starting a second. */
  function openViewfinder() {
    setCurrentList(list!.id);
    const open = navigation.getState()?.routes.some((r) => r.name === 'finder/live');
    if (open) router.dismissTo('/finder/live');
    else router.push('/finder/live');
  }

  function move(index: number, delta: -1 | 1) {
    const next = [...list!.shotIds];
    const [moved] = next.splice(index, 1);
    next.splice(index + delta, 0, moved!);
    updateList(list!.id, { shotIds: next });
  }

  async function exportPdf() {
    setBusy(true);
    try {
      await shareShotList(list!, shots);
    } catch {
      Alert.alert('The PDF could not be made', 'Try again, or with fewer shots in the list.');
    } finally {
      setBusy(false);
    }
  }

  const confirm = (title: string, message: string, run: () => void) =>
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: run },
    ]);

  return (
    <>
      <Stack.Screen
        options={{
          title: list.name,
          headerRight: () => (
            <Pressable
              accessibilityRole="button"
              hitSlop={12}
              onPress={() => setEditing((e) => !e)}
            >
              <Text style={{ color: t.ink, fontSize: 16, fontWeight: '600' }}>
                {editing ? 'Done' : 'Edit'}
              </Text>
            </Pressable>
          ),
        }}
      />
      <FlatList
        key={columns}
        numColumns={columns}
        columnWrapperStyle={columns > 1 ? { gap: space.lg } : undefined}
        style={{ backgroundColor: t.canvas }}
        contentContainerStyle={{
          padding: space.lg,
          paddingLeft: space.lg + insets.left,
          paddingRight: space.lg + insets.right,
          gap: space.lg,
          paddingBottom: 80,
        }}
        keyboardShouldPersistTaps="handled"
        data={shots}
        keyExtractor={(s) => s.id}
        extraData={editing}
        ListHeaderComponent={
          <View style={{ gap: space.md }}>
            {editing ? (
              <Field
                label="List name"
                value={list.name}
                maxLength={60}
                onChangeText={(name) => updateList(list.id, { name })}
              />
            ) : null}
            <Row wrap>
              <Button
                label="Open viewfinder"
                icon="viewfinder"
                size="small"
                onPress={openViewfinder}
              />
              {shots.length ? (
                <Button
                  label="Shot list as PDF"
                  icon="share"
                  kind="secondary"
                  size="small"
                  busy={busy}
                  onPress={() => void exportPdf()}
                />
              ) : null}
            </Row>
          </View>
        }
        ListEmptyComponent={
          <Body muted>No shots yet. Open the viewfinder from here to add shots to this list.</Body>
        }
        renderItem={({ item: s, index }) => (
          <Tap
            accessibilityRole="button"
            accessibilityLabel={`Shot ${index + 1}: ${s.title || focalText(s)}`}
            onPress={() => router.push(`/finder/shot/${s.id}`)}
            scaleTo={0.98}
            style={{
              gap: space.sm,
              flex: 1,
              maxWidth:
                columns > 1
                  ? (win.width - insets.left - insets.right - 3 * space.lg) / 2
                  : undefined,
            }}
          >
            <ShotImage shot={s} style={{ borderRadius: radius.tile }} />
            <Row>
              <Text style={[type.headline, { color: t.muted, minWidth: 28 }]}>{index + 1}</Text>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={[type.bodyStrong, { color: t.ink }]}>
                  {s.title || focalText(s)}
                </Text>
                <Text numberOfLines={1} style={[type.caption, { color: t.muted }]}>
                  {[s.title ? focalText(s) : null, s.camera].filter(Boolean).join(' · ')}
                </Text>
              </View>
              {editing ? (
                <Row style={{ gap: 0 }}>
                  {index > 0 ? (
                    <IconButton icon="up" label="Move up" onPress={() => move(index, -1)} />
                  ) : null}
                  {index < shots.length - 1 ? (
                    <IconButton icon="down" label="Move down" onPress={() => move(index, 1)} />
                  ) : null}
                  <IconButton
                    icon="trash"
                    label="Delete shot"
                    onPress={() =>
                      confirm('Delete this shot?', 'It cannot be recovered.', () =>
                        deleteShot(s.id),
                      )
                    }
                  />
                </Row>
              ) : null}
            </Row>
          </Tap>
        )}
        ListFooterComponent={
          editing ? (
            <Button
              label="Delete list"
              kind="ghost"
              onPress={() =>
                confirm(
                  `Delete ${list.name}?`,
                  shots.length ? 'Its shots are deleted too.' : 'The list is empty.',
                  () => {
                    router.back();
                    deleteList(list.id);
                  },
                )
              }
            />
          ) : undefined
        }
      />
    </>
  );
}
