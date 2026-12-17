import { readMemoTypography } from "@/shared/styles"

export function readCanvasPaint(canvas: HTMLElement) {
  const theme = getComputedStyle(canvas)
  return {
    accent: theme.getPropertyValue("--accent").trim() || "#ee5165",
    ink: theme.getPropertyValue("--text").trim() || "#161416",
    line: theme.getPropertyValue("--editor-object-line").trim() || "#8a837e",
    background: theme.getPropertyValue("--editor-board").trim() || "#09080a",
    badgeSurface: theme.getPropertyValue("--badge-surface").trim() || "#161416",
    badgeInk: theme.getPropertyValue("--badge-ink").trim() || "#f4f2ee",
    badgeBorder: theme.getPropertyValue("--badge-border").trim() || "rgb(244 242 238 / 72%)",
    groupBadgeSurface: theme.getPropertyValue("--group-badge-surface").trim() || "#231f26",
    groupBadgeBorder: theme.getPropertyValue("--group-badge-border").trim() || "rgb(244 242 238 / 86%)",
    arrivalRing: theme.getPropertyValue("--arrival-ring").trim() || "#f48c9a",
    memo: readMemoTypography(theme),
  }
}

export type CanvasPaint = ReturnType<typeof readCanvasPaint>
