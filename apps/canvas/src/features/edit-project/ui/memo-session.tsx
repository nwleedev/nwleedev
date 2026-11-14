import { Label } from "react-aria-components/Label"
import { TextArea } from "react-aria-components/TextArea"
import { TextField } from "react-aria-components/TextField"
import type { ContextType, ReactNode } from "react"

import { MemoSessionContext } from "../model/use-memo-session"

export function MemoSession({ value, children }: {
  value: NonNullable<ContextType<typeof MemoSessionContext>>
  children: ReactNode
}) {
  return <MemoSessionContext value={value}>{children}</MemoSessionContext>
}

export function UnsavedMemos({ values }: { values: ReadonlyMap<string, string> }) {
  return Array.from(values, ([id, value]) => (
    <TextField key={id} isReadOnly value={value}>
      <Label>저장하지 못한 메모</Label>
      <TextArea />
    </TextField>
  ))
}
