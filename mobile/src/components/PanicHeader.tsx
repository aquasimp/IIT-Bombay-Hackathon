import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, MONO_FONT } from '../theme';
import type { Language } from '../types';

interface Props {
  lang: Language;
  subtitle: string;
  noLoginBadge: string;
  call1930Label: string;
  onToggleLang: () => void;
}

export function PanicHeader({
  lang,
  subtitle,
  noLoginBadge,
  call1930Label,
  onToggleLang,
}: Props) {
  const handleCall1930 = async () => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
    await Linking.openURL('tel:1930').catch(() => {});
  };

  return (
    <View style={styles.header}>
      <View style={styles.topRow}>
        <View style={styles.brandBlock}>
          <View style={styles.titleRow}>
            <Ionicons name="shield-half-outline" size={20} color={COLORS.redAccent} />
            <Text style={styles.brandTitle}>GoldenHour</Text>
          </View>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{noLoginBadge}</Text>
          </View>
          <Text style={styles.subtitle}>{subtitle}</Text>
        </View>

        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={call1930Label}
            onPress={handleCall1930}
            style={({ pressed }) => [styles.callBtn, pressed && styles.pressed]}
          >
            <Ionicons name="call" size={14} color={COLORS.redText} />
            <Text style={styles.callBtnText}>{call1930Label}</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={onToggleLang}
            style={({ pressed }) => [styles.langBtn, pressed && styles.pressed]}
          >
            <Ionicons name="language-outline" size={14} color={COLORS.textPrimary} />
            <Text style={styles.langBtnText}>{lang === 'en' ? 'हिन्दी' : 'English'}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: COLORS.bg,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  brandBlock: {
    flex: 1,
    gap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandTitle: {
    color: COLORS.textPrimary,
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  badge: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  badgeText: {
    color: COLORS.textMuted,
    fontFamily: MONO_FONT,
    fontSize: 10,
  },
  subtitle: {
    color: COLORS.textMuted,
    fontSize: 11,
    lineHeight: 15,
  },
  actions: {
    alignItems: 'flex-end',
    gap: 6,
  },
  callBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: COLORS.redBorder,
    backgroundColor: COLORS.redBg,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 36,
  },
  callBtnText: {
    color: COLORS.redText,
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: '700',
  },
  langBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surface,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  langBtnText: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.75,
  },
});
