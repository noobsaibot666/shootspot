import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ShotImage } from '../../finder/shot-image';
import { addList, useShots } from '../../finder/shots';
import { activeKit, useFinder } from '../../finder/store';
import { radius, space, type, useTheme } from '../../theme/tokens';
import { Body, Button, Field, Heading, ListRow, Row, Tap, Title } from '../../ui';
import { useChromeScroll } from '../../ui/chrome';

/** Viewfinder tab (D-46): the kit in use, the way into the live viewfinder, and shot lists. */
export default function ViewfinderTab() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const onScroll = useChromeScroll();
  const kit = activeKit(useFinder());
  const { lists, shots } = useShots();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');

  function create() {
    if (!name.trim()) return;
    const id = addList(name.trim());
    setName('');
    setAdding(false);
    router.push(`/finder/list/${id}`);
  }

  return (
    <Animated.ScrollView
      onScroll={onScroll}
      scrollEventThrottle={16}
      keyboardShouldPersistTaps="handled"
      style={{ flex: 1, backgroundColor: t.canvas }}
      contentContainerStyle={{
        paddingTop: insets.top + space.lg,
        paddingBottom: insets.bottom + 120,
        gap: space.xl,
      }}
    >
      <View style={{ paddingHorizontal: space.lg, gap: space.lg }}>
        <Title sub="See how a camera and lens frame the location before you bring them.">
          Viewfinder
        </Title>
        <View style={{ backgroundColor: t.surface, borderRadius: radius.card }}>
          <ListRow
            icon="video"
            label={kit.camera.name}
            value={kit.name}
            onPress={() => router.push('/finder/kit')}
          />
          <Text
            style={[
              type.caption,
              { color: t.muted, paddingHorizontal: space.lg, paddingBottom: space.lg },
            ]}
          >
            {kit.camera.format}
            {'\n'}
            {kit.lenses.map((l) => l.name).join(', ') || 'No lenses yet'}
          </Text>
        </View>
        <Button
          label="Open viewfinder"
          icon="viewfinder"
          onPress={() => router.push('/finder/live')}
        />
      </View>

      <View style={{ gap: space.md }}>
        <Row style={{ justifyContent: 'space-between', paddingHorizontal: space.lg }}>
          <Heading>Shot lists</Heading>
          <Button
            label={adding ? 'Cancel' : 'New list'}
            kind="ghost"
            size="small"
            onPress={() => setAdding((a) => !a)}
          />
        </Row>
        {adding ? (
          <View style={{ paddingHorizontal: space.lg, gap: space.md }}>
            <Field
              label="List name"
              value={name}
              onChangeText={setName}
              maxLength={60}
              autoFocus
              returnKeyType="done"
              onSubmitEditing={create}
            />
            <Button label="Create list" size="small" disabled={!name.trim()} onPress={create} />
          </View>
        ) : null}
        {lists.map((l) => {
          const cover = l.shotIds.map((id) => shots[id]).find(Boolean);
          return (
            <Tap
              key={l.id}
              accessibilityRole="button"
              accessibilityLabel={`${l.name}, ${l.shotIds.length} shots`}
              onPress={() => router.push(`/finder/list/${l.id}`)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: space.lg,
                paddingHorizontal: space.lg,
                paddingVertical: space.sm,
              }}
            >
              <View
                style={{
                  width: 96,
                  height: 60,
                  borderRadius: radius.control,
                  overflow: 'hidden',
                  backgroundColor: t.surface,
                  justifyContent: 'center',
                }}
              >
                {cover ? <ShotImage shot={cover} style={{ width: '100%' }} /> : null}
              </View>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={[type.headline, { color: t.ink }]}>
                  {l.name}
                </Text>
                <Text style={[type.caption, { color: t.muted }]}>
                  {l.shotIds.length === 1 ? '1 shot' : `${l.shotIds.length} shots`}
                </Text>
              </View>
            </Tap>
          );
        })}
        <View style={{ paddingHorizontal: space.lg }}>
          <Body muted>
            Shots stay on this phone. They are never uploaded or shared with members.
          </Body>
        </View>
      </View>
    </Animated.ScrollView>
  );
}
