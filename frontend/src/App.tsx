import { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  Download,
  ExternalLink,
  FileText,
  Languages,
  Lock,
  Mail,
  ShieldAlert,
  ShieldCheck,
  Upload,
  Volume2,
} from 'lucide-react'
import { API_BASE_URL, createCase, getCase, uploadFileWithPresign } from './api'
import { GoldenHourChecklist } from './components/GoldenHourChecklist'
import { QuickRead1930Card } from './components/QuickRead1930Card'
import { TraceDrawer } from './components/TraceDrawer'
import { COPY, SAMPLE_SCENARIOS } from './i18n'
import type { CaseResponse, Language, Verdict } from './types'

function verdictClasses(verdict?: Verdict): string {
  if (verdict === 'HIGH') return 'border-red-600 bg-red-950/60 text-red-200'
  if (verdict === 'MEDIUM') return 'border-amber-500 bg-amber-950/60 text-amber-200'
  return 'border-emerald-700 bg-emerald-950/50 text-emerald-200'
}

export function App() {
  const [lang, setLang] = useState<Language>('en')
  const t = COPY[lang]

  const [imageFile, setImageFile] = useState<File | null>(null)
  const [audioFile, setAudioFile] = useState<File | null>(null)
  const [guardianEmail, setGuardianEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [activeCase, setActiveCase] = useState<CaseResponse | null>(null)

  const pollTimerRef = useRef<number | null>(null)

  const stopPolling = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current)
      pollTimerRef.current = null
    }
  }

  useEffect(() => () => stopPolling(), [])

  const startPolling = (executionId: string) => {
    stopPolling()
    let notFoundAttempts = 0

    const pollOnce = async () => {
      try {
        const data = await getCase(executionId)
        notFoundAttempts = 0
        setActiveCase(data)
        if (data.status === 'COMPLETED' || data.status === 'FAILED') {
          stopPolling()
          setSubmitting(false)
          setStatusMessage(null)
        }
      } catch (err) {
        const e = err as Error & { status?: number }
        // ValidateInput creates the item right after Step Functions starts; tolerate brief initial 404.
        if (e.status === 404 && notFoundAttempts < 6) {
          notFoundAttempts += 1
          return
        }
        stopPolling()
        setSubmitting(false)
        setStatusMessage(null)
        setError(e.message)
      }
    }

    window.setTimeout(() => {
      void pollOnce()
    }, 1000)
    pollTimerRef.current = window.setInterval(() => {
      void pollOnce()
    }, 2000)
  }

  const runSampleScenario = async (scenarioId: string, imageKey: string, audioKey?: string) => {
    setError(null)
    setSubmitting(true)
    setStatusMessage(t.pollingStatus)
    try {
      const created = await createCase({
        imageKey,
        audioKey,
        language: lang,
        guardianEmail: guardianEmail.trim() || undefined,
        scenarioId,
      })
      setActiveCase({ executionId: created.executionId, status: 'RUNNING', steps: {} })
      startPolling(created.executionId)
    } catch (err) {
      setSubmitting(false)
      setStatusMessage(null)
      setError((err as Error).message)
    }
  }

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!imageFile && !audioFile) {
      setError('Select at least a payment screenshot or a call recording.')
      return
    }
    setError(null)
    setSubmitting(true)
    try {
      setStatusMessage(t.uploadingStatus)
      const [imageKey, audioKey] = await Promise.all([
        imageFile ? uploadFileWithPresign(imageFile, 'image') : Promise.resolve(undefined),
        audioFile ? uploadFileWithPresign(audioFile, 'audio') : Promise.resolve(undefined),
      ])
      setStatusMessage(t.pollingStatus)
      const created = await createCase({
        imageKey,
        audioKey,
        language: lang,
        guardianEmail: guardianEmail.trim() || undefined,
      })
      setActiveCase({ executionId: created.executionId, status: 'RUNNING', steps: {} })
      startPolling(created.executionId)
    } catch (err) {
      setSubmitting(false)
      setStatusMessage(null)
      setError((err as Error).message)
    }
  }

  const verdict = activeCase?.verdict
  const isCompleted = activeCase?.status === 'COMPLETED'
  const isLow = verdict === 'LOW'
  const checklistSteps = [t.step1930, t.stepPortal, t.stepBank, t.stepPreserve, t.stepGuardian]

  return (
    <div className="min-h-screen bg-black text-zinc-100">
      <header className="border-b border-zinc-800 bg-black">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-4">
          <div>
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="h-5 w-5 text-red-500" />
              <h1 className="text-xl font-bold tracking-tight text-white">GoldenHour</h1>
              <span className="rounded border border-zinc-800 bg-zinc-950 px-2 py-0.5 font-mono text-[11px] text-zinc-400">
                {t.noLoginBadge}
              </span>
            </div>
            <p className="mt-1 text-xs text-zinc-400">{t.brandSubtitle}</p>
          </div>

          <div className="flex items-center gap-2">
            <a
              href="tel:1930"
              className="rounded border border-red-700 bg-red-950/70 px-3 py-1.5 font-mono text-xs font-bold text-red-200 hover:bg-red-900/70"
            >
              CALL 1930
            </a>
            <button
              type="button"
              onClick={() => setLang((l) => (l === 'en' ? 'hi' : 'en'))}
              className="inline-flex items-center gap-1.5 rounded border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-zinc-100 hover:border-zinc-500"
            >
              <Languages className="h-3.5 w-3.5" />
              {lang === 'en' ? 'हिन्दी' : 'English'}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
        <p className="text-sm text-zinc-300 border-l-2 border-red-600 pl-3">{t.tagline}</p>

        {!API_BASE_URL && (
          <div className="rounded-lg border border-amber-700 bg-amber-950/30 p-3 text-xs text-amber-200">
            <div className="font-semibold">{t.apiMissingTitle}</div>
            <div className="mt-0.5 text-amber-300/90">{t.apiMissingBody}</div>
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-red-700 bg-red-950/50 p-3 text-xs text-red-200">
            {error}
          </div>
        )}

        {statusMessage && (
          <div className="rounded-lg border border-zinc-700 bg-zinc-950 p-3 text-xs text-zinc-200 flex items-center justify-between">
            <span>{statusMessage}</span>
            <span className="font-mono text-amber-400 animate-pulse">LIVE</span>
          </div>
        )}

        {/* 3 One-Click Sample Scenarios */}
        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            {t.scenariosTitle}
          </h2>
          <div className="grid gap-3 md:grid-cols-3">
            {SAMPLE_SCENARIOS.map((sc) => (
              <div
                key={sc.id}
                className="flex flex-col justify-between rounded-lg border border-zinc-800 bg-zinc-950 p-4"
              >
                <div>
                  <span className="inline-block rounded border border-zinc-700 bg-black px-2 py-0.5 font-mono text-[10px] text-zinc-300">
                    {sc.badge}
                  </span>
                  <h3 className="mt-2 text-sm font-semibold text-white">
                    {lang === 'en' ? sc.titleEn : sc.titleHi}
                  </h3>
                  <p className="mt-1 text-xs text-zinc-400">
                    {lang === 'en' ? sc.descEn : sc.descHi}
                  </p>
                  <p className="mt-2 font-mono text-[11px] text-zinc-500">
                    {lang === 'en' ? sc.expectedHintEn : sc.expectedHintHi}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => runSampleScenario(sc.id, sc.imageKey, sc.audioKey)}
                  className="mt-4 w-full rounded border border-zinc-600 bg-white px-3 py-2 text-xs font-semibold text-black hover:bg-zinc-200 disabled:opacity-50"
                >
                  {t.runScenarioBtn}
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Manual Presigned Upload Form */}
        <section className="rounded-lg border border-zinc-800 bg-zinc-950 p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-3">
            {t.uploadTitle}
          </h2>
          <form onSubmit={handleManualSubmit} className="grid gap-3 md:grid-cols-3">
            <label className="block rounded border border-zinc-800 bg-black p-3 text-xs">
              <span className="block font-medium text-zinc-300 mb-1.5">{t.screenshotLabel}</span>
              <input
                type="file"
                accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                onChange={(e) => setImageFile(e.target.files?.[0] || null)}
                className="block w-full text-xs text-zinc-400 file:mr-2 file:rounded file:border-0 file:bg-zinc-800 file:px-2.5 file:py-1 file:text-xs file:text-zinc-100"
              />
            </label>

            <label className="block rounded border border-zinc-800 bg-black p-3 text-xs">
              <span className="block font-medium text-zinc-300 mb-1.5">{t.audioLabel}</span>
              <input
                type="file"
                accept=".mp3,.wav,.m4a,audio/mpeg,audio/wav,audio/mp4"
                onChange={(e) => setAudioFile(e.target.files?.[0] || null)}
                className="block w-full text-xs text-zinc-400 file:mr-2 file:rounded file:border-0 file:bg-zinc-800 file:px-2.5 file:py-1 file:text-xs file:text-zinc-100"
              />
            </label>

            <div className="flex flex-col justify-between gap-2 rounded border border-zinc-800 bg-black p-3 text-xs">
              <label className="block">
                <span className="block font-medium text-zinc-300 mb-1">{t.guardianLabel}</span>
                <input
                  type="email"
                  value={guardianEmail}
                  onChange={(e) => setGuardianEmail(e.target.value)}
                  placeholder="guardian@example.com"
                  className="w-full rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none"
                />
              </label>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-1.5 rounded border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-white hover:border-zinc-500 disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" />
                {t.submitUploadBtn}
              </button>
            </div>
          </form>
        </section>

        {/* Golden Hour Countdown + Survival Checklist */}
        <GoldenHourChecklist
          title={t.countdownTitle}
          sub={t.countdownSub}
          checklistTitle={t.checklistTitle}
          steps={checklistSteps}
          startTimeMs={activeCase?.created_at_ms}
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
        {isCompleted && activeCase && (
          <div className="space-y-5">
            {/* Deterministic Verdict Banner */}
            <div className={`rounded-lg border p-4 flex flex-wrap items-center justify-between gap-3 ${verdictClasses(verdict)}`}>
              <div className="flex items-center gap-2.5">
                {verdict === 'LOW' ? (
                  <ShieldCheck className="h-5 w-5" />
                ) : (
                  <AlertTriangle className="h-5 w-5" />
                )}
                <div>
                  <div className="font-mono text-xs uppercase tracking-wider">
                    Deterministic Verdict
                  </div>
                  <div className="text-lg font-bold">
                    {verdict} RISK
                    {activeCase.mule_graph?.syndicate_ring ? ' · SYNDICATE RING' : ''}
                  </div>
                </div>
              </div>
              <div className="font-mono text-xs">
                Extractor: {activeCase.extractor_used || 'N/A'}
              </div>
            </div>

            {/* 1930 Quick-Read Card PINNED ABOVE DOWNLOADS */}
            <QuickRead1930Card
              title={t.quickReadTitle}
              hint={t.quickReadHint}
              copyLabel={t.copy}
              copiedLabel={t.copied}
              copyAllLabel={t.copyAll}
              quickRead={activeCase.quick_read_1930}
            />

            {/* PDF Downloads & Polly Hindi Player */}
            <section className="rounded-lg border border-zinc-800 bg-zinc-950 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-white">{t.downloadsTitle}</h2>
                {isLow && (
                  <span className="rounded border border-emerald-700 bg-emerald-950/60 px-2.5 py-0.5 font-mono text-[11px] text-emerald-300">
                    {t.optionalPdfsBadge}
                  </span>
                )}
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div className={`rounded border p-3 ${isLow ? 'border-zinc-800/70 bg-black/60' : 'border-zinc-700 bg-black'}`}>
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <FileText className="h-4 w-4 text-zinc-400" />
                    <span>{t.pdf1930Title}</span>
                  </div>
                  <p className="mt-1 text-xs text-amber-300/90">{t.pdf1930Note}</p>
                  {activeCase.downloads?.complaint_pdf_url && (
                    <a
                      href={activeCase.downloads.complaint_pdf_url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-3 inline-flex items-center gap-1.5 rounded border border-zinc-600 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:border-zinc-400"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {t.downloadPdf}
                    </a>
                  )}
                </div>

                <div className={`rounded border p-3 ${isLow ? 'border-zinc-800/70 bg-black/60' : 'border-zinc-700 bg-black'}`}>
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <FileText className="h-4 w-4 text-zinc-400" />
                    <span>{t.pdfBankTitle}</span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-400">{t.pdfBankNote}</p>
                  {activeCase.downloads?.bank_letter_pdf_url && (
                    <a
                      href={activeCase.downloads.bank_letter_pdf_url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-3 inline-flex items-center gap-1.5 rounded border border-zinc-600 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:border-zinc-400"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {t.downloadPdf}
                    </a>
                  )}
                </div>
              </div>

              {/* Polly Hindi Audio Player */}
              <div className="rounded border border-zinc-800 bg-black p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                    <Volume2 className="h-4 w-4 text-zinc-400" />
                    <span>{t.pollyTitle}</span>
                  </div>
                  <span className="font-mono text-[11px] text-zinc-500">
                    Voice: {activeCase.polly?.voice || 'Kajal'} ({activeCase.polly?.engine || 'neural'})
                  </span>
                </div>
                {isLow && <p className="text-xs text-emerald-300">{t.pollyLowNotice}</p>}
                {activeCase.downloads?.polly_audio_url && (
                  <audio controls className="w-full" src={activeCase.downloads.polly_audio_url} />
                )}
                {activeCase.polly?.script && (
                  <p className="text-xs text-zinc-400 leading-relaxed">{activeCase.polly.script}</p>
                )}
              </div>
            </section>

            {/* Coercion Playbook & Mule Graph */}
            <section className="rounded-lg border border-zinc-800 bg-zinc-950 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-white">{t.coercionTitle}</h2>
                <span className="font-mono text-[11px] text-zinc-500">{t.audioRuleDisclaimer}</span>
              </div>

              {activeCase.coercion?.transcript && (
                <div className="rounded border border-zinc-800 bg-black p-3 text-xs text-zinc-300">
                  <div className="font-mono text-[10px] uppercase text-zinc-500 mb-1">
                    Transcribe hi-IN Transcript
                  </div>
                  {activeCase.coercion.transcript}
                </div>
              )}

              {(activeCase.coercion?.matched_rules || []).length > 0 ? (
                <div className="space-y-2">
                  {activeCase.coercion?.matched_rules?.map((r) => (
                    <div key={r.rule_id} className="rounded border border-zinc-800 bg-black p-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-red-300">{r.title}</span>
                        <a
                          href={r.advisory_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-[11px] text-zinc-400 hover:text-white"
                        >
                          {r.advisory_id}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                      <div className="mt-1 font-mono text-[11px] text-zinc-500">
                        Matched: {r.matched_phrases.join(', ')}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-zinc-400">{t.noCoercionHits}</p>
              )}

              <div className="rounded border border-zinc-800 bg-black p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-zinc-200">
                    {activeCase.mule_graph?.matched ? t.muleMatchBanner : t.noMuleMatch}
                  </span>
                  {activeCase.mule_graph?.syndicate_ring && (
                    <span className="rounded border border-red-600 bg-red-950/70 px-2 py-0.5 font-mono text-[11px] text-red-200">
                      {t.syndicateBanner}
                    </span>
                  )}
                </div>
                {(activeCase.mule_graph?.matches || []).length > 0 && (
                  <div className="mt-2 space-y-1 font-mono text-[11px] text-zinc-400">
                    {activeCase.mule_graph?.matches.map((m) => (
                      <div key={m.entity_id}>
                        {m.entity_id} · ring={m.ring_id} · reports={m.reports_count} · vpa={m.vpa} · synthetic={String(m.synthetic)}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* SHA-256 Vault + SES Preview + Metered Costs */}
            <div className="grid gap-4 md:grid-cols-2">
              <section className="rounded-lg border border-zinc-800 bg-zinc-950 p-4 space-y-2">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Lock className="h-4 w-4 text-zinc-400" />
                  <span>{t.vaultTitle}</span>
                </div>
                <p className="font-mono text-[11px] text-zinc-400">{t.vaultPolicy}</p>
                <div className="font-mono text-[11px] text-zinc-500 break-all">
                  Retain Until: {activeCase.vault?.retain_until_utc}
                </div>
                <div className="max-h-36 overflow-y-auto rounded border border-zinc-800 bg-black p-2 font-mono text-[10px] text-zinc-400 space-y-1">
                  {Object.entries(activeCase.vault?.sha256_manifest || {}).map(([k, sha]) => (
                    <div key={k} className="truncate">
                      <span className="text-zinc-200">{k.split('/').pop()}</span>: {sha}
                    </div>
                  ))}
                </div>
                {activeCase.downloads?.manifest_url && (
                  <a
                    href={activeCase.downloads.manifest_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs text-zinc-300 underline hover:text-white"
                  >
                    Download SHA-256 Manifest JSON
                  </a>
                )}
              </section>

              <section className="rounded-lg border border-zinc-800 bg-zinc-950 p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <Mail className="h-4 w-4 text-zinc-400" />
                    <span>{t.sesTitle}</span>
                  </div>
                  <span className="rounded border border-zinc-700 bg-black px-2 py-0.5 font-mono text-[10px] text-zinc-300">
                    {activeCase.ses_alert?.sent
                      ? `SENT (${activeCase.ses_alert.message_id || 'OK'})`
                      : `SKIPPED (${activeCase.ses_alert?.skipped_reason || 'N/A'})`}
                  </span>
                </div>
                <div className="text-xs text-zinc-400">
                  Recipient: <span className="font-mono text-zinc-200">{activeCase.ses_alert?.recipient || 'None'}</span>
                </div>
                <div className="rounded border border-zinc-800 bg-black p-2.5 text-xs text-zinc-300">
                  <div className="font-semibold text-zinc-100">{activeCase.ses_alert?.preview_subject}</div>
                  <pre className="mt-1.5 whitespace-pre-wrap font-mono text-[11px] text-zinc-400">
                    {activeCase.ses_alert?.preview_text}
                  </pre>
                </div>
              </section>
            </div>

            {activeCase.cost && (
              <section className="rounded-lg border border-zinc-800 bg-zinc-950 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <h2 className="text-sm font-bold text-white">{t.costTitle}</h2>
                  <div className="font-mono text-xs text-zinc-200">
                    Run: ${activeCase.cost.per_run_usd.toFixed(6)} · Per 1,000 runs: $
                    {activeCase.cost.per_1000_runs_usd.toFixed(2)} USD ({activeCase.cost.region})
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 font-mono text-[11px] text-zinc-400">
                  {Object.entries(activeCase.metered_usage || {}).map(([k, v]) => (
                    <div key={k} className="rounded border border-zinc-900 bg-black px-2.5 py-1.5">
                      <div className="text-zinc-500">{k}</div>
                      <div className="text-zinc-200">{String(v)}</div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  )
}

export default App
