export function resizePanelWidth(
  startWidth: number,
  horizontalDelta: number,
  minimumWidth: number,
  availableWidth: number,
): number {
  const maximumWidth = Math.max(0, availableWidth)
  const minimum = Math.min(Math.max(0, minimumWidth), maximumWidth)
  const requestedWidth = startWidth - horizontalDelta
  return Math.max(minimum, Math.min(maximumWidth, requestedWidth))
}
