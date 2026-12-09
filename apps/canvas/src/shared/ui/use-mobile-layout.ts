import { useMediaQuery } from "./use-media-query"

const query = [
  "(max-width: 48rem)",
  "(pointer: coarse)",
  "(orientation: landscape) and (max-height: 32rem) and (pointer: fine) and (hover: none)",
].join(", ")

export function useMobileLayout() {
  return useMediaQuery(query)
}
