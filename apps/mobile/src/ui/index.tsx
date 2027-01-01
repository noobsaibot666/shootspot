import { Icon, type IconName } from './icon';
import { createContext, useContext, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type PressableProps,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReduceMotion } from '../lib/motion';
import { font, radius, space, type, useTheme } from '../theme/tokens';

/**
 * Building blocks: flat, monochrome and consistent (one type scale, one radius set, pill
 * buttons, borderless inputs). Photos carry the colour.
 */

export function Screen(props: { children: React.ReactNode; scroll?: boolean; padded?: boolean }) {
  const t = useTheme();
  const body = (
    <View style={{ padding: props.padded === false ? 0 : space.lg, gap: space.lg, flexGrow: 1 }}>
      {props.children}
    </View>
  );
  return (
    // Top edge: header-less screens (sign-in, onboarding) clear the status bar; under a native
    // header the measured top inset is 0, so it adds nothing there.
    <SafeAreaView style={{ flex: 1, backgroundColor: t.canvas }} edges={['top', 'left', 'right']}>
      {props.scroll ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ flexGrow: 1, paddingBottom: space.xxl * 2 }}
        >
          {body}
        </ScrollView>
      ) : (
        body
      )}
    </SafeAreaView>
  );
}

export function Title({ children, sub }: { children: React.ReactNode; sub?: React.ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ gap: space.xs }}>
      <Text accessibilityRole="header" style={[type.display, { color: t.ink }]}>
        {children}
      </Text>
      {sub ? <Text style={[type.body, { color: t.muted }]}>{sub}</Text> : null}
    </View>
  );
}

export function Heading({ children }: { children: React.ReactNode }) {
  const t = useTheme();
  return (
    <Text accessibilityRole="header" style={[type.headline, { color: t.ink }]}>
      {children}
    </Text>
  );
}

export function Body({ children, muted }: { children: React.ReactNode; muted?: boolean }) {
  const t = useTheme();
  return <Text style={[type.body, { color: muted ? t.muted : t.ink }]}>{children}</Text>;
}

export function Label({ children }: { children: React.ReactNode }) {
  const t = useTheme();
  return (
    <Text style={[type.label, { color: t.muted, textTransform: 'uppercase' }]}>{children}</Text>
  );
}

export function Mono({ children, style }: { children: React.ReactNode; style?: object }) {
  const t = useTheme();
  return (
    <Text
      style={[
        { color: t.inkSecondary, fontFamily: font.mono, fontSize: 12, lineHeight: 17 },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

/** Press feedback: a quick ease down, a soft spring back (runs on the UI thread). */
const PRESS_IN = { duration: 110, easing: Easing.out(Easing.quad) };
const PRESS_OUT = { damping: 15, stiffness: 260, mass: 0.6 };

/** Pressable with a gentle scale-down on press (tiles, buttons, rows). */
export function Tap(
  props: Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle>; scaleTo?: number },
) {
  const { style, scaleTo = 0.97, children, ...rest } = props;
  const scale = useSharedValue(1);
  const reduce = useReduceMotion();
  const pressed = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  // The pressable itself is animated, so layout styles (flex, margins) apply where callers expect.
  return (
    <AnimatedPressable
      {...rest}
      style={[style, pressed]}
      onPressIn={(e: Parameters<NonNullable<PressableProps['onPressIn']>>[0]) => {
        if (!reduce) scale.value = withTiming(scaleTo, PRESS_IN);
        rest.onPressIn?.(e);
      }}
      onPressOut={(e: Parameters<NonNullable<PressableProps['onPressOut']>>[0]) => {
        if (!reduce) scale.value = withSpring(1, PRESS_OUT);
        rest.onPressOut?.(e);
      }}
    >
      {children}
    </AnimatedPressable>
  );
}
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function Button(props: {
  label: string;
  onPress(): void;
  kind?: 'primary' | 'secondary' | 'danger' | 'ghost';
  icon?: IconName;
  size?: 'regular' | 'small';
  busy?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
}) {
  const t = useTheme();
  const kind = props.kind ?? 'primary';
  const bg =
    kind === 'primary'
      ? t.ink
      : kind === 'danger'
        ? t.signalRed
        : kind === 'secondary'
          ? t.surface
          : 'transparent';
  const fg = kind === 'primary' || kind === 'danger' ? t.onInk : t.ink;
  const off = props.disabled || props.busy;
  const small = props.size === 'small';
  return (
    <Tap
      accessibilityRole="button"
      accessibilityLabel={props.label}
      accessibilityState={{ disabled: !!off, busy: !!props.busy }}
      onPress={props.onPress}
      disabled={off}
      style={[
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: bg, opacity: off ? 0.45 : 1 },
        props.style ?? {},
      ]}
    >
      {props.busy ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          {props.icon ? <Icon name={props.icon} size={small ? 16 : 18} color={fg} /> : null}
          <Text style={[small ? type.bodyStrong : type.headline, { color: fg }]}>
            {props.label}
          </Text>
        </View>
      )}
    </Tap>
  );
}

/** Round icon button; `overlay` for use on top of photos. */
export function IconButton(props: {
  icon: IconName;
  label: string;
  onPress(): void;
  overlay?: boolean;
  size?: number;
  style?: ViewStyle;
}) {
  const t = useTheme();
  const size = props.size ?? 44;
  return (
    <Tap
      accessibilityRole="button"
      accessibilityLabel={props.label}
      hitSlop={8}
      onPress={props.onPress}
      scaleTo={0.9}
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: props.overlay ? 'rgba(10,10,10,0.6)' : 'transparent',
        },
        props.style ?? {},
      ]}
    >
      <Icon
        name={props.icon}
        size={Math.round(size * 0.5)}
        color={props.overlay ? '#FFFFFF' : t.ink}
      />
    </Tap>
  );
}

export function Field(
  props: TextInputProps & { label: string; hint?: string; error?: string | null },
) {
  const t = useTheme();
  const { label, hint, error, style, secureTextEntry, ...input } = props;
  const [revealed, setRevealed] = useState(false);
  return (
    <View style={{ gap: space.sm }}>
      <Label>{label}</Label>
      <View style={{ position: 'relative', justifyContent: 'center' }}>
        <TextInput
          placeholderTextColor={t.muted}
          accessibilityLabel={label}
          secureTextEntry={Boolean(secureTextEntry && !revealed)}
          style={[
            styles.input,
            type.body,
            {
              color: t.ink,
              backgroundColor: t.surface,
              borderColor: error ? t.signalRed : 'transparent',
              paddingRight: secureTextEntry ? 64 : space.lg,
            },
            style,
          ]}
          {...input}
        />
        {secureTextEntry ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={revealed ? `Hide ${label}` : `Show ${label}`}
            onPress={() => setRevealed((r) => !r)}
            hitSlop={10}
            style={{
              position: 'absolute',
              right: space.md,
              paddingHorizontal: space.sm,
              paddingVertical: space.xs,
            }}
          >
            <Text style={[type.caption, { color: t.muted, fontWeight: '600' }]}>
              {revealed ? 'Hide' : 'Show'}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text style={[type.caption, { color: t.signalRed }]}>{error}</Text>
      ) : hint ? (
        <Text style={[type.caption, { color: t.muted }]}>{hint}</Text>
      ) : null}
    </View>
  );
}

export function Chip(props: { label: string; selected: boolean; onPress(): void }) {
  const t = useTheme();
  return (
    <Tap
      accessibilityRole="checkbox"
      accessibilityState={{ checked: props.selected }}
      onPress={props.onPress}
      // 36 pt chip + slop = 44 pt touch target.
      hitSlop={4}
      scaleTo={0.95}
      style={[
        styles.chip,
        {
          backgroundColor: props.selected ? t.ink : 'transparent',
          borderColor: props.selected ? t.ink : t.divider,
        },
      ]}
    >
      <Text style={[type.caption, { color: props.selected ? t.onInk : t.ink, fontWeight: '600' }]}>
        {props.label}
      </Text>
    </Tap>
  );
}

export function Row(props: { children: React.ReactNode; wrap?: boolean; style?: ViewStyle }) {
  return (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.sm,
          flexWrap: props.wrap ? 'wrap' : 'nowrap',
        },
        props.style,
      ]}
    >
      {props.children}
    </View>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  const t = useTheme();
  return (
    <View
      style={[
        { backgroundColor: t.surface, borderRadius: radius.card, padding: space.lg, gap: space.md },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/**
 * A settings/menu row: icon, label, optional value or trailing control, chevron. With `on` it is
 * a switch; with `selected` it is one of several choices and shows a check.
 */
export function ListRow(props: {
  icon?: IconName;
  label: string;
  value?: string;
  /** The value is a measurement: monospace, like all technical data. */
  mono?: boolean;
  on?: boolean;
  selected?: boolean;
  danger?: boolean;
  trailing?: React.ReactNode;
  onPress?(): void;
}) {
  const t = useTheme();
  const color = props.danger ? t.signalRed : t.ink;
  const { on, selected } = props;
  const role = on != null ? 'switch' : selected != null ? 'radio' : 'button';
  const end =
    on != null ? (
      // React Native aligns switches to the top of their row on iOS.
      <Switch value={on} onValueChange={props.onPress} style={{ alignSelf: 'center' }} />
    ) : selected != null ? (
      <View style={{ width: 18 }}>
        {selected ? <Icon name="check" size={18} color={t.ink} /> : null}
      </View>
    ) : props.onPress ? (
      <Icon name="forward" size={18} color={t.muted} />
    ) : null;
  const content = (
    <View style={styles.listRow}>
      {props.icon ? <Icon name={props.icon} size={22} color={color} /> : null}
      <Text style={[type.headline, { color, flex: 1, fontWeight: '500' }]}>{props.label}</Text>
      {props.value ? (
        props.mono ? (
          <Mono style={{ color: t.muted }}>{props.value}</Mono>
        ) : (
          <Text style={[type.body, { color: t.muted }]}>{props.value}</Text>
        )
      ) : null}
      {props.trailing ?? end}
    </View>
  );
  return props.onPress ? (
    <Tap
      accessibilityRole={role}
      accessibilityState={
        on != null ? { checked: on } : selected != null ? { selected } : undefined
      }
      onPress={props.onPress}
      scaleTo={0.98}
    >
      {content}
    </Tap>
  ) : (
    content
  );
}

/** Initials avatar (no profile photos in V1). */
export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const t = useTheme();
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]!.toUpperCase())
      .join('') || '·';
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: t.raised,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: t.ink, fontWeight: '700', fontSize: size * 0.38 }}>{initials}</Text>
    </View>
  );
}

/** Text tabs with an underline that slides between them (Profile: Locations / Liked / Projects). */
export function TextTabs<K extends string>(props: {
  tabs: { key: K; label: string }[];
  value: K;
  onChange(k: K): void;
}) {
  const t = useTheme();
  const reduce = useReduceMotion();
  const [frames, setFrames] = useState<Record<string, { x: number; w: number }>>({});
  const x = useSharedValue(0);
  const w = useSharedValue(0);
  const current = frames[props.value];
  useEffect(() => {
    if (!current) return;
    const spring = { damping: 18, stiffness: 220, mass: 0.8 };
    x.value = reduce || !w.value ? current.x : withSpring(current.x, spring);
    w.value = reduce || !w.value ? current.w : withSpring(current.w, spring);
  }, [current, reduce, w, x]);
  const underline = useAnimatedStyle(() => ({
    width: w.value,
    transform: [{ translateX: x.value }],
  }));
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: space.xl }}>
      {props.tabs.map((tab) => {
        const on = tab.key === props.value;
        return (
          <Pressable
            key={tab.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => props.onChange(tab.key)}
            onLayout={(e) => {
              const { x: fx, width } = e.nativeEvent.layout;
              setFrames((f) => ({ ...f, [tab.key]: { x: fx, w: width } }));
            }}
            hitSlop={8}
            style={{ paddingTop: space.sm, paddingBottom: space.sm + 8 }}
          >
            <Text style={[type.headline, { color: on ? t.ink : t.muted }]}>{tab.label}</Text>
          </Pressable>
        );
      })}
      <Animated.View
        pointerEvents="none"
        style={[
          { position: 'absolute', left: 0, bottom: space.sm, height: 2, borderRadius: 1 },
          { backgroundColor: t.ink },
          underline,
        ]}
      />
    </View>
  );
}

/** Sheet motion: a soft spring in, a quick ease out. */
const SHEET_IN = { damping: 22, stiffness: 240, mass: 0.9 };
const SHEET_OUT = { duration: 200, easing: Easing.in(Easing.cubic) };
const SHEET_TRAVEL = 480;
/** Time for the system to remove the closed sheet, so another screen can open. */
const SHEET_GONE = 100;

/** Bottom sheet with a slide-up animation (capture menu, small choices). */
export function Sheet(props: {
  visible: boolean;
  onClose(): void;
  children: React.ReactNode;
  /** Leaves the screen behind undimmed, for choices that are judged on the image. */
  clear?: boolean;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  // 0 = open, 1 = closed.
  const y = useSharedValue(1);
  useEffect(() => {
    if (props.visible) y.value = reduce ? 0 : withSpring(0, SHEET_IN);
    else y.value = 1;
  }, [props.visible, reduce, y]);
  const { onClose } = props;
  const close = (then?: () => void) => {
    const finish = () => {
      onClose();
      if (then) setTimeout(then, SHEET_GONE);
    };
    if (reduce) return finish();
    y.value = withTiming(1, SHEET_OUT, (done) => {
      if (done) scheduleOnRN(finish);
    });
  };
  const scrim = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, Math.max(0, y.value)) }));
  const panel = useAnimatedStyle(() => ({ transform: [{ translateY: y.value * SHEET_TRAVEL }] }));
  return (
    <Modal
      transparent
      visible={props.visible}
      animationType="none"
      onRequestClose={() => close()}
      statusBarTranslucent
      // Keeps the screen underneath the way it is held.
      supportedOrientations={['portrait', 'landscape']}
    >
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: props.clear ? 'transparent' : 'rgba(0,0,0,0.5)' },
          scrim,
        ]}
      >
        <Pressable
          accessibilityLabel="Close"
          style={StyleSheet.absoluteFill}
          onPress={() => close()}
        />
      </Animated.View>
      <Animated.View
        // Screen readers stay inside the sheet while it's open; the scrim is a "Close" button.
        accessibilityViewIsModal
        style={[
          {
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: t.surface,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            paddingTop: space.sm,
            paddingBottom: insets.bottom + space.md,
          },
          panel,
        ]}
      >
        <View
          style={{
            alignSelf: 'center',
            width: 36,
            height: 4,
            borderRadius: 2,
            backgroundColor: t.divider,
            marginBottom: space.sm,
          }}
        />
        <SheetScope close={close}>{props.children}</SheetScope>
      </Animated.View>
    </Modal>
  );
}

type CloseSheet = (then?: () => void) => void;
const SheetCtx = createContext<CloseSheet | null>(null);
/** Lets sheet rows work in a panel that is not a system sheet. */
export function SheetScope({ close, children }: { close: CloseSheet; children: React.ReactNode }) {
  return <SheetCtx.Provider value={close}>{children}</SheetCtx.Provider>;
}
/** One of several choices in a sheet: applies at once and closes the sheet. */
export function SheetOption(props: {
  label: string;
  value?: string;
  selected: boolean;
  onPress(): void;
}) {
  const close = useContext(SheetCtx);
  return (
    <View style={{ paddingHorizontal: space.sm }}>
      <ListRow
        {...props}
        mono
        onPress={() => {
          props.onPress();
          close?.();
        }}
      />
    </View>
  );
}

/** A sheet action: closes the sheet, then runs. */
export function SheetAction(props: {
  icon: IconName;
  label: string;
  value?: string;
  onPress(): void;
}) {
  const close = useContext(SheetCtx);
  return (
    <View style={{ paddingHorizontal: space.sm }}>
      <ListRow
        icon={props.icon}
        label={props.label}
        value={props.value}
        trailing={<View />}
        onPress={() => (close ? close(props.onPress) : props.onPress())}
      />
    </View>
  );
}

export function ErrorNote({ children }: { children: React.ReactNode }) {
  const t = useTheme();
  return (
    <Text accessibilityRole="alert" style={[type.body, { color: t.signalRed }]}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 52,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.xl,
  },
  buttonSmall: { minHeight: 40, paddingHorizontal: space.lg },
  input: {
    minHeight: 50,
    borderWidth: 1,
    borderRadius: radius.control,
    paddingHorizontal: space.lg,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    minHeight: 56,
    paddingHorizontal: space.lg,
  },
});
