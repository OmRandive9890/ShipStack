import { ChevronRight, LogOut } from 'lucide-react'
import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { useAuth } from '../../contexts/auth-context'
import { navigationItems } from '../../lib/navigation'
import { Brand } from './Brand'

export function TopNavigation() {
  const { logout, user } = useAuth()
  const [logoutError, setLogoutError] = useState<string | null>(null)

  async function handleLogout() {
    setLogoutError(null)
    try {
      await logout()
    } catch {
      setLogoutError('Sign out failed. Please try again.')
    }
  }

  return (
    <>
      <header className="sticky top-0 z-10 flex h-[72px] items-center justify-between border-b border-slate-200/80 bg-white/90 px-5 backdrop-blur-md sm:px-8">
        <div className="flex items-center gap-3">
          <div className="lg:hidden">
            <Brand compact />
          </div>
          <div className="hidden items-center gap-2 text-[13px] sm:flex">
            <span className="text-slate-400">Workspace</span>
            <ChevronRight className="size-3.5 text-slate-300" aria-hidden="true" />
            <span className="font-medium text-slate-700">Overview</span>
          </div>
        </div>
        <div className="flex min-w-0 items-center gap-3">
          {logoutError && (
            <span role="alert" className="hidden text-xs text-rose-700 md:inline">
              {logoutError}
            </span>
          )}
          <div
            className="flex min-w-0 items-center gap-2.5"
            aria-label="Signed-in user"
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-700">
              {user?.name.slice(0, 1).toUpperCase()}
            </span>
            <div className="hidden min-w-0 sm:block">
              <p className="truncate text-xs font-medium text-slate-800">
                {user?.name}
              </p>
              <p className="truncate text-[11px] text-slate-500">
                {user?.email}
              </p>
            </div>
          </div>
          <button
            aria-label="Sign out"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-50"
            onClick={() => void handleLogout()}
            type="button"
          >
            <LogOut className="size-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </header>

      <nav
        className="flex gap-1 overflow-x-auto border-b border-slate-200 bg-white px-4 py-2 lg:hidden"
        aria-label="Main navigation"
      >
        {navigationItems.map(({ label, to, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              [
                'flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium',
                isActive
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800',
              ].join(' ')
            }
          >
            <Icon className="size-4" strokeWidth={1.8} aria-hidden="true" />
            {label}
          </NavLink>
        ))}
      </nav>
    </>
  )
}
