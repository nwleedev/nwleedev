export { sampleImage, type ImageSample } from "./sample"

export function loadImage(original: Blob) {
  const image = new Image()
  const url = URL.createObjectURL(original)
  let disposed = false
  image.src = url

  function dispose() {
    if (disposed) return
    disposed = true
    image.removeAttribute("src")
    URL.revokeObjectURL(url)
  }

  return { image, ready: image.decode(), dispose }
}

export async function readImageDimensions(original: Blob, signal?: AbortSignal) {
  signal?.throwIfAborted()
  const { image, ready, dispose } = loadImage(original)
  signal?.addEventListener("abort", dispose, { once: true })
  try {
    await ready
    signal?.throwIfAborted()
    return { width: image.naturalWidth, height: image.naturalHeight }
  } finally {
    signal?.removeEventListener("abort", dispose)
    dispose()
  }
}
