import { GitBranch } from 'lucide-react'
import { useState } from 'react'
import { getGitHubOAuthUrl } from '../../services/api'

export function GitHubOAuthButton() {
  const [error, setError] = useState<string | null>(null)

  function startOAuth() {
    try {
      window.location.assign(getGitHubOAuthUrl())
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'GitHub sign-in is unavailable.',
      )
    }
  }

  return (
    <>
      {error && (
        <p
          className="mb-3 rounded-lg border border-rose-100 bg-rose-50 px-3.5 py-3 text-sm text-rose-800"
          role="alert"
        >
          {error}
        </p>
      )}
      <button
        className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-4 focus:ring-slate-100"
        onClick={startOAuth}
        type="button"
      >
        <GitBranch className="size-4" aria-hidden="true" />
        Continue with GitHub
      </button>
    </>
  )
}
