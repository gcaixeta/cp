import { useCallback, useEffect, useRef, useState } from "react"

interface LoadState<T> {
  key: string
  data: T | null
  failed: boolean
}

/**
 * Loads on mount and whenever `key` changes. While a new key loads, `data` is null;
 * `reload` keeps what is on the screen until the new data arrives.
 */
export function useLoad<T>(key: string, load: () => Promise<T>) {
  const [state, setState] = useState<LoadState<T> | null>(null)
  const latest = useRef({ key, load, request: 0 })

  useEffect(() => {
    latest.current.key = key
    latest.current.load = load
  })

  const reload = useCallback(async () => {
    const current = latest.current
    const request = ++current.request
    const requestKey = current.key
    try {
      const data = await current.load()
      if (request === latest.current.request) setState({ key: requestKey, data, failed: false })
    } catch (error) {
      console.error(`Failed to load ${requestKey}:`, error)
      if (request === latest.current.request) setState({ key: requestKey, data: null, failed: true })
    }
  }, [])

  useEffect(() => {
    void reload()
  }, [key, reload])

  const current = state?.key === key ? state : null
  return { data: current?.data ?? null, failed: current?.failed ?? false, loading: !current, reload }
}
