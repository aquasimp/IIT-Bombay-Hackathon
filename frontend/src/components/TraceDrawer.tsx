import { useState } from 'react'
import { Activity, Check, ChevronDown, ChevronUp, Copy } from 'lucide-react'
import type { StepTrace } from '../types'

interface Props {
  title: string
  executionId?: string
  xrayTraceId?: string
  steps?: Record<string, StepTrace>
  status?: string
}

const ORDERED_STEPS = [
  { key: 'validate_input', label: 'Validate Input' },
  { key: 'payment_evidence', label: 'Branch 1 · Textract + Bedrock/Regex' },
  { key: 'call_audio', label: 'Branch 2 · Transcribe hi-IN + Coercion Rules' },
  { key: 'mule_graph', label: 'Stage 3 · DynamoDB Mule Graph GSIs' },
  { key: 'fan_in', label: 'Stage 4 · Vault + PDFs + Polly + SES + Costs' },
]

function badgeStyle(status?: string): string {
  switch (status) {
    case 'done':
      return 'border-emerald-700 bg-emerald-950/60 text-emerald-300'
    case 'running':
      return 'border-amber-600 bg-amber-950/60 text-amber-300'
    case 'failed':
      return 'border-red-700 bg-red-950/70 text-red-300'
    case 'skipped':
    case 'no_entities':
      return 'border-zinc-700 bg-zinc-900 text-zinc-400'
    default:
      return 'border-zinc-800 bg-zinc-950 text-zinc-500'
  }
}

export function TraceDrawer({ title, executionId, xrayTraceId, steps = {}, status }: Props) {
  const [open, setOpen] = useState(true)
  const [copied, setCopied] = useState(false)

  const copyTrace = () => {
    if (!xrayTraceId) return
    navigator.clipboard.writeText(xrayTraceId)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <section className="rounded-lg border border-zinc-800 bg-zinc-950">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-zinc-900/60"
      >
        <div className="flex items-center gap-2.5">
          <Activity className="h-4 w-4 text-zinc-300" />
          <span className="text-sm font-semibold tracking-tight text-zinc-100">{title}</span>
          {status && (
            <span className="rounded border border-zinc-700 bg-zinc-900 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
              {status}
            </span>
          )}
        </div>
        {open ? (
          <ChevronUp className="h-4 w-4 text-zinc-400" />
        ) : (
          <ChevronDown className="h-4 w-4 text-zinc-400" />
        )}
      </button>

      {open && (
        <div className="border-t border-zinc-800 px-4 py-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
            <div>
              <span className="text-zinc-500">Execution:</span>{' '}
              <span className="font-mono text-zinc-200">{executionId || '—'}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-zinc-500">X-Ray Trace:</span>
              <code className="rounded bg-zinc-900 px-2 py-0.5 font-mono text-[11px] text-zinc-200">
                {xrayTraceId || 'pending'}
              </code>
              {xrayTraceId && (
                <button
                  type="button"
                  onClick={copyTrace}
                  className="inline-flex items-center gap-1 rounded border border-zinc-800 px-1.5 py-0.5 text-[11px] text-zinc-300 hover:border-zinc-600"
                >
                  {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                </button>
              )}
            </div>
          </div>

          <div className="divide-y divide-zinc-900 rounded border border-zinc-800 bg-black">
            {ORDERED_STEPS.map(({ key, label }) => {
              const s = steps[key]
              const st = s?.status || (status === 'RUNNING' ? 'pending' : '—')
              return (
                <div key={key} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-zinc-200">{label}</div>
                    {s?.xray_trace_id && (
                      <div className="truncate font-mono text-[10px] text-zinc-500">
                        trace={s.xray_trace_id}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-zinc-400">
                      {typeof s?.duration_ms === 'number' ? `${s.duration_ms} ms` : '—'}
                    </span>
                    <span
                      className={`rounded border px-2 py-0.5 font-mono text-[11px] uppercase ${badgeStyle(st)}`}
                    >
                      {st}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </section>
  )
}
