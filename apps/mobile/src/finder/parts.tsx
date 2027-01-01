import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { CameraOrientation } from 'react-native-vision-camera';
import { iconRotation, isSideways } from '../capture/crop';
import { haptics } from '../lib/device';
import { camera as c, font } from '../theme/tokens';
import { Icon, type IconName } from '../ui/icon';
import { GUIDE_AT, spiralPath } from './glyphs';
import { mm, type Guide } from './store';

/** The controls around the image have a fixed height; larger system text stops here. */
export const MAX_TEXT = 1.3;
/** Action and title safe areas, as a share of the frame (SMPTE ST 2046-1). */
const SAFE_AREAS = [0.93, 0.9];

interface Size {
  width: number;
  height: number;
}

export const uprightSize = (orientation: CameraOrientation | undefined, box: Size): Size =>
  isSideways(orientation) ? { width: box.height, height: box.width } : box;

/**
 * Lays its children out for the person holding the phone: the screen stays portrait, so this
 * turns the whole layer when the phone is held sideways. Centred in `box`.
 */
export function Upright(props: {
  orientation: CameraOrientation | undefined;
  box: Size;
  /** Controls live in this layer: it passes touches on only where it is empty. */
  touch?: boolean;
  children: React.ReactNode;
}) {
  const { width, height } = uprightSize(props.orientation, props.box);
  return (
    <View
      pointerEvents={props.touch ? 'box-none' : 'none'}
      style={{
        position: 'absolute',
        left: (props.box.width - width) / 2,
        top: (props.box.height - height) / 2,
        width,
        height,
        transform: [{ rotate: `${iconRotation(props.orientation)}deg` }],
      }}
    >
      {props.children}
    </View>
  );
}

/** Darkens what the camera would not record, outlines the frame and the neighbouring lenses. */
export function FrameMask(props: {
  box: Size;
  frame: Size;
  /** Frames of the next wider and longer lens. */
  others: { focal: number; frame: Size }[];
  guide: Guide;
  spiral: number;
  cross: boolean;
  safeAreas: boolean;
  /** Hide what lies outside the frame instead of darkening it. */
  solid: boolean;
}) {
  const rect = (s: Size) => ({
    left: (props.box.width - s.width) / 2,
    top: (props.box.height - s.height) / 2,
    width: s.width,
    height: s.height,
  });
  const { left, top, width, height } = rect(props.frame);
  const mask = [styles.mask, props.solid && { backgroundColor: c.background }];
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={[mask, { left: 0, right: 0, top: 0, height: Math.max(0, top) }]} />
      <View style={[mask, { left: 0, right: 0, bottom: 0, height: Math.max(0, top) }]} />
      <View style={[mask, { left: 0, width: Math.max(0, left), top, height }]} />
      <View style={[mask, { right: 0, width: Math.max(0, left), top, height }]} />
      <View style={[styles.frame, { left, top, width, height }]} />
      {props.others.map((o) => (
        <View key={o.focal} style={[styles.other, rect(o.frame)]} />
      ))}
      {props.safeAreas
        ? SAFE_AREAS.map((k) => (
            <View key={k} style={[styles.safe, rect({ width: width * k, height: height * k })]} />
          ))
        : null}
      <View style={{ position: 'absolute', left, top }}>
        <FrameLines {...props} width={width} height={height} />
      </View>
    </View>
  );
}

const TAG = 30;

/** Buttons on the neighbouring frames of `FrameMask`: a tap puts that lens on. */
export function LensTags(props: {
  box: Size;
  frame: Size;
  others: { focal: number; frame: Size }[];
  onPick(focal: number): void;
}) {
  const { box } = props;
  return props.others.map((o) => {
    // The wider lens on the left, the longer one on the right: the tags never collide.
    const wider = o.frame.width > props.frame.width;
    const side = Math.max(6, (box.width - o.frame.width) / 2 + 10);
    const bottom = Math.max(4, (box.height - o.frame.height) / 2 - TAG / 2);
    return (
      <Pressable
        key={o.focal}
        accessibilityRole="button"
        accessibilityLabel={`Change to ${mm(o.focal)} millimetres, ${wider ? 'wider' : 'longer'}`}
        hitSlop={8}
        onPress={() => props.onPick(o.focal)}
        style={({ pressed }) => [
          styles.tag,
          { bottom },
          wider ? { left: side } : { right: side },
          pressed && { opacity: 0.6 },
        ]}
      >
        {wider ? <Icon name="back" size={12} color={c.control} /> : null}
        <Text allowFontScaling={false} style={styles.tagText}>
          {mm(o.focal)} mm
        </Text>
        {wider ? null : <Icon name="forward" size={12} color={c.control} />}
      </Pressable>
    );
  });
}

/** Corner marks, centre cross and composition lines: light over a dark edge, for any image. */
const FrameLines = memo(function FrameLines(props: {
  width: number;
  height: number;
  guide: Guide;
  spiral: number;
  cross: boolean;
}) {
  const { width: w, height: h, guide } = props;
  const inset = 1.5;
  const arm = Math.min(22, w / 6, h / 6);
  const corners = [
    `M${inset} ${arm}V${inset}H${arm}`,
    `M${w - arm} ${inset}H${w - inset}V${arm}`,
    `M${w - inset} ${h - arm}V${h - inset}H${w - arm}`,
    `M${arm} ${h - inset}H${inset}V${h - arm}`,
  ].join('');
  const cross = `M${w / 2 - 9} ${h / 2}h18M${w / 2} ${h / 2 - 9}v18`;
  const lines =
    guide === 'none'
      ? null
      : guide === 'spiral'
        ? spiralPath(w, h, props.spiral)
        : GUIDE_AT[guide].map((k) => `M${w * k} 0V${h}M0 ${h * k}H${w}`).join('');
  return (
    <Svg width={w} height={h}>
      {lines ? (
        <>
          <Path d={lines} stroke="rgba(0,0,0,0.4)" strokeWidth={3} fill="none" />
          <Path d={lines} stroke="rgba(255,255,255,0.85)" strokeWidth={1.25} fill="none" />
        </>
      ) : null}
      {props.cross ? (
        <>
          <Path d={cross} stroke="rgba(0,0,0,0.4)" strokeWidth={3} />
          <Path d={cross} stroke={c.control} strokeWidth={1.25} />
        </>
      ) : null}
      <Path d={corners} stroke={c.control} strokeWidth={3} fill="none" />
    </Svg>
  );
});

/** ‹ 32 | 35 mm | 40 ›: the buttons name the lens they change to, the number opens them all. */
export function Stepper(props: {
  focal: number;
  detail: string;
  /** What the buttons change to; the same as `focal` at the end of the set. */
  wider: number;
  longer: number;
  wide?: boolean;
  onStep(d: 1 | -1): void;
  onPress(): void;
}) {
  const arrow = (d: 1 | -1, to: number) => {
    const off = to === props.focal;
    const icon = (
      <Icon
        name={d === 1 ? 'forward' : 'back'}
        size={14}
        color={off ? 'rgba(255,255,255,0.25)' : c.control}
      />
    );
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${d === 1 ? 'Longer' : 'Wider'} lens${off ? '' : `, ${mm(to)} millimetres`}`}
        accessibilityState={{ disabled: off }}
        disabled={off}
        onPress={() => props.onStep(d)}
        style={({ pressed }) => [styles.arrow, pressed && { opacity: 0.6 }]}
      >
        {d === -1 ? icon : null}
        {off ? null : (
          <Text numberOfLines={1} allowFontScaling={false} style={styles.arrowText}>
            {mm(to)}
          </Text>
        )}
        {d === 1 ? icon : null}
      </Pressable>
    );
  };
  return (
    <View style={styles.stepper}>
      {arrow(-1, props.wider)}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${mm(props.focal)} millimetres. Choose a focal length`}
        onPress={props.onPress}
        style={[styles.focal, { width: props.wide ? 190 : 112 }]}
      >
        <Text numberOfLines={1} maxFontSizeMultiplier={MAX_TEXT} style={styles.focalText}>
          {mm(props.focal)} mm
        </Text>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={MAX_TEXT}
          style={styles.detail}
        >
          {props.detail}
        </Text>
      </Pressable>
      {arrow(1, props.longer)}
    </View>
  );
}

/** A named setting with its current value underneath, so it is clear what a tap changes. */
export function Setting(props: {
  name: string;
  value: string;
  /** Share of the free width compared with the others. */
  grow?: number;
  onPress(): void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${props.name}: ${props.value}`}
      onPress={props.onPress}
      style={({ pressed }) => [
        styles.setting,
        { flexGrow: props.grow ?? 1, flexBasis: 0 },
        pressed && { opacity: 0.6 },
      ]}
    >
      <Text numberOfLines={1} maxFontSizeMultiplier={MAX_TEXT} style={styles.settingName}>
        {props.name}
      </Text>
      <Text numberOfLines={1} maxFontSizeMultiplier={MAX_TEXT} style={styles.settingValue}>
        {props.value}
      </Text>
    </Pressable>
  );
}

const MODES = [
  { id: 'compare', label: 'Compare', hint: 'The scene stands still, the frame shows the lens' },
  { id: 'lens', label: 'Through lens', hint: 'The frame fills the screen' },
] as const;

export function ModeSwitch(props: {
  mode: 'compare' | 'lens';
  onChange(m: 'compare' | 'lens'): void;
}) {
  return (
    <View style={styles.modes} accessibilityRole="radiogroup">
      {MODES.map((m) => {
        const on = m.id === props.mode;
        return (
          <Pressable
            key={m.id}
            accessibilityRole="radio"
            accessibilityLabel={m.label}
            accessibilityHint={m.hint}
            accessibilityState={{ selected: on }}
            hitSlop={{ top: 6, bottom: 6 }}
            onPress={() => {
              haptics.selection();
              props.onChange(m.id);
            }}
            style={[styles.mode, on && { backgroundColor: c.control }]}
          >
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={MAX_TEXT}
              style={[styles.modeText, on && { color: c.background }]}
            >
              {m.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Round button over the image or in the bar above it. */
export function RoundButton(props: { icon: IconName; label: string; onPress(): void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.label}
      onPress={props.onPress}
      hitSlop={4}
      style={({ pressed }) => [styles.round, pressed && { opacity: 0.6 }]}
    >
      <Icon name={props.icon} size={20} color={c.control} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  mask: { position: 'absolute', backgroundColor: c.mask },
  frame: { position: 'absolute', borderWidth: 1, borderColor: 'rgba(255,255,255,0.6)' },
  other: {
    position: 'absolute',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.5)',
    borderStyle: 'dashed',
  },
  tag: {
    position: 'absolute',
    height: TAG,
    borderRadius: TAG / 2,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(0,0,0,0.75)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.5)',
  },
  tagText: { color: c.control, fontSize: 12, fontWeight: '600', fontFamily: font.mono },
  safe: {
    position: 'absolute',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.controlMuted,
  },
  stepper: { flexDirection: 'row', alignItems: 'center' },
  arrow: {
    width: 62,
    height: 44,
    borderRadius: 22,
    flexDirection: 'row',
    gap: 4,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  arrowText: {
    color: c.control,
    fontSize: 14,
    fontWeight: '600',
    fontFamily: font.mono,
    fontVariant: ['tabular-nums'],
  },
  focal: { height: 52, alignItems: 'center', justifyContent: 'center' },
  focalText: {
    color: c.control,
    fontSize: 20,
    fontWeight: '700',
    fontFamily: font.mono,
    fontVariant: ['tabular-nums'],
  },
  detail: {
    color: c.controlMuted,
    fontSize: 11,
    fontFamily: font.mono,
    fontVariant: ['tabular-nums'],
  },
  setting: { minWidth: 0, height: 48, justifyContent: 'center', gap: 2 },
  settingName: { color: c.controlMuted, fontSize: 11 },
  settingValue: { color: c.control, fontSize: 14, fontWeight: '600' },
  modes: {
    flexDirection: 'row',
    borderRadius: 18,
    padding: 3,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  mode: { height: 30, borderRadius: 15, paddingHorizontal: 12, justifyContent: 'center' },
  modeText: { color: c.control, fontSize: 13, fontWeight: '600' },
  round: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
});
