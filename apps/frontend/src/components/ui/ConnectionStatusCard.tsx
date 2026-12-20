import type { LucideIcon } from 'lucide-react'

export type ConnectionStatus =
  | 'checking'
  | 'connected'
  | 'not checked'
  | 'unavailable'

interface ConnectionStatusCardProps {
  detail: string
  icon: LucideIcon
  label: string
  status: ConnectionStatus
}

const statusStyles: Record<ConnectionStatus, string> = {
  checking: 'bg-slate-100 text-slate-600',
  connected: 'bg-emerald-50 text-emerald-700',
  'not checked': 'bg-slate-100 text-slate-600',
  unavailable: 'bg-rose-50 text-rose-700',
}

const statusDots: Record<ConnectionStatus, string> = {
  checking: 'bg-slate-400',
  connected: 'bg-emerald-500',
  'not checked': 'bg-slate-400',
  unavailable: 'bg-rose-500',
}

export function ConnectionStatusCard({
  detail,
  icon: Icon,
  label,
  status,
}: ConnectionStatusCardProps) {
  return (
    <article className="rounded-xl border border-slate-200/80 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-slate-500">
            <Icon className="size-[17px]" strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="text-[13px] font-medium text-slate-800">{label}</h3>
            <p className="mt-1 truncate text-[11px] text-slate-500">{detail}</p>
          </div>
        </div>
        <span
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-1 text-[10px] font-medium capitalize ${statusStyles[status]}`}
        >
          <span className={`size-1.5 rounded-full ${statusDots[status]}`} />
          {status}
        </span>
      </div>
    </article>
  )
}
