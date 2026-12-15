import { useAppTheme } from '@/src/app-theme';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { type ReactNode, useCallback, useRef, useState } from 'react';
import {
  PixelRatio,
  Platform,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { captureRef, releaseCapture } from 'react-native-view-shot';

import { showAlert } from '@/src/components/app-dialog';
import { chooseProfile } from '@/src/components/community-access';
import { LibrarySheet } from '@/src/components/library-sheet';
import { PrimaryButton } from '@/src/components/primary-button';
import { profileIsDark, profilePalette, type ProfileTheme } from '@/src/profile-theme';
import { useAuth } from '@/src/providers/auth-provider';
import { postRoom, useCommunity } from '@/src/services/community';
import { captureShareImage, shareToInstagramOrSystem } from '@/src/services/share-room';
import type { Profile } from '@/src/store/library-store';
import { radii, typography } from '@/src/theme';
import { buildAppCommunityShareMessage } from '@/src/utils/deep-links';

export const PROFILE_METRIC_TONES = {
  completed: {
    light: { bg: '#E4EBE0', iconBg: '#FAF5EE', accent: '#4D6344', border: '#D1DEC9' },
    dark: { bg: '#2A3429', iconBg: '#364335', accent: '#B6D0A8', border: '#3E4D3C' },
  },
  collection: {
    light: { bg: '#F3E5DB', iconBg: '#FAF5EE', accent: '#9A4B31', border: '#E5CEBE' },
    dark: { bg: '#3B2C24', iconBg: '#4A382E', accent: '#E5A385', border: '#594236' },
  },
  memories: {
    light: { bg: '#E3EAEF', iconBg: '#FAF5EE', accent: '#425E74', border: '#CCD8E0' },
    dark: { bg: '#26313A', iconBg: '#313F4A', accent: '#A8C5DB', border: '#3E4E5C' },
  },
} as const;


export function ProfileShareSheet({
  visible,
  edition,
  isNight,
  profile,
  username,
  children,
  onClose,
}: {
  visible: boolean;
  edition: ProfileTheme;
  isNight: boolean;
  profile: Profile;
  username?: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const { colors, darkTheme } = useAppTheme();
  const [posterHeight, setPosterHeight] = useState(0);
  const [space, setSpace] = useState<{ width: number; height: number }>();
  const scale = space && posterHeight > 0
    ? Math.min(space.width / POSTER_WIDTH, space.height / posterHeight)
    : 1;
  const { user } = useAuth();
  const communityProfile = useCommunity((state) => state.profile);
  const cardRef = useRef<View>(null);
  const pendingActionRef = useRef<(() => Promise<void>) | undefined>(undefined);

  const [busy, setBusy] = useState<'image' | 'feed' | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const palette = profilePalette(edition);
  const dark = profileIsDark(edition, isNight);
  const surface = palette?.surface ?? (dark ? darkTheme.surface : colors.paper);
  const ink = palette?.ink ?? (dark ? darkTheme.text : colors.ink);
  const muted = palette?.muted ?? (dark ? darkTheme.textMuted : colors.muted);
  const line = palette?.line ?? (dark ? darkTheme.border : colors.line);
  const accent = palette?.accent ?? (dark ? darkTheme.selectionText : colors.sageDark);

  const isPublic = Boolean(user && communityProfile?.visible);

  const runAfterDismiss = useCallback((action: () => Promise<void>) => {
    if (Platform.OS === 'ios') {
      pendingActionRef.current = action;
      onClose();
    } else {
      void action();
    }
  }, [onClose]);

  const handleShareImage = async () => {
    if (busy || !cardRef.current) return;
    if (Platform.OS === 'ios') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setFeedback(null);
    setBusy('image');
    try {
      // ViewShot uses points on iOS and physical pixels on Android.
      const outputWidth = Platform.OS === 'ios' ? 1080 / PixelRatio.get() : 1080;
      const capturedUri = await captureShareImage(() =>
        captureRef(cardRef, {
          format: 'png',
          quality: 1,
          ...(posterHeight > 0 && {
            width: outputWidth,
            height: Math.round(outputWidth * posterHeight / POSTER_WIDTH),
          }),
          result: 'tmpfile',
        }),
      );
      setBusy(null);
      runAfterDismiss(async () => {
        try {
          await shareToInstagramOrSystem({
            imageUri: capturedUri,
            dialogTitle: `Perfil de ${profile.name.trim() || 'Leitor(a)'} · Nookly`,
          });
        } finally {
          releaseCapture(capturedUri);
        }
      });
    } catch {
      setBusy(null);
      setFeedback({ kind: 'error', text: 'Não foi possível gerar a imagem agora. Tente novamente.' });
    }
  };

  const handleShareLink = () => {
    if (busy) return;
    if (Platform.OS === 'ios') void Haptics.selectionAsync();
    setFeedback(null);
    if (!user) {
      onClose();
      router.push('/account');
      return;
    }
    const sharePayload = username ? buildAppCommunityShareMessage(username, 'profile') : undefined;
    if (!sharePayload) {
      showAlert(
        'Escolha seu @',
        'Defina um @ no perfil para compartilhar o link direto do seu perfil.',
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Definir @',
            onPress: () => {
              onClose();
              router.push('/edit-profile');
            },
          },
        ],
      );
      return;
    }
    runAfterDismiss(async () => {
      try {
        await Share.share(
          { message: sharePayload.message, title: sharePayload.title },
          { subject: sharePayload.title },
        );
      } catch {
        // Cancelado ou indisponível no dispositivo.
      }
    });
  };

  const handlePostToFeed = () => {
    if (busy) return;
    if (Platform.OS === 'ios') void Haptics.selectionAsync();
    setFeedback(null);
    if (!user) {
      onClose();
      router.push('/account');
      return;
    }
    if (!isPublic) {
      onClose();
      chooseProfile(true);
      return;
    }
    showAlert(
      'Publicar perfil no feed?',
      'Seu perfil e cantinho vão aparecer no feed da comunidade.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Publicar',
          onPress: () => {
            setBusy('feed');
            void postRoom()
              .then(() => {
                if (Platform.OS === 'ios') {
                  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                }
                setFeedback({ kind: 'success', text: 'Publicado no feed da comunidade.' });
              })
              .catch(() => {
                setFeedback({ kind: 'error', text: 'Não foi possível publicar agora. Tente novamente.' });
              })
              .finally(() => setBusy(null));
          },
        },
      ],
    );
  };

  const handleDismiss = () => {
    setSpace(undefined);
    setPosterHeight(0);
    setFeedback(null);
    const pending = pendingActionRef.current;
    pendingActionRef.current = undefined;
    if (pending) void pending();
  };

  return (
    <LibrarySheet
      visible={visible}
      title="Compartilhar perfil"
      onClose={onClose}
      onDismiss={handleDismiss}
      fullHeight
      footer={visible && (
        <View style={styles.actionsWrap}>
          <PrimaryButton
            label={busy === 'image' ? 'Preparando imagem…' : 'Compartilhar imagem'}
            loading={busy === 'image'}
            disabled={Boolean(busy)}
            icon="share-outline"
            isNight={dark}
            backgroundColor={palette?.accent}
            textColor={palette?.bg}
            onPress={() => {
              void handleShareImage();
            }}
          />

          <View style={styles.secondaryRow}>
            <PrimaryButton tone="secondary" icon="link-outline" label="Enviar link"
              accessibilityLabel="Compartilhar link do perfil" disabled={Boolean(busy)} isNight={dark}
              backgroundColor={palette?.bg} textColor={ink} style={styles.secondaryAction} onPress={handleShareLink} />
            <PrimaryButton tone="secondary" icon="paper-plane-outline" label="Postar no feed"
              accessibilityLabel="Publicar perfil no feed da comunidade" disabled={Boolean(busy)} loading={busy === 'feed'}
              isNight={dark} backgroundColor={palette?.bg} textColor={ink} style={styles.secondaryAction} onPress={handlePostToFeed} />
          </View>
        </View>
      )}
      borderColor={palette?.line}
      backgroundColor={surface}
      textColor={ink}
      mutedColor={muted}
    >
      {visible ? (
        <View style={styles.body}>
          <View style={styles.stage} onLayout={({ nativeEvent: { layout } }) => {
            if (layout.width > 0 && layout.height > 0) setSpace(layout);
          }}>
            <View
              style={[styles.preview, {
                width: POSTER_WIDTH * scale,
                // The first layout must be unconstrained so the profile can measure itself.
                height: posterHeight > 0 ? Math.ceil(posterHeight * scale) : undefined,
              }]}
            >
              <View collapsable={false} pointerEvents="none" style={[styles.canvas, { transform: [{ scale }] }]}>
                <View ref={cardRef} collapsable={false} onLayout={({ nativeEvent }) => {
                  if (nativeEvent.layout.height > 0) setPosterHeight(nativeEvent.layout.height);
                }}>
                  {children}
                </View>
              </View>
              <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.frame, { borderColor: line }]} />
            </View>
          </View>

          {feedback ? (
            <Text
              style={[
                styles.feedback,
                { color: feedback.kind === 'error' ? (dark ? darkTheme.danger : colors.danger) : accent },
              ]}
            >
              {feedback.text}
            </Text>
          ) : null}
        </View>
      ) : null}
    </LibrarySheet>
  );
}

export const POSTER_WIDTH = 390;

const styles = StyleSheet.create({
  body: { flex: 1, gap: 8, paddingVertical: 6 },
  stage: { flex: 1, justifyContent: 'center', overflow: 'hidden' },
  canvas: { width: POSTER_WIDTH, flexShrink: 0, transformOrigin: 'top left' },
  frame: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radii.large, borderCurve: 'continuous' },
  preview: {
    flexShrink: 0,
    alignSelf: 'center',
    borderRadius: radii.large,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  feedback: {
    fontFamily: typography.ui,
    fontSize: 13,
    textAlign: 'center',
    fontWeight: '500',
  },
  actionsWrap: {
    paddingTop: 6,
    gap: 8,
  },
  secondaryRow: { flexDirection: 'row', gap: 10 },
  secondaryAction: { flex: 1, paddingHorizontal: 4 },
});
