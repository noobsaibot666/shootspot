import {
  CHANGE_FLAG_REASONS,
  destinationPoint,
  distanceMeters,
  formatBearing,
  formatCoordinates,
  formatDistance,
  horizontalFovDeg,
  lightAngle,
  sunAtCapture,
  type ChangeFlagReason,
  type Page,
  type PublicRecord,
  type RecordStatusResponse,
} from '@shootspot/shared';
import { Image } from 'expo-image';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  PixelRatio,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  useColorScheme,
  View,
  useWindowDimensions,
} from 'react-native';
import MapView, { Marker, Polygon, Polyline } from 'react-native-maps';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  withTiming,
  type EntryExitAnimationFunction,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError, api } from '../../lib/api';
import { mapsAvailable } from '../../lib/device';
import { listDrafts, settleDraft } from '../../lib/drafts';
import { mediaSource } from '../../lib/images';
import { REJECT_LABEL, STATUS_LABEL } from '../../lib/labels';
import { seedLiked } from '../../lib/likes';
import { getPreview } from '../../lib/motion';
import { useVocabulary } from '../../lib/vocabulary';
import { grid, radius, space, type, useTheme } from '../../theme/tokens';
import {
  Body,
  Button,
  Card,
  IconButton,
  Label,
  Mono,
  Row,
  Sheet,
  SheetAction,
  Tap,
} from '../../ui';
import { Icon, type IconName } from '../../ui/icon';
import { LightPlanner } from '../../ui/light-planner';
import { Heart, MasonryGrid, aspectOf, recordTile } from '../../ui/masonry';
import { WeatherStrip } from '../../ui/weather-strip';

const LIGHT = {
  backlit: 'Backlit',
  side_lit: 'Side-lit',
  front_lit: 'Front-lit',
  sun_down: 'Sun below horizon',
} as const;

const CHANGE_REASON_LABEL: Record<ChangeFlagReason, string> = {
  construction: 'Construction / scaffolding',
  access_changed: 'Access / gate changed',
  seasonal: 'Seasonal change',
  obstructed: 'View obstructed',
};

function formatVerifiedAgo(iso: string): string {
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  if (days <= 0) return 'Verified today';
  if (days === 1) return 'Verified yesterday';
  if (days < 30) return `Verified ${days}d ago`;
  const months = Math.floor(days / 30);
  return `Verified ${months}mo ago`;
}

const HERO_RADIUS = 24;
/** Soft arrival for the photo: a slight scale up with a fade, eased, no bounce. */
const HERO_IN: EntryExitAnimationFunction = () => {
  'worklet';
  const ease = { duration: 420, easing: Easing.out(Easing.cubic) };
  return {
    initialValues: { opacity: 0, transform: [{ scale: 0.96 }] },
    animations: { opacity: withTiming(1, ease), transform: [{ scale: withTiming(1, ease) }] },
  };
};
/** Height of the top bar holding the back button. */
const BAR = 52;

/**
 * Location detail (plan journey 5), Savee-style: the photo first (painted at once from the tile's
 * cached image, then sharpened), actions (heart, Save pill, Maps, share, more), the scouting
 * notes, technical data, and more locations nearby. The screen slides in with the native stack
 * transition (smooth on both platforms). The owner also sees status and controls.
 */
export default function RecordScreen() {
  const { label } = useVocabulary();
  const t = useTheme();
  const isDark = useColorScheme() === 'dark';
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [record, setRecord] = useState<PublicRecord | null>(null);
  const [status, setStatus] = useState<RecordStatusResponse | null>(null);
  const [missing, setMissing] = useState(false);
  const [nearby, setNearby] = useState<PublicRecord[]>([]);
  const [similar, setSimilar] = useState<PublicRecord[]>([]);
  const [menu, setMenu] = useState(false);
  const [mapsSheet, setMapsSheet] = useState(false);
  const [verifySheet, setVerifySheet] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [planTime, setPlanTime] = useState(() => new Date());
  const [preview] = useState(() => getPreview(id));
  const heroEntered = useRef(false);
  useEffect(() => {
    heroEntered.current = true;
  });

  const load = useCallback(async () => {
    const [pub, own] = await Promise.allSettled([
      api<PublicRecord>(`/v1/records/${id}`),
      api<RecordStatusResponse>(`/v1/records/${id}/status`),
    ]);
    if (pub.status === 'fulfilled') {
      seedLiked([pub.value]);
      setRecord(pub.value);
    }
    if (own.status === 'fulfilled') setStatus(own.value);
    if (pub.status === 'rejected' && own.status === 'rejected') setMissing(true);
    return { pub: pub.status === 'fulfilled', own: own.status === 'fulfilled' ? own.value : null };
  }, [id]);

  // Follow processing to the end for the owner's own new record.
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async (n: number) => {
      const r = await load();
      if (!alive) return;
      const s = r.own?.status;
      if (s === 'published' || s === 'rejected') {
        const local = (await listDrafts()).find((d) => d.recordId === id);
        if (local) await settleDraft(local.draft.draftId);
      }
      if ((s === 'processing' || s === 'pending_media') && n < 90)
        timer = setTimeout(() => void tick(n + 1), 2000);
    };
    void tick(0);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [id, load]);

  // Coming back from Edit notes: show the changes.
  const seen = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (seen.current) void load();
      seen.current = true;
    }, [load]),
  );

  // More locations around this one (Savee's "more like this") + moodboard similarity match.
  useEffect(() => {
    if (!record) return;
    void api<Page<PublicRecord>>(
      `/v1/feed?lat=${record.lat}&lon=${record.lon}&radiusKm=25&limit=15`,
    )
      .then((p) => {
        seedLiked(p.items);
        setNearby(p.items.filter((r) => r.id !== record.id).slice(0, 14));
      })
      .catch(() => {});
    void api<{ items: PublicRecord[] }>(`/v1/records/${record.id}/similar?limit=8`)
      .then((res) => {
        seedLiked(res.items);
        setSimilar(res.items);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [record?.id, record?.lat, record?.lon]);

  const planSun = useMemo(
    () => (record ? sunAtCapture(planTime, record.lat, record.lon) : null),
    [planTime, record],
  );
  const fovCoords = useMemo(() => {
    if (!record || record.bearingDeg == null) return null;
    const fov = horizontalFovDeg(record.focalLength35mm);
    const radiusM = 160;
    const steps = 6;
    const pts = [{ latitude: record.lat, longitude: record.lon }];
    for (let i = 0; i <= steps; i++) {
      const b = record.bearingDeg - fov / 2 + (fov * i) / steps;
      const p = destinationPoint(record.lat, record.lon, b, radiusM);
      pts.push({ latitude: p.lat, longitude: p.lon });
    }
    return pts;
  }, [record]);
  const sunRayEnd = useMemo(() => {
    if (!record || !planSun) return null;
    const p = destinationPoint(record.lat, record.lon, planSun.azimuthDeg, 180);
    return { latitude: p.lat, longitude: p.lon };
  }, [record, planSun]);
  const { sameSpot, moreNearby } = useMemo(() => {
    if (!record) return { sameSpot: [] as PublicRecord[], moreNearby: [] as PublicRecord[] };
    const same: PublicRecord[] = [];
    const more: PublicRecord[] = [];
    for (const r of nearby) {
      if (distanceMeters(record.lat, record.lon, r.lat, r.lon) <= 30) same.push(r);
      else more.push(r);
    }
    return { sameSpot: same, moreNearby: more.slice(0, 12) };
  }, [nearby, record]);

  const close = () => router.back();

  // Top bar of its own: the back button never sits on the photo, and content scrolls under it.
  const backButton = (
    <View
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: insets.top + BAR,
        paddingTop: insets.top,
        paddingHorizontal: space.sm,
        justifyContent: 'center',
        backgroundColor: t.canvas,
      }}
    >
      <IconButton icon="back" label="Back" onPress={close} />
    </View>
  );

  // No photo to show yet (opened from a list or the capture flow, not a tile), or gone.
  if (missing || (!record && !preview)) {
    const rejected = status?.status === 'rejected';
    return (
      <View style={{ flex: 1, backgroundColor: t.canvas }}>
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            gap: space.md,
            padding: space.xl,
          }}
        >
          {missing ? (
            <>
              <Icon name="hidden" size={40} color={t.muted} />
              <Text style={[type.headline, { color: t.ink }]}>No longer available</Text>
              <Body muted>This location was removed or hidden.</Body>
            </>
          ) : !status ? (
            <ActivityIndicator color={t.ink} />
          ) : (
            <>
              {rejected ? (
                <Icon name="rejected" size={44} color={t.signalRed} />
              ) : (
                <ActivityIndicator color={t.ink} />
              )}
              <Text style={[type.headline, { color: t.ink }]}>{STATUS_LABEL[status.status]}</Text>
              <View style={{ alignItems: 'center' }}>
                <Body muted>
                  {rejected
                    ? (REJECT_LABEL[status.media.rejectReason ?? ''] ??
                      'The photo could not be accepted.')
                    : 'Checking the photo and preparing it for the feed. This usually takes a few seconds.'}
                </Body>
              </View>
            </>
          )}
        </View>
        {backButton}
      </View>
    );
  }

  const heroH = width / (record ? aspectOf(record.images) : preview!.aspect);
  const heroTop = insets.top + BAR;
  // The 1080 px derivative fills a phone screen; the 2160 px one (~4x the bytes) only for tablets.
  const hero = record
    ? width * PixelRatio.get() <= 1200
      ? record.images.feed
      : record.images.detail
    : preview!.image;
  const heroImage = (
    <Animated.View
      // The photo settles in softly once (not again when the details arrive and the tree changes).
      entering={heroEntered.current ? undefined : HERO_IN}
    >
      <Image
        source={mediaSource(hero)}
        // The tile's image is already in the cache: the photo is on screen at once.
        placeholder={mediaSource(preview?.image ?? record!.images.feed)}
        placeholderContentFit="cover"
        style={{ width, height: heroH, borderRadius: HERO_RADIUS, backgroundColor: t.surface }}
        contentFit="cover"
        transition={180}
        accessibilityLabel={record?.label}
      />
    </Animated.View>
  );

  if (!record) {
    // The photo is already in place; the details are on their way.
    return (
      <View style={{ flex: 1, backgroundColor: t.canvas }}>
        <View style={{ paddingTop: heroTop }}>
          {heroImage}
          <ActivityIndicator style={{ marginTop: space.xl }} color={t.muted} />
        </View>
        {backButton}
      </View>
    );
  }

  const own = Boolean(status);
  const adv = record.advanced;
  const facts: [string, string | undefined][] = [
    ['Access', adv.access?.type?.replace('_', ' ')],
    [
      'Walk from parking',
      adv.access?.walkInMinutes != null ? `${adv.access.walkInMinutes} min` : undefined,
    ],
    ['Terrain', adv.access?.terrain],
    ['Permit required', adv.rules?.permitRequired],
    ['Drones', adv.rules?.drone?.replace('_', '-')],
    ['Tripod allowed', adv.rules?.tripodAllowed],
    ['Parking', adv.practical?.parking],
    ['Mobile signal', adv.practical?.mobileSignal],
    ['Tide-dependent', adv.conditions?.tideDependent],
    ['Sound level', adv.conditions?.noiseLevel],
    ['Quietest window', adv.conditions?.quietHours?.replace('_', ' ')],
    ['Crowd peak', adv.conditions?.crowdPeak],
    ['Crowd / sound', adv.conditions?.crowdNote],
    ['Hazards', adv.conditions?.hazardsNote],
    ['Lens', adv.shot?.lensUsed],
    ['Notes', adv.shot?.note],
  ];
  const shownFacts = facts.filter((f): f is [string, string] => Boolean(f[1]));

  async function submitVerification(statusArg: 'accurate' | 'changed', reason?: ChangeFlagReason) {
    if (!record || verifying) return;
    setVerifying(true);
    try {
      const res = await api<{ lastVerifiedAt: string; changeFlag: string | null }>(
        `/v1/records/${record.id}/verify`,
        {
          method: 'POST',
          body: reason ? { status: statusArg, reason } : { status: statusArg },
        },
      );
      setRecord((prev) =>
        prev ? { ...prev, lastVerifiedAt: res.lastVerifiedAt, changeFlag: res.changeFlag } : prev,
      );
      setVerifySheet(false);
    } catch {
      Alert.alert('Could not save', 'Check your connection and try again.');
    } finally {
      setVerifying(false);
    }
  }

  function openInMaps() {
    const { lat, lon, label: name } = record!;
    const q = encodeURIComponent(name);
    void Linking.openURL(
      Platform.OS === 'ios'
        ? `http://maps.apple.com/?ll=${lat},${lon}&q=${q}`
        : `geo:${lat},${lon}?q=${lat},${lon}(${q})`,
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: t.canvas }}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: heroTop,
          paddingBottom: insets.bottom + space.xxl * 2,
        }}
      >
        {heroImage}

        <Animated.View
          entering={FadeInDown.delay(120).duration(380).easing(Easing.out(Easing.cubic))}
          style={{ paddingHorizontal: space.lg, paddingTop: space.lg, gap: space.xxl + space.sm }}
        >
          {/* Actions: Savee's row of quiet icons with one strong Save pill. */}
          <Row style={{ justifyContent: 'space-between' }}>
            <Row style={{ gap: space.xs }}>
              <Heart
                id={id}
                initial={record.liked}
                size={24}
                color={t.ink}
                style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
              />
              <IconButton icon="navigate" label="Open in Maps" onPress={openInMaps} />
              <IconButton
                icon="share"
                label="Share"
                onPress={() =>
                  void Share.share({
                    message: `${record.label}: ${formatCoordinates(record.lat, record.lon, 5)}`,
                  })
                }
              />
              <IconButton icon="more" label="More" onPress={() => setMenu(true)} />
            </Row>
            {own ? (
              <Button
                label="Edit"
                icon="edit"
                size="small"
                onPress={() => router.push(`/edit/${record.id}`)}
              />
            ) : (
              <Button
                label="Save"
                icon="bookmark"
                size="small"
                onPress={() => router.push(`/save/${record.id}`)}
              />
            )}
          </Row>

          <View style={{ gap: space.xs }}>
            <Text accessibilityRole="header" style={[type.title, { color: t.ink }]}>
              {record.label}
            </Text>
            <Text style={[type.caption, { color: t.muted }]}>
              {record.attribution ? `by ${record.attribution.name}` : 'Anonymous'}
              {record.attribution?.socialHandle ? ` · ${record.attribution.socialHandle}` : ''}
              {record.distanceM != null ? ` · ${formatDistance(record.distanceM)} away` : ''}
            </Text>
            <Row style={{ gap: space.sm, marginTop: 4, flexWrap: 'wrap' }}>
              {record.changeFlag ? (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    backgroundColor: t.surface,
                    borderRadius: radius.pill,
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                  }}
                >
                  <Icon name="alert" size={14} color={t.accent} />
                  <Text style={[type.caption, { color: t.accent, fontWeight: '600' }]}>
                    {CHANGE_REASON_LABEL[record.changeFlag as ChangeFlagReason] ??
                      'Change reported'}
                  </Text>
                </View>
              ) : record.lastVerifiedAt ? (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    backgroundColor: t.surface,
                    borderRadius: radius.pill,
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                  }}
                >
                  <Icon name="done" size={14} color={t.signalGreen} />
                  <Text style={[type.caption, { color: t.muted, fontWeight: '600' }]}>
                    {formatVerifiedAgo(record.lastVerifiedAt)}
                  </Text>
                </View>
              ) : null}
              <Tap
                accessibilityRole="button"
                accessibilityLabel="Verify location accuracy"
                onPress={() => setVerifySheet(true)}
                style={{
                  backgroundColor: t.surface,
                  borderRadius: radius.pill,
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                }}
              >
                <Text style={[type.caption, { color: t.ink, fontWeight: '600' }]}>Verify info</Text>
              </Tap>
            </Row>
          </View>

          <Row wrap style={{ gap: space.sm }}>
            <Icon name="aperture" size={18} color={t.muted} />
            {[
              ...record.goodFor.map((g) => label('good_for', g)),
              ...(record.goodForCustom ?? []),
            ].map((g) => (
              <View
                key={g}
                style={{
                  backgroundColor: t.surface,
                  borderRadius: radius.pill,
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                }}
              >
                <Text style={[type.caption, { color: t.ink, fontWeight: '600' }]}>{g}</Text>
              </View>
            ))}
          </Row>
          {record.goodForNote ? <Body muted>{record.goodForNote}</Body> : null}

          {/* Light & direction: what a scout needs to plan the shot, each with its meaning. */}
          <View style={{ gap: space.md }}>
            <Label>Light & direction</Label>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              <Fact
                icon="sunset"
                title="Best light"
                value={[
                  ...record.bestLight.map((b) => label('best_light', b)),
                  ...(record.bestLightCustom ?? []),
                ].join(', ')}
                sub={record.bestLightNote ?? undefined}
              />
              <Fact
                icon="compass"
                title="Camera faces"
                value={record.bearingDeg == null ? 'Unknown' : formatBearing(record.bearingDeg)}
                sub={
                  record.sun && record.bearingDeg != null
                    ? `${LIGHT[lightAngle(record.bearingDeg, record.sun)]} at capture`
                    : undefined
                }
              />
              {record.sun ? (
                <Fact
                  icon="sun"
                  title="Sun at capture"
                  value={
                    record.sun.elevationDeg >= 0
                      ? `${Math.round(record.sun.elevationDeg)}° above the horizon`
                      : `${Math.round(-record.sun.elevationDeg)}° below the horizon`
                  }
                  sub={`From the ${formatBearing(record.sun.azimuthDeg).split(' ')[1]} · ${Math.round(record.sun.azimuthDeg)}°`}
                />
              ) : null}
              <Fact
                icon="camera"
                title="Captured"
                value={new Date(record.capturedAt).toLocaleDateString(undefined, {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
                sub={new Date(record.capturedAt).toLocaleTimeString(undefined, {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              />
            </View>
            <LightPlanner
              recordId={record.id}
              recordLabel={record.label}
              lat={record.lat}
              lon={record.lon}
              bearingDeg={record.bearingDeg}
              focalLength35mm={record.focalLength35mm}
              capturedAt={record.capturedAt}
              showMoonByDefault={
                record.bestLight.includes('night') || record.goodFor.includes('night_astro')
              }
              selectedTime={planTime}
              onTimeChange={setPlanTime}
            />
            <WeatherStrip
              lat={record.lat}
              lon={record.lon}
              selectedTime={planTime}
              onSelectDay={setPlanTime}
              showDroneHint={record.advanced.rules?.drone !== 'no_fly'}
            />
          </View>

          {/* Where: coordinates with what they mean, and a way to use them. */}
          <View style={{ gap: space.md }}>
            <Label>Location</Label>
            {mapsAvailable ? (
              <View
                style={{
                  height: 170,
                  borderRadius: radius.card,
                  overflow: 'hidden',
                  backgroundColor: t.surface,
                }}
              >
                <MapView
                  style={StyleSheet.absoluteFill}
                  initialRegion={{
                    latitude: record.lat,
                    longitude: record.lon,
                    latitudeDelta: 0.0045,
                    longitudeDelta: 0.0045,
                  }}
                  scrollEnabled={false}
                  zoomEnabled={false}
                  rotateEnabled={false}
                  pitchEnabled={false}
                  onPress={openInMaps}
                >
                  {fovCoords ? (
                    <Polygon
                      coordinates={fovCoords}
                      fillColor={isDark ? 'rgba(255, 255, 255, 0.22)' : 'rgba(10, 10, 10, 0.16)'}
                      strokeColor={isDark ? 'rgba(255, 255, 255, 0.7)' : 'rgba(10, 10, 10, 0.55)'}
                      strokeWidth={1.5}
                    />
                  ) : null}
                  {sunRayEnd && planSun ? (
                    <Polyline
                      coordinates={[{ latitude: record.lat, longitude: record.lon }, sunRayEnd]}
                      strokeColor={planSun.elevationDeg >= 0 ? '#E5A00D' : '#8C8C8C'}
                      strokeWidth={2.5}
                      lineDashPattern={planSun.elevationDeg >= 0 ? undefined : [6, 6]}
                    />
                  ) : null}
                  <Marker
                    coordinate={{ latitude: record.lat, longitude: record.lon }}
                    pinColor={t.accent}
                  />
                </MapView>
              </View>
            ) : null}
            <Tap
              accessibilityRole="button"
              accessibilityLabel={`Open ${record.label} in Maps`}
              onPress={() => setMapsSheet(true)}
              scaleTo={0.98}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: space.md,
                backgroundColor: t.surface,
                borderRadius: radius.card,
                padding: space.lg,
              }}
            >
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  backgroundColor: t.raised,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="pin.fill" size={20} color={t.ink} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Mono style={{ fontSize: 14, color: t.ink }}>
                  {formatCoordinates(record.lat, record.lon, 5)}
                </Mono>
                <Text style={[type.caption, { color: t.muted }]}>
                  {[
                    record.accuracyM != null
                      ? `Accurate to ±${Math.round(record.accuracyM)} m`
                      : 'Placed by hand',
                    record.distanceM != null
                      ? `${formatDistance(record.distanceM)} from you`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>
              <Text style={[type.bodyStrong, { color: t.ink }]}>Directions</Text>
              <Icon name="forward" size={16} color={t.muted} />
            </Tap>
          </View>

          {shownFacts.length ? (
            <View style={{ gap: space.md }}>
              <Label>Access & practical</Label>
              <Card style={{ gap: 0, paddingVertical: space.xs }}>
                {shownFacts.map(([k, v], i) => (
                  <Row
                    key={k}
                    style={{
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      paddingVertical: space.md,
                      borderTopWidth: i ? StyleSheet.hairlineWidth : 0,
                      borderColor: t.divider,
                    }}
                  >
                    <Text style={[type.body, { color: t.muted }]}>{k}</Text>
                    <Text
                      style={[
                        type.bodyStrong,
                        {
                          color: t.ink,
                          flexShrink: 1,
                          textAlign: 'right',
                          textTransform: 'capitalize',
                        },
                      ]}
                    >
                      {v}
                    </Text>
                  </Row>
                ))}
              </Card>
            </View>
          ) : null}

          {own && status ? (
            <OwnerControls
              id={record.id}
              status={status}
              attributed={Boolean(record.attribution)}
              onChanged={() => void load()}
            />
          ) : null}

          <Body muted>
            Access, light and conditions are shared by the community and may change. Always check
            before you go.
          </Body>
        </Animated.View>

        {sameSpot.length ? (
          <Animated.View
            entering={FadeIn.duration(300)}
            style={{ paddingTop: space.xl, gap: space.md }}
          >
            <View style={{ paddingHorizontal: space.lg }}>
              <Label>Other angles at this spot</Label>
            </View>
            <MasonryGrid edge={grid.edge} tiles={sameSpot.map(recordTile)} />
          </Animated.View>
        ) : null}

        {similar.length ? (
          <Animated.View
            entering={FadeIn.duration(300)}
            style={{ paddingTop: space.xl, gap: space.md }}
          >
            <View style={{ paddingHorizontal: space.lg }}>
              <Label>Similar spots</Label>
            </View>
            <MasonryGrid edge={grid.edge} tiles={similar.map(recordTile)} />
          </Animated.View>
        ) : null}

        {moreNearby.length ? (
          <Animated.View
            entering={FadeIn.duration(300)}
            style={{ paddingTop: space.xl, gap: space.md }}
          >
            <View style={{ paddingHorizontal: space.lg }}>
              <Label>More nearby</Label>
            </View>
            <MasonryGrid edge={grid.edge} tiles={moreNearby.map(recordTile)} />
          </Animated.View>
        ) : null}
      </ScrollView>
      {backButton}

      <Sheet visible={verifySheet} onClose={() => setVerifySheet(false)}>
        <SheetAction
          icon="done"
          label="Still accurate"
          onPress={() => void submitVerification('accurate')}
        />
        {CHANGE_FLAG_REASONS.map((r) => (
          <SheetAction
            key={r}
            icon="alert"
            label={`Report: ${CHANGE_REASON_LABEL[r]}`}
            onPress={() => void submitVerification('changed', r)}
          />
        ))}
      </Sheet>

      <Sheet visible={mapsSheet} onClose={() => setMapsSheet(false)}>
        {Platform.OS === 'ios' ? (
          <SheetAction icon="navigate" label="Apple Maps" onPress={openInMaps} />
        ) : null}
        <SheetAction
          icon="map"
          label="Google Maps"
          onPress={() =>
            void Linking.openURL(
              `https://www.google.com/maps/search/?api=1&query=${record.lat},${record.lon}`,
            )
          }
        />
        <SheetAction
          icon="navigate"
          label="Waze"
          onPress={() =>
            void Linking.openURL(`https://waze.com/ul?ll=${record.lat},${record.lon}&navigate=yes`)
          }
        />
        {record.advanced.rules?.drone !== 'no_fly' ? (
          <SheetAction
            icon="drone"
            label="Check drone airspace (OpenAIP)"
            onPress={() =>
              void Linking.openURL(
                `https://www.openaip.net/map?lat=${record.lat}&lon=${record.lon}&zoom=13`,
              )
            }
          />
        ) : null}
      </Sheet>

      <Sheet visible={menu} onClose={() => setMenu(false)}>
        {own ? (
          <SheetAction
            icon="edit"
            label="Edit notes"
            onPress={() => router.push(`/edit/${record.id}`)}
          />
        ) : null}
        <SheetAction icon="navigate" label="Open in Maps" onPress={openInMaps} />
        <SheetAction
          icon="bookmark"
          label="Save to a project"
          onPress={() => router.push(`/save/${record.id}`)}
        />
        {!own ? (
          <SheetAction
            icon="flag"
            label="Report this location"
            onPress={() => router.push(`/report/${record.id}`)}
          />
        ) : null}
        {!own ? (
          <SheetAction
            icon="block"
            label="Block this member"
            onPress={() => confirmBlock(record.id)}
          />
        ) : null}
      </Sheet>
    </View>
  );
}

/**
 * Block the author (D-41): all their locations disappear for this member at once, and the
 * location goes to moderators. The author stays anonymous and isn't told.
 */
function confirmBlock(id: string) {
  Alert.alert(
    'Block this member?',
    "You won't see any of their locations again. They won't be told, and they stay anonymous to you. We'll also review this location. You can unblock in Menu → Blocked members.",
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Block',
        style: 'destructive',
        onPress: async () => {
          try {
            await api(`/v1/records/${id}/block`, { method: 'POST' });
            router.back();
          } catch {
            Alert.alert('Could not block', 'Check your connection and try again.');
          }
        },
      },
    ],
  );
}

/** A photo-data card: icon and label on top, the value as the headline, its meaning below. */
function Fact({
  icon,
  title,
  value,
  sub,
}: {
  icon: IconName;
  title: string;
  value: string;
  sub?: string;
}) {
  const t = useTheme();
  return (
    <View
      style={{
        flexGrow: 1,
        flexBasis: '45%',
        backgroundColor: t.surface,
        borderRadius: radius.card,
        padding: space.lg,
        gap: space.sm,
      }}
    >
      <Row style={{ gap: 6 }}>
        <Icon name={icon} size={18} color={t.muted} />
        <Text style={[type.label, { color: t.muted, textTransform: 'uppercase' }]}>{title}</Text>
      </Row>
      <Text style={[type.headline, { color: t.ink }]}>{value}</Text>
      {sub ? <Text style={[type.caption, { color: t.muted }]}>{sub}</Text> : null}
    </View>
  );
}

function OwnerControls(props: {
  id: string;
  status: RecordStatusResponse;
  attributed: boolean;
  onChanged(): void;
}) {
  const t = useTheme();
  const [attributed, setAttributed] = useState(props.attributed);

  async function setName(on: boolean) {
    try {
      if (on) {
        const legal = await api<{ attribution_notice: string }>('/v1/legal');
        await api(`/v1/me/records/${props.id}`, {
          method: 'PATCH',
          body: { attributed: true, noticeVersion: legal.attribution_notice },
        });
      } else {
        await api(`/v1/me/records/${props.id}`, { method: 'PATCH', body: { attributed: false } });
      }
      setAttributed(on);
      props.onChanged();
    } catch {}
  }

  return (
    <Card>
      <Text style={[type.headline, { color: t.ink }]}>
        Your location · {STATUS_LABEL[props.status.status]}
      </Text>
      <Row style={{ justifyContent: 'space-between' }}>
        <Body muted>{attributed ? 'Your name is shown.' : 'Anonymous to others.'}</Body>
        <Switch
          value={attributed}
          style={{ alignSelf: 'center' }}
          accessibilityLabel="Show my name on this location"
          onValueChange={(on) =>
            on
              ? Alert.alert(
                  'Show your name on this location?',
                  'Showing your name links you to this place and the time you were here. You are responsible for this choice. We recommend keeping your locations anonymous.',
                  [
                    { text: 'Keep anonymous', style: 'cancel' },
                    { text: 'Show my name', onPress: () => void setName(true) },
                  ],
                )
              : void setName(false)
          }
        />
      </Row>
      <Button
        label="Delete location"
        kind="danger"
        size="small"
        onPress={() =>
          Alert.alert(
            'Delete this location?',
            'It is removed for everyone, including saved projects. This cannot be undone.',
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Delete',
                style: 'destructive',
                onPress: async () => {
                  try {
                    await api(`/v1/me/records/${props.id}`, { method: 'DELETE' });
                    router.back();
                  } catch (err) {
                    if (err instanceof ApiError)
                      Alert.alert('Could not delete', 'Try again later.');
                  }
                },
              },
            ],
          )
        }
      />
    </Card>
  );
}
