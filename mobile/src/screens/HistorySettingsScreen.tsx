import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { getDefaultApiBaseUrl, testApiConnection } from '../api';
import { COPY } from '../i18n';
import { COLORS, MONO_FONT } from '../theme';
import type { Language, SavedCaseSummary } from '../types';

interface Props {
  lang: Language;
  apiBaseUrl: string;
  history: SavedCaseSummary[];
  onSaveApiUrl: (url: string) => Promise<void>;
  onOpenSavedCase: (executionId: string) => void;
  onClearHistory: () => Promise<void>;
}

export function HistorySettingsScreen({
  lang,
  apiBaseUrl,
  history,
  onSaveApiUrl,
  onOpenSavedCase,
  onClearHistory,
}: Props) {
  const t = COPY[lang];
  const [draftUrl, setDraftUrl] = useState(apiBaseUrl);
  const [pingResult, setPingResult] = useState<{ ok: boolean; detail: string } | null>(null);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    setDraftUrl(apiBaseUrl);
  }, [apiBaseUrl]);

  const handleSave = async () => {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    await onSaveApiUrl(draftUrl);
    setPingResult({ ok: true, detail: 'Saved endpoint URL.' });
  };

  const handleReset = async () => {
    const def = getDefaultApiBaseUrl();
    setDraftUrl(def);
    await onSaveApiUrl('');
    setPingResult({
      ok: true,
      detail: def ? `Reset to build default (${def})` : 'Cleared override.',
    });
  };

  const handleTest = async () => {
    setTesting(true);
    const res = await testApiConnection(draftUrl);
    setPingResult(res);
    setTesting(false);
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{t.apiSettingsTitle}</Text>
        <Text style={styles.hint}>{t.apiSettingsHint}</Text>

        <TextInput
          value={draftUrl}
          onChangeText={setDraftUrl}
          placeholder="https://xxxx.execute-api.ap-south-1.amazonaws.com/prod"
          placeholderTextColor={COLORS.textDim}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          style={styles.input}
        />

        <View style={styles.btnRow}>
          <Pressable
            onPress={handleSave}
            style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
          >
            <Text style={styles.primaryBtnText}>{t.saveApiBtn}</Text>
          </Pressable>
          <Pressable
            onPress={handleTest}
            disabled={testing}
            style={({ pressed }) => [styles.outlineBtn, pressed && styles.pressed]}
          >
            <Text style={styles.outlineBtnText}>{testing ? 'Testing...' : t.testApiBtn}</Text>
          </Pressable>
          <Pressable
            onPress={handleReset}
            style={({ pressed }) => [styles.outlineBtn, pressed && styles.pressed]}
          >
            <Text style={styles.outlineBtnText}>{t.resetApiBtn}</Text>
          </Pressable>
        </View>

        {pingResult && (
          <View
            style={[
              styles.pingBanner,
              pingResult.ok ? styles.pingOk : styles.pingFail,
            ]}
          >
            <Text style={pingResult.ok ? styles.pingOkText : styles.pingFailText}>
              {pingResult.detail}
            </Text>
          </View>
        )}
      </View>

      <View style={styles.card}>
        <View style={styles.historyHeader}>
          <Text style={styles.sectionTitle}>{t.historyTitle}</Text>
          {history.length > 0 && (
            <Pressable onPress={onClearHistory}>
              <Text style={styles.clearLink}>{t.clearHistoryBtn}</Text>
            </Pressable>
          )}
        </View>

        {history.length === 0 ? (
          <Text style={styles.emptyText}>{t.historyEmpty}</Text>
        ) : (
          <View style={styles.historyList}>
            {history.map((item) => (
              <Pressable
                key={item.executionId}
                onPress={() => onOpenSavedCase(item.executionId)}
                style={({ pressed }) => [styles.historyItem, pressed && styles.pressed]}
              >
                <View style={styles.historyTop}>
                  <Text style={styles.execId}>{item.executionId}</Text>
                  <View style={styles.badges}>
                    {item.synthetic && (
                      <View style={styles.tag}>
                        <Text style={styles.tagText}>SYNTHETIC</Text>
                      </View>
                    )}
                    <View
                      style={[
                        styles.tag,
                        item.verdict === 'HIGH'
                          ? styles.tagHigh
                          : item.verdict === 'MEDIUM'
                          ? styles.tagMed
                          : styles.tagLow,
                      ]}
                    >
                      <Text style={styles.tagText}>{item.verdict}</Text>
                    </View>
                  </View>
                </View>

                <Text style={styles.historyDetail}>
                  UTR: {item.quickRead?.utr_rrn || 'N/A'} · INR {item.quickRead?.amount_inr ?? 'N/A'}
                </Text>
                <Text style={styles.historySub} numberOfLines={1}>
                  VPA/Acc: {item.quickRead?.fraudster_vpa_or_account || 'N/A'} ·{' '}
                  {new Date(item.savedAtMs).toLocaleString()}
                </Text>
                <View style={styles.openRow}>
                  <Ionicons name="refresh-outline" size={13} color={COLORS.textMuted} />
                  <Text style={styles.openText}>Load live Vault URLs from AWS</Text>
                </View>
              </Pressable>
            ))}
          </View>
        )}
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
  hint: {
    color: COLORS.textMuted,
    fontSize: 12,
    lineHeight: 17,
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.bg,
    color: COLORS.textPrimary,
    fontFamily: MONO_FONT,
    fontSize: 12,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  btnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  primaryBtn: {
    backgroundColor: COLORS.whiteBtnBg,
    borderRadius: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  primaryBtnText: {
    color: COLORS.whiteBtnText,
    fontSize: 12,
    fontWeight: '700',
  },
  outlineBtn: {
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.bg,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  outlineBtnText: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  pingBanner: {
    borderWidth: 1,
    borderRadius: 6,
    padding: 10,
  },
  pingOk: {
    borderColor: COLORS.greenBorder,
    backgroundColor: COLORS.greenBg,
  },
  pingFail: {
    borderColor: COLORS.redBorder,
    backgroundColor: COLORS.redBg,
  },
  pingOkText: {
    color: COLORS.greenText,
    fontFamily: MONO_FONT,
    fontSize: 11,
  },
  pingFailText: {
    color: COLORS.redText,
    fontFamily: MONO_FONT,
    fontSize: 11,
  },
  historyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  clearLink: {
    color: COLORS.redAccent,
    fontSize: 11,
    fontWeight: '600',
  },
  emptyText: {
    color: COLORS.textDim,
    fontSize: 12,
    lineHeight: 17,
  },
  historyList: {
    gap: 8,
  },
  historyItem: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bg,
    borderRadius: 8,
    padding: 11,
    gap: 4,
  },
  historyTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  execId: {
    color: COLORS.textPrimary,
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '700',
  },
  badges: {
    flexDirection: 'row',
    gap: 4,
  },
  tag: {
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surface,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  tagHigh: {
    borderColor: COLORS.redBorder,
    backgroundColor: COLORS.redBg,
  },
  tagMed: {
    borderColor: COLORS.amberBorder,
    backgroundColor: COLORS.amberBg,
  },
  tagLow: {
    borderColor: COLORS.greenBorder,
    backgroundColor: COLORS.greenBg,
  },
  tagText: {
    color: COLORS.textPrimary,
    fontFamily: MONO_FONT,
    fontSize: 9,
    fontWeight: '700',
  },
  historyDetail: {
    color: COLORS.textSecondary,
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: '600',
  },
  historySub: {
    color: COLORS.textMuted,
    fontSize: 11,
  },
  openRow: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  openText: {
    color: COLORS.textMuted,
    fontSize: 11,
  },
  pressed: {
    opacity: 0.75,
  },
});
