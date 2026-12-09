import type { Asset } from "@/entities/project"

type Image = Omit<Asset, "projectId">
type ReadImage = (file: File) => Promise<Image>
type SaveImage = (image: Image, memoVisible: boolean) => Promise<void>

type Result = {
  lastAddedId: string | undefined
  failedNames: string[]
}

export async function uploadImages(files: readonly File[], readImage: ReadImage, saveImage: SaveImage): Promise<Result> {
  const memoVisible = files.length === 1
  const failedNames: string[] = []
  let lastAddedId: string | undefined

  for (const file of files) {
    try {
      const image = await readImage(file)
      await saveImage(image, memoVisible)
      lastAddedId = image.id
    } catch {
      failedNames.push(file.name)
    }
  }

  return { lastAddedId, failedNames }
}
