import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { radius, space, type, useTheme } from '../theme/tokens';
import { Tap } from '../ui';
import { Icon, type IconName } from '../ui/icon';

/** Building blocks shared by the viewfinder's panels and the kit screens. */

/** A group with its own icon and heading, so each part of a panel is recognised at a glance. */
export function Group(props: {
  icon: IconName;
  title: string;
  /** Short fact on the right: a count, a size. */
  detail?: string;
  children: ReactNode;
}) {
  const t = useTheme();
  return (
    <View style={styles.group}>
      <View style={styles.groupHead}>
        <Icon name={props.icon} size={18} color={t.muted} />
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          style={[type.bodyStrong, { color: t.ink, flex: 1 }]}
        >
          {props.title}
        </Text>
        {props.detail ? (
          <Text numberOfLines={1} style={[type.caption, { color: t.muted }]}>
            {props.detail}
          </Text>
        ) : null}
      </View>
      {props.children}
    </View>
  );
}

/** Two or three choices that exclude each other, side by side. */
export function Segments<K extends string>(props: {
  label: string;
  options: readonly { id: K; label: string; art?: (color: string) => ReactNode }[];
  value: K;
  onChange(id: K): void;
}) {
  const t = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={props.label}
      style={[styles.segments, { backgroundColor: t.raised }]}
    >
      {props.options.map((o) => {
        const on = o.id === props.value;
        const color = on ? t.onInk : t.ink;
        return (
          <Tap
            key={o.id}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            accessibilityState={{ selected: on }}
            onPress={() => props.onChange(o.id)}
            scaleTo={0.97}
            style={[styles.segment, on && { backgroundColor: t.ink }]}
          >
            {o.art?.(color)}
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
              style={[type.caption, { color, fontWeight: '600' }]}
            >
              {o.label}
            </Text>
          </Tap>
        );
      })}
    </View>
  );
}

/** Tiles in equal columns. Empty places keep the last row aligned. */
export function Tiles(props: { columns: number; children: ReactNode[] }) {
  const rest = (props.columns - (props.children.length % props.columns)) % props.columns;
  return (
    <View style={styles.tiles}>
      {[...props.children, ...Array<null>(rest).fill(null)].map((child, i) => (
        <View key={i} style={{ width: `${100 / props.columns}%`, padding: space.xs }}>
          {child}
        </View>
      ))}
    </View>
  );
}

/** One choice shown as a picture with its name. */
export function Tile(props: {
  title: string;
  sub?: string;
  selected: boolean;
  onPress(): void;
  /** Gets the colour lines are drawn in. */
  art: (color: string) => ReactNode;
  artHeight?: number;
  accessibilityLabel?: string;
}) {
  const t = useTheme();
  return (
    <Tap
      accessibilityRole="radio"
      accessibilityState={{ selected: props.selected }}
      accessibilityLabel={
        props.accessibilityLabel ?? [props.title, props.sub].filter(Boolean).join('. ')
      }
      onPress={props.onPress}
      scaleTo={0.97}
      style={[
        styles.tile,
        {
          backgroundColor: props.selected ? t.raised : 'transparent',
          borderColor: props.selected ? t.ink : t.divider,
        },
      ]}
    >
      <View style={[styles.art, { height: props.artHeight ?? 44 }]}>
        {props.art(props.selected ? t.ink : t.muted)}
      </View>
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={1.3}
        style={[type.caption, styles.center, { color: t.ink, fontWeight: '600' }]}
      >
        {props.title}
      </Text>
      {props.sub ? (
        <Text
          numberOfLines={2}
          maxFontSizeMultiplier={1.3}
          style={[styles.sub, styles.center, { color: t.muted }]}
        >
          {props.sub}
        </Text>
      ) : null}
    </Tap>
  );
}

/** A row with a drawing in front, a name and a line of facts. */
export function PickRow(props: {
  art?: (color: string) => ReactNode;
  title: string;
  sub?: string;
  selected?: boolean;
  /** Shown instead of the check. */
  trailing?: IconName;
  onPress(): void;
}) {
  const t = useTheme();
  return (
    <Tap
      accessibilityRole={props.selected == null ? 'button' : 'radio'}
      accessibilityState={props.selected == null ? undefined : { selected: props.selected }}
      accessibilityLabel={[props.title, props.sub].filter(Boolean).join('. ')}
      onPress={props.onPress}
      scaleTo={0.98}
      style={[styles.row, props.selected && { backgroundColor: t.raised }]}
    >
      {props.art ? <View style={styles.rowArt}>{props.art(t.ink)}</View> : null}
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={[type.body, { color: t.ink, fontWeight: '500' }]}>
          {props.title}
        </Text>
        {props.sub ? (
          <Text numberOfLines={1} style={[type.caption, { color: t.muted }]}>
            {props.sub}
          </Text>
        ) : null}
      </View>
      {props.selected ? (
        <Icon name="check" size={18} color={t.ink} />
      ) : props.trailing ? (
        <Icon name={props.trailing} size={18} color={t.muted} />
      ) : null}
    </Tap>
  );
}

/** A quiet explanation under a group. */
export function Hint({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <Text style={[type.caption, styles.hint, { color: t.muted }]}>{children}</Text>;
}

const styles = StyleSheet.create({
  group: { paddingHorizontal: space.lg, paddingTop: space.lg, gap: space.sm },
  groupHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 24,
    paddingHorizontal: space.xs,
  },
  segments: { flexDirection: 'row', borderRadius: radius.control, padding: 3 },
  segment: {
    flex: 1,
    minHeight: 40,
    borderRadius: radius.control - 3,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 6,
  },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', margin: -space.xs },
  tile: {
    borderWidth: 1,
    borderRadius: radius.control,
    paddingHorizontal: 6,
    paddingVertical: space.sm,
  },
  art: { alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  center: { textAlign: 'center' },
  sub: { fontSize: 11, lineHeight: 14 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 52,
    borderRadius: radius.control,
    paddingHorizontal: space.sm,
    paddingVertical: 6,
  },
  rowArt: { width: 28, alignItems: 'center' },
  hint: { paddingHorizontal: space.xs },
});
