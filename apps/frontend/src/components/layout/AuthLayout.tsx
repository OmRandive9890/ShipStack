import { Link, Outlet } from 'react-router-dom'
import { Brand } from './Brand'

export function AuthLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-[#f7f8fa]">
      <header className="flex h-[72px] items-center border-b border-slate-200/80 bg-white px-6 sm:px-10">
        <Link to="/" aria-label="ShipStack home">
          <Brand />
        </Link>
      </header>
      <main className="flex flex-1 items-center justify-center px-5 py-12">
        <Outlet />
      </main>
    </div>
  )
}
