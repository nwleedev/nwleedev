import type { Size } from "@/entities/project"
import type { Subscription } from "@/shared/observe"

const pixelStep = 32
const pixelLimit = 640

type SizeListener = (size?: Size) => void
type Observation = {
  target: Element
  notify: SizeListener
  bounds?: Size
  insets?: Size
}

const observations = new Map<Element, Observation>()
let observer: IntersectionObserver | undefined
let resize: ResizeObserver | undefined
let density: MediaQueryList | undefined

function readInsets(target: Element): Size {
  const style = getComputedStyle(target)
  return {
    width: parseFloat(style.getPropertyValue("--preview-inline-inset")) / 100,
    height: parseFloat(style.getPropertyValue("--preview-block-inset")) / 100,
  }
}

function pixelSize(length: number, inset: number) {
  const pixels = length * (1 - (2 * inset)) * window.devicePixelRatio
  return Math.min(pixelLimit, Math.ceil(pixels / pixelStep) * pixelStep)
}

function reportSize(card: Observation, bounds: Size) {
  card.bounds = bounds
  const insets = card.insets ??= readInsets(card.target)
  const width = pixelSize(bounds.width, insets.width)
  const height = pixelSize(bounds.height, insets.height)
  if (width > 0 && height > 0) card.notify({ width, height })
}

function watchDensity() {
  density?.removeEventListener("change", densityChanged)
  density = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`)
  density.addEventListener("change", densityChanged)
}

function densityChanged() {
  watchDensity()
  for (const card of observations.values()) {
    if (card.bounds) reportSize(card, card.bounds)
  }
}

function notifyVisibility(entries: IntersectionObserverEntry[]) {
  const latest = new Map<Element, IntersectionObserverEntry>()
  for (const entry of entries) latest.set(entry.target, entry)
  for (const [target, entry] of latest) {
    const card = observations.get(target)
    if (!card) continue
    if (entry.isIntersecting) {
      reportSize(card, entry.boundingClientRect)
      resize?.observe(target)
    } else {
      resize?.unobserve(target)
      card.bounds = undefined
      card.notify()
    }
  }
}

export function observeCard(target: Element, notify: SizeListener): Subscription {
  resize ??= new ResizeObserver((entries, source) => {
    if (source !== resize) return
    for (const { target, contentRect } of entries) {
      const card = observations.get(target)
      if (card?.bounds) reportSize(card, contentRect)
    }
  })
  const current = observer ??= new IntersectionObserver((entries, source) => {
    if (source === observer) notifyVisibility(entries)
  })
  if (!density) watchDensity()
  // 이전 구독에서 큐에 들어간 알림을 새 구독으로 전달하지 않는다.
  const queued = current.takeRecords()
  if (queued.length) notifyVisibility(queued)
  const card = { target, notify }
  observations.set(target, card)
  current.observe(target)

  function unsubscribe() {
    if (observations.get(target) !== card) return
    observations.delete(target)
    current.unobserve(target)
    resize?.unobserve(target)
    if (observations.size > 0) return
    observer = undefined
    resize = undefined
    density?.removeEventListener("change", densityChanged)
    density = undefined
  }

  return { unsubscribe }
}
