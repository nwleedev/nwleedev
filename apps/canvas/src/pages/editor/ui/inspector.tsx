import { Button } from "react-aria-components/Button"
import type { ReactNode } from "react"

import { type Asset, type Memo, type Placement, type PlacementGeometry } from "@/entities/project"
import { BlobImage } from "@/shared/ui"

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
  imageSelected: boolean
  placementFailed: boolean
  memoResizeFailed: boolean
  editPlacement: (id: string, change: PlacementGeometry) => Promise<void>
}

export function Inspector({ children, original, placement, memo, open, close, imageSelected, placementFailed, memoResizeFailed, editPlacement }: Props) {
  return (
    <aside id="editor-inspector" className="editor-inspector" aria-label="이미지 속성" data-mobile-open={open}>
      <header className="editor-panel-heading">
        <h2>이미지 속성</h2>
        <Button type="button" aria-label="이미지 속성 닫기" onPress={close}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
        </Button>
      </header>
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
