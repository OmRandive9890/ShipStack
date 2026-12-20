import { Settings2 } from 'lucide-react'
import { EmptyState } from '../components/ui/EmptyState'
import { PageHeading } from '../components/ui/PageHeading'

export function SettingsPage() {
  return (
    <div className="space-y-8">
      <PageHeading
        eyebrow="Workspace"
        title="Settings"
        description="Manage workspace preferences and configuration."
      />
      <section className="rounded-xl border border-slate-200/80 bg-white">
        <EmptyState
          icon={Settings2}
          title="Settings are coming soon"
          description="Workspace settings will be available in a future phase."
        />
      </section>
    </div>
  )
}
