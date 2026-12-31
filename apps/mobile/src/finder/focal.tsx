import { useEffect, useMemo, useRef } from 'react';
import {
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ScrollViewInstance,
} from 'react-native';
import { haptics } from '../lib/device';
import { camera as c, font } from '../theme/tokens';
import { mm, type KitLens } from './store';

/** Focal length control: the packed primes as steps, or a ring to drag for a zoom. */
export function FocalStrip(props: {
  lens: KitLens;
  focal: number;
  onChange(v: number): void;
  textStyle?: object;
}) {
  return props.lens.zoom ? (
    <ZoomRing {...props} range={props.lens.zoom} />
  ) : (
    <Primes {...props} values={props.lens.mm ?? []} />
  );
}

const STEP = 56;

function Primes(props: {
  values: number[];
  focal: number;
  onChange(v: number): void;
  textStyle?: object;
}) {
  const scroll = useRef<ScrollViewInstance>(null);
  const { width } = useWindowDimensions();
  const index = props.values.indexOf(props.focal);
  // Half a screen of space on both sides, so the lens in use always sits in the middle.
  const side = (width - STEP) / 2;
  const x = Math.max(0, index) * STEP;
  const first = useRef(x);
  useEffect(() => {
    scroll.current?.scrollTo({ x, animated: true });
  }, [x]);
  return (
    <ScrollView
      ref={scroll}
      horizontal
      showsHorizontalScrollIndicator={false}
      contentOffset={{ x: first.current, y: 0 }}
      style={styles.strip}
      contentContainerStyle={{ paddingHorizontal: side, alignItems: 'center' }}
      accessibilityRole="radiogroup"
      accessibilityLabel="Focal length"
    >
      {props.values.map((v) => {
        const on = v === props.focal;
        return (
          <Pressable
            key={v}
            accessibilityRole="radio"
            accessibilityLabel={`${mm(v)} millimetres`}
            accessibilityState={{ selected: on }}
            onPress={() => {
              haptics.selection();
              props.onChange(v);
            }}
            style={[styles.prime, on && styles.primeOn]}
          >
            <Text
              maxFontSizeMultiplier={1.3}
              style={[styles.primeText, on && styles.primeTextOn, props.textStyle]}
            >
              {mm(v)}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Longest ring, and the space beside it on narrow phones. */
const RING_MAX = 260;
const KNOB = 56;
const RING_END = 48;
const RING_BESIDE = 2 * RING_END + KNOB;

/** Logarithmic, like a zoom lens: the same drag always changes the view by the same factor. */
function ZoomRing(props: {
  range: [number, number];
  focal: number;
  onChange(v: number): void;
  textStyle?: object;
}) {
  const [wide, tele] = props.range;
  const ring = Math.min(RING_MAX, useWindowDimensions().width - RING_BESIDE);
  const span = Math.log(tele / wide);
  const latest = useRef({ ...props, ring });
  latest.current = { ...props, ring };
  const start = useRef(props.focal);
  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          start.current = latest.current.focal;
        },
        onPanResponderMove: (_, g) => {
          const [w, t] = latest.current.range;
          const v = start.current * Math.exp((g.dx / latest.current.ring) * Math.log(t / w));
          latest.current.onChange(Math.round(Math.min(t, Math.max(w, v)) * 10) / 10);
        },
      }),
    [],
  );
  const at = Math.log(props.focal / wide) / span;
  const step = (d: number) =>
    props.onChange(Math.min(tele, Math.max(wide, Math.round(props.focal) + d)));
  return (
    <View
      style={styles.ringWrap}
      {...responder.panHandlers}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel="Focal length"
      accessibilityValue={{ text: `${mm(props.focal)} millimetres` }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
    >
      <Text maxFontSizeMultiplier={1.3} style={styles.ringEnd}>
        {mm(wide)}
      </Text>
      <View style={[styles.ring, { width: ring }]}>
        <View style={styles.ringLine} />
        <View style={[styles.knob, { left: at * ring - KNOB / 2 }]}>
          <Text
            maxFontSizeMultiplier={1.3}
            style={[styles.primeText, styles.primeTextOn, props.textStyle]}
          >
            {mm(props.focal)}
          </Text>
        </View>
      </View>
      <Text maxFontSizeMultiplier={1.3} style={styles.ringEnd}>
        {mm(tele)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { height: 44, flexGrow: 0 },
  prime: {
    width: STEP,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primeOn: { backgroundColor: 'rgba(255,255,255,0.14)' },
  primeText: {
    color: c.controlMuted,
    fontSize: 15,
    fontFamily: font.mono,
    fontVariant: ['tabular-nums'],
  },
  primeTextOn: { color: c.control, fontWeight: '700' },
  ringWrap: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: 44 },
  ringEnd: {
    width: RING_END,
    textAlign: 'center',
    color: c.controlMuted,
    fontSize: 12,
    fontFamily: font.mono,
  },
  // Half a knob of space, so the knob never covers the numbers at the ends.
  ring: { marginHorizontal: KNOB / 2, height: 44, justifyContent: 'center' },
  ringLine: { height: StyleSheet.hairlineWidth * 2, backgroundColor: c.controlOff },
  knob: {
    position: 'absolute',
    width: KNOB,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#3A3A3A',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
