import { TextArea } from "react-aria-components/TextArea"
import type { ContextType, ReactNode } from "react"

import { LabeledTextField } from "@/shared/ui"

import { MemoSessionContext } from "../model/use-memo-session"

export function MemoSession({ value, children }: {
  value: NonNullable<ContextType<typeof MemoSessionContext>>
  children: ReactNode
}) {
  return <MemoSessionContext value={value}>{children}</MemoSessionContext>
}

export function UnsavedMemos({ values }: { values: ReadonlyMap<string, string> }) {
  return Array.from(values, ([id, value]) => (
    <LabeledTextField label="저장하지 못한 메모" key={id} isReadOnly value={value}>
      <TextArea />
    </LabeledTextField>
  ))
}
