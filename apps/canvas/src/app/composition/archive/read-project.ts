import { BlobReader, BlobWriter, TextWriter, ZipReader } from "@zip.js/zip.js"

import type { ProjectDocument } from "@/entities/project"
import { checkExtractedSize, checkOriginals, checkZipSize, maxOriginals, format, manifestName, originalEntry, version, parseManifest, restoreDocument } from "@/features/project-archive/composition"

export { UnsupportedArchiveVersion } from "@/features/project-archive/composition"

export async function readProjectArchive(file: Blob, signal?: AbortSignal): Promise<ProjectDocument> {
  signal?.throwIfAborted()
  checkZipSize(file.size)
  const reader = new ZipReader(new BlobReader(file))
  try {
    const entries = new Map<string, Awaited<ReturnType<typeof reader.getEntries>>[number]>()
    let extractedBytes = 0
    for await (const entry of reader.getEntriesGenerator()) {
      signal?.throwIfAborted()
      if (entry.directory || entry.encrypted || entries.has(entry.filename)) {
        throw new Error("Invalid archive entry")
      }
      if (entries.size >= maxOriginals + 1) throw new Error("Too many archive entries")
      extractedBytes += entry.uncompressedSize
      checkExtractedSize(extractedBytes)
      entries.set(entry.filename, entry)
    }
    const header = entries.get(manifestName)
    if (!header || header.directory) throw new Error("Missing manifest")
    const options = { checkSignature: true, signal }
    const manifestText = await header.getData(new TextWriter(), options)
    signal?.throwIfAborted()
    const raw: unknown = JSON.parse(manifestText)
    const manifest = parseManifest(raw, format, version)
    checkOriginals(manifest.assets)
    if (entries.size !== manifest.assets.length + 1) throw new Error("Unexpected archive entries")

    return await restoreDocument(manifest, async (index, asset) => {
      const entry = entries.get(originalEntry(index))
      if (!entry || entry.directory) throw new Error("Missing original image")
      const original = await entry.getData(new BlobWriter(asset.mimeType), options)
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
        if (image.naturalWidth !== asset.originalWidth || image.naturalHeight !== asset.originalHeight) {
          throw new Error("Image dimensions do not match")
        }
      } finally {
        signal?.removeEventListener("abort", stopDecode)
        URL.revokeObjectURL(url)
      }
      return original
    }, signal)
  } finally {
    await reader.close()
  }
}
