import { LoaderCircle } from 'lucide-react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../contexts/auth-context'

export function ProtectedRoute() {
  const { error, retry, status } = useAuth()
  const location = useLocation()

  if (status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">
        <LoaderCircle
          className="mr-2 size-4 animate-spin text-indigo-600"
          aria-hidden="true"
        />
        Checking your session…
      </div>
    )
  }

  if (status === 'error') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center px-5 text-center">
        <p role="alert" className="max-w-md text-sm leading-6 text-rose-700">
          {error}
        </p>
        <button
          className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          onClick={() => void retry()}
          type="button"
        >
          Retry session check
        </button>
      </div>
    )
  }

  if (status !== 'authenticated') {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location }}
      />
    )
  }

  return <Outlet />
}
