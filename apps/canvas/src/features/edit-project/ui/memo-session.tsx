import { TextArea } from "react-aria-components/TextArea"
import type { ContextType, ReactNode } from "react"

import { LabeledTextField } from "@/shared/ui"

import { MemoSessionContext } from "../model/use-memo-session"

type MemoSessionProps = {
  value: NonNullable<ContextType<typeof MemoSessionContext>>
  children: ReactNode
}

export function MemoSession({ value, children }: MemoSessionProps) {
  return <MemoSessionContext value={value}>{children}</MemoSessionContext>
}

type UnsavedMemosProps = { values: ReadonlyMap<string, string> }

export function UnsavedMemos({ values }: UnsavedMemosProps) {
  return Array.from(values, ([id, value]) => (
    <LabeledTextField label="저장하지 못한 메모" key={id} isReadOnly value={value}>
      <TextArea />
    </LabeledTextField>
  ))
}
