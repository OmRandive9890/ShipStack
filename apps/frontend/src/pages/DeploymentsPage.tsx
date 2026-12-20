import { Rocket } from 'lucide-react'
import { EmptyState } from '../components/ui/EmptyState'
import { PageHeading } from '../components/ui/PageHeading'

export function DeploymentsPage() {
  return (
    <div className="space-y-8">
      <PageHeading
        eyebrow="Workspace"
        title="Deployments"
        description="Review deployment status and activity for your projects."
      />
      <section className="rounded-xl border border-slate-200/80 bg-white">
        <EmptyState
          icon={Rocket}
          title="Deployments are coming soon"
          description="Deployment data will be available when the backend workflow is implemented."
        />
      </section>
    </div>
  )
}
