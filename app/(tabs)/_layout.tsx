import Ionicons from '@expo/vector-icons/Ionicons';
import { requireOptionalNativeModule } from 'expo';
import { Tabs, usePathname } from 'expo-router';
import { useEffect, useState, type ComponentProps } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLibraryAppearance } from '@/src/hooks/use-library-appearance';
import { resolveAmbience } from '@/src/types/ambience';
import { useRoomEditor } from '@/src/store/room-editor-store';
import { useLibraryStore } from '@/src/store/library-store';
import { colors, darkTheme } from '@/src/theme';

const items = {
  index: { label: 'Ambiente', icon: 'home-outline' },
  diary: { label: 'Diário', icon: 'reader-outline' },
  books: { label: 'Biblioteca', icon: 'library-outline' },
  activity: { label: 'Atividade', icon: 'time-outline' },
  profile: { label: 'Perfil', icon: 'person-circle-outline' },
} as const;

// An older development client may not contain the new native module yet.
const glassModule = Platform.OS === 'ios' && requireOptionalNativeModule('ExpoGlassEffect')
  // Load the native view only when the running binary contains its module.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  ? require('expo-glass-effect') as typeof import('expo-glass-effect')
  : null;
const supportsGlass = glassModule?.isLiquidGlassAvailable() ?? false;
const GlassSurface = glassModule?.GlassView ?? View;

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

function Dock({ state, navigation, night }: TabBarProps & { night: boolean }) {
  const insets = useSafeAreaInsets();
  const [reduceTransparency, setReduceTransparency] = useState(true);
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceTransparencyEnabled().then(value => { if (active) setReduceTransparency(value); });
    const subscription = AccessibilityInfo.addEventListener('reduceTransparencyChanged', setReduceTransparency);
    return () => { active = false; subscription.remove(); };
  }, []);
  const glass = supportsGlass && !reduceTransparency;
  const ink = night ? darkTheme.text : colors.ink;
  const surface = night ? darkTheme.surface : colors.paper;
  const buttons = state.routes.map((route, index) => {
    const item = items[route.name as keyof typeof items];
    if (!item) return null;
    const focused = state.index === index;
    const library = route.name === 'books';
    return <Pressable key={route.key} accessibilityRole="tab" accessibilityLabel={item.label}
      accessibilityState={{ selected: focused }}
      onPress={() => {
        const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
        if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
      }}
      onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
      style={styles.tab}>
      {({ pressed }) => <View style={[styles.indicator,
        focused && { backgroundColor: night ? '#FFFFFF14' : '#33291F0D' },
        pressed && { backgroundColor: night ? '#FFFFFF24' : '#33291F18' },
      ]}>
        <View style={[styles.icon, library && styles.library,
          library && { backgroundColor: night ? darkTheme.primary : colors.sageDark },
        ]}>
          <Ionicons name={item.icon} size={library ? 24 : 25}
            color={library ? (night ? darkTheme.actionText : colors.paper) : ink} accessible={false} />
        </View>
      </View>}
    </Pressable>;
  });
  return <View pointerEvents="box-none" style={[styles.dockSpace, { paddingBottom: Math.max(insets.bottom, 12) }]}>
    <View style={[styles.shadow, !glass && { shadowColor: '#000', shadowOpacity: night ? 0.22 : 0.08, shadowRadius: 16, shadowOffset: { width: 0, height: 5 }, elevation: 6 }]}>
      {glass ? <GlassSurface style={styles.surface} glassEffectStyle="regular" colorScheme={night ? 'dark' : 'light'}>{buttons}</GlassSurface>
        : <View style={[styles.surface, { backgroundColor: surface, borderWidth: StyleSheet.hairlineWidth, borderColor: night ? darkTheme.border : colors.line }]}>{buttons}</View>}
    </View>
  </View>;
}

export default function TabLayout() {
  const ambienceMode = useLibraryStore(state => state.ambienceMode);
  const night = resolveAmbience(ambienceMode) === 'night';
  const libraryBg = useLibraryAppearance().palette.background;
  const pathname = usePathname();
  const isOrganizing = useRoomEditor(state => Boolean(state.draft));
  const hasReadingSession = useLibraryStore(state => Boolean(state.activeReadingTimer));
  const hidden = pathname === '/diary/note' || (pathname === '/' && (isOrganizing || hasReadingSession));
  const hasOwnTopInset = pathname === '/diary/note' || pathname === '/diary/collection' || pathname === '/books/catalog';
  return <Tabs screenOptions={{ headerShown: false, animation: 'none' }}
    screenLayout={({ children, route }) => Platform.OS === 'ios' && route.name !== 'index'
      ? <SafeAreaView
          edges={hasOwnTopInset ? [] : ['top']}
          style={{ flex: 1, backgroundColor: route.name === 'books' && pathname !== '/books/catalog' ? libraryBg : (night ? darkTheme.bg : colors.cream) }}
        >
          {children}
        </SafeAreaView>
      : children}
    tabBar={props => hidden ? null : <Dock {...props} night={night} />}>
    {Object.entries(items).map(([name, item]) => <Tabs.Screen key={name} name={name} options={{ title: item.label }} />)}
  </Tabs>;
}

const styles = StyleSheet.create({
  dockSpace: { position: 'absolute', bottom: 0, left: 0, right: 0, paddingHorizontal: 20, paddingTop: 8, alignItems: 'center' },
  shadow: { width: '100%', maxWidth: 480, borderRadius: 36 },
  surface: { height: 64, borderRadius: 36, padding: 5, flexDirection: 'row', alignItems: 'center', overflow: 'hidden' },
  tab: { flex: 1, height: 54, alignItems: 'center', justifyContent: 'center' },
  indicator: { width: '100%', maxWidth: 78, height: 54, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  library: { borderRadius: 22 },
});
