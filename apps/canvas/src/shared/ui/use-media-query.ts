import { useCallback, useSyncExternalStore } from "react"

function readMediaMatch(query: string): boolean {
  const hasMatchMedia = (typeof window !== "undefined") && (typeof window.matchMedia === "function")
  return hasMatchMedia ? window.matchMedia(query).matches : false
}

export function useMediaQuery(query: string) {
  const subscribe = useCallback((change: () => void) => {
    const hasMatchMedia = (typeof window !== "undefined") && (typeof window.matchMedia === "function")
    if (!hasMatchMedia) return () => undefined
    const media = window.matchMedia(query)
    media.addEventListener("change", change)
    return () => media.removeEventListener("change", change)
  }, [query])

  return useSyncExternalStore(subscribe, () => readMediaMatch(query), () => false)
}
