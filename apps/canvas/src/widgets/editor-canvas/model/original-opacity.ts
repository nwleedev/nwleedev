const jpegStart = [0xff, 0xd8, 0xff]
const jpegEnd = [0xff, 0xd9]
const opaqueOriginals = new WeakSet<CanvasImageSource>()

export async function recognizeOpaqueOriginal(image: HTMLImageElement, original: Blob) {
  if (original.size < jpegStart.length + jpegEnd.length) return
  const [start, end] = await Promise.all([
    original.slice(0, jpegStart.length).arrayBuffer(),
    original.slice(-jpegEnd.length).arrayBuffer(),
  ]).catch(() => [])
  if (!start || !end) return
  const startBytes = new Uint8Array(start)
  const endBytes = new Uint8Array(end)
  if (jpegStart.every((byte, index) => startBytes[index] === byte) &&
    jpegEnd.every((byte, index) => endBytes[index] === byte)) {
    opaqueOriginals.add(image)
  }
}

export function isOpaqueOriginal(image: CanvasImageSource) {
  return opaqueOriginals.has(image)
}
