import {
  FolderKanban,
  LayoutDashboard,
  Rocket,
  Settings2,
} from 'lucide-react'
import type { NavigationItem } from '../types/navigation'

export const navigationItems: NavigationItem[] = [
  { label: 'Dashboard', to: '/', icon: LayoutDashboard },
  { label: 'Projects', to: '/projects', icon: FolderKanban },
  { label: 'Deployments', to: '/deployments', icon: Rocket },
  { label: 'Settings', to: '/settings', icon: Settings2 },
]
