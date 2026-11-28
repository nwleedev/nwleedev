import { useEffect, useEffectEvent, useState } from "react"

import type { Asset } from "@/entities/project"

type Original = {
  image: HTMLImageElement
  ready: Promise<void>
  consumers: number
  dispose: () => void
}

const originals = new Map<string, Original>()

function loadOriginal(blob: Blob): Original {
  const url = URL.createObjectURL(blob)
  const image = new Image()
  image.src = url
  return {
    image,
    ready: image.decode(),
    consumers: 0,
    dispose() {
      image.removeAttribute("src")
      URL.revokeObjectURL(url)
    },
  }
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
