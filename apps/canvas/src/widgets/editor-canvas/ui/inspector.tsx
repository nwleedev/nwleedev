import { useState, type ReactNode, type Ref } from "react"

import { type Asset, type Memo, type Placement, type PlacementGeometry } from "@/entities/project"
import { ImageName, ImageSize, MemoAttachment } from "@/features/edit-project"
import { BlobImage, PanelHeading } from "@/shared/ui"

import { ImageQuality } from "./image-quality"

type Props = {
  children: ReactNode
  original?: Asset
  placement?: Placement
  memo?: Memo
  open: boolean
  cropping: boolean
  close: () => void
  closeRef: Ref<HTMLButtonElement>
  panelRef: Ref<HTMLElement>
  placementFailed: boolean
  memoResizeFailed: boolean
  editPlacement: (id: string, change: PlacementGeometry) => Promise<number | false>
}

export function Inspector({ children, original, placement, memo, open, cropping, close, closeRef, panelRef, placementFailed, memoResizeFailed, editPlacement }: Props) {
  return (
    <aside ref={panelRef} id="editor-inspector" className="editor-inspector" aria-label="이미지 속성" data-mobile-open={open}>
      <PanelHeading title="이미지 속성" close={close} closeRef={closeRef} />
      {original && <SelectionSummary key={`summary:${original.id}`} asset={original} />}
      {placementFailed && <p role="alert">이미지 배치를 저장하지 못했습니다.</p>}
      {memoResizeFailed && <p role="alert">메모 크기를 저장하지 못했습니다.</p>}
      {placement && original && <ImageSize key={`size:${placement.id}`} original={original} placement={placement} cropping={cropping} save={editPlacement} />}
      {children}
      {placement && (
        <MemoAttachment
          key={`attachment:${placement.id}`}
          memo={memo}
          placementId={placement.id}
        />
      )}
      {placement && original && (
        <ImageQuality key={`quality:${placement.id}`} placement={placement} original={original} />
      )}
    </aside>
  )
}

function SelectionSummary({ asset }: { asset: Asset }) {
  const [original] = useState(() => asset.original)
  return <div className="editor-selection">
    <BlobImage original={original} alt="선택한 이미지" />
    <div><ImageName asset={asset} /></div>
  </div>
}
