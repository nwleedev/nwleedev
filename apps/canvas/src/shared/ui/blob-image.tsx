import { useEffect, useRef } from "react"

type BlobImageProps = { original: Blob; alt: string; onError?: () => void }

export function BlobImage({ original, alt, onError }: BlobImageProps) {
  const image = useRef<HTMLImageElement>(null)

  useEffect(() => {
    const element = image.current
    if (!element) return
    const url = URL.createObjectURL(original)
    element.src = url
    return () => {
      if (element.src === url) element.removeAttribute("src")
      URL.revokeObjectURL(url)
    }
  }, [original])

  return <img ref={image} alt={alt} onError={onError} />
}
