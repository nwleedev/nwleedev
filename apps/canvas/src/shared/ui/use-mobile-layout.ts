import { useSyncExternalStore } from "react"

const query = [
  "(max-width: 48rem)",
  "(pointer: coarse)",
  "(orientation: landscape) and (max-height: 32rem) and (pointer: fine) and (hover: none)",
].join(", ")

function subscribe(change: () => void) {
  const layout = window.matchMedia(query)
  layout.addEventListener("change", change)
  return () => layout.removeEventListener("change", change)
}

function matches() {
  return window.matchMedia(query).matches
}

export function useMobileLayout() {
  return useSyncExternalStore(subscribe, matches)
}
