import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  getCurrentUser,
  loginUser,
  logoutUser,
  type LoginCredentials,
  type RegisteredUser,
} from '../services/api'
import { AuthContext, type AuthStatus } from './auth-context'

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'Authentication request failed. Please try again.'
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<RegisteredUser | null>(null)
  const [status, setStatus] = useState<AuthStatus>('loading')
  const [error, setError] = useState<string | null>(null)

  const retry = useCallback(async () => {
    setStatus('loading')
    setError(null)
    try {
      const currentUser = await getCurrentUser()
      setUser(currentUser)
      setStatus(currentUser ? 'authenticated' : 'unauthenticated')
    } catch (requestError) {
      setUser(null)
      setError(getErrorMessage(requestError))
      setStatus('error')
    }
  }, [])

  useEffect(() => {
    let active = true
    void getCurrentUser()
      .then((currentUser) => {
        if (active) {
          setUser(currentUser)
          setStatus(currentUser ? 'authenticated' : 'unauthenticated')
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setUser(null)
          setError(getErrorMessage(requestError))
          setStatus('error')
        }
      })

    return () => {
      active = false
    }
  }, [])

  const login = useCallback(async (credentials: LoginCredentials) => {
    setError(null)
    try {
      const authenticatedUser = await loginUser(credentials)
      setUser(authenticatedUser)
      setStatus('authenticated')
    } catch (requestError) {
      setError(getErrorMessage(requestError))
      throw requestError
    }
  }, [])

  const logout = useCallback(async () => {
    setError(null)
    try {
      await logoutUser()
      setUser(null)
      setStatus('unauthenticated')
    } catch (requestError) {
      setError(getErrorMessage(requestError))
      throw requestError
    }
  }, [])

  const value = useMemo(
    () => ({ error, login, logout, retry, status, user }),
    [error, login, logout, retry, status, user],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
