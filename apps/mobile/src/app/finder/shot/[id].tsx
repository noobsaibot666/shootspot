import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { saveToCameraRoll } from '../../../finder/camera-roll';
import { shotFacts } from '../../../finder/describe';
import { shareShot } from '../../../finder/export';
import { ShotImage } from '../../../finder/shot-image';
import { deleteShot, moveShot, shotPhoto, updateShot, useShots } from '../../../finder/shots';
import { font, space, type, useTheme } from '../../../theme/tokens';
import { Field, ListRow, Row, Sheet, SheetAction } from '../../../ui';

/** One shot: the frame, what it was planned with, and the member's own title and note. */
export default function ShotScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const { id } = useLocalSearchParams<{ id: string }>();
  const state = useShots();
  const shot = state.shots[id];
  const list = state.lists.find((l) => l.shotIds.includes(id));
  const [moving, setMoving] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!shot || !list) return <Stack.Screen options={{ title: 'Shot' }} />;

  async function exportImage() {
    if (busy) return;
    setBusy(true);
    try {
      await shareShot(shot!, list!.shotIds.indexOf(id) + 1);
    } catch {
      Alert.alert('The image could not be exported', 'Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function copyToCameraRoll() {
    const result = await saveToCameraRoll(shotPhoto(id).uri);
    if (result === 'saved') return Alert.alert('Saved to camera roll');
    if (result === 'failed') return Alert.alert('The photo could not be saved', 'Try again.');
    Alert.alert('Photo access is off', 'Allow ShootSpot to add photos in Settings.', [
      { text: 'Not now', style: 'cancel' },
      { text: 'Open Settings', onPress: () => void Linking.openSettings() },
    ]);
  }

  return (
    <ScrollView
      style={{ backgroundColor: t.canvas }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={{
        paddingBottom: 80,
        gap: space.lg,
        paddingLeft: insets.left,
        paddingRight: insets.right,
      }}
    >
      <Stack.Screen options={{ title: `Shot ${list.shotIds.indexOf(id) + 1}` }} />
      {/* Held sideways, the whole frame stays visible. */}
      <ShotImage
        shot={shot}
        style={{
          alignSelf: 'center',
          width: Math.min(win.width - insets.left - insets.right, win.height * 0.7 * shot.aspect),
        }}
      />
      <View style={{ paddingHorizontal: space.lg, gap: space.lg }}>
        <Field
          label="Title"
          value={shot.title}
          placeholder="Wide, from the doorway"
          maxLength={80}
          onChangeText={(title) => updateShot(id, { title })}
        />
        <Field
          label="Note"
          value={shot.note}
          multiline
          maxLength={1000}
          style={{ minHeight: 96, paddingTop: space.md, textAlignVertical: 'top' }}
          onChangeText={(note) => updateShot(id, { note })}
        />
        <View style={{ gap: space.sm }}>
          {shotFacts(shot).map(([label, value, mono]) => (
            <Row key={label} style={{ alignItems: 'flex-start' }}>
              <Text style={[type.body, { color: t.muted, width: 124 }]}>{label}</Text>
              <Text
                selectable
                style={[
                  type.body,
                  { color: t.ink, flex: 1 },
                  mono ? { fontFamily: font.mono, fontSize: 13 } : null,
                ]}
              >
                {value}
              </Text>
            </Row>
          ))}
        </View>
      </View>
      <View>
        <ListRow
          icon="download"
          label="Save to camera roll"
          onPress={() => void copyToCameraRoll()}
        />
        <ListRow
          icon="share"
          label="Export image with lens data"
          value={busy ? 'Preparing…' : undefined}
          onPress={() => void exportImage()}
        />
        <ListRow
          icon="folder"
          label="Move to another list"
          value={list.name}
          onPress={() =>
            state.lists.length > 1
              ? setMoving(true)
              : Alert.alert(
                  'There is no other list yet',
                  'Create one in the Viewfinder tab, then move the shot there.',
                )
          }
        />
        <ListRow
          icon="trash"
          label="Delete shot"
          danger
          onPress={() =>
            Alert.alert('Delete this shot?', 'It cannot be recovered.', [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Delete',
                style: 'destructive',
                onPress: () => {
                  router.back();
                  deleteShot(id);
                },
              },
            ])
          }
        />
      </View>
      <Sheet visible={moving} onClose={() => setMoving(false)}>
        {state.lists
          .filter((l) => l.id !== list.id)
          .map((l) => (
            <SheetAction
              key={l.id}
              icon="folder"
              label={l.name}
              onPress={() => moveShot(id, l.id)}
            />
          ))}
      </Sheet>
    </ScrollView>
  );
}
