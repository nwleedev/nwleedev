import { useLayoutEffect, useRef, useState, type FormEvent } from "react"
import { Button } from "react-aria-components/Button"
import { Input } from "react-aria-components/Input"
import { Label } from "react-aria-components/Label"
import { TextField } from "react-aria-components/TextField"

import type { Asset } from "@/entities/project"
import { useEditPlacement } from "@/features/edit-project"

export function ImageName({ asset }: { asset: Asset }) {
  const { renameImage } = useEditPlacement()
  const name = asset.name ?? (asset.original instanceof File ? asset.original.name : "")
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const trigger = useRef<HTMLButtonElement>(null)
  const restoreFocus = useRef(false)

  useLayoutEffect(() => {
    if (editing || !restoreFocus.current) return
    restoreFocus.current = false
    trigger.current?.focus()
  }, [editing])

  function close() {
    restoreFocus.current = true
    setEditing(false)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const value = String(new FormData(event.currentTarget).get("name") ?? "").trim()
    if (!value) {
      setError("이미지 이름을 입력해 주세요.")
      return
    }
    setSaving(true)
    setError("")
    try {
      await renameImage(asset.id, value)
      close()
    } catch {
      setError("이름을 저장하지 못했습니다. 다시 시도해 주세요.")
    } finally {
      setSaving(false)
    }
  }

  if (!editing) return <div className="image-name">
    <strong>{name || "이름 없는 이미지"}</strong>
    <Button ref={trigger} type="button" className="control-button" onPress={() => { setError(""); setEditing(true) }}>이름 수정</Button>
  </div>

  return <form className="image-name" onSubmit={(event) => void save(event)}>
    <TextField name="name" defaultValue={name} isReadOnly={saving} isInvalid={!!error} validationBehavior="aria"
      onChange={() => setError("")}>
      <Label>이미지 이름</Label>
      <Input className="control-field" autoFocus />
    </TextField>
    {error && <p role="alert">{error}</p>}
    <div className="image-name-actions">
      <Button type="submit" className="control-button" isDisabled={saving}>이름 저장</Button>
      <Button type="button" className="control-button" isDisabled={saving} onPress={close}>취소</Button>
    </div>
  </form>
}
