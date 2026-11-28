import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { COPY, UPI_UTR_GUIDE } from '../i18n';
import { COLORS, MONO_FONT } from '../theme';
import type { Language } from '../types';
import { GoldenHourCard } from '../components/GoldenHourCard';

interface Props {
  lang: Language;
  timerStartMs: number;
  checked: Record<number, boolean>;
  onToggleStep: (idx: number) => void;
  onResetTimer: () => void;
}

export function ChecklistGuideScreen({
  lang,
  timerStartMs,
  checked,
  onToggleStep,
  onResetTimer,
}: Props) {
  const t = COPY[lang];
  const steps = [t.step1930, t.stepPortal, t.stepBank, t.stepPreserve, t.stepGuardian];

  const openTarget = async (url: string) => {
    await Haptics.selectionAsync().catch(() => {});
    await Linking.openURL(url).catch(() => {});
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <GoldenHourCard
        title={t.countdownTitle}
        sub={t.countdownSub}
        resetLabel={t.resetTimerBtn}
        checklistTitle={t.checklistTitle}
        steps={steps}
        checked={checked}
        onToggleStep={onToggleStep}
        startTimeMs={timerStartMs}
        onResetTimer={onResetTimer}
      />

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{t.emergencyLinksTitle}</Text>
        <View style={styles.actionGrid}>
          <Pressable
            onPress={() => openTarget('tel:1930')}
            style={({ pressed }) => [styles.dangerBtn, pressed && styles.pressed]}
          >
            <Ionicons name="call" size={16} color={COLORS.redText} />
            <Text style={styles.dangerBtnText}>1930 · National Cyber Helpline</Text>
          </Pressable>

          <Pressable
            onPress={() => openTarget('tel:112')}
            style={({ pressed }) => [styles.outlineBtn, pressed && styles.pressed]}
          >
            <Ionicons name="call-outline" size={16} color={COLORS.textPrimary} />
            <Text style={styles.outlineBtnText}>112 · Emergency Police</Text>
          </Pressable>

          <Pressable
            onPress={() => openTarget('https://cybercrime.gov.in/')}
            style={({ pressed }) => [styles.outlineBtn, pressed && styles.pressed]}
          >
            <Ionicons name="open-outline" size={16} color={COLORS.textPrimary} />
            <Text style={styles.outlineBtnText}>{t.openPortalBtn}</Text>
          </Pressable>

          <Pressable
            onPress={() => openTarget('https://sancharsaathi.gov.in/sfc/')}
            style={({ pressed }) => [styles.outlineBtn, pressed && styles.pressed]}
          >
            <Ionicons name="shield-outline" size={16} color={COLORS.textPrimary} />
            <Text style={styles.outlineBtnText}>{t.openChakshuBtn}</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{t.utrGuideTitle}</Text>
        <View style={styles.guideList}>
          {UPI_UTR_GUIDE.map((item) => (
            <View key={item.app} style={styles.guideItem}>
              <Text style={styles.guideApp}>{item.app}</Text>
              <Text style={styles.guideSteps}>
                {lang === 'en' ? item.stepsEn : item.stepsHi}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    gap: 14,
    paddingBottom: 32,
  },
  card: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    borderRadius: 10,
    padding: 14,
    gap: 10,
  },
  sectionTitle: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  actionGrid: {
    gap: 8,
  },
  dangerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: COLORS.redBorder,
    backgroundColor: COLORS.redBg,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  dangerBtnText: {
    color: COLORS.redText,
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: '700',
  },
  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.bg,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  outlineBtnText: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '600',
  },
  guideList: {
    gap: 8,
  },
  guideItem: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bg,
    borderRadius: 8,
    padding: 10,
    gap: 4,
  },
  guideApp: {
    color: COLORS.textPrimary,
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: '700',
  },
  guideSteps: {
    color: COLORS.textMuted,
    fontSize: 12,
    lineHeight: 17,
  },
  pressed: {
    opacity: 0.75,
  },
});
