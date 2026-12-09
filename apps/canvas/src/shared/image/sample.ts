type SampleContext = Pick<CanvasRenderingContext2D, "drawImage" | "getImageData">

export type ImageSample = {
  size: number
  crop?: { x: number; y: number; width: number; height: number }
}

export function sampleImage(context: SampleContext, image: CanvasImageSource, { size, crop }: ImageSample) {
  if (crop) context.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, size, size)
  else context.drawImage(image, 0, 0, size, size)
  return context.getImageData(0, 0, size, size).data
}
