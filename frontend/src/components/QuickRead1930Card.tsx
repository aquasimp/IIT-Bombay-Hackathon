import { useState } from 'react'
import { Check, Copy } from 'lucide-react'

interface Props {
  title: string
  hint: string
  copyLabel: string
  copiedLabel: string
  copyAllLabel: string
  quickRead?: {
    mobile?: string | null
    bank_or_app?: string | null
    amount_inr?: number | null
    timestamp?: string | null
    utr_rrn?: string | null
    fraudster_vpa_or_account?: string | null
    ifsc?: string | null
  }
}

export function QuickRead1930Card({
  title,
  hint,
  copyLabel,
  copiedLabel,
  copyAllLabel,
  quickRead,
}: Props) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  const fields = [
    { key: 'mobile', label: 'Reported / Suspect Mobile', value: quickRead?.mobile || 'Not detected' },
    { key: 'app', label: 'Bank / UPI App', value: quickRead?.bank_or_app || 'Not detected' },
    {
      key: 'amount_time',
      label: 'Amount (INR) + Debit Time',
      value: `${quickRead?.amount_inr ? `INR ${quickRead.amount_inr}` : 'Amount N/A'} | ${quickRead?.timestamp || 'Time N/A'}`,
    },
    { key: 'utr', label: 'UTR / RRN / Transaction ID', value: quickRead?.utr_rrn || 'Not detected' },
    {
      key: 'vpa',
      label: 'Beneficiary VPA / Account & IFSC',
      value: `${quickRead?.fraudster_vpa_or_account || 'Not detected'}${quickRead?.ifsc ? ` (${quickRead.ifsc})` : ''}`,
    },
  ]

  const handleCopy = (k: string, text: string) => {
    navigator.clipboard.writeText(text)
    setCopiedKey(k)
    setTimeout(() => setCopiedKey(null), 1500)
  }

  const handleCopyAll = () => {
    const joined = fields.map((f) => `${f.label}: ${f.value}`).join('\n')
    handleCopy('__all__', joined)
  }

  return (
    <section className="rounded-lg border-2 border-zinc-700 bg-zinc-950 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-800 pb-3">
        <div>
          <h2 className="text-base font-bold tracking-tight text-white">{title}</h2>
          <p className="mt-0.5 text-xs text-zinc-400">{hint}</p>
        </div>
        <button
          type="button"
          onClick={handleCopyAll}
          className="inline-flex items-center gap-1.5 rounded border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-100 hover:border-zinc-500"
        >
          {copiedKey === '__all__' ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-400" />
              {copiedLabel}
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              {copyAllLabel}
            </>
          )}
        </button>
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {fields.map((f) => (
          <div
            key={f.key}
            className="flex items-center justify-between gap-2 rounded border border-zinc-800 bg-black px-3 py-2"
          >
            <div className="min-w-0">
              <div className="text-[11px] uppercase tracking-wider text-zinc-500">{f.label}</div>
              <div className="truncate font-mono text-sm font-semibold text-zinc-100">{f.value}</div>
            </div>
            <button
              type="button"
              onClick={() => handleCopy(f.key, f.value)}
              className="shrink-0 rounded border border-zinc-800 px-2 py-1 text-[11px] text-zinc-300 hover:border-zinc-600"
            >
              {copiedKey === f.key ? copiedLabel : copyLabel}
            </button>
          </div>
        ))}
      </div>
    </section>
  )
}
