import { daylightSummary, normalizeBearing, sunAtCapture, toCardinal } from '@shootspot/shared';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import type { FieldSensors } from '../capture/sensors';
import { camera as c, font } from '../theme/tokens';
import { Icon, type IconName } from '../ui/icon';

const DEG = Math.PI / 180;
/** Signed difference in [-180, 180]. */
const apart = (a: number, b: number) => ((normalizeBearing(a - b) + 180) % 360) - 180;
const clock = (d: Date) => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/**
 * Today's path of the sun over the live image, where it really runs: it follows the direction
 * and the tilt of the phone. A line at the top always says where the sun is, also while it is
 * behind the camera, so it is clear that the compass works.
 */
export function SunPath(props: {
  size: { width: number; height: number };
  sensors: FieldSensors;
  /** Where the camera points. */
  bearing: number | null;
  tilt: SharedValue<number>;
  /** Points on screen per unit of tangent. */
  scale: number;
  top: number;
}) {
  const { size, sensors, bearing, tilt, scale } = props;
  const { fix, permission } = sensors;
  // A tenth of a degree is 11 km: the sun does not move with every GPS reading.
  const lat = fix ? Math.round(fix.lat * 10) / 10 : null;
  const lon = fix ? Math.round(fix.lon * 10) / 10 : null;
  const minute = Math.floor(Date.now() / 60_000);
  const sun = useMemo(() => {
    if (lat == null || lon == null) return null;
    const now = new Date(minute * 60_000);
    const day = daylightSummary(now, lat, lon);
    const midnight = new Date(now);
    midnight.setHours(0, 0, 0, 0);
    const path = Array.from({ length: 24 * 4 }, (_, i) => {
      const p = sunAtCapture(new Date(midnight.getTime() + i * 900_000), lat, lon);
      return { i, az: p.azimuthDeg, el: p.elevationDeg };
    }).filter((p) => p.el > -2);
    return { now: sunAtCapture(now, lat, lon), day, path };
  }, [lat, lon, minute]);

  const slide = useAnimatedStyle(() => ({
    transform: [{ translateY: Math.tan(Math.max(-80, Math.min(80, tilt.value)) * DEG) * scale }],
  }));

  const line: { icon: IconName; text: string } = (() => {
    if (permission === 'denied')
      return { icon: 'alert', text: 'Allow location in Settings to see the sun path' };
    if (!sun) return { icon: 'sun', text: 'Finding your location…' };
    const { elevationDeg: el, azimuthDeg: az } = sun.now;
    const where =
      el > -0.8
        ? `Sun ${Math.round(el)}° high, ${toCardinal(az)}`
        : sun.day.sunrise && sun.day.sunrise > new Date()
          ? `Sun is down, rises ${clock(sun.day.sunrise)}`
          : 'Sun is down';
    if (bearing == null) return { icon: 'sun', text: `${where} · waiting for the compass` };
    const off = apart(az, bearing);
    const seen = Math.abs(off) * DEG < Math.atan(size.width / 2 / scale);
    if (seen || el <= -0.8)
      return { icon: 'sun.fill', text: `${where} · facing ${Math.round(bearing)}°` };
    return {
      icon: 'sun.fill',
      text: `${where} · turn ${off < 0 ? 'left' : 'right'} ${Math.round(Math.abs(off))}°`,
    };
  })();
  const rough = sensors.headingAccuracy != null && sensors.headingAccuracy > 20;

  const place = (az: number, el: number) => {
    if (bearing == null) return null;
    const off = apart(az, bearing);
    if (Math.abs(off) > 70) return null;
    const x = size.width / 2 + Math.tan(off * DEG) * scale;
    if (x < -40 || x > size.width + 40) return null;
    return { x, y: size.height / 2 - Math.tan(Math.min(85, el) * DEG) * scale };
  };
  const at =
    sun && sun.now.elevationDeg > -2 ? place(sun.now.azimuthDeg, sun.now.elevationDeg) : null;

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
      <Animated.View style={[StyleSheet.absoluteFill, slide]}>
        {sun && bearing != null ? (
          <View style={[styles.horizon, { top: size.height / 2 }]} />
        ) : null}
        {sun?.path.map((p) => {
          const q = place(p.az, p.el);
          if (!q) return null;
          const hour = p.i % 4 === 0;
          const r = hour ? 4 : 2;
          return (
            <View key={p.i} style={{ position: 'absolute', left: q.x, top: q.y }}>
              <View
                style={[
                  styles.dot,
                  { width: r * 2, height: r * 2, borderRadius: r, left: -r, top: -r },
                ]}
              />
              {hour ? (
                <Text allowFontScaling={false} style={styles.hour}>
                  {p.i / 4}
                </Text>
              ) : null}
            </View>
          );
        })}
        {at ? (
          <View style={{ position: 'absolute', left: at.x - 17, top: at.y - 17 }}>
            <View style={styles.sun}>
              <Icon name="sun.fill" size={22} color="#000" />
            </View>
          </View>
        ) : null}
      </Animated.View>
      <View style={[styles.lineWrap, { top: props.top }]}>
        <View accessible accessibilityLabel={line.text} style={styles.line}>
          <Icon name={line.icon} size={14} color={c.accent} />
          <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={styles.text}>
            {line.text}
          </Text>
        </View>
        {rough ? (
          <View style={styles.line}>
            <Text maxFontSizeMultiplier={1.3} style={styles.text}>
              Compass is inaccurate. Move the phone in a figure of eight.
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  horizon: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: 'rgba(255,214,10,0.5)',
  },
  dot: {
    position: 'absolute',
    backgroundColor: c.accent,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(0,0,0,0.6)',
  },
  hour: {
    position: 'absolute',
    top: 6,
    left: -12,
    width: 24,
    textAlign: 'center',
    color: c.accent,
    fontSize: 11,
    fontWeight: '700',
    fontFamily: font.mono,
    textShadowColor: 'rgba(0,0,0,0.9)',
    textShadowRadius: 3,
  },
  sun: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.accent,
    borderWidth: 2,
    borderColor: 'rgba(0,0,0,0.5)',
  },
  lineWrap: { position: 'absolute', left: 12, right: 12, alignItems: 'center', gap: 6 },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.65)',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  text: { color: c.control, fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
});
