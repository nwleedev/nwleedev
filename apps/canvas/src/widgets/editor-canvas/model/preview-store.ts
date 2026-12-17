import type { Rect } from "@/entities/project"
import type { Subscription } from "@/shared/observe"

import type { ScenePreview } from "./scene-snapshot"

export type PreviewStore = {
  getPreview: () => ScenePreview | undefined
  getMarquee: () => Rect | undefined
  setPreview: (next: ScenePreview | undefined) => void
  setMarquee: (next: Rect | undefined) => void
  subscribe: (listener: () => void) => Subscription
  subscribePreview: (listener: (preview: ScenePreview | undefined) => void) => Subscription
  subscribeMarquee: (listener: (marquee: Rect | undefined) => void) => Subscription
}

export function createPreviewStore(): PreviewStore {
  let currentPreview: ScenePreview | undefined
  let currentMarquee: Rect | undefined

  const listeners = new Set<() => void>()
  const previewListeners = new Set<(preview: ScenePreview | undefined) => void>()
  const marqueeListeners = new Set<(marquee: Rect | undefined) => void>()

  function notifyAll(): void {
    for (const listener of listeners) {
      listener()
    }
  }

  return {
    getPreview() {
      return currentPreview
    },
    getMarquee() {
      return currentMarquee
    },
    setPreview(next) {
      if (next === currentPreview) return
      currentPreview = next
      for (const listener of previewListeners) {
        listener(currentPreview)
      }
      notifyAll()
    },
    setMarquee(next) {
      if (next === currentMarquee) return
      currentMarquee = next
      for (const listener of marqueeListeners) {
        listener(currentMarquee)
      }
      notifyAll()
    },
    subscribe(listener) {
      listeners.add(listener)
      return {
        unsubscribe() {
          listeners.delete(listener)
        },
      }
    },
    subscribePreview(listener) {
      previewListeners.add(listener)
      return {
        unsubscribe() {
          previewListeners.delete(listener)
        },
      }
    },
    subscribeMarquee(listener) {
      marqueeListeners.add(listener)
      return {
        unsubscribe() {
          marqueeListeners.delete(listener)
        },
      }
    },
  }
}
