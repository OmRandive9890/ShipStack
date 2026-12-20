import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { GitHubOAuthButton } from '../components/auth/GitHubOAuthButton'
import { GitHubOAuthError } from '../components/auth/GitHubOAuthError'
import { useAuth } from '../contexts/auth-context'

interface LoginForm {
  email: string
  password: string
}

interface LoginLocationState {
  from?: { pathname?: string }
}

export function LoginPage() {
  const { error: sessionError, login } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [form, setForm] = useState<LoginForm>({ email: '', password: '' })
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSubmitting) {
      return
    }

    setError(null)
    setIsSubmitting(true)
    try {
      await login({
        email: form.email.trim().toLowerCase(),
        password: form.password,
      })
      const state = location.state as LoginLocationState | null
      navigate(state?.from?.pathname ?? '/', { replace: true })
    } catch (loginError) {
      setError(
        loginError instanceof Error
          ? loginError.message
          : 'Unable to sign in. Please try again.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section className="w-full max-w-md rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_12px_40px_rgba(15,23,42,0.06)] sm:p-8">
      <div className="mb-7">
        <p className="text-xs font-semibold tracking-[0.12em] text-indigo-600 uppercase">
          Welcome back
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
          Sign in to ShipStack
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          Use your email and password to continue to your workspace.
        </p>
      </div>

      <GitHubOAuthError />
      {(error || sessionError) && (
        <p
          role="alert"
          className="mb-5 rounded-lg border border-rose-100 bg-rose-50 px-3.5 py-3 text-sm leading-5 text-rose-800"
        >
          {error ?? sessionError}
        </p>
      )}

      <form className="space-y-4" onSubmit={(event) => void handleSubmit(event)}>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-slate-700">
            Email
          </span>
          <input
            autoComplete="email"
            className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
            maxLength={254}
            name="email"
            onChange={(event) =>
              setForm((current) => ({ ...current, email: event.target.value }))
            }
            required
            type="email"
            value={form.email}
          />
        </label>

        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-slate-700">
            Password
          </span>
          <input
            autoComplete="current-password"
            className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
            maxLength={128}
            name="password"
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                password: event.target.value,
              }))
            }
            required
            type="password"
            value={form.password}
          />
        </label>

        <button
          className="inline-flex w-full items-center justify-center rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-200 disabled:cursor-wait disabled:opacity-65"
          disabled={isSubmitting}
          type="submit"
        >
          {isSubmitting ? 'Signing in…' : 'Sign in'}
        </button>
      </form>

      <div className="my-5 flex items-center gap-3">
        <span className="h-px flex-1 bg-slate-200" />
        <span className="text-xs text-slate-400">or</span>
        <span className="h-px flex-1 bg-slate-200" />
      </div>
      <GitHubOAuthButton />

      <p className="mt-6 text-center text-sm text-slate-500">
        New to ShipStack?{' '}
        <Link
          className="font-medium text-indigo-700 hover:text-indigo-800"
          to="/register"
        >
          Create an account
        </Link>
      </p>
    </section>
  )
}
