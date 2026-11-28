import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, MONO_FONT } from '../theme';
import type { StepTrace } from '../types';

interface Props {
  title: string;
  executionId?: string;
  xrayTraceId?: string;
  steps?: Record<string, StepTrace>;
  status?: string;
}

const ORDERED_STEPS = [
  { key: 'validate_input', label: 'Validate Input' },
  { key: 'payment_evidence', label: 'Branch 1 · Textract + Bedrock/Regex' },
  { key: 'call_audio', label: 'Branch 2 · Transcribe hi-IN + Coercion' },
  { key: 'mule_graph', label: 'Stage 3 · DynamoDB Mule Graph GSIs' },
  { key: 'fan_in', label: 'Stage 4 · Vault + PDFs + Polly + SES' },
];

function badgeStyle(st?: string) {
  switch (st) {
    case 'done':
      return { bg: COLORS.greenBg, border: COLORS.greenBorder, text: COLORS.greenText };
    case 'running':
      return { bg: COLORS.amberBg, border: COLORS.amberBorder, text: COLORS.amberText };
    case 'failed':
      return { bg: COLORS.redBg, border: COLORS.redBorder, text: COLORS.redText };
    default:
      return { bg: COLORS.surfaceMuted, border: COLORS.border, text: COLORS.textMuted };
  }
}

export function TraceDrawer({ title, executionId, xrayTraceId, steps = {}, status }: Props) {
  const [open, setOpen] = useState(true);
  const [copied, setCopied] = useState(false);

  const copyTrace = async () => {
    if (!xrayTraceId) return;
    await Clipboard.setStringAsync(xrayTraceId);
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <View style={styles.card}>
      <Pressable onPress={() => setOpen((v) => !v)} style={styles.headerBtn}>
        <View style={styles.headerLeft}>
          <Ionicons name="pulse-outline" size={16} color={COLORS.textSecondary} />
          <Text style={styles.headerTitle} numberOfLines={1}>
            {title}
          </Text>
          {status ? (
            <View style={styles.statusChip}>
              <Text style={styles.statusChipText}>{status}</Text>
            </View>
          ) : null}
        </View>
        <Ionicons
          name={open ? 'chevron-up' : 'chevron-down'}
          size={18}
          color={COLORS.textMuted}
        />
      </Pressable>

      {open && (
        <View style={styles.body}>
          <View style={styles.metaRow}>
            <Text style={styles.metaText} numberOfLines={1}>
              Exec: <Text style={styles.metaMono}>{executionId || '—'}</Text>
            </Text>
            <Pressable onPress={copyTrace} style={styles.traceCopyBtn}>
              <Text style={styles.metaMono} numberOfLines={1}>
                X-Ray: {xrayTraceId ? xrayTraceId.slice(0, 18) : 'pending'}
              </Text>
              {xrayTraceId ? (
                <Ionicons
                  name={copied ? 'checkmark' : 'copy-outline'}
                  size={13}
                  color={copied ? COLORS.greenAccent : COLORS.textMuted}
                />
              ) : null}
            </Pressable>
          </View>

          <View style={styles.stepsList}>
            {ORDERED_STEPS.map(({ key, label }) => {
              const s = steps[key];
              const st = s?.status || (status === 'RUNNING' ? 'pending' : '—');
              const b = badgeStyle(st);
              return (
                <View key={key} style={styles.stepRow}>
                  <View style={styles.stepInfo}>
                    <Text style={styles.stepLabel}>{label}</Text>
                    {s?.xray_trace_id ? (
                      <Text style={styles.stepTrace} numberOfLines={1}>
                        trace={s.xray_trace_id}
                      </Text>
                    ) : null}
                  </View>
                  <View style={styles.stepRight}>
                    <Text style={styles.durationText}>
                      {typeof s?.duration_ms === 'number' ? `${s.duration_ms} ms` : '—'}
                    </Text>
                    <View
                      style={[
                        styles.badge,
                        { backgroundColor: b.bg, borderColor: b.border },
                      ]}
                    >
                      <Text style={[styles.badgeText, { color: b.text }]}>{st}</Text>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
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
    overflow: 'hidden',
  },
  headerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    marginRight: 8,
  },
  headerTitle: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 1,
  },
  statusChip: {
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  statusChipText: {
    color: COLORS.textSecondary,
    fontFamily: MONO_FONT,
    fontSize: 10,
  },
  body: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    padding: 12,
    gap: 10,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  metaText: {
    color: COLORS.textMuted,
    fontSize: 11,
  },
  metaMono: {
    color: COLORS.textSecondary,
    fontFamily: MONO_FONT,
    fontSize: 11,
  },
  traceCopyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bg,
    borderRadius: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  stepsList: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bg,
    borderRadius: 8,
  },
  stepRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceMuted,
  },
  stepInfo: {
    flex: 1,
    gap: 2,
  },
  stepLabel: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  stepTrace: {
    color: COLORS.textDim,
    fontFamily: MONO_FONT,
    fontSize: 10,
  },
  stepRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  durationText: {
    color: COLORS.textMuted,
    fontFamily: MONO_FONT,
    fontSize: 11,
  },
  badge: {
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  badgeText: {
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
});
