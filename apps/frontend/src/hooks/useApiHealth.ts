import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ApiRequestError,
  getApiHealth,
  type ApiHealthResponse,
} from '../services/api'

export type ApiHealthState =
  | { status: 'loading' }
  | { status: 'success'; health: ApiHealthResponse }
  | { status: 'error'; error: ApiRequestError }

export function useApiHealth() {
  const [state, setState] = useState<ApiHealthState>({ status: 'loading' })
  const activeRequest = useRef<AbortController | null>(null)

  const checkHealth = useCallback(async () => {
    activeRequest.current?.abort()
    const controller = new AbortController()
    activeRequest.current = controller
    setState({ status: 'loading' })

    try {
      const health = await getApiHealth(controller.signal)
      if (activeRequest.current === controller) {
        setState({ status: 'success', health })
      }
    } catch (error) {
      if (controller.signal.aborted) {
        return
      }
      const requestError =
        error instanceof ApiRequestError
          ? error
          : new ApiRequestError('The health check failed unexpectedly.', 'network')
      if (activeRequest.current === controller) {
        setState({ status: 'error', error: requestError })
      }
    } finally {
      if (activeRequest.current === controller) {
        activeRequest.current = null
      }
    }
  }, [])

  useEffect(() => {
    const initialRequest = setTimeout(() => {
      void checkHealth()
    }, 0)
    return () => {
      clearTimeout(initialRequest)
      activeRequest.current?.abort()
    }
  }, [checkHealth])

  return { state, checkHealth }
}
