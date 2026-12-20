import type { LucideIcon } from 'lucide-react'

interface MetricCardProps {
  label: string
  icon: LucideIcon
  accent: string
}

export function MetricCard({ label, icon: Icon, accent }: MetricCardProps) {
  return (
    <article className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      <div className="flex items-start justify-between">
        <p className="text-[13px] font-medium text-slate-500">{label}</p>
        <span className={`flex size-9 items-center justify-center rounded-lg ${accent}`}>
          <Icon className="size-[17px]" strokeWidth={1.8} aria-hidden="true" />
        </span>
      </div>
      <p className="mt-4 text-[32px] leading-none font-semibold tracking-[-0.05em] text-slate-300">
        &mdash;
      </p>
      <p className="mt-3 text-[11px] font-medium text-slate-400">
        Placeholder data
      </p>
    </article>
  )
}
