import { FolderKanban } from 'lucide-react'
import { EmptyState } from '../components/ui/EmptyState'
import { PageHeading } from '../components/ui/PageHeading'

export function ProjectsPage() {
  return (
    <div className="space-y-8">
      <PageHeading
        eyebrow="Workspace"
        title="Projects"
        description="Organize the services and applications your team builds."
      />
      <section className="rounded-xl border border-slate-200/80 bg-white">
        <EmptyState
          icon={FolderKanban}
          title="Projects are coming soon"
          description="Project management has not been connected yet."
        />
      </section>
    </div>
  )
}
