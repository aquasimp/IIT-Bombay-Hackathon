import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { downloadAndShareVaultFile } from '../api';
import { COPY } from '../i18n';
import { COLORS, MONO_FONT } from '../theme';
import type { CaseResponse, Language, Verdict } from '../types';
import { PollyPlayerCard } from './PollyPlayerCard';
import { QuickRead1930Card } from './QuickRead1930Card';

interface Props {
  lang: Language;
  activeCase: CaseResponse;
  onError: (msg: string) => void;
}

function verdictStyle(verdict?: Verdict) {
  if (verdict === 'HIGH') {
    return { bg: COLORS.redBg, border: COLORS.redBorder, text: COLORS.redText };
  }
  if (verdict === 'MEDIUM') {
    return { bg: COLORS.amberBg, border: COLORS.amberBorder, text: COLORS.amberText };
  }
  return { bg: COLORS.greenBg, border: COLORS.greenBorder, text: COLORS.greenText };
}

export function CaseResultsView({ lang, activeCase, onError }: Props) {
  const t = COPY[lang];
  const [busyFile, setBusyFile] = useState<string | null>(null);
  const verdict = activeCase.verdict;
  const isLow = verdict === 'LOW';
  const vStyle = verdictStyle(verdict);

  const shareVaultAsset = async (
    key: string,
    url: string | null | undefined,
    filename: string,
    mimeType: string,
    uti: string,
    dialogTitle: string
  ) => {
    if (!url) return;
    setBusyFile(key);
    try {
      await downloadAndShareVaultFile({ url, filename, mimeType, uti, dialogTitle });
    } catch (err) {
      onError((err as Error).message || 'Failed to download/share artifact');
    } finally {
      setBusyFile(null);
    }
  };

  return (
    <View style={styles.stack}>
      {/* Deterministic Verdict Banner */}
      <View
        style={[
          styles.verdictBanner,
          { backgroundColor: vStyle.bg, borderColor: vStyle.border },
        ]}
      >
        <View style={styles.verdictLeft}>
          <Ionicons
            name={verdict === 'LOW' ? 'shield-checkmark-outline' : 'warning-outline'}
            size={22}
            color={vStyle.text}
          />
          <View>
            <Text style={[styles.verdictLabel, { color: vStyle.text }]}>
              DETERMINISTIC VERDICT
            </Text>
            <Text style={[styles.verdictTitle, { color: vStyle.text }]}>
              {verdict} RISK
              {activeCase.mule_graph?.syndicate_ring ? ' · SYNDICATE RING' : ''}
            </Text>
          </View>
        </View>
        <Text style={[styles.extractorText, { color: vStyle.text }]}>
          {activeCase.extractor_used || 'N/A'}
        </Text>
      </View>

      {/* Pinned 1930 Quick-Read Card */}
      <QuickRead1930Card
        title={t.quickReadTitle}
        hint={t.quickReadHint}
        copyLabel={t.copy}
        copiedLabel={t.copied}
        copyAllLabel={t.copyAll}
        openPortalLabel={t.openPortalBtn}
        call1930Label={t.call1930}
        quickRead={activeCase.quick_read_1930}
      />

      {/* PDFs + Native OS Share Sheet & Polly Hindi Audio */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>{t.downloadsTitle}</Text>
          {isLow && (
            <View style={styles.lowBadge}>
              <Text style={styles.lowBadgeText}>{t.optionalPdfsBadge}</Text>
            </View>
          )}
        </View>

        <View style={styles.pdfBox}>
          <Text style={styles.pdfTitle}>{t.pdf1930Title}</Text>
          <Text style={styles.pdfWarn}>{t.pdf1930Note}</Text>
          {activeCase.downloads?.complaint_pdf_url && (
            <Pressable
              disabled={busyFile === 'pdf1930'}
              onPress={() =>
                shareVaultAsset(
                  'pdf1930',
                  activeCase.downloads?.complaint_pdf_url,
                  `${activeCase.executionId}_1930_complaint.pdf`,
                  'application/pdf',
                  'com.adobe.pdf',
                  t.pdf1930Title
                )
              }
              style={({ pressed }) => [styles.shareBtn, pressed && styles.pressed]}
            >
              <Ionicons name="share-outline" size={14} color={COLORS.textPrimary} />
              <Text style={styles.shareBtnText}>
                {busyFile === 'pdf1930' ? 'Preparing PDF...' : t.sharePdfBtn}
              </Text>
            </Pressable>
          )}
        </View>

        <View style={styles.pdfBox}>
          <Text style={styles.pdfTitle}>{t.pdfBankTitle}</Text>
          <Text style={styles.pdfNote}>{t.pdfBankNote}</Text>
          {activeCase.downloads?.bank_letter_pdf_url && (
            <Pressable
              disabled={busyFile === 'pdfBank'}
              onPress={() =>
                shareVaultAsset(
                  'pdfBank',
                  activeCase.downloads?.bank_letter_pdf_url,
                  `${activeCase.executionId}_bank_hold_lien.pdf`,
                  'application/pdf',
                  'com.adobe.pdf',
                  t.pdfBankTitle
                )
              }
              style={({ pressed }) => [styles.shareBtn, pressed && styles.pressed]}
            >
              <Ionicons name="share-outline" size={14} color={COLORS.textPrimary} />
              <Text style={styles.shareBtnText}>
                {busyFile === 'pdfBank' ? 'Preparing PDF...' : t.sharePdfBtn}
              </Text>
            </Pressable>
          )}
        </View>

        <PollyPlayerCard
          key={activeCase.downloads?.polly_audio_url || activeCase.executionId}
          title={t.pollyTitle}
          audioUrl={activeCase.downloads?.polly_audio_url}
          voice={activeCase.polly?.voice}
          engine={activeCase.polly?.engine}
          script={activeCase.polly?.script}
          isLow={isLow}
          lowNotice={t.pollyLowNotice}
          playLabel={t.playAudio}
          pauseLabel={t.pauseAudio}
          replayLabel={t.replayAudio}
        />
      </View>

      {/* Coercion Playbook & Mule Graph */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{t.coercionTitle}</Text>
        <Text style={styles.monoDim}>{t.audioRuleDisclaimer}</Text>

        {activeCase.coercion?.transcript ? (
          <View style={styles.innerBox}>
            <Text style={styles.monoLabel}>TRANSCRIBE hi-IN TRANSCRIPT</Text>
            <Text style={styles.bodyText}>{activeCase.coercion.transcript}</Text>
          </View>
        ) : null}

        {(activeCase.coercion?.matched_rules || []).length > 0 ? (
          <View style={styles.ruleList}>
            {activeCase.coercion?.matched_rules?.map((r) => (
              <View key={r.rule_id} style={styles.innerBox}>
                <Text style={styles.ruleTitle}>{r.title}</Text>
                <Text style={styles.monoDim}>
                  Matched: {r.matched_phrases.join(', ')}
                </Text>
                <Pressable
                  onPress={() => Linking.openURL(r.advisory_url).catch(() => {})}
                  style={styles.linkRow}
                >
                  <Text style={styles.linkText}>{r.advisory_id}</Text>
                  <Ionicons name="open-outline" size={12} color={COLORS.textMuted} />
                </Pressable>
              </View>
            ))}
          </View>
        ) : (
          <Text style={styles.bodyMuted}>{t.noCoercionHits}</Text>
        )}

        <View style={styles.innerBox}>
          <Text style={styles.ruleTitleWhite}>
            {activeCase.mule_graph?.matched ? t.muleMatchBanner : t.noMuleMatch}
          </Text>
          {activeCase.mule_graph?.syndicate_ring && (
            <View style={styles.syndicateBadge}>
              <Text style={styles.syndicateText}>{t.syndicateBanner}</Text>
            </View>
          )}
          {(activeCase.mule_graph?.matches || []).map((m) => (
            <Text key={m.entity_id} style={styles.monoDim}>
              {m.entity_id} · ring={m.ring_id} · reports={m.reports_count} · synthetic=
              {String(m.synthetic)}
            </Text>
          ))}
        </View>
      </View>

      {/* SHA-256 Vault + SES Guardian Alert */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{t.vaultTitle}</Text>
        <Text style={styles.monoDim}>{t.vaultPolicy}</Text>
        <Text style={styles.monoDim}>
          Retain Until: {activeCase.vault?.retain_until_utc || 'N/A'}
        </Text>
        <View style={styles.innerBox}>
          {Object.entries(activeCase.vault?.sha256_manifest || {}).map(([k, sha]) => (
            <Text key={k} style={styles.monoHash} numberOfLines={1}>
              {k.split('/').pop()}: {sha}
            </Text>
          ))}
        </View>
        {activeCase.downloads?.manifest_url && (
          <Pressable
            disabled={busyFile === 'manifest'}
            onPress={() =>
              shareVaultAsset(
                'manifest',
                activeCase.downloads?.manifest_url,
                `${activeCase.executionId}_sha256_manifest.json`,
                'application/json',
                'public.json',
                t.vaultTitle
              )
            }
            style={({ pressed }) => [styles.shareBtn, pressed && styles.pressed]}
          >
            <Ionicons name="lock-closed-outline" size={14} color={COLORS.textPrimary} />
            <Text style={styles.shareBtnText}>
              {busyFile === 'manifest' ? 'Downloading...' : t.shareManifestBtn}
            </Text>
          </Pressable>
        )}
      </View>

      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>{t.sesTitle}</Text>
          <View style={styles.sesChip}>
            <Text style={styles.sesChipText}>
              {activeCase.ses_alert?.sent
                ? `SENT (${activeCase.ses_alert.message_id || 'OK'})`
                : `SKIPPED (${activeCase.ses_alert?.skipped_reason || 'N/A'})`}
            </Text>
          </View>
        </View>
        <Text style={styles.monoDim}>
          Recipient: {activeCase.ses_alert?.recipient || 'None'}
        </Text>
        <View style={styles.innerBox}>
          <Text style={styles.ruleTitleWhite}>{activeCase.ses_alert?.preview_subject}</Text>
          <Text style={styles.monoDim}>{activeCase.ses_alert?.preview_text}</Text>
        </View>
      </View>

      {activeCase.cost && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t.costTitle}</Text>
          <Text style={styles.costHighlight}>
            Run: ${activeCase.cost.per_run_usd.toFixed(6)} · Per 1,000 runs: $
            {activeCase.cost.per_1000_runs_usd.toFixed(2)} USD ({activeCase.cost.region})
          </Text>
          <View style={styles.costGrid}>
            {Object.entries(activeCase.metered_usage || {}).map(([k, v]) => (
              <View key={k} style={styles.costCell}>
                <Text style={styles.costKey}>{k}</Text>
                <Text style={styles.costVal}>{String(v)}</Text>
              </View>
            ))}
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: 14,
  },
  verdictBanner: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  verdictLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  verdictLabel: {
    fontFamily: MONO_FONT,
    fontSize: 10,
    letterSpacing: 0.7,
  },
  verdictTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  extractorText: {
    fontFamily: MONO_FONT,
    fontSize: 10,
  },
  card: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    borderRadius: 10,
    padding: 14,
    gap: 10,
  },
  cardHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
  },
  cardTitle: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  lowBadge: {
    borderWidth: 1,
    borderColor: COLORS.greenBorder,
    backgroundColor: COLORS.greenBg,
    borderRadius: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  lowBadgeText: {
    color: COLORS.greenText,
    fontFamily: MONO_FONT,
    fontSize: 10,
  },
  pdfBox: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bg,
    borderRadius: 8,
    padding: 11,
    gap: 6,
  },
  pdfTitle: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  pdfWarn: {
    color: COLORS.amberText,
    fontSize: 11,
    lineHeight: 16,
  },
  pdfNote: {
    color: COLORS.textMuted,
    fontSize: 11,
    lineHeight: 16,
  },
  shareBtn: {
    marginTop: 4,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  shareBtnText: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  innerBox: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bg,
    borderRadius: 7,
    padding: 10,
    gap: 4,
  },
  monoLabel: {
    color: COLORS.textDim,
    fontFamily: MONO_FONT,
    fontSize: 10,
  },
  monoDim: {
    color: COLORS.textMuted,
    fontFamily: MONO_FONT,
    fontSize: 11,
    lineHeight: 16,
  },
  monoHash: {
    color: COLORS.textMuted,
    fontFamily: MONO_FONT,
    fontSize: 10,
  },
  bodyText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    lineHeight: 18,
  },
  bodyMuted: {
    color: COLORS.textMuted,
    fontSize: 12,
  },
  ruleList: {
    gap: 8,
  },
  ruleTitle: {
    color: COLORS.redText,
    fontSize: 12,
    fontWeight: '700',
  },
  ruleTitleWhite: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  linkRow: {
    marginTop: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  linkText: {
    color: COLORS.textMuted,
    fontFamily: MONO_FONT,
    fontSize: 11,
    textDecorationLine: 'underline',
  },
  syndicateBadge: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: COLORS.redBorder,
    backgroundColor: COLORS.redBg,
    borderRadius: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    marginVertical: 2,
  },
  syndicateText: {
    color: COLORS.redText,
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '700',
  },
  sesChip: {
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.bg,
    borderRadius: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  sesChipText: {
    color: COLORS.textSecondary,
    fontFamily: MONO_FONT,
    fontSize: 10,
  },
  costHighlight: {
    color: COLORS.textPrimary,
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: '700',
  },
  costGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  costCell: {
    width: '48%',
    borderWidth: 1,
    borderColor: COLORS.surfaceMuted,
    backgroundColor: COLORS.bg,
    borderRadius: 6,
    padding: 8,
    gap: 2,
  },
  costKey: {
    color: COLORS.textDim,
    fontFamily: MONO_FONT,
    fontSize: 10,
  },
  costVal: {
    color: COLORS.textSecondary,
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.75,
  },
});
