import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ShotImage } from '../../finder/shot-image';
import { addList, useShots } from '../../finder/shots';
import { activeKit, lensRange, useFinder } from '../../finder/store';
import { radius, space, type, useTheme } from '../../theme/tokens';
import { Body, Button, Field, Heading, Label, Mono, Row, Tap, Title } from '../../ui';
import { useChromeScroll } from '../../ui/chrome';
import { Icon } from '../../ui/icon';

/** Viewfinder tab (D-46): the kit in use, the way into the live viewfinder, and shot lists. */
export default function ViewfinderTab() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const onScroll = useChromeScroll();
  const kit = activeKit(useFinder());
  const kitName = kit.name.trim() || 'Unnamed kit';
  const lenses =
    kit.lenses.map((l) => (l.zoom ? l.name : `${l.name} ${lensRange(l)}`)).join(', ') ||
    'No lenses yet';
  const { lists, shots, currentListId } = useShots();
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
        paddingRight: insets.right,
        paddingBottom: insets.bottom + 120,
        gap: space.xl,
      }}
    >
      <View style={{ paddingHorizontal: space.lg, gap: space.lg }}>
        <Title sub="See how a camera and lens frame the location before you bring them.">
          Viewfinder
        </Title>
        <Tap
          accessibilityRole="button"
          accessibilityLabel={`${kitName}: ${kit.camera.name}, ${kit.camera.format}, ${lenses}. Change camera or lenses`}
          onPress={() => router.push('/finder/kit')}
          scaleTo={0.98}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: space.lg,
            padding: space.lg,
            backgroundColor: t.surface,
            borderRadius: radius.card,
          }}
        >
          <View style={{ flex: 1, gap: space.xs }}>
            <Label>{kitName}</Label>
            <Text style={[type.headline, { color: t.ink }]}>{kit.camera.name}</Text>
            <Mono style={{ color: t.muted }}>{kit.camera.format}</Mono>
            <Text numberOfLines={2} style={[type.caption, { color: t.muted }]}>
              {lenses}
            </Text>
          </View>
          <Icon name="forward" size={18} color={t.muted} />
        </Tap>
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
                {cover ? (
                  <ShotImage shot={cover} style={{ width: '100%' }} />
                ) : (
                  <Icon name="film" size={20} color={t.muted} style={{ alignSelf: 'center' }} />
                )}
              </View>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={[type.headline, { color: t.ink }]}>
                  {l.name}
                </Text>
                <Text style={[type.caption, { color: t.muted }]}>
                  {l.shotIds.length === 1 ? '1 shot' : `${l.shotIds.length} shots`}
                  {lists.length > 1 && l.id === currentListId ? ' · New shots go here' : ''}
                </Text>
              </View>
              <Icon name="forward" size={18} color={t.muted} />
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
