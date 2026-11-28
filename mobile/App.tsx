import { Ionicons } from '@expo/vector-icons';
import { useIncomingShare } from 'expo-sharing';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  createCase,
  getCase,
  getDefaultApiBaseUrl,
  normalizeBaseUrl,
  uploadAttachmentWithPresign,
} from './src/api';
import { CaseResultsView } from './src/components/CaseResultsView';
import { EvidenceIntakeCard } from './src/components/EvidenceIntakeCard';
import { GoldenHourCard } from './src/components/GoldenHourCard';
import { PanicHeader } from './src/components/PanicHeader';
import { TraceDrawer } from './src/components/TraceDrawer';
import { COPY, SAMPLE_SCENARIOS } from './src/i18n';
import { ChecklistGuideScreen } from './src/screens/ChecklistGuideScreen';
import { HistorySettingsScreen } from './src/screens/HistorySettingsScreen';
import {
  clearCaseHistory,
  loadApiUrlOverride,
  loadCaseHistory,
  loadChecklistState,
  loadLanguage,
  loadTimerStartMs,
  saveApiUrlOverride,
  saveCaseToHistory,
  saveChecklistState,
  saveLanguage,
  saveTimerStartMs,
} from './src/storage';
import { COLORS, MONO_FONT } from './src/theme';
import type {
  AppTab,
  CaseResponse,
  Language,
  LocalAttachment,
  SavedCaseSummary,
} from './src/types';

function GoldenHourRoot() {
  const [tab, setTab] = useState<AppTab>('recover');
  const [lang, setLang] = useState<Language>('en');
  const [apiBaseUrl, setApiBaseUrl] = useState<string>(() => getDefaultApiBaseUrl());
  const [timerStartMs, setTimerStartMs] = useState<number>(() => Date.now());
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});
  const [history, setHistory] = useState<SavedCaseSummary[]>([]);

  const [imageFile, setImageFile] = useState<LocalAttachment | null>(null);
  const [audioFile, setAudioFile] = useState<LocalAttachment | null>(null);
  const [guardianEmail, setGuardianEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeCase, setActiveCase] = useState<CaseResponse | null>(null);

  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pollingExecIdRef = useRef<string | null>(null);
  const { sharedPayloads, clearSharedPayloads } = useIncomingShare();
  const t = COPY[lang];

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    (async () => {
      const [savedLang, savedUrl, savedTimer, savedChecks, savedHist] = await Promise.all([
        loadLanguage(),
        loadApiUrlOverride(),
        loadTimerStartMs(),
        loadChecklistState(),
        loadCaseHistory(),
      ]);
      setLang(savedLang);
      if (savedUrl) {
        setApiBaseUrl(savedUrl);
      }
      if (savedTimer) {
        setTimerStartMs(savedTimer);
      } else {
        const now = Date.now();
        setTimerStartMs(now);
        await saveTimerStartMs(now);
      }
      setCheckedSteps(savedChecks);
      setHistory(savedHist);
    })();
    return () => stopPolling();
  }, [stopPolling]);

  // Accept UPI screenshots or call audio shared directly from OS Share Sheet
  useEffect(() => {
    if (!sharedPayloads || sharedPayloads.length === 0) return;
    for (const payload of sharedPayloads) {
      if (payload.shareType === 'image' && payload.value) {
        const filename = payload.value.split('/').pop() || `shared_${Date.now()}.jpg`;
        setImageFile({
          uri: payload.value,
          name: filename,
          sizeBytes: 1024,
          mimeType: payload.mimeType || 'image/jpeg',
          source: 'share',
        });
        setTab('recover');
      } else if (payload.shareType === 'audio' && payload.value) {
        const filename = payload.value.split('/').pop() || `shared_${Date.now()}.m4a`;
        setAudioFile({
          uri: payload.value,
          name: filename,
          sizeBytes: 2048,
          mimeType: payload.mimeType || 'audio/mp4',
          source: 'share',
        });
        setTab('recover');
      }
    }
    clearSharedPayloads();
  }, [sharedPayloads, clearSharedPayloads]);

  const persistCompletedCase = useCallback(async (data: CaseResponse, isSynthetic: boolean) => {
    if (data.status !== 'COMPLETED' || !data.verdict) return;
    const next = await saveCaseToHistory({
      executionId: data.executionId,
      savedAtMs: data.completed_at_ms || Date.now(),
      verdict: data.verdict,
      synthetic: isSynthetic,
      syndicateRing: Boolean(data.mule_graph?.syndicate_ring),
      quickRead: data.quick_read_1930,
      perRunUsd: data.cost?.per_run_usd,
    });
    setHistory(next);
  }, []);

  const startPolling = useCallback(
    (executionId: string, baseUrl: string, isSynthetic: boolean) => {
      stopPolling();
      pollingExecIdRef.current = executionId;
      let notFoundAttempts = 0;

      const pollOnce = async () => {
        try {
          const data = await getCase(baseUrl, executionId);
          notFoundAttempts = 0;
          setActiveCase(data);
          if (data.status === 'COMPLETED' || data.status === 'FAILED') {
            stopPolling();
            pollingExecIdRef.current = null;
            setSubmitting(false);
            setStatusMessage(null);
            if (data.status === 'COMPLETED') {
              void persistCompletedCase(data, isSynthetic);
            }
          }
        } catch (err) {
          const e = err as Error & { status?: number };
          if (e.status === 404 && notFoundAttempts < 6) {
            notFoundAttempts += 1;
            return;
          }
          stopPolling();
          pollingExecIdRef.current = null;
          setSubmitting(false);
          setStatusMessage(null);
          setError(e.message);
        }
      };

      setTimeout(() => {
        void pollOnce();
      }, 1000);
      pollTimerRef.current = setInterval(() => {
        void pollOnce();
      }, 2000);
    },
    [persistCompletedCase, stopPolling]
  );

  // Pause polling when backgrounded (e.g., dialing 1930) and resume automatically on return
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background' || state === 'inactive') {
        stopPolling();
      } else if (state === 'active' && pollingExecIdRef.current && apiBaseUrl) {
        startPolling(pollingExecIdRef.current, apiBaseUrl, false);
      }
    });
    return () => sub.remove();
  }, [apiBaseUrl, startPolling, stopPolling]);

  const handleToggleLang = async () => {
    const next: Language = lang === 'en' ? 'hi' : 'en';
    setLang(next);
    await saveLanguage(next);
  };

  const handleToggleChecklist = async (idx: number) => {
    const next = { ...checkedSteps, [idx]: !checkedSteps[idx] };
    setCheckedSteps(next);
    await saveChecklistState(next);
  };

  const handleResetTimer = async () => {
    const now = Date.now();
    setTimerStartMs(now);
    await saveTimerStartMs(now);
  };

  const handleSaveApiUrl = async (url: string) => {
    const cleaned = normalizeBaseUrl(url);
    await saveApiUrlOverride(cleaned);
    setApiBaseUrl(cleaned || getDefaultApiBaseUrl());
  };

  const handleRunScenario = async (scenarioId: string, imageKey: string, audioKey?: string) => {
    if (!apiBaseUrl) {
      setError(t.apiMissingBody);
      return;
    }
    setError(null);
    setSubmitting(true);
    setStatusMessage(t.pollingStatus);
    try {
      const created = await createCase(apiBaseUrl, {
        imageKey,
        audioKey,
        language: lang,
        guardianEmail: guardianEmail.trim() || undefined,
        scenarioId,
      });
      const started = Date.now();
      setTimerStartMs(started);
      await saveTimerStartMs(started);
      setActiveCase({ executionId: created.executionId, status: 'RUNNING', steps: {} });
      startPolling(created.executionId, apiBaseUrl, true);
    } catch (err) {
      setSubmitting(false);
      setStatusMessage(null);
      setError((err as Error).message);
    }
  };

  const handleManualSubmit = async () => {
    if (!apiBaseUrl) {
      setError(t.apiMissingBody);
      return;
    }
    if (!imageFile && !audioFile) {
      setError('Select or capture a payment screenshot or audio recording first.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      setStatusMessage(t.uploadingStatus);
      const [imageKey, audioKey] = await Promise.all([
        imageFile ? uploadAttachmentWithPresign(apiBaseUrl, imageFile, 'image') : Promise.resolve(undefined),
        audioFile ? uploadAttachmentWithPresign(apiBaseUrl, audioFile, 'audio') : Promise.resolve(undefined),
      ]);
      setStatusMessage(t.pollingStatus);
      const created = await createCase(apiBaseUrl, {
        imageKey,
        audioKey,
        language: lang,
        guardianEmail: guardianEmail.trim() || undefined,
      });
      const started = Date.now();
      setTimerStartMs(started);
      await saveTimerStartMs(started);
      setActiveCase({ executionId: created.executionId, status: 'RUNNING', steps: {} });
      startPolling(created.executionId, apiBaseUrl, false);
    } catch (err) {
      setSubmitting(false);
      setStatusMessage(null);
      setError((err as Error).message);
    }
  };

  const handleOpenSavedCase = async (executionId: string) => {
    setTab('recover');
    if (!apiBaseUrl) {
      setError(t.apiMissingBody);
      return;
    }
    setError(null);
    setStatusMessage(t.pollingStatus);
    try {
      const data = await getCase(apiBaseUrl, executionId);
      setActiveCase(data);
      setStatusMessage(null);
    } catch (err) {
      setStatusMessage(null);
      setError((err as Error).message);
    }
  };

  const checklistSteps = [t.step1930, t.stepPortal, t.stepBank, t.stepPreserve, t.stepGuardian];

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <StatusBar style="light" />
      <PanicHeader
        lang={lang}
        subtitle={t.brandSubtitle}
        noLoginBadge={t.noLoginBadge}
        call1930Label={t.call1930}
        onToggleLang={handleToggleLang}
      />

      <View style={styles.mainContent}>
        {tab === 'recover' && (
          <ScrollView contentContainerStyle={styles.scrollContainer}>
            <View style={styles.taglineBox}>
              <Text style={styles.taglineText}>{t.tagline}</Text>
            </View>

            {!apiBaseUrl && (
              <View style={styles.warnBox}>
                <Text style={styles.warnTitle}>{t.apiMissingTitle}</Text>
                <Text style={styles.warnBody}>{t.apiMissingBody}</Text>
                <Pressable onPress={() => setTab('history')} style={styles.warnBtn}>
                  <Text style={styles.warnBtnText}>{t.openApiConfigBtn}</Text>
                </Pressable>
              </View>
            )}

            {error && (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            {statusMessage && (
              <View style={styles.statusBox}>
                <ActivityIndicator size="small" color={COLORS.amberAccent} />
                <Text style={styles.statusText}>{statusMessage}</Text>
                <Text style={styles.liveTag}>LIVE</Text>
              </View>
            )}

            {/* 3 One-Click Sample Scenarios */}
            <View style={styles.section}>
              <Text style={styles.sectionHeader}>{t.scenariosTitle}</Text>
              {SAMPLE_SCENARIOS.map((sc) => (
                <View key={sc.id} style={styles.scenarioCard}>
                  <View style={styles.scenarioBadge}>
                    <Text style={styles.scenarioBadgeText}>{sc.badge}</Text>
                  </View>
                  <Text style={styles.scenarioTitle}>
                    {lang === 'en' ? sc.titleEn : sc.titleHi}
                  </Text>
                  <Text style={styles.scenarioDesc}>
                    {lang === 'en' ? sc.descEn : sc.descHi}
                  </Text>
                  <Text style={styles.scenarioHint}>
                    {lang === 'en' ? sc.expectedHintEn : sc.expectedHintHi}
                  </Text>
                  <Pressable
                    disabled={submitting}
                    onPress={() => handleRunScenario(sc.id, sc.imageKey, sc.audioKey)}
                    style={({ pressed }) => [
                      styles.scenarioBtn,
                      submitting && styles.disabled,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={styles.scenarioBtnText}>{t.runScenarioBtn}</Text>
                  </Pressable>
                </View>
              ))}
            </View>

            {/* Manual Presigned Upload / Camera / Voice Recorder */}
            <EvidenceIntakeCard
              title={t.uploadTitle}
              screenshotHint={t.screenshotHint}
              audioHint={t.audioHint}
              pickPhotoLabel={t.pickPhotoBtn}
              takePhotoLabel={t.takePhotoBtn}
              pickAudioLabel={t.pickAudioBtn}
              recordAudioLabel={t.recordAudioBtn}
              stopRecordLabel={t.stopRecordBtn}
              clearLabel={t.clearBtn}
              guardianLabel={t.guardianLabel}
              submitLabel={t.submitUploadBtn}
              incomingShareBadge={t.incomingShareBadge}
              imageFile={imageFile}
              audioFile={audioFile}
              guardianEmail={guardianEmail}
              submitting={submitting}
              onChangeImage={setImageFile}
              onChangeAudio={setAudioFile}
              onChangeGuardianEmail={setGuardianEmail}
              onError={setError}
              onSubmit={handleManualSubmit}
            />

            {/* Golden Hour Timer */}
            <GoldenHourCard
              title={t.countdownTitle}
              sub={t.countdownSub}
              resetLabel={t.resetTimerBtn}
              checklistTitle={t.checklistTitle}
              steps={checklistSteps}
              checked={checkedSteps}
              onToggleStep={handleToggleChecklist}
              startTimeMs={activeCase?.created_at_ms || timerStartMs}
              onResetTimer={handleResetTimer}
            />

            {/* Live AWS Trace Drawer */}
            {activeCase && (
              <TraceDrawer
                title={t.traceDrawerTitle}
                executionId={activeCase.executionId}
                xrayTraceId={activeCase.xray_trace_id}
                steps={activeCase.steps}
                status={activeCase.status}
              />
            )}

            {/* Completed Case Results */}
            {activeCase?.status === 'COMPLETED' && (
              <CaseResultsView
                lang={lang}
                activeCase={activeCase}
                onError={(msg) => setError(msg)}
              />
            )}
          </ScrollView>
        )}

        {tab === 'checklist' && (
          <ChecklistGuideScreen
            lang={lang}
            timerStartMs={activeCase?.created_at_ms || timerStartMs}
            checked={checkedSteps}
            onToggleStep={handleToggleChecklist}
            onResetTimer={handleResetTimer}
          />
        )}

        {tab === 'history' && (
          <HistorySettingsScreen
            lang={lang}
            apiBaseUrl={apiBaseUrl}
            history={history}
            onSaveApiUrl={handleSaveApiUrl}
            onOpenSavedCase={handleOpenSavedCase}
            onClearHistory={async () => {
              await clearCaseHistory();
              setHistory([]);
            }}
          />
        )}
      </View>

      {/* Bottom Navigation Tab Bar */}
      <View style={styles.tabBar}>
        <Pressable
          onPress={() => setTab('recover')}
          style={[styles.tabItem, tab === 'recover' && styles.tabItemActive]}
        >
          <Ionicons
            name="shield-outline"
            size={18}
            color={tab === 'recover' ? COLORS.textPrimary : COLORS.textDim}
          />
          <Text style={[styles.tabLabel, tab === 'recover' && styles.tabLabelActive]}>
            {t.tabRecover}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setTab('checklist')}
          style={[styles.tabItem, tab === 'checklist' && styles.tabItemActive]}
        >
          <Ionicons
            name="checkbox-outline"
            size={18}
            color={tab === 'checklist' ? COLORS.textPrimary : COLORS.textDim}
          />
          <Text style={[styles.tabLabel, tab === 'checklist' && styles.tabLabelActive]}>
            {t.tabChecklist}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setTab('history')}
          style={[styles.tabItem, tab === 'history' && styles.tabItemActive]}
        >
          <Ionicons
            name="settings-outline"
            size={18}
            color={tab === 'history' ? COLORS.textPrimary : COLORS.textDim}
          />
          <Text style={[styles.tabLabel, tab === 'history' && styles.tabLabelActive]}>
            {t.tabHistory}
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <GoldenHourRoot />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  mainContent: {
    flex: 1,
  },
  scrollContainer: {
    padding: 16,
    gap: 14,
    paddingBottom: 32,
  },
  taglineBox: {
    borderLeftWidth: 2,
    borderLeftColor: COLORS.redBorder,
    paddingLeft: 10,
  },
  taglineText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    lineHeight: 19,
  },
  warnBox: {
    borderWidth: 1,
    borderColor: COLORS.amberBorder,
    backgroundColor: COLORS.amberBg,
    borderRadius: 8,
    padding: 12,
    gap: 6,
  },
  warnTitle: {
    color: COLORS.amberText,
    fontSize: 12,
    fontWeight: '700',
  },
  warnBody: {
    color: COLORS.amberText,
    fontSize: 11,
    lineHeight: 16,
  },
  warnBtn: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: COLORS.amberBorder,
    backgroundColor: COLORS.bg,
    borderRadius: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 2,
  },
  warnBtnText: {
    color: COLORS.amberText,
    fontSize: 11,
    fontWeight: '700',
  },
  errorBox: {
    borderWidth: 1,
    borderColor: COLORS.redBorder,
    backgroundColor: COLORS.redBg,
    borderRadius: 8,
    padding: 12,
  },
  errorText: {
    color: COLORS.redText,
    fontSize: 12,
    lineHeight: 17,
  },
  statusBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surface,
    borderRadius: 8,
    padding: 12,
  },
  statusText: {
    flex: 1,
    color: COLORS.textSecondary,
    fontSize: 12,
  },
  liveTag: {
    color: COLORS.amberAccent,
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '700',
  },
  section: {
    gap: 10,
  },
  sectionHeader: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  scenarioCard: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    borderRadius: 10,
    padding: 14,
    gap: 6,
  },
  scenarioBadge: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.bg,
    borderRadius: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  scenarioBadgeText: {
    color: COLORS.textSecondary,
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '700',
  },
  scenarioTitle: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '700',
    marginTop: 2,
  },
  scenarioDesc: {
    color: COLORS.textMuted,
    fontSize: 12,
    lineHeight: 17,
  },
  scenarioHint: {
    color: COLORS.textDim,
    fontFamily: MONO_FONT,
    fontSize: 10,
    lineHeight: 15,
  },
  scenarioBtn: {
    marginTop: 6,
    backgroundColor: COLORS.whiteBtnBg,
    borderRadius: 6,
    paddingVertical: 10,
    alignItems: 'center',
  },
  scenarioBtnText: {
    color: COLORS.whiteBtnText,
    fontSize: 12,
    fontWeight: '700',
  },
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 10,
  },
  tabItemActive: {
    borderTopWidth: 2,
    borderTopColor: COLORS.textPrimary,
  },
  tabLabel: {
    color: COLORS.textDim,
    fontSize: 11,
    fontWeight: '600',
  },
  tabLabelActive: {
    color: COLORS.textPrimary,
  },
  disabled: {
    opacity: 0.45,
  },
  pressed: {
    opacity: 0.75,
  },
});
