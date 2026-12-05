import { useEffect, useRef, useState } from 'react'

export function useAsync(loader, deps = []) {
  const [nonce, setNonce] = useState(0)
  const [state, setState] = useState({
    loading: true,
    error: null,
    data: null,
  })
  const loaderRef = useRef(loader)
  loaderRef.current = loader

  useEffect(() => {
    let cancelled = false
    setState((prev) => ({
      ...prev,
      loading: prev.data == null,
      error: null,
    }))

    loaderRef.current()
      .then((data) => {
        if (!cancelled) setState({ loading: false, error: null, data })
      })
      .catch((error) => {
        if (!cancelled) {
          setState((prev) => ({
            loading: false,
            error,
            data: prev.data,
          }))
        }
      })

    return () => {
      cancelled = true
    }
  }, [...deps, nonce])

  return {
    ...state,
    reload: () => setNonce((value) => value + 1),
  }
}

export function useTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} — Портал` : 'Корпоративный портал'
  }, [title])
}
