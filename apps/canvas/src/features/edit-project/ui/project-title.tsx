import { Check, CircleAlert, LoaderCircle, Pencil } from "lucide-react"
import { useId, useLayoutEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { Input } from "react-aria-components/Input"

import { isValidProjectTitle } from "@/entities/project"
import { IconButton, LabeledTextField, Tooltip } from "@/shared/ui"
import { useSaveProjectTitle } from "../operations"

import "./project-title.css"

type ProjectTitleProps = { title: string; noticeHost: HTMLDivElement | null }

export function ProjectTitle({ title, noticeHost }: ProjectTitleProps) {
  const save = useSaveProjectTitle()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState("")
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const savingRef = useRef(false)
  const focusEditButton = useRef(false)
  const editButton = useRef<HTMLButtonElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const canSubmit = isValidProjectTitle(draft)
  const errorId = useId()

  useLayoutEffect(() => {
    if (editing) {
      input.current?.select()
      return
    }
    if (!focusEditButton.current) return
    editButton.current?.focus()
    focusEditButton.current = false
  }, [editing])

  function startEditing() {
    setDraft(title)
    setFailed(false)
    setEditing(true)
  }

  async function completeEditing() {
    if (savingRef.current || !canSubmit) return

    savingRef.current = true
    setSaving(true)
    setFailed(false)
    try {
      await save(draft)
      focusEditButton.current = true
      setEditing(false)
    } catch {
      setFailed(true)
      input.current?.focus()
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  return (
    <div className="project-title" data-editing={editing}>
      <h1 className="project-title-heading" aria-hidden={editing || undefined}>{title}</h1>
      {editing && (
        <div className="project-title-form" role="group" aria-label="프로젝트 제목 편집">
          <LabeledTextField className="project-title-field" label="프로젝트 제목" value={draft} onChange={setDraft}>
            <Input ref={input} autoFocus className="project-title-input" readOnly={saving}
              aria-describedby={failed ? errorId : undefined} onKeyDown={(event) => {
                if (event.target !== event.currentTarget || event.key !== "Enter" || event.nativeEvent.isComposing) return
                void completeEditing()
              }} />
          </LabeledTextField>
          <Tooltip label="제목 변경 완료" placement="bottom" isDisabled={(!canSubmit) || saving}>
            <IconButton className="project-title-action" type="button" aria-label="제목 변경 완료"
              isDisabled={!canSubmit} isPending={saving} onPress={completeEditing}>
              {saving ? <LoaderCircle className="status-progress" aria-hidden="true" /> : <Check aria-hidden="true" />}
            </IconButton>
          </Tooltip>
        </div>
      )}
      <Tooltip label="프로젝트 제목 수정" placement="bottom" isDisabled={editing}>
        <IconButton ref={editButton} className="project-title-action project-title-edit-action"
          aria-label="프로젝트 제목 수정" onPress={startEditing}>
          <Pencil aria-hidden="true" />
        </IconButton>
      </Tooltip>
      {failed && noticeHost && createPortal(
        <p className="project-title-status" id={errorId} role="alert">
          <CircleAlert aria-hidden="true" />제목을 저장하지 못했습니다. 다시 시도해 주세요.
        </p>,
        noticeHost,
      )}
    </div>
  )
}
