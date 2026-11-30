import { readMemoTypography } from "@/shared/styles"

export function readCanvasPaint(canvas: HTMLElement) {
  const theme = getComputedStyle(canvas)
  return {
    accent: theme.getPropertyValue("--accent").trim(),
    ink: theme.getPropertyValue("--text").trim(),
    muted: theme.getPropertyValue("--muted").trim(),
    line: theme.getPropertyValue("--editor-object-line").trim(),
    background: theme.getPropertyValue("--editor-board").trim(),
    memo: readMemoTypography(theme),
  }
}

export type CanvasPaint = ReturnType<typeof readCanvasPaint>
