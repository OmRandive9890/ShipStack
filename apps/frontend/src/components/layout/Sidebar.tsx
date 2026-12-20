import { NavLink } from 'react-router-dom'
import { navigationItems } from '../../lib/navigation'
import { Brand } from './Brand'

export function Sidebar() {
  return (
    <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col border-r border-slate-200/80 bg-white lg:flex">
      <div className="flex h-[72px] items-center border-b border-slate-100 px-6">
        <Brand />
      </div>

      <div className="px-4 pt-7">
        <p className="mb-3 px-3 text-[11px] font-semibold tracking-[0.12em] text-slate-400 uppercase">
          Workspace
        </p>
        <nav className="space-y-1" aria-label="Main navigation">
          {navigationItems.map(({ label, to, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                [
                  'group flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-medium transition-colors',
                  isActive
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-950',
                ].join(' ')
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    className={[
                      'size-[17px]',
                      isActive
                        ? 'text-indigo-600'
                        : 'text-slate-400 group-hover:text-slate-600',
                    ].join(' ')}
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                  {label}
                </>
              )}
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="mt-auto border-t border-slate-100 p-5">
        <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-3">
          <span className="flex size-8 items-center justify-center rounded-lg bg-white text-slate-500 shadow-sm ring-1 ring-slate-200/70">
            <span className="size-2 rounded-full bg-emerald-500" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-700">Local workspace</p>
            <p className="mt-0.5 text-[11px] text-slate-400">Development mode</p>
          </div>
        </div>
      </div>
    </aside>
  )
}
