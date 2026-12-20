import { useSearchParams } from 'react-router-dom'

const errorMessages: Record<string, string> = {
  account_link_conflict:
    'This email is already linked to a different GitHub account. Sign in with your existing account and use that GitHub identity.',
  authorization_failed:
    'GitHub could not complete authorization. Please try again.',
  cancelled: 'GitHub sign-in was cancelled.',
  email_unavailable:
    'GitHub did not provide a verified email address. Verify an email in GitHub and try again.',
  invalid_state:
    'The GitHub sign-in expired or could not be verified. Please start again.',
  not_configured: 'GitHub sign-in has not been configured for this environment.',
  provider_unavailable:
    'GitHub is temporarily unavailable. Please try again in a moment.',
}

export function GitHubOAuthError() {
  const [searchParams] = useSearchParams()
  const errorCode = searchParams.get('oauth_error')
  if (!errorCode) {
    return null
  }

  return (
    <p
      className="mb-5 rounded-lg border border-rose-100 bg-rose-50 px-3.5 py-3 text-sm leading-5 text-rose-800"
      role="alert"
    >
      {errorMessages[errorCode] ??
        'GitHub sign-in could not be completed. Please try again.'}
    </p>
  )
}
