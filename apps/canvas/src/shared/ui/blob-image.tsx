import { useEffect, useRef } from "react"

type BlobImageProps = { original: Blob; alt: string; onError?: () => void }

export function BlobImage({ original, alt, onError }: BlobImageProps) {
  const image = useRef<HTMLImageElement>(null)
  const activeUrlRef = useRef<string | undefined>(undefined)
  const onErrorRef = useRef(onError)

  useEffect(() => {
    onErrorRef.current = onError
  }, [onError])

  useEffect(() => {
    const element = image.current
    if (!element) return
    let cancelled = false
    const nextUrl = URL.createObjectURL(original)
    const loader = new Image()
    loader.src = nextUrl

    void loader.decode().then(() => {
      if (cancelled) {
        URL.revokeObjectURL(nextUrl)
        return
      }
      element.src = nextUrl
      const previousUrl = activeUrlRef.current
      activeUrlRef.current = nextUrl
      if (previousUrl && (previousUrl !== nextUrl)) {
        URL.revokeObjectURL(previousUrl)
      }
    }, () => {
      URL.revokeObjectURL(nextUrl)
      if (!cancelled) {
        onErrorRef.current?.()
      }
    })

    return () => {
      cancelled = true
    }
  }, [original])

  useEffect(() => {
    const element = image.current
    return () => {
      const activeUrl = activeUrlRef.current
      activeUrlRef.current = undefined
      element?.removeAttribute("src")
      if (activeUrl) {
        URL.revokeObjectURL(activeUrl)
      }
    }
  }, [])

  return <img ref={image} alt={alt} onError={onError} />
}
