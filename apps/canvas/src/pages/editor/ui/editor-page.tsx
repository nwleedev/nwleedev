import type { Selection } from "../model/selection"
import { Label } from "react-aria-components/Label"
import { TextArea } from "react-aria-components/TextArea"
import { TextField } from "react-aria-components/TextField"
import { Button } from "react-aria-components/Button"
import { useState } from "react"

import type { PlacementGeometry, ProjectDocument } from "@/entities/project"

import { useEditMemo, useEditPlacement, useReadRevision } from "@/features/edit-project"
import { ImageExport } from "@/features/export-image"
import { CanvasStage } from "./canvas-stage"
import { EditorHeader } from "./editor-header"
import { ImageUpload } from "./image-upload"
import { Inspector } from "./inspector"
import { useExportSession } from "../model/use-export-session"
import { useMemoSession } from "../model/use-memo-session"
import { MemoField } from "./memo-field"
import { ProjectDownload } from "@/features/project-archive"

import "./editor-page.css"

export function EditorPage({ document }: { document: ProjectDocument }) {
  const { updatePlacement } = useEditPlacement()
  const { updateMemoSize } = useEditMemo()
  const [zoomHost, setZoomHost] = useState<HTMLDivElement | null>(null)
  const [inspectorOpen, setInspectorOpen] = useState(false)
  const [selected, select] = useState<Selection>()
  const [placementFailed, setPlacementFailed] = useState(false)
  const [memoResizeFailed, setMemoResizeFailed] = useState(false)
  const placement = document.placements.find(({ id }) => id === selected?.placementId)
  const selectedId = placement?.id
  const memo = document.memos.find(({ placementId }) => placementId === selectedId)
  const original = document.assets.find(({ id }) => id === placement?.assetId)
  const { unsaved, registerFlush, preserve, flushMemos } = useMemoSession()
  const readSavedRevision = useReadRevision()
  const output = useExportSession(document.project.revision, flushMemos)

  async function editPlacement(id: string, change: PlacementGeometry) {
    try {
      await updatePlacement(id, change)
      setPlacementFailed(false)
    } catch {
      setPlacementFailed(true)
    }
  }

  return (
    <main className="editor-page">
      <EditorHeader title={document.project.title}>
        <ImageUpload onAdded={(placementId) => select({ placementId, kind: "image" })} />
        <div className="editor-file-actions">
          <ProjectDownload title={document.project.title} beforeDownload={async () => {
            await flushMemos()
            await readSavedRevision()
          }} />
          <div className="editor-output-actions">
            <div ref={setZoomHost} />
            <Button
              ref={output.trigger}
              className="image-export-trigger"
              type="button"
              aria-expanded={output.active}
              isDisabled={output.pending}
              onPress={() => void output.toggle()}
            >
              이미지 내보내기
            </Button>
          </div>
        </div>
      </EditorHeader>
      {output.failed && <p role="alert">편집 내용을 저장하지 못했습니다. 이미지 내보내기를 다시 시도해 주세요.</p>}
      <div className="editor-workspace">
        <CanvasStage
          document={document}
          zoomHost={zoomHost}
          selection={output.active && output.scope !== "all" ? output.scope : undefined}
          onRegion={output.setRegion}
          selected={selected?.kind === "memo" && !memo ? undefined : selected}
          onSelect={select}
          onEdit={editPlacement}
          onResizeMemo={async (id, size) => {
            try {
              await updateMemoSize(id, size)
              setMemoResizeFailed(false)
            } catch {
              setMemoResizeFailed(true)
            }
          }}
        />
        {!output.active && <div className="editor-touch-tools">
          <Button
            type="button"
            aria-expanded={inspectorOpen}
            aria-controls="editor-inspector"
            isDisabled={!selectedId && !inspectorOpen}
            onPress={() => setInspectorOpen(!inspectorOpen)}
          >
            {inspectorOpen ? "캔버스 편집" : "이미지 속성"}
          </Button>
        </div>}
        {output.active ? <ImageExport
          document={document}
          scope={output.scope}
          region={output.region}
          selectScope={output.selectScope}
          close={output.close}
        /> : <Inspector
          open={inspectorOpen}
          imageSelected={selected?.kind === "image"}
          original={original}
          placement={placement}
          memo={memo}
          placementFailed={placementFailed}
          memoResizeFailed={memoResizeFailed}
          editPlacement={editPlacement}
        >
          {document.memos.map(({ id, placementId }) => (
            <div key={id} hidden={placementId !== selectedId}>
              <MemoField
                memoId={id}
                updates={document.memoUpdates.filter((update) => update.memoId === id)}
                preserve={preserve}
                registerFlush={registerFlush}
              />
            </div>
          ))}
        </Inspector>}
      </div>
      {Array.from(unsaved, ([id, value]) => (
        <TextField key={id} isReadOnly value={value}>
          <Label>저장하지 못한 메모</Label>
          <TextArea />
        </TextField>
      ))}
    </main>
  )
}
