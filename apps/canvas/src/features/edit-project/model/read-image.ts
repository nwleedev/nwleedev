import { readImageDimensions } from "@/shared/image"

export async function readImage(file: File) {
  const { width, height } = await readImageDimensions(file)
  return {
    id: crypto.randomUUID(),
    name: file.name || undefined,
    original: file,
    mimeType: file.type,
    originalWidth: width,
    originalHeight: height,
  }
}
