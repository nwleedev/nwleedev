import { readMemoTypography } from "@/shared/styles"

export function readCanvasPaint(document: Document) {
  const theme = getComputedStyle(document.documentElement)
  return {
    accent: theme.getPropertyValue("--accent").trim(),
    ink: theme.getPropertyValue("--text").trim(),
    muted: theme.getPropertyValue("--muted").trim(),
    line: theme.getPropertyValue("--line").trim(),
    background: theme.getPropertyValue("--work-surface").trim(),
    memo: readMemoTypography(theme),
  }
}

export type CanvasPaint = ReturnType<typeof readCanvasPaint>
