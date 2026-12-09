import { createContext, useContext, useMemo, type ReactNode, type RefObject } from "react"

type MemoBackgroundPlacement = {
  anchor: RefObject<HTMLElement | null>
  sheet: HTMLElement | null
}

type MemoBackgroundLayoutProps = MemoBackgroundPlacement & { children: ReactNode }

const MemoBackgroundPlacementContext = createContext<MemoBackgroundPlacement | null>(null)

export function MemoBackgroundLayout({ anchor, sheet, children }: MemoBackgroundLayoutProps) {
  const placement = useMemo(() => ({ anchor, sheet }), [anchor, sheet])
  return <MemoBackgroundPlacementContext value={placement}>{children}</MemoBackgroundPlacementContext>
}

export function useMemoBackgroundPlacement() {
  return useContext(MemoBackgroundPlacementContext)
}
