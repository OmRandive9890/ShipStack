import type { LucideIcon } from 'lucide-react'

interface EmptyStateProps {
  icon: LucideIcon
  title: string
  description: string
}

export function EmptyState({
  icon: Icon,
  title,
  description,
}: EmptyStateProps) {
  return (
    <div className="flex min-h-64 flex-col items-center justify-center px-6 py-12 text-center">
      <span className="flex size-12 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
        <Icon className="size-5" strokeWidth={1.8} aria-hidden="true" />
      </span>
      <h2 className="mt-4 text-sm font-semibold text-slate-800">{title}</h2>
      <p className="mt-1.5 max-w-sm text-xs leading-5 text-slate-500">
        {description}
      </p>
    </div>
  )
}
