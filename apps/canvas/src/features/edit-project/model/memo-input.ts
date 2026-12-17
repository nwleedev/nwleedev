import { createMemoText, type MemoUpdate } from "@/entities/project"

import { memoSave } from "./memo-save"

const idleDelay = 500

type InputSelection = { value: string; start: number; end: number }

function changeAtSelection(before: InputSelection, after: string, caret: number) {
  const delta = after.length - before.value.length
  const deletesFromCaret = before.start === before.end && delta < 0
  const start = deletesFromCaret ? caret : before.start
  const end = deletesFromCaret ? caret - delta : before.end
  const insertedEnd = end + delta
  if (end > before.value.length || insertedEnd < start) return undefined
  if (before.value.slice(0, start) !== after.slice(0, start)) return undefined
  if (before.value.slice(end) !== after.slice(insertedEnd)) return undefined

  return { index: start, length: end - start, value: after.slice(start, insertedEnd) }
}

function changedRange(before: string, after: string) {
  const previous = Array.from(before)
  const current = Array.from(after)
  let start = 0
  while (start < previous.length && previous[start] === current[start]) start++

  let end = 0
  while (end < Math.min(previous.length, current.length) - start &&
    previous[previous.length - end - 1] === current[current.length - end - 1]) end++

  return {
    index: previous.slice(0, start).join("").length,
    length: previous.slice(start, previous.length - end).join("").length,
    value: current.slice(start, current.length - end).join(""),
  }
}

export function bindMemoInput(
  input: HTMLTextAreaElement,
  memoId: string,
  save: (update: MemoUpdate) => Promise<void>,
  reportFailure: (failed: boolean) => void,
) {
  const text = createMemoText()
  const writer = memoSave(memoId, text.takeUpdate, save)
  const merged = new Set<string>()
  let selection: InputSelection | undefined
  let composing = false
  let deferred: readonly MemoUpdate[] = []
  let timeout: ReturnType<typeof setTimeout> | undefined
  let disposed = false

  async function persist() {
    if (composing) return
    try {
      await writer.flush()
      if (!disposed) reportFailure(false)
    } catch {
      if (!disposed) reportFailure(true)
    }
  }

  function merge(updates: readonly MemoUpdate[]) {
    if (composing) {
      deferred = updates
      return
    }
    const incoming = updates.filter(({ updateId }) => !merged.has(updateId))
    if (!incoming.length) return
    const start = text.anchor(input.selectionStart)
    const end = text.anchor(input.selectionEnd)
    const direction = input.selectionDirection
    text.merge(incoming.map(({ payload }) => payload))
    for (const { updateId } of incoming) merged.add(updateId)
    const next = text.read()
    if (input.value === next) return
    input.value = next
    input.setSelectionRange(text.resolve(start) ?? 0, text.resolve(end) ?? 0, direction)
  }

  function scheduleSave() {
    clearTimeout(timeout)
    timeout = setTimeout(() => void persist(), idleDelay)
  }

  function rememberSelection() {
    if (composing) return
    selection = { value: input.value, start: input.selectionStart, end: input.selectionEnd }
  }

  function accept() {
    if (composing) return
    const before = selection
    selection = undefined
    const previous = text.read()
    const next = input.value
    if (next === previous) return
    const selectedChange = before?.value === previous ? changeAtSelection(before, next, input.selectionStart) : undefined
    const { index, length, value } = selectedChange ?? changedRange(previous, next)
    text.replace(index, length, value)
    scheduleSave()
  }

  function commitCurrentComposition() {
    if (!composing) return
    composing = false
    accept()
    merge(deferred)
    deferred = []
  }

  async function commitComposition() {
    if (disposed) return
    commitCurrentComposition()
    clearTimeout(timeout)
    await persist()
  }

  function startComposition() {
    rememberSelection()
    composing = true
    clearTimeout(timeout)
  }

  function endComposition() {
    composing = false
    accept()
    merge(deferred)
    deferred = []
    if (text.hasPending() || writer.hasPending()) scheduleSave()
  }

  input.addEventListener("beforeinput", rememberSelection)
  input.addEventListener("input", accept)
  input.addEventListener("compositionstart", startComposition)
  input.addEventListener("compositionend", endComposition)

  return {
    merge,
    persist,
    isComposing: () => composing,
    commitComposition,
    flush() {
      commitCurrentComposition()
      clearTimeout(timeout)
      return writer.flush()
    },
    unsaved() {
      const hasPendingChanges = text.hasPending() || writer.hasPending()
      if (hasPendingChanges || (input.value !== text.read())) return input.value
      return undefined
    },
    dispose() {
      disposed = true
      commitCurrentComposition()
      clearTimeout(timeout)
      input.removeEventListener("beforeinput", rememberSelection)
      input.removeEventListener("input", accept)
      input.removeEventListener("compositionstart", startComposition)
      input.removeEventListener("compositionend", endComposition)
      return writer.flush().finally(text.destroy)
    },
  }
}
