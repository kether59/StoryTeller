import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from './api.js'

/** Charge une ressource API et expose un rechargement manuel. */
export function useApi(path, { enabled = true, deps = [], params } = {}) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(Boolean(enabled))
  const [error, setError] = useState(null)
  const paramsKey = JSON.stringify(params ?? null)
  const requestId = useRef(0)

  const load = useCallback(
    async ({ silent = false } = {}) => {
      if (!enabled || !path) {
        setLoading(false)
        return null
      }
      const current = ++requestId.current
      if (!silent) setLoading(true)
      setError(null)
      try {
        const result = await api.get(path, params)
        if (current === requestId.current) setData(result)
        return result
      } catch (err) {
        if (current === requestId.current) setError(err)
        return null
      } finally {
        if (current === requestId.current) setLoading(false)
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [path, enabled, paramsKey]
  )

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load, ...deps])

  return { data, setData, loading, error, reload: load }
}

export function useDebounced(value, delay = 300) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}

/** Confirmation simple et non bloquante. */
export function useConfirm() {
  const [state, setState] = useState(null)
  const confirm = useCallback((message, onConfirm) => {
    setState({ message, onConfirm })
  }, [])
  const element = state ? { ...state, close: () => setState(null) } : null
  return { confirm, confirmState: element }
}
