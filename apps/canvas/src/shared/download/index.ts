const releaseDelay = 60_000
// 다운로드 중 브라우저가 붙이는 임시 접미사를 고려해 파일명 길이에 여유를 둔다.
const maximumFilenameBytes = 240
const filenameEncoder = new TextEncoder()
const filenameDecoder = new TextDecoder()
const unsafeFilenameCharacters = /[<>:"/\\|?*\u0000-\u001f]/gu

export function downloadName(title: string, extension: "png" | "jpg" | "svg" | "zip") {
  const name = title.replace(unsafeFilenameCharacters, "_").trim()
  const suffix = `.nwlee.${extension}`
  const buffer = new Uint8Array(maximumFilenameBytes - suffix.length)
  const { written } = filenameEncoder.encodeInto(name, buffer)
  const stem = filenameDecoder.decode(buffer.subarray(0, written)).trimEnd()
  return `${stem || "canvas"}${suffix}`
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  try {
    link.click()
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), releaseDelay)
  }
}
