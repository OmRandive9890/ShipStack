import {
  Activity,
  CircleAlert,
  Database,
  FolderKanban,
  Info,
  LoaderCircle,
  RefreshCw,
  Rocket,
  Server,
} from 'lucide-react'
import { useApiHealth } from '../hooks/useApiHealth'
import type { ConnectionStatus } from '../components/ui/ConnectionStatusCard'
import { ConnectionStatusCard } from '../components/ui/ConnectionStatusCard'
import { EmptyState } from '../components/ui/EmptyState'
import { MetricCard } from '../components/ui/MetricCard'
import { PageHeading } from '../components/ui/PageHeading'
import { useAuth } from '../contexts/auth-context'

export function DashboardPage() {
  const { user } = useAuth()
  const { state, checkHealth } = useApiHealth()
  const backendStatus: ConnectionStatus =
    state.status === 'loading'
      ? 'checking'
      : state.status === 'success' || state.error.backendReachable
        ? 'connected'
        : 'unavailable'
  const databaseStatus: ConnectionStatus =
    state.status === 'loading'
      ? 'checking'
      : state.status === 'success'
        ? state.health.database
        : state.error.health?.database ?? 'not checked'
  const backendDetail =
    state.status === 'loading'
      ? 'Requesting live status'
      : backendStatus === 'connected'
        ? 'Health endpoint responded'
        : state.status === 'error'
          ? state.error.message
          : 'Health check succeeded'
  const databaseDetail =
    state.status === 'loading'
      ? 'Waiting for health query'
      : databaseStatus === 'connected'
        ? 'Database query succeeded'
        : databaseStatus === 'unavailable'
          ? 'Database health query failed'
          : 'Status unavailable until the API responds'

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <PageHeading
          eyebrow="Overview"
          title="Dashboard"
          description={`Welcome back, ${user?.name}. Here's a quick look at your projects and deployment activity.`}
        />
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-indigo-100 bg-indigo-50 px-3 py-1.5 text-[11px] font-medium text-indigo-700">
          <Info className="size-3.5" aria-hidden="true" />
          Demo dashboard
        </span>
      </div>

      <div
        role="note"
        className="flex items-start gap-3 rounded-xl border border-sky-100 bg-sky-50/70 px-4 py-3.5"
      >
        <Info
          className="mt-0.5 size-4 shrink-0 text-sky-700"
          aria-hidden="true"
        />
        <p className="text-xs leading-5 text-sky-900">
          Metrics are placeholders and are not connected to live backend data.
        </p>
      </div>

      <section
        className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
        aria-labelledby="connection-status-heading"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2
              id="connection-status-heading"
              className="text-sm font-semibold text-slate-900"
            >
              System health
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Live connectivity from the API health endpoint.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void checkHealth()}
            disabled={state.status === 'loading'}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60"
          >
            {state.status === 'loading' ? (
              <LoaderCircle
                className="size-3.5 animate-spin"
                aria-hidden="true"
              />
            ) : (
              <RefreshCw className="size-3.5" aria-hidden="true" />
            )}
            {state.status === 'loading' ? 'Checking' : 'Retry check'}
          </button>
        </div>

        {state.status === 'error' && (
          <p
            role="alert"
            className="mb-4 rounded-lg border border-rose-100 bg-rose-50 px-3.5 py-3 text-xs leading-5 text-rose-800"
          >
            {state.error.message}
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <ConnectionStatusCard
            label="Backend API"
            icon={Server}
            status={backendStatus}
            detail={backendDetail}
          />
          <ConnectionStatusCard
            label="PostgreSQL"
            icon={Database}
            status={databaseStatus}
            detail={databaseDetail}
          />
        </div>
      </section>

      <section
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
        aria-label="Project and deployment metrics"
      >
        <MetricCard
          label="Total Projects"
          icon={FolderKanban}
          accent="bg-indigo-50 text-indigo-600"
        />
        <MetricCard
          label="Active Deployments"
          icon={Rocket}
          accent="bg-sky-50 text-sky-600"
        />
        <MetricCard
          label="Failed Deployments"
          icon={CircleAlert}
          accent="bg-rose-50 text-rose-600"
        />
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Recent Activity
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              The latest updates across your workspace.
            </p>
          </div>
          <span className="rounded-md bg-slate-100 px-2 py-1 text-[10px] font-medium text-slate-500">
            Placeholder
          </span>
        </div>
        <EmptyState
          icon={Activity}
          title="No live activity yet"
          description="Project and deployment updates will appear here when activity data is connected."
        />
      </section>
    </div>
  )
}
