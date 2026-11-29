import { useEffect, useEffectEvent, useState } from "react"

import type { Asset } from "@/entities/project"
import { loadImage } from "@/shared/image"

type Original = ReturnType<typeof loadImage> & { consumers: number }

const originals = new Map<string, Original>()

export function useOriginal({ id, original }: Asset) {
  const readOriginal = useEffectEvent(() => original)
  const [decoded, setDecoded] = useState<{ id: string; image: HTMLImageElement }>()

  useEffect(() => {
    const resource = originals.get(id) ?? { ...loadImage(readOriginal()), consumers: 0 }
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
