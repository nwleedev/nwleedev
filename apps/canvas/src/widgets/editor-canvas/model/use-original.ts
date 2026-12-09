import { useEffect, useEffectEvent, useState } from "react"

import type { Asset } from "@/entities/project"
import { loadImage } from "@/shared/image"

import { recognizeOpaqueOriginal } from "./original-opacity"

type Original = ReturnType<typeof loadImage> & { consumers: number }

const originals = new Map<string, Original>()

function loadOriginal(blob: Blob): Original {
  const resource = loadImage(blob)
  void resource.ready.then(() => recognizeOpaqueOriginal(resource.image, blob), () => undefined)
  return { ...resource, consumers: 0 }
}

export function useOriginal({ id, original }: Asset) {
  const readOriginal = useEffectEvent(() => original)
  const [decoded, setDecoded] = useState<{ id: string; image: HTMLImageElement }>()

  useEffect(() => {
    const resource = originals.get(id) ?? loadOriginal(readOriginal())
    originals.set(id, resource)
    resource.consumers++
    let active = true
    void resource.ready.then(() => {
      if (active) setDecoded({ id, image: resource.image })
    }, () => undefined)

    return () => {
      active = false
      resource.consumers--
      if (resource.consumers > 0) return
      originals.delete(id)
      resource.dispose()
    }
  }, [id])

  return decoded?.id === id ? decoded.image : undefined
}
