import { Button } from "react-aria-components/Button"
import { Input } from "react-aria-components/Input"
import { Label } from "react-aria-components/Label"
import { TextField } from "react-aria-components/TextField"
import type { ReactNode } from "react"

import { imageSizeAtWidth, type Asset, type Memo, type Placement, type PlacementGeometry } from "@/entities/project"
import { BlobImage } from "@/shared/ui"

import { ImageQuality } from "./image-quality"
import { ImageName } from "./image-name"
import { MemoAttachment } from "./memo-attachment"

type Props = {
  children: ReactNode
  original?: Asset
  placement?: Placement
  memo?: Memo
  open: boolean
  imageSelected: boolean
  placementFailed: boolean
  memoResizeFailed: boolean
  editPlacement: (id: string, change: PlacementGeometry) => Promise<void>
}

export function Inspector({ children, original, placement, memo, open, imageSelected, placementFailed, memoResizeFailed, editPlacement }: Props) {
  return (
    <aside id="editor-inspector" className="editor-inspector" aria-label="이미지 속성" data-mobile-open={open}>
      {original && (
        <div className="editor-selection">
          <BlobImage original={original.original} alt="선택한 이미지" />
          <div>
            <ImageName key={original.id} asset={original} />
            <span>{original.originalWidth} × {original.originalHeight}px</span>
          </div>
        </div>
      )}
      {placementFailed && <p role="alert">이미지 배치를 저장하지 못했습니다.</p>}
      {memoResizeFailed && <p role="alert">메모 크기를 저장하지 못했습니다.</p>}
      {children}
      {placement && (
        <MemoAttachment
          key={`attachment:${placement.id}`}
          memo={memo}
          placementId={placement.id}
        />
      )}
      {imageSelected && placement && original && (
        <ImageQuality key={`quality:${placement.id}`} placement={placement} original={original} />
      )}
      {placement && original && (
        <div className="editor-image-width">
          <TextField key={`${placement.id}:${placement.width}`} defaultValue={String(placement.width)}>
            <Label>이미지 너비 (px)</Label>
            <Input
              className="control-field"
              type="number"
              min={1}
              max={original.originalWidth}
              step="any"
              onBlur={({ currentTarget }) => {
                const width = currentTarget.valueAsNumber
                if (!currentTarget.validity.valid || !Number.isFinite(width)) {
                  currentTarget.value = String(placement.width)
                  return
                }
                if (width !== placement.width) {
                  void editPlacement(placement.id, { kind: "size", ...imageSizeAtWidth(original, width) })
                }
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur()
              }}
            />
          </TextField>
          <Button
            type="button"
            className="control-button"
            isDisabled={placement.width === original.originalWidth}
            onPress={() => void editPlacement(placement.id, {
              kind: "size",
              ...imageSizeAtWidth(original, original.originalWidth),
            })}
          >
            원본 크기로 복원
          </Button>
        </div>
      )}
    </aside>
  )
}
