import { roomThemes } from '@/src/components/area-theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Canvas, LinearGradient, Path, Shadow, vec } from '@shopify/react-native-skia';
import * as Haptics from 'expo-haptics';
import { Tabs, usePathname } from 'expo-router';
import { useIsFocused } from 'expo-router/react-navigation';
import { useEffect, useState, type ComponentProps } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withSpring, withTiming, Easing } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppearanceEditor, useLibraryAppearance } from '@/src/hooks/use-library-appearance';
import { profilePalette } from '@/src/profile-theme';
import { AppThemeContext, useAppTheme } from '@/src/app-theme';
import { gardenInk, gardenPalettes } from '@/src/components/room/garden-palette';
import { useRoomPhase } from '@/src/hooks/use-room-phase';
import { useRoomEditor } from '@/src/store/room-editor-store';
import { useLibraryStore } from '@/src/store/library-store';
import { colors, darkTheme } from '@/src/theme';

const items = {
  index: { label: 'Ambiente', icon: 'home-outline', active: 'home' },
  diary: { label: 'Diário', icon: 'journal-outline', active: 'journal' },
  books: { label: 'Biblioteca', icon: 'library-outline', active: 'library' },
  activity: { label: 'Atividade', icon: 'time-outline', active: 'time' },
  profile: { label: 'Perfil', icon: 'person-circle-outline', active: 'person-circle' },
} as const;

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

function NooklyTabBar({ state, navigation, night, hidden, profile, garden }: TabBarProps & { garden?: typeof gardenPalettes.day; profile?: ReturnType<typeof profilePalette>; night: boolean; hidden: boolean }) {
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const [keyboardOpen, setKeyboardOpen] = useState(() => Keyboard.isVisible());
  const [trackWidth, setTrackWidth] = useState(0);
  const position = useSharedValue(state.index);
  const tabWidth = trackWidth / state.routes.length;
  const accent = garden?.surface ?? profile?.surface ?? (night ? darkTheme.selectionText : colors.sageDark);
  const ink = garden ? gardenInk.muted : profile?.muted ?? (night ? darkTheme.textMuted : colors.muted);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvent, () => setKeyboardOpen(true));
    const hide = Keyboard.addListener(hideEvent, () => setKeyboardOpen(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  useEffect(() => {
    position.set(withSpring(state.index, {
      stiffness: 640, damping: 48, overshootClamping: true, reduceMotion: ReduceMotion.System,
    }));
  }, [state.index, position]);

  const slide = useAnimatedStyle(() => ({
    transform: [{ translateX: position.get() * tabWidth }],
  }));

  const concealed = hidden || (focused && keyboardOpen);
  const visibility = useSharedValue(concealed ? 0 : 1);
  useEffect(() => {
    visibility.set(withTiming(concealed ? 0 : 1, {
      duration: concealed ? 130 : 160, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System,
    }));
  }, [concealed, visibility]);
  const reveal = useAnimatedStyle(() => ({
    opacity: visibility.get(),
    transform: [{ translateY: (1 - visibility.get()) * (80 + insets.bottom) }],
  }));

  return (
    <Animated.View pointerEvents={concealed ? 'none' : 'box-none'} accessibilityElementsHidden={concealed}
      importantForAccessibility={concealed ? 'no-hide-descendants' : 'auto'} style={[styles.dockSpace, reveal, {
      bottom: Math.max(insets.bottom, 12),
      paddingHorizontal: Math.max(24, insets.left, insets.right),
    }]}>
      <View style={[styles.surface, {
        backgroundColor: garden?.surface ?? profile?.surface ?? (night ? darkTheme.surface : colors.paper),
        borderColor: garden?.line ?? profile?.line ?? (night ? darkTheme.border : colors.line),
      }]}>
        <View accessibilityRole="tablist" style={styles.track}
          onLayout={event => setTrackWidth(event.nativeEvent.layout.width)}>
          {tabWidth > 0 && (
            <Animated.View pointerEvents="none" style={[styles.marker, { width: tabWidth }, slide]}>
              <Canvas style={styles.ribbon}>
                <Path path="M8 12 Q8 6 14 6 H46 Q52 6 52 12 V72 Q52 75 49 74 L30 62 L11 74 Q8 75 8 72 Z">
                  <LinearGradient start={vec(0, 6)} end={vec(0, 15)}
                    colors={garden ? [garden.line, garden.accent, garden.accent] : profile ? [profile.line, profile.accent, profile.accent] : night
                      ? ['#283229', '#566654', darkTheme.selection]
                      : ['#99A28F', '#F2F5EB', colors.sageSoft]}
                    positions={[0, 0.32, 1]} />
                  <Shadow dx={0} dy={2} blur={2} color="rgba(22, 29, 18, 0.24)" />
                </Path>
              </Canvas>
            </Animated.View>
          )}
          {state.routes.map((route, index) => {
            const item = items[route.name as keyof typeof items];
            const selected = state.index === index;
            const color = selected ? accent : ink;
            return (
              <Pressable key={route.key} accessibilityRole="tab" accessibilityLabel={item.label}
                accessibilityState={{ selected }}
                onPress={() => {
                  const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                  if (selected || event.defaultPrevented) return;
                  void Haptics.selectionAsync();
                  navigation.navigate(route.name);
                }}
                onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
                style={({ pressed }) => [styles.tab, pressed && styles.pressed]}>
                <Ionicons name={selected ? item.active : item.icon} size={22} color={color} accessible={false} />
              </Pressable>
            );
          })}
        </View>
      </View>
    </Animated.View>
  );
}

function isNestedTabRouteActive(route: TabBarProps['state']['routes'][number] | undefined) {
  if (!route) return false;
  const nestedState = route.state;
  const nestedName = nestedState
    ? nestedState.routes?.[nestedState.index ?? 0]?.name
    : (route.params as { screen?: string } | undefined)?.screen;
  return Boolean(nestedName && nestedName !== 'index');
}

export default function TabLayout() {
  const ambienceMode = useLibraryStore(state => state.ambienceMode);
  const phase = useRoomPhase(ambienceMode);
  const roomNight = phase === 'night';
  const { isNight: night, palette: profile } = useAppTheme();
  const { palette, isDarkSurface } = useLibraryAppearance();
  const pathname = usePathname();
  const isOrganizing = useRoomEditor(state => Boolean(state.draft));
  const hasReadingSession = useLibraryStore(state => Boolean(state.activeReadingTimer));
  const editingLibrary = useAppearanceEditor(state => !!state.draft);
  const hasOwnTopInset = pathname === '/diary/collection' || pathname === '/books/catalog';
  return <Tabs screenOptions={{ headerShown: false, animation: 'none' }}
    screenLayout={({ children, route }) => route.name !== 'index'
      ? <SafeAreaView
          edges={hasOwnTopInset ? [] : ['top']}
          style={{ flex: 1, backgroundColor: route.name === 'books' && pathname !== '/books/catalog' ? palette.background : (profile ? profile.bg : night ? darkTheme.bg : colors.cream) }}
        >
          {children}
        </SafeAreaView>
      : <AppThemeContext.Provider value={roomThemes[phase]}>{children}</AppThemeContext.Provider>}
    tabBar={props => {
      const activeRoute = props.state.routes[props.state.index];
      const hidden = isNestedTabRouteActive(activeRoute)
        || editingLibrary
        || (activeRoute?.name === 'index' && (isOrganizing || hasReadingSession));
      return (
        <NooklyTabBar
          garden={activeRoute?.name === 'index' ? gardenPalettes[phase] : undefined}
          profile={activeRoute?.name === 'index' || activeRoute?.name === 'books' ? undefined : profile}
          hidden={hidden}
          {...props}
          night={activeRoute?.name === 'books' ? isDarkSurface : activeRoute?.name === 'index' ? roomNight : night}
        />
      );
    }}>
    {Object.entries(items).map(([name, item]) => <Tabs.Screen key={name} name={name} options={{ title: item.label }} />)}
  </Tabs>;
}

const styles = StyleSheet.create({
  dockSpace: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  surface: {
    width: '100%', maxWidth: 400, borderRadius: 28, paddingHorizontal: 6, borderWidth: StyleSheet.hairlineWidth,
    shadowColor: colors.ink, shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3,
  },
  track: { flexDirection: 'row', height: 56 },
  marker: { position: 'absolute', top: 0, left: 0, height: 56, alignItems: 'center', justifyContent: 'center' },
  ribbon: { position: 'absolute', top: -10, width: 60, height: 84 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.58 },
});
