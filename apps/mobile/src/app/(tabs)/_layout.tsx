import { Tabs, router } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Tap } from '../../ui';
import { ChromeProvider, useChrome } from '../../ui/chrome';
import { Icon, type IconName } from '../../ui/icon';

type TabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];

/** Four tabs plus the camera button fill narrow phones, so the tab width follows the screen. */
const TAB_MAX = 64;
const GAP = 4;
/** Everything beside the tabs: margins, pill padding and gaps, the camera button and its gap. */
const BESIDE = 32 + 12 + 3 * GAP + 12 + 64;
const DROP = 130;

const TABS: Record<string, { label: string; icon: IconName; active: IconName }> = {
  feed: { label: 'Feed', icon: 'feed', active: 'feed.fill' },
  map: { label: 'Map', icon: 'map', active: 'map.fill' },
  viewfinder: { label: 'Viewfinder', icon: 'viewfinder', active: 'viewfinder.fill' },
  profile: { label: 'Profile', icon: 'profile', active: 'profile.fill' },
};

/** Feed · Map · Viewfinder · Profile in a floating pill, plus the round Camera button (D-46). */
export default function TabsLayout() {
  return (
    <ChromeProvider>
      <Tabs
        screenOptions={{ headerShown: false, animation: 'fade' }}
        tabBar={(props) => <FloatingBar {...props} />}
      >
        <Tabs.Screen name="feed" />
        <Tabs.Screen name="map" />
        <Tabs.Screen name="viewfinder" />
        <Tabs.Screen name="profile" />
      </Tabs>
    </ChromeProvider>
  );
}

/**
 * Dark pill with single-weight icons; the selected tab gets a soft backplate that springs to it
 * and a filled icon (never colour alone). The camera button sits beside it. All motion runs on
 * the UI thread (Reanimated): see ui/chrome for the staggered hide and elastic return.
 */
function FloatingBar({ state, navigateToTab }: TabBarProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const tabW = Math.min(TAB_MAX, Math.floor((width - BESIDE) / 4));
  const step = tabW + GAP;
  const { hidden, hiddenLate } = useChrome();
  const routes = state.routes.filter((r) => TABS[r.name]);
  const activeIndex = Math.max(
    0,
    routes.findIndex((r) => r.key === state.routes[state.index]?.key),
  );

  const slide = useSharedValue(activeIndex * step);
  useEffect(() => {
    slide.value = withSpring(activeIndex * step, {
      damping: 18,
      stiffness: 220,
      mass: 0.8,
      reduceMotion: ReduceMotion.System,
    });
  }, [activeIndex, slide, step]);

  const pillStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: hidden.value * DROP }],
  }));
  const cameraStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: hiddenLate.value * DROP }],
  }));
  const indicatorStyle = useAnimatedStyle(() => ({ transform: [{ translateX: slide.value }] }));

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: insets.bottom + 12 }]}>
      <Animated.View style={[styles.pill, pillStyle]} accessibilityRole="tablist">
        <Animated.View
          pointerEvents="none"
          style={[styles.indicator, { width: tabW }, indicatorStyle]}
        />
        {routes.map((route) => {
          const tab = TABS[route.name]!;
          const focused = state.routes[state.index]?.key === route.key;
          return (
            <Tap
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={tab.label}
              onPress={() => {
                if (!focused) navigateToTab(route.key);
              }}
              scaleTo={0.9}
              style={[styles.tab, { width: tabW }]}
            >
              <Icon name={focused ? tab.active : tab.icon} size={24} color="#FFFFFF" />
            </Tap>
          );
        })}
      </Animated.View>
      <Animated.View style={cameraStyle}>
        <Tap
          accessibilityRole="button"
          accessibilityLabel="Capture a location"
          onPress={() => router.push('/capture')}
          scaleTo={0.92}
          style={styles.camera}
        >
          <Icon name="camera.fill" size={28} color="#111111" />
        </Tap>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  pill: {
    flexDirection: 'row',
    backgroundColor: 'rgba(24,24,24,0.94)',
    borderRadius: 999,
    padding: 6,
    gap: GAP,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  tab: {
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  indicator: {
    position: 'absolute',
    left: 6,
    top: 6,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  camera: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(0,0,0,0.2)',
  },
});
