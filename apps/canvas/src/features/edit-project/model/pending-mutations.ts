import type { DocumentMutation } from "@/entities/project"

export type PendingMutationEntry = {
  id: symbol
  mutation: DocumentMutation
  committedRevision?: number
}

export function enqueueMutation(
  entries: readonly PendingMutationEntry[],
  id: symbol,
  mutation: DocumentMutation,
): readonly PendingMutationEntry[] {
  const withoutExisting = entries.filter((entry) => entry.id !== id)
  return [...withoutExisting, { id, mutation }]
}

export function markMutationCommitted(
  entries: readonly PendingMutationEntry[],
  id: symbol,
  committedRevision: number,
): readonly PendingMutationEntry[] {
  let changed = false
  const next = entries.map((entry) => {
    if (entry.id !== id) return entry
    if (entry.committedRevision === committedRevision) return entry
    changed = true
    return { ...entry, committedRevision }
  })
  return changed ? next : entries
}

export function removeMutation(
  entries: readonly PendingMutationEntry[],
  id: symbol,
): readonly PendingMutationEntry[] {
  const next = entries.filter((entry) => entry.id !== id)
  return next.length === entries.length ? entries : next
}

export function settleMutations(
  entries: readonly PendingMutationEntry[],
  loadedRevision: number,
): readonly PendingMutationEntry[] {
  const next = entries.filter((entry) => {
    const isSettled = (entry.committedRevision !== undefined) && (loadedRevision >= entry.committedRevision)
    return !isSettled
  })
  return next.length === entries.length ? entries : next
}
