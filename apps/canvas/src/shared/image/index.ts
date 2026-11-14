export async function readImageDimensions(original: Blob, signal?: AbortSignal) {
  signal?.throwIfAborted()
  const url = URL.createObjectURL(original)
  const image = new Image()
  function stopDecode() {
    image.removeAttribute("src")
  }
  signal?.addEventListener("abort", stopDecode, { once: true })
  try {
    image.src = url
    await image.decode()
    signal?.throwIfAborted()
    return { width: image.naturalWidth, height: image.naturalHeight }
  } finally {
    signal?.removeEventListener("abort", stopDecode)
    URL.revokeObjectURL(url)
  }
}
