import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import React, { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, MONO_FONT } from '../theme';
import type { QuickRead1930 } from '../types';

interface Props {
  title: string;
  hint: string;
  copyLabel: string;
  copiedLabel: string;
  copyAllLabel: string;
  openPortalLabel: string;
  call1930Label: string;
  quickRead?: QuickRead1930;
}

export function QuickRead1930Card({
  title,
  hint,
  copyLabel,
  copiedLabel,
  copyAllLabel,
  openPortalLabel,
  call1930Label,
  quickRead,
}: Props) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const fields = [
    {
      key: 'mobile',
      label: 'Reported / Suspect Mobile',
      value: quickRead?.mobile || 'Not detected',
    },
    {
      key: 'app',
      label: 'Bank / UPI App',
      value: quickRead?.bank_or_app || 'Not detected',
    },
    {
      key: 'amount_time',
      label: 'Amount (INR) + Debit Time',
      value: `${quickRead?.amount_inr ? `INR ${quickRead.amount_inr}` : 'Amount N/A'} | ${
        quickRead?.timestamp || 'Time N/A'
      }`,
    },
    {
      key: 'utr',
      label: 'UTR / RRN / Transaction ID',
      value: quickRead?.utr_rrn || 'Not detected',
    },
    {
      key: 'vpa',
      label: 'Beneficiary VPA / Account & IFSC',
      value: `${quickRead?.fraudster_vpa_or_account || 'Not detected'}${
        quickRead?.ifsc ? ` (${quickRead.ifsc})` : ''
      }`,
    },
  ];

  const handleCopy = async (k: string, text: string) => {
    await Clipboard.setStringAsync(text);
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setCopiedKey(k);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const handleCopyAll = async () => {
    const joined = fields.map((f) => `${f.label}: ${f.value}`).join('\n');
    await handleCopy('__all__', joined);
  };

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.hint}>{hint}</Text>
        </View>
        <Pressable
          onPress={handleCopyAll}
          style={({ pressed }) => [styles.copyAllBtn, pressed && styles.pressed]}
        >
          <Ionicons
            name={copiedKey === '__all__' ? 'checkmark' : 'copy-outline'}
            size={14}
            color={copiedKey === '__all__' ? COLORS.greenAccent : COLORS.textPrimary}
          />
          <Text style={styles.copyAllText}>
            {copiedKey === '__all__' ? copiedLabel : copyAllLabel}
          </Text>
        </Pressable>
      </View>

      <View style={styles.fields}>
        {fields.map((f) => (
          <View key={f.key} style={styles.fieldRow}>
            <View style={styles.fieldContent}>
              <Text style={styles.fieldLabel}>{f.label}</Text>
              <Text style={styles.fieldVal} selectable>
                {f.value}
              </Text>
            </View>
            <Pressable
              onPress={() => handleCopy(f.key, f.value)}
              style={({ pressed }) => [styles.copyBtn, pressed && styles.pressed]}
            >
              <Text
                style={[
                  styles.copyBtnText,
                  copiedKey === f.key && { color: COLORS.greenAccent },
                ]}
              >
                {copiedKey === f.key ? copiedLabel : copyLabel}
              </Text>
            </Pressable>
          </View>
        ))}
      </View>

      <View style={styles.quickActions}>
        <Pressable
          onPress={() => Linking.openURL('tel:1930').catch(() => {})}
          style={({ pressed }) => [styles.dialBtn, pressed && styles.pressed]}
        >
          <Ionicons name="call" size={14} color={COLORS.redText} />
          <Text style={styles.dialBtnText}>{call1930Label}</Text>
        </Pressable>
        <Pressable
          onPress={() => Linking.openURL('https://cybercrime.gov.in/').catch(() => {})}
          style={({ pressed }) => [styles.portalBtn, pressed && styles.pressed]}
        >
          <Ionicons name="open-outline" size={14} color={COLORS.textPrimary} />
          <Text style={styles.portalBtnText}>{openPortalLabel}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 2,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surface,
    borderRadius: 10,
    padding: 14,
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingBottom: 10,
  },
  headerText: {
    flex: 1,
    gap: 3,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
  hint: {
    color: COLORS.textMuted,
    fontSize: 11,
    lineHeight: 16,
  },
  copyAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  copyAllText: {
    color: COLORS.textPrimary,
    fontSize: 11,
    fontWeight: '700',
  },
  fields: {
    gap: 8,
  },
  fieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bg,
    borderRadius: 7,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  fieldContent: {
    flex: 1,
    gap: 2,
  },
  fieldLabel: {
    color: COLORS.textDim,
    fontSize: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  fieldVal: {
    color: COLORS.textPrimary,
    fontFamily: MONO_FONT,
    fontSize: 13,
    fontWeight: '700',
  },
  copyBtn: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    borderRadius: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  copyBtnText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  quickActions: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 2,
  },
  dialBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: COLORS.redBorder,
    backgroundColor: COLORS.redBg,
    borderRadius: 7,
    paddingVertical: 10,
  },
  dialBtnText: {
    color: COLORS.redText,
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: '700',
  },
  portalBtn: {
    flex: 1.4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.bg,
    borderRadius: 7,
    paddingVertical: 10,
  },
  portalBtnText: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.75,
  },
});
