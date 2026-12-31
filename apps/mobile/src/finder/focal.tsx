import { useEffect, useMemo, useRef } from 'react';
import {
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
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
  const index = props.values.indexOf(props.focal);
  useEffect(() => {
    scroll.current?.scrollTo({ x: Math.max(0, index) * STEP, animated: true });
  }, [index]);
  return (
    <ScrollView
      ref={scroll}
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.primes}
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
            <Text style={[styles.primeText, on && styles.primeTextOn, props.textStyle]}>
              {mm(v)}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const RING = 260;

/** Logarithmic, like a zoom lens: the same drag always changes the view by the same factor. */
function ZoomRing(props: {
  range: [number, number];
  focal: number;
  onChange(v: number): void;
  textStyle?: object;
}) {
  const [wide, tele] = props.range;
  const span = Math.log(tele / wide);
  const latest = useRef(props);
  latest.current = props;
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
          const v = start.current * Math.exp((g.dx / RING) * Math.log(t / w));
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
      <Text style={styles.ringEnd}>{mm(wide)}</Text>
      <View style={styles.ring}>
        <View style={styles.ringLine} />
        <View style={[styles.knob, { left: at * RING - 28 }]}>
          <Text style={[styles.primeText, styles.primeTextOn, props.textStyle]}>
            {mm(props.focal)}
          </Text>
        </View>
      </View>
      <Text style={styles.ringEnd}>{mm(tele)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  primes: { paddingHorizontal: 20, alignItems: 'center', flexGrow: 1, justifyContent: 'center' },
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
  ringEnd: { width: 40, textAlign: 'center', color: c.controlMuted, fontSize: 12 },
  ring: { width: RING, height: 44, justifyContent: 'center' },
  ringLine: { height: StyleSheet.hairlineWidth * 2, backgroundColor: c.controlOff },
  knob: {
    position: 'absolute',
    width: 56,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#3A3A3A',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
