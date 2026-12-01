type VisibilityListener = (visible: boolean) => void

const listeners = new Map<Element, VisibilityListener>()
let observer: IntersectionObserver | undefined

function notifyVisibility(entries: IntersectionObserverEntry[]) {
  const latest = new Map<Element, boolean>()
  for (const entry of entries) latest.set(entry.target, entry.isIntersecting)
  for (const [target, visible] of latest) listeners.get(target)?.(visible)
}

export function observeCard(target: Element, onVisibility: VisibilityListener) {
  const current = observer ??= new IntersectionObserver((entries, source) => {
    if (source === observer) notifyVisibility(entries)
  })
  // 이전 구독에서 큐에 들어간 알림을 새 구독으로 전달하지 않는다.
  const queued = current.takeRecords()
  if (queued.length) notifyVisibility(queued)
  listeners.set(target, onVisibility)
  current.observe(target)

  return () => {
    if (listeners.get(target) !== onVisibility) return
    listeners.delete(target)
    current.unobserve(target)
    if (listeners.size === 0) observer = undefined
  }
}
