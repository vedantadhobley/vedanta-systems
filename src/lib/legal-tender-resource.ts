import { useEffect, useState } from 'react'
import { fetchLegalTender } from './legal-tender-api'

export interface ResourceState<T> { path: string | null; data: T | null; error: string | null; loading: boolean }

// Tagging the result also hides retained data during the render before effect cleanup.
export function resourceForPath<T>(state: ResourceState<T>, path: string | null): ResourceState<T> {
  return state.path === path ? state : { path, data: null, error: null, loading: path !== null }
}

export function useLegalTenderResource<T>(path: string | null) {
  const [retry, setRetry] = useState(0)
  const [state, setState] = useState<ResourceState<T>>({ path: null, data: null, error: null, loading: false })
  useEffect(() => {
    if (!path) { setState({ path, data: null, error: null, loading: false }); return }
    const controller = new AbortController()
    setState({ path, data: null, error: null, loading: true })
    void fetchLegalTender<T>(path, controller.signal).then(data => {
      if (!controller.signal.aborted) setState({ path, data, error: null, loading: false })
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setState({ path, data: null, error: error instanceof Error ? error.message : 'Request failed', loading: false })
    })
    return () => controller.abort()
  }, [path, retry])
  return { ...resourceForPath(state, path), retry: () => setRetry(value => value + 1) }
}
