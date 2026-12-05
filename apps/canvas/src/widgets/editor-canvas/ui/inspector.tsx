import { Trash2, X } from "lucide-react"
import { Activity, memo, useLayoutEffect, useRef, useState, type ComponentPropsWithRef, type ReactNode, type Ref, type RefObject } from "react"
import { Tab, TabList, TabPanel, TabPanels, Tabs } from "react-aria-components/Tabs"

import type { Asset } from "@/entities/project"
import { ImageOpacity, ImageSize, MemoAttachment, MemoBackgroundLayout } from "@/features/edit-project"
import { observeViewportFocus, revealActiveControl } from "@/shared/input"
import { canStartSheetBodyGesture, IconButton, ImageThumbnail, SheetHandle } from "@/shared/ui"

import { useObjectActions, useSelectedObject } from "../model/object-editing"
import { ImageQuality } from "./image-quality"

type InspectorSection = "image" | "memo"

type InspectorProps = {
  mobile: boolean
  open: boolean
  expanded: boolean
  onExpandedChange: (expanded: boolean) => void
  close: () => void
  closeRef: Ref<HTMLButtonElement>
  panelRef: RefObject<HTMLElement | null>
}

type InspectorGroupProps = {
  title?: string
  label: string
  onFocusCapture?: () => void
  children: ReactNode
}

type SelectionSummaryProps = { asset: Asset }

type InspectorHeadingProps = Pick<InspectorProps, "close" | "closeRef">

function revealFocusedControl(body: HTMLDivElement) {
  if (!body.contains(body.ownerDocument.activeElement)) return
  const scrollsOutsideBody = getComputedStyle(body).overflowY === "visible"
  const scroller = scrollsOutsideBody ? (body.parentElement ?? body) : body
  return revealActiveControl(scroller, scroller)
}

export function Inspector({ mobile, open, expanded, onExpandedChange, close, closeRef, panelRef }: InspectorProps) {
  const [section, setSection] = useState<InspectorSection>("image")
  const [colorSheet, setColorSheet] = useState<HTMLDivElement | null>(null)
  const tabBody = useRef<HTMLDivElement>(null)
  const imageSettingsVisible = open && (!mobile || section === "image")

  useLayoutEffect(() => {
    const body = tabBody.current
    if (!open || !body) return
    return revealFocusedControl(body)?.unsubscribe
  }, [mobile, open])

  useLayoutEffect(() => {
    const body = tabBody.current
    if (!mobile || !open || !body) return
    return observeViewportFocus(body, () => revealFocusedControl(body))?.unsubscribe
  }, [mobile, open])

  return (
    <aside ref={panelRef} id="editor-inspector" className="editor-inspector draggable-sheet" aria-label="이미지 속성"
      data-open={open} data-mobile={mobile} data-expanded={expanded} data-viewport-sheet={mobile ? "" : undefined}>
      {mobile && open && <SheetHandle sheet={panelRef} expanded={expanded} onExpandedChange={onExpandedChange}
        expandLabel="속성 시트 전체 화면으로 펼치기" collapseLabel="속성 시트 접기" onDismiss={close}
        onBodyPointerDown={(event) => canStartSheetBodyGesture(event, expanded, ".editor-inspector-body")} />}
      <MemoBackgroundLayout anchor={panelRef} sheet={mobile ? colorSheet : null}>
        <Tabs className="editor-inspector-tabs" selectedKey={section}
          onSelectionChange={(key) => {
            if (key !== "image" && key !== "memo") return
            if (key === section) return
            tabBody.current?.scrollTo({ top: 0, behavior: "instant" })
            setSection(key)
          }}>
          <InspectorHeading close={close} closeRef={closeRef} />
          <TabList className="editor-inspector-tab-list" aria-label="속성 그룹">
            <Tab id="image">이미지</Tab>
            <Tab id="memo">메모</Tab>
          </TabList>
          <div ref={tabBody} className="editor-inspector-body" role="region" aria-label="이미지 속성 설정">
            <TabPanels className="editor-inspector-tab-panels">
              <TabPanel id="image" className="editor-inspector-tab-panel" aria-label="이미지 설정" shouldForceMount
                render={mobile ? undefined : renderSettingsGroup}>
                <InspectorGroup label="이미지 설정" onFocusCapture={mobile ? undefined : () => setSection("image")}>
                  <Activity mode={imageSettingsVisible ? "visible" : "hidden"}>
                    <ImageSettings />
                    {mobile && <ObjectDeletion />}
                  </Activity>
                </InspectorGroup>
              </TabPanel>
              <TabPanel id="memo" className="editor-inspector-tab-panel" aria-label="메모 설정" shouldForceMount
                render={mobile ? undefined : renderSettingsGroup}>
                <InspectorGroup title="메모" label="메모 설정" onFocusCapture={mobile ? undefined : () => setSection("memo")}>
                  <MemoSettings />
                </InspectorGroup>
              </TabPanel>
            </TabPanels>
            {!mobile && open && <ObjectDeletion />}
          </div>
        </Tabs>
      </MemoBackgroundLayout>
      <div ref={setColorSheet} className="editor-inspector-subview" />
    </aside>
  )
}

function InspectorHeading({ close, closeRef }: InspectorHeadingProps) {
  const { original } = useSelectedObject()
  return <header className="panel-heading editor-inspector-heading">
    {original && <SelectionSummary key={original.id} asset={original} />}
    <div className="editor-inspector-actions">
      <IconButton ref={closeRef} className="editor-inspector-close" aria-label="이미지 속성 닫기" onPress={close}>
        <X aria-hidden="true" />
      </IconButton>
    </div>
  </header>
}

function renderSettingsGroup({ ref, children, className }: ComponentPropsWithRef<"div">) {
  return <div ref={ref} className={className}>{children}</div>
}

function InspectorGroup({ title, label, onFocusCapture, children }: InspectorGroupProps) {
  return (
    <div className="editor-inspector-group" role="group" aria-label={label} onFocusCapture={onFocusCapture}>
      {title && <h3 className="editor-inspector-group-heading">{title}</h3>}
      {children}
    </div>
  )
}

const ImageSettings = memo(function ImageSettings() {
  const { original, placement, resizeMode, selectResizeMode } = useSelectedObject()
  const { editPlacement } = useObjectActions()
  if (!placement || !original) return null
  return (
    <>
      <ImageSize key={"size:" + placement.id} original={original} placement={placement}
        mode={resizeMode} save={editPlacement} onModeChange={selectResizeMode} />
      <section key={placement.id} className="editor-image-appearance" aria-label="표시와 품질">
        <h3 className="editor-inspector-group-heading">표시와 품질</h3>
        <ImageOpacity placement={placement} />
        <ImageQuality placement={placement} original={original.original} />
      </section>
    </>
  )
})

const ObjectDeletion = memo(function ObjectDeletion() {
  const { original, placement, placementDeletionPending } = useSelectedObject()
  const { deleteSelectedPlacement } = useObjectActions()
  if (!placement || !original) return null
  return (
    <div className="editor-object-delete">
      <span>객체 삭제</span>
      <IconButton className="editor-object-delete-button" aria-label="객체 삭제"
        isDisabled={placementDeletionPending} onPress={() => void deleteSelectedPlacement()}>
        <Trash2 aria-hidden="true" />
      </IconButton>
    </div>
  )
})

const MemoSettings = memo(function MemoSettings() {
  const { memo, placement } = useSelectedObject()
  return placement && <MemoAttachment key={"attachment:" + placement.id} memo={memo} placementId={placement.id} />
})

const SelectionSummary = memo(function SelectionSummary({ asset }: SelectionSummaryProps) {
  const [original] = useState(() => asset.original)
  const name = asset.name ?? (asset.original instanceof File ? asset.original.name : "")
  return (
    <div className="editor-selection">
      <ImageThumbnail original={original} alt="선택한 이미지" />
      <h2>{name || "이름 없는 이미지"}</h2>
    </div>
  )
})
