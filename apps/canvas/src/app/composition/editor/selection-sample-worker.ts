import { sampleImage, type ImageSample } from "@/shared/image"
import { respondToWorkerRequest } from "@/shared/worker"

type Request = { original: Blob; sample: ImageSample }

respondToWorkerRequest(async ({ original, sample }: Request) => {
  const image = await createImageBitmap(original)
  try {
    const context = new OffscreenCanvas(sample.size, sample.size).getContext("2d", { willReadFrequently: true })
    if (!context) throw new Error("Image sampling requires a 2D context")
    return sampleImage(context, image, sample)
  } finally {
    image.close()
  }
})
