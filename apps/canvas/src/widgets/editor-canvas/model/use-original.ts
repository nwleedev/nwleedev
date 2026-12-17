import { useCallback, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react"

import type { Asset } from "@/entities/project"
import { loadImage } from "@/shared/image"
import type { Subscription } from "@/shared/observe"

import { recognizeOpaqueOriginal } from "./original-opacity"

type Original = ReturnType<typeof loadImage> & {
  consumers: number
  readyImage?: HTMLImageElement
  listeners: Set<() => void>
  disposed: boolean
}

const originals = new Map<string, Original>()

function loadOriginal(blob: Blob): Original {
  const resource = loadImage(blob)
  const entry: Original = {
    ...resource,
    consumers: 0,
    readyImage: undefined,
    listeners: new Set(),
    disposed: false,
  }
  void resource.ready.then(() => {
    if (entry.disposed) return
    entry.readyImage = resource.image
    for (const listener of entry.listeners) {
      listener()
    }
    void recognizeOpaqueOriginal(resource.image, blob)
  }, () => undefined)
  return entry
}

function acquireOriginal(id: string, blob: Blob): Original {
  let entry = originals.get(id)
  if (!entry) {
    entry = loadOriginal(blob)
    originals.set(id, entry)
  }
  entry.consumers += 1
  return entry
}

function releaseOriginal(id: string, entry: Original): void {
  entry.consumers -= 1
  if (entry.consumers > 0) return
  entry.disposed = true
  entry.listeners.clear()
  if (originals.get(id) === entry) {
    originals.delete(id)
  }
  entry.dispose()
}

export function retainOriginals(assets: readonly Asset[]): Subscription {
  const retained = new Map<string, Original>()
  for (const asset of assets) {
    if (retained.has(asset.id)) continue
    retained.set(asset.id, acquireOriginal(asset.id, asset.original))
  }
  let active = true
  return {
    unsubscribe() {
      if (!active) return
      active = false
      for (const [id, entry] of retained) {
        releaseOriginal(id, entry)
      }
      retained.clear()
    },
  }
}

export function useRetainOriginals(assets: readonly Asset[]): void {
  const retainedRef = useRef<Map<string, Original>>(new Map())

  useEffect(() => {
    const retained = retainedRef.current
    const activeIds = new Set<string>()
    for (const asset of assets) {
      activeIds.add(asset.id)
      if (retained.has(asset.id)) continue
      retained.set(asset.id, acquireOriginal(asset.id, asset.original))
    }
    for (const [id, entry] of retained) {
      if (activeIds.has(id)) continue
      retained.delete(id)
      releaseOriginal(id, entry)
    }
  }, [assets])

  useEffect(() => {
    const retained = retainedRef.current
    return () => {
      for (const [id, entry] of retained) {
        releaseOriginal(id, entry)
      }
      retained.clear()
    }
  }, [])
}

export function useOriginal({ id, original }: Asset): HTMLImageElement | undefined {
  const originalRef = useRef(original)

  useLayoutEffect(() => {
    originalRef.current = original
  }, [original])

  const subscribe = useCallback((listener: () => void) => {
    const entry = acquireOriginal(id, originalRef.current)
    entry.listeners.add(listener)
    return () => {
      entry.listeners.delete(listener)
      releaseOriginal(id, entry)
    }
  }, [id])

  const getSnapshot = useCallback(() => {
    return originals.get(id)?.readyImage
  }, [id])

  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}
