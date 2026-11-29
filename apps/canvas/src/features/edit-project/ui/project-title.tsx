import { Check, CircleAlert, LoaderCircle, Pencil } from "lucide-react"
import { useId, useLayoutEffect, useRef, useState, type FormEvent } from "react"
import { Input } from "react-aria-components/Input"

import { isValidProjectTitle } from "@/entities/project"
import { IconButton, LabeledTextField } from "@/shared/ui"
import { useSaveProjectTitle } from "../operations"

type ProjectTitleProps = { title: string }

export function ProjectTitle({ title }: ProjectTitleProps) {
  const save = useSaveProjectTitle()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState("")
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const savingRef = useRef(false)
  const focusEditButton = useRef(false)
  const editButton = useRef<HTMLButtonElement>(null)
  const canSubmit = isValidProjectTitle(draft)
  const errorId = useId()

  useLayoutEffect(() => {
    if (editing || !focusEditButton.current) return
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
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void completeEditing()
  }

  return (
    <div className="project-title" data-editing={editing}>
      <h1 className="project-title-heading" hidden={editing}>{title}</h1>
      {editing && (
        <form className="project-title-form" onSubmit={submit}>
          <LabeledTextField className="project-title-field" label="프로젝트 제목" value={draft} onChange={setDraft}>
            <Input autoFocus className="project-title-input" readOnly={saving}
              aria-describedby={failed ? errorId : undefined} />
          </LabeledTextField>
          <IconButton
            className="project-title-action"
            type="submit"
            aria-label="제목 변경 완료"
            isDisabled={!canSubmit}
            isPending={saving}
          >
            {saving ? <LoaderCircle className="status-progress" aria-hidden="true" /> : <Check aria-hidden="true" />}
            <span>완료</span>
          </IconButton>
        </form>
      )}
      <IconButton
        ref={editButton}
        className="project-title-action project-title-edit-action"
        type="button"
        aria-label="프로젝트 제목 수정"
        onPress={startEditing}
        hidden={editing}
      >
        <Pencil aria-hidden="true" />
      </IconButton>
      {editing && <div className="project-title-status">
        {failed && <p id={errorId} role="alert"><CircleAlert aria-hidden="true" />프로젝트 제목을 저장하지 못했습니다.</p>}
      </div>}
    </div>
  )
}
