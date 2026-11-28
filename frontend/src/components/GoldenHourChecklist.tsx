import { useEffect, useState } from 'react'
import { CheckSquare, Clock, Square } from 'lucide-react'

interface Props {
  title: string
  sub: string
  checklistTitle: string
  steps: string[]
  startTimeMs?: number
}

export function GoldenHourChecklist({ title, sub, checklistTitle, steps, startTimeMs }: Props) {
  const [now, setNow] = useState(() => Date.now())
  const [checked, setChecked] = useState<Record<number, boolean>>({})

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  const anchor = startTimeMs || now
  const elapsedSec = Math.max(0, Math.floor((now - anchor) / 1000))
  const remainingSec = Math.max(0, 3600 - elapsedSec)
  const mins = String(Math.floor(remainingSec / 60)).padStart(2, '0')
  const secs = String(remainingSec % 60).padStart(2, '0')

  const toggle = (idx: number) => setChecked((prev) => ({ ...prev, [idx]: !prev[idx] }))

  return (
    <section className="grid gap-4 md:grid-cols-3">
      <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-4 flex flex-col justify-between">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
          <Clock className="h-4 w-4 text-amber-400" />
          <span>{title}</span>
        </div>
        <div className="my-3 font-mono text-4xl font-bold tracking-tight text-white tabular-nums">
          {mins}:{secs}
        </div>
        <p className="text-xs text-zinc-400 leading-relaxed">{sub}</p>
      </div>

      <div className="md:col-span-2 rounded-lg border border-zinc-800 bg-zinc-950 p-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-3">
          {checklistTitle}
        </h3>
        <ul className="space-y-2">
          {steps.map((text, idx) => {
            const isDone = !!checked[idx]
            return (
              <li key={idx}>
                <button
                  type="button"
                  onClick={() => toggle(idx)}
                  className="flex w-full items-start gap-2.5 rounded border border-zinc-900 bg-black px-3 py-2 text-left text-xs hover:border-zinc-700"
                >
                  {isDone ? (
                    <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  ) : (
                    <Square className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" />
                  )}
                  <span className={isDone ? 'line-through text-zinc-500' : 'text-zinc-200'}>
                    {text}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
