import { useEffect, useRef } from "react"

type Props = { original: Blob; alt: string }

export function BlobImage({ original, alt }: Props) {
  const image = useRef<HTMLImageElement>(null)

  useEffect(() => {
    const element = image.current
    if (!element) return
    const url = URL.createObjectURL(original)
    element.src = url
    return () => URL.revokeObjectURL(url)
  }, [original])

  return <img ref={image} alt={alt} />
}

export { Choice } from "./choice"

export { PercentSlider } from "./percent-slider"

export { PanelHeading } from "./panel-heading"

export { IconButton } from "./icon-button"

export { FilePicker } from "./file-picker"
export { Switch } from "./switch"
export { RadioChoices } from "./radio-choices"
export { LabeledTextField } from "./labeled-text-field"
export { NumberInput } from "./number-input"
