import { useAppTheme, makeThemeStyles } from '@/src/app-theme';
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import { ProfileAvatar } from '@/src/components/profile-avatar';
import type { Profile } from '@/src/store/library-store';
import { typography } from '@/src/theme';

export function ProfileSharePreview({ profile, isNight }: { profile: Profile; isNight: boolean }) {
  const { colors, darkTheme } = useAppTheme();
  const styles = useStyles();
  const { avatar: previewAvatar, name, bio, bioAttribution } = profile;
  const selection = isNight ? darkTheme.selection : colors.sageSoft;
  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  return (
        <View style={[styles.previewCard, isNight && styles.nightCard]}>
          <Image source={require('@/assets/images/profile-books-art.png')} contentFit="contain" accessible={false} pointerEvents="none" style={[styles.previewArtwork, isNight && styles.nightArtwork]} />
          <View style={styles.identity}>
            <ProfileAvatar avatar={previewAvatar} name={name} fallbackColor={selection} fallbackTextColor={accent} size={50} />
            <Text style={[styles.previewName, isNight && styles.nightText]}>{name.trim() || 'Leitor(a)'}</Text>
          </View>
          {bio.trim() ? (
            <View style={[styles.previewQuote, isNight && styles.nightDivider]}>
              <Text selectable style={[styles.quote, isNight && styles.nightText]}>“{bio.trim()}”</Text>
              {bioAttribution.trim() ? <Text selectable style={[styles.description, isNight && styles.nightMuted]}>— {bioAttribution.trim()}</Text> : null}
            </View>
          ) : null}
        </View>
  );
}

const useStyles = makeThemeStyles(({ colors, darkTheme }) => StyleSheet.create({
  previewArtwork: { position: 'absolute', width: 84, height: 96, right: -8, bottom: -4 },
  nightArtwork: { opacity: 0.75 },
  description: { color: colors.muted, fontFamily: typography.ui, fontSize: 14, lineHeight: 21 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  previewCard: { gap: 16, padding: 18, overflow: 'hidden', borderRadius: 20, borderCurve: 'continuous', backgroundColor: colors.paper },
  previewName: { flex: 1, color: colors.ink, fontFamily: typography.editorial, fontSize: 24, lineHeight: 32 },
  previewQuote: { gap: 8, paddingTop: 14, paddingRight: 60, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  quote: { color: colors.ink, fontFamily: typography.editorial, fontSize: 17, lineHeight: 26 },
  nightCard: { backgroundColor: darkTheme.surface },
  nightPreview: { backgroundColor: darkTheme.surfaceElevated },
  nightDivider: { borderTopColor: darkTheme.border },
  nightText: { color: darkTheme.text },
  nightMuted: { color: darkTheme.textMuted },
}));
