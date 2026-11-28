import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, MONO_FONT } from '../theme';

interface Props {
  title: string;
  sub: string;
  resetLabel: string;
  checklistTitle?: string;
  steps?: string[];
  checked?: Record<number, boolean>;
  onToggleStep?: (idx: number) => void;
  startTimeMs: number;
  onResetTimer: () => void;
}

export function GoldenHourCard({
  title,
  sub,
  resetLabel,
  checklistTitle,
  steps,
  checked = {},
  onToggleStep,
  startTimeMs,
  onResetTimer,
}: Props) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const elapsedSec = Math.max(0, Math.floor((now - startTimeMs) / 1000));
  const remainingSec = Math.max(0, 3600 - elapsedSec);
  const mins = String(Math.floor(remainingSec / 60)).padStart(2, '0');
  const secs = String(remainingSec % 60).padStart(2, '0');

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleRow}>
          <Ionicons name="time-outline" size={16} color={COLORS.amberAccent} />
          <Text style={styles.title}>{title}</Text>
        </View>
        <Pressable
          onPress={() => {
            Haptics.selectionAsync().catch(() => {});
            onResetTimer();
          }}
          style={({ pressed }) => [styles.resetBtn, pressed && styles.pressed]}
        >
          <Text style={styles.resetText}>{resetLabel}</Text>
        </Pressable>
      </View>

      <Text style={styles.countdown}>
        {mins}:{secs}
      </Text>
      <Text style={styles.sub}>{sub}</Text>

      {steps && steps.length > 0 && (
        <View style={styles.checklist}>
          {checklistTitle && <Text style={styles.checklistTitle}>{checklistTitle}</Text>}
          {steps.map((stepText, idx) => {
            const done = !!checked[idx];
            return (
              <Pressable
                key={idx}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  onToggleStep?.(idx);
                }}
                style={({ pressed }) => [styles.stepRow, pressed && styles.pressed]}
              >
                <Ionicons
                  name={done ? 'checkbox' : 'square-outline'}
                  size={18}
                  color={done ? COLORS.greenAccent : COLORS.textDim}
                />
                <Text style={[styles.stepText, done && styles.stepTextDone]}>{stepText}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    borderRadius: 10,
    padding: 14,
    gap: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  resetBtn: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bg,
    borderRadius: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  resetText: {
    color: COLORS.textMuted,
    fontFamily: MONO_FONT,
    fontSize: 10,
  },
  countdown: {
    color: COLORS.textPrimary,
    fontFamily: MONO_FONT,
    fontSize: 38,
    fontWeight: '700',
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
  },
  sub: {
    color: COLORS.textMuted,
    fontSize: 12,
    lineHeight: 17,
  },
  checklist: {
    marginTop: 6,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 10,
    gap: 6,
  },
  checklistTitle: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.7,
    marginBottom: 2,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderWidth: 1,
    borderColor: COLORS.surfaceMuted,
    backgroundColor: COLORS.bg,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  stepText: {
    flex: 1,
    color: COLORS.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  stepTextDone: {
    color: COLORS.textDim,
    textDecorationLine: 'line-through',
  },
  pressed: {
    opacity: 0.75,
  },
});
