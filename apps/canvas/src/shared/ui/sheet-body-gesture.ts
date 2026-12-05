const interactiveTargets = "button, input, select, textarea, label, a[href], [contenteditable='true'], [role='button'], [role='combobox'], [role='radio'], [role='slider']"

export function canStartSheetBodyGesture(event: PointerEvent, expanded: boolean, bodySelector: string, excludedTargets?: string) {
  if (expanded || event.pointerType !== "touch" || !(event.target instanceof Element)) return false
  if (!event.target.closest(bodySelector)) return false
  const selector = excludedTargets ? `${interactiveTargets}, ${excludedTargets}` : interactiveTargets
  return !event.target.closest(selector)
}
