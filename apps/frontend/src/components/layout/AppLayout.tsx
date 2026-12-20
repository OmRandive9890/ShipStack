import { Outlet } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { TopNavigation } from './TopNavigation'

export function AppLayout() {
  return (
    <div className="min-h-screen bg-[#f7f8fa]">
      <Sidebar />
      <div className="min-h-screen lg:pl-64">
        <TopNavigation />
        <main className="mx-auto w-full max-w-[1440px] px-5 py-8 sm:px-8 sm:py-10">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
