import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { GitHubOAuthButton } from '../components/auth/GitHubOAuthButton'
import { GitHubOAuthError } from '../components/auth/GitHubOAuthError'
import { ApiRequestError, registerUser } from '../services/api'

interface RegistrationForm {
  name: string
  email: string
  password: string
  confirmPassword: string
}

type SubmissionState =
  | { status: 'idle' | 'submitting' }
  | { status: 'success'; message: string }
  | { status: 'error'; message: string }

const initialForm: RegistrationForm = {
  name: '',
  email: '',
  password: '',
  confirmPassword: '',
}

function validateForm(form: RegistrationForm): string | null {
  const name = form.name.trim()
  const email = form.email.trim()

  if (!name || name.length > 100) {
    return 'Enter a name between 1 and 100 characters.'
  }
  if (
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    return 'Enter a valid email address.'
  }
  if (
    form.password.length < 12 ||
    form.password.length > 128 ||
    !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{12,128}$/.test(
      form.password,
    )
  ) {
    return 'Use 12–128 characters with uppercase and lowercase letters, a number, and a symbol.'
  }
  if (form.password !== form.confirmPassword) {
    return 'Passwords do not match.'
  }

  return null
}

export function RegisterPage() {
  const [form, setForm] = useState(initialForm)
  const [submission, setSubmission] = useState<SubmissionState>({
    status: 'idle',
  })

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submission.status === 'submitting') {
      return
    }

    const validationError = validateForm(form)
    if (validationError) {
      setSubmission({ status: 'error', message: validationError })
      return
    }

    setSubmission({ status: 'submitting' })
    try {
      const user = await registerUser({
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        password: form.password,
      })
      setSubmission({
        status: 'success',
        message: `Account created for ${user.email}. You can now sign in.`,
      })
    } catch (error) {
      setSubmission({
        status: 'error',
        message:
          error instanceof ApiRequestError
            ? error.message
            : 'Registration could not be completed. Please try again.',
      })
    }
  }

  const isSubmitting = submission.status === 'submitting'

  return (
    <section className="w-full max-w-md rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_12px_40px_rgba(15,23,42,0.06)] sm:p-8">
      <div className="mb-7">
        <p className="text-xs font-semibold tracking-[0.12em] text-indigo-600 uppercase">
          Get started
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
          Create your account
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          Register to get started with your ShipStack workspace.
        </p>
      </div>

      <GitHubOAuthError />
      {submission.status === 'error' && (
        <p
          role="alert"
          className="mb-5 rounded-lg border border-rose-100 bg-rose-50 px-3.5 py-3 text-sm leading-5 text-rose-800"
        >
          {submission.message}
        </p>
      )}
      {submission.status === 'success' && (
        <p
          role="status"
          className="mb-5 rounded-lg border border-emerald-100 bg-emerald-50 px-3.5 py-3 text-sm leading-5 text-emerald-800"
        >
          {submission.message}
        </p>
      )}

      <form className="space-y-4" onSubmit={(event) => void handleSubmit(event)}>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-slate-700">
            Name
          </span>
          <input
            autoComplete="name"
            className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
            maxLength={100}
            name="name"
            onChange={(event) =>
              setForm((current) => ({ ...current, name: event.target.value }))
            }
            required
            value={form.name}
          />
        </label>

        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-slate-700">
            Email
          </span>
          <input
            autoComplete="email"
            className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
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
            autoComplete="new-password"
            className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
            maxLength={128}
            minLength={12}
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
          <span className="mt-1.5 block text-xs leading-5 text-slate-500">
            12–128 characters with uppercase and lowercase letters, a number,
            and a symbol.
          </span>
        </label>

        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-slate-700">
            Confirm password
          </span>
          <input
            autoComplete="new-password"
            className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
            name="confirmPassword"
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                confirmPassword: event.target.value,
              }))
            }
            required
            type="password"
            value={form.confirmPassword}
          />
        </label>

        <button
          className="inline-flex w-full items-center justify-center rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-200 disabled:cursor-wait disabled:opacity-65"
          disabled={isSubmitting}
          type="submit"
        >
          {isSubmitting ? 'Creating account…' : 'Register'}
        </button>
      </form>

      <div className="my-5 flex items-center gap-3">
        <span className="h-px flex-1 bg-slate-200" />
        <span className="text-xs text-slate-400">or</span>
        <span className="h-px flex-1 bg-slate-200" />
      </div>
      <GitHubOAuthButton />

      <p className="mt-6 text-center text-sm text-slate-500">
        Already have an account?{' '}
        <Link
          className="font-medium text-indigo-700 hover:text-indigo-800"
          to="/login"
        >
          Sign in
        </Link>
      </p>
    </section>
  )
}
