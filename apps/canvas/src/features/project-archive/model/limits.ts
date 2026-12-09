import type { Asset } from "@/entities/project"

export const maxOriginals = 10
export const maxZipMiB = 32
export const maxExtractedMiB = 32
export const maxOriginalPixels = 20_736_000

const maxZipBytes = maxZipMiB * 1024 ** 2
const maxExtractedBytes = maxExtractedMiB * 1024 ** 2

export type ArchiveLimit = "zip-size" | "extracted-size" | "original-count" | "original-pixels"

export class ArchiveLimitExceeded extends Error {
  constructor(readonly limit: ArchiveLimit) {
    super(`Archive limit exceeded: ${limit}`)
  }
}

export function checkOriginalCount(count: number) {
  if (count > maxOriginals) throw new ArchiveLimitExceeded("original-count")
}

export function checkZipSize(bytes: number) {
  if (bytes > maxZipBytes) throw new ArchiveLimitExceeded("zip-size")
}

export function checkExtractedSize(bytes: number) {
  if (bytes > maxExtractedBytes) throw new ArchiveLimitExceeded("extracted-size")
}

export function checkOriginals(assets: readonly Pick<Asset, "originalWidth" | "originalHeight">[]) {
  checkOriginalCount(assets.length)
  let total = 0
  for (const { originalWidth, originalHeight } of assets) {
    if (!Number.isSafeInteger(originalWidth) || originalWidth < 1) throw new Error("Invalid original width")
    if (!Number.isSafeInteger(originalHeight) || originalHeight < 1) throw new Error("Invalid original height")
    total += originalWidth * originalHeight
    if (total > maxOriginalPixels) throw new ArchiveLimitExceeded("original-pixels")
  }
}
