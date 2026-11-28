import { Image as ImageIcon, StickyNote, X } from "lucide-react"
import { useState, type ReactNode, type Ref } from "react"
import { Tab, TabList, TabPanel, TabPanels, Tabs } from "react-aria-components/Tabs"

import { type Asset, type Memo, type Placement, type PlacementGeometry, type PlacementResizeMode } from "@/entities/project"
import { ImageSize, MemoAttachment } from "@/features/edit-project"
import { BlobImage, IconButton, PanelHeading } from "@/shared/ui"

import { ImageQuality } from "./image-quality"

type InspectorSection = "image" | "memo"

type InspectorProps = {
  mobile: boolean
  original?: Asset
  placement?: Placement
  memo?: Memo
  open: boolean
  resizeMode: PlacementResizeMode
  onResizeModeChange: (mode: PlacementResizeMode) => void
  close: () => void
  closeRef: Ref<HTMLButtonElement>
  placementFailed: boolean
  memoResizeFailed: boolean
  editPlacement: (id: string, change: PlacementGeometry) => Promise<number | false>
}

type InspectorGroupProps = {
  title: string
  label: string
  children: ReactNode
}

type ImageSettingsProps = {
  original?: Asset
  placement?: Placement
  resizeMode: PlacementResizeMode
  onResizeModeChange: (mode: PlacementResizeMode) => void
  placementFailed: boolean
  editPlacement: InspectorProps["editPlacement"]
}

type MemoSettingsProps = {
  memo?: Memo
  placement?: Placement
  memoResizeFailed: boolean
}

type SelectionSummaryProps = { asset: Asset }

export function Inspector({ mobile, original, placement, memo, open, resizeMode, onResizeModeChange, close, closeRef, placementFailed, memoResizeFailed, editPlacement }: InspectorProps) {
  const [section, setSection] = useState<InspectorSection>("image")

  return (
    <aside id="editor-inspector" className="editor-inspector" aria-label="이미지 속성" data-open={open}>
      {mobile ? (
        <Tabs className="editor-inspector-tabs" selectedKey={section}
          onSelectionChange={(key) => {
            if (key === "image" || key === "memo") setSection(key)
          }}>
          <header className="editor-panel-heading editor-inspector-heading">
            <h2>{section === "image" ? "이미지" : "메모"}</h2>
            <div className="editor-inspector-actions">
              <TabList className="editor-inspector-tab-list" aria-label="속성 그룹">
                <Tab id="image" aria-label="이미지"><ImageIcon aria-hidden="true" /></Tab>
                <Tab id="memo" aria-label="메모"><StickyNote aria-hidden="true" /></Tab>
              </TabList>
              <IconButton ref={closeRef} aria-label="이미지 속성 닫기" onPress={close}>
                <X aria-hidden="true" />
              </IconButton>
            </div>
          </header>
          <div className="editor-inspector-body">
            {original && <SelectionSummary key={"summary:" + original.id} asset={original} />}
            <TabPanels className="editor-inspector-tab-panels">
              <TabPanel id="image" className="editor-inspector-tab-panel" aria-label="이미지 설정">
                <InspectorGroup title="이미지" label="이미지 설정">
                  <ImageSettings
                    original={original}
                    placement={placement}
                    resizeMode={resizeMode}
                    onResizeModeChange={onResizeModeChange}
                    placementFailed={placementFailed}
                    editPlacement={editPlacement}
                  />
                </InspectorGroup>
              </TabPanel>
              <TabPanel id="memo" className="editor-inspector-tab-panel" aria-label="메모 설정" shouldForceMount>
                <InspectorGroup title="메모" label="메모 설정">
                  <MemoSettings memo={memo} placement={placement} memoResizeFailed={memoResizeFailed} />
                </InspectorGroup>
              </TabPanel>
            </TabPanels>
          </div>
        </Tabs>
      ) : (
        <>
          <PanelHeading title="이미지 속성" close={close} closeRef={closeRef} />
          {original && <SelectionSummary key={"summary:" + original.id} asset={original} />}
          <InspectorGroup title="이미지" label="이미지 설정">
            <ImageSettings
              original={original}
              placement={placement}
              resizeMode={resizeMode}
              onResizeModeChange={onResizeModeChange}
              placementFailed={placementFailed}
              editPlacement={editPlacement}
            />
          </InspectorGroup>
          <InspectorGroup title="메모" label="메모 설정">
            <MemoSettings memo={memo} placement={placement} memoResizeFailed={memoResizeFailed} />
          </InspectorGroup>
        </>
      )}
    </aside>
  )
}

function InspectorGroup({ title, label, children }: InspectorGroupProps) {
  return (
    <div className="editor-inspector-group" role="group" aria-label={label}>
      <h3 className="editor-inspector-group-heading">{title}</h3>
      {children}
    </div>
  )
}

function ImageSettings({ original, placement, resizeMode, onResizeModeChange, placementFailed, editPlacement }: ImageSettingsProps) {
  return (
    <>
      {placementFailed && <p role="alert">이미지 배치를 저장하지 못했습니다.</p>}
      {placement && original && (
        <ImageSize key={"size:" + placement.id} original={original} placement={placement}
          mode={resizeMode} save={editPlacement} onModeChange={onResizeModeChange} />
      )}
      {placement && original && (
        <ImageQuality key={"quality:" + placement.id} placement={placement} original={original} />
      )}
    </>
  )
}

function MemoSettings({ memo, placement, memoResizeFailed }: MemoSettingsProps) {
  return (
    <>
      {memoResizeFailed && <p role="alert">메모 크기를 저장하지 못했습니다.</p>}
      {placement && (
        <MemoAttachment key={"attachment:" + placement.id} memo={memo} placementId={placement.id} />
      )}
    </>
  )
}

function SelectionSummary({ asset }: SelectionSummaryProps) {
  const [original] = useState(() => asset.original)
  const name = asset.name ?? (asset.original instanceof File ? asset.original.name : "")
  return (
    <div className="editor-selection">
      <BlobImage original={original} alt="선택한 이미지" />
      <div><strong>{name || "이름 없는 이미지"}</strong></div>
    </div>
  )
}
