import type { ReactNode, Ref } from "react"

import { type Asset, type Memo, type Placement, type PlacementGeometry } from "@/entities/project"
import { BlobImage, PanelHeading } from "@/shared/ui"

import { ImageQuality } from "./image-quality"
import { ImageSize } from "./image-size"
import { ImageName } from "./image-name"
import { MemoAttachment } from "./memo-attachment"

type Props = {
  children: ReactNode
  original?: Asset
  placement?: Placement
  memo?: Memo
  open: boolean
  close: () => void
  closeRef: Ref<HTMLButtonElement>
  imageSelected: boolean
  placementFailed: boolean
  memoResizeFailed: boolean
  editPlacement: (id: string, change: PlacementGeometry) => Promise<boolean>
}

export function Inspector({ children, original, placement, memo, open, close, closeRef, imageSelected, placementFailed, memoResizeFailed, editPlacement }: Props) {
  return (
    <aside id="editor-inspector" className="editor-inspector" aria-label="이미지 속성" data-mobile-open={open}>
      <PanelHeading title="이미지 속성" close={close} closeRef={closeRef} />
      {original && (
        <div className="editor-selection">
          <BlobImage original={original.original} alt="선택한 이미지" />
          <div>
            <ImageName key={original.id} asset={original} />
          </div>
        </div>
      )}
      {placementFailed && <p role="alert">이미지 배치를 저장하지 못했습니다.</p>}
      {memoResizeFailed && <p role="alert">메모 크기를 저장하지 못했습니다.</p>}
      {placement && original && <ImageSize key={placement.id} original={original} placement={placement} save={editPlacement} />}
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
    </aside>
  )
}
