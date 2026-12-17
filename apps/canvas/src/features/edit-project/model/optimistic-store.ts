import {
  applyDocumentMutation,
  applyTransientDrafts,
  type DocumentMutation,
  type ProjectDocument,
  type TransientDraft,
} from "@/entities/project"

import {
  enqueueMutation,
  markMutationCommitted,
  removeMutation,
  settleMutations,
  type PendingMutationEntry,
} from "./pending-mutations"

export interface OptimisticStore {
  getDocument: () => ProjectDocument
  subscribe: (listener: () => void) => () => void
  setLoadedDocument: (document: ProjectDocument) => void
  beginMutation: (mutation: DocumentMutation) => symbol
  commitMutation: (id: symbol, revision?: number) => void
  rollbackMutation: (id: symbol) => void
  setDraft: (key: string, draft: TransientDraft | undefined) => void
  clearDrafts: () => void
}

function sameTransientDraft(
  left: TransientDraft | undefined,
  right: TransientDraft | undefined,
): boolean {
  if (left === right) return true
  if ((left === undefined) || (right === undefined)) return false
  if ((left.kind !== right.kind) || (left.id !== right.id)) return false
  return left.color === right.color
}

export function createOptimisticStore(initial: ProjectDocument): OptimisticStore {
  let loadedDocument: ProjectDocument = initial
  let pending: readonly PendingMutationEntry[] = []
  const drafts = new Map<string, TransientDraft>()
  let cachedDocument: ProjectDocument = initial
  const listeners = new Set<() => void>()

  function computeProjectedDocument(): ProjectDocument {
    let projected = loadedDocument
    for (const entry of pending) {
      projected = applyDocumentMutation(projected, entry.mutation)
    }
    return applyTransientDrafts(projected, drafts)
  }

  function recomputeAndNotify(): void {
    const nextDocument = computeProjectedDocument()
    if (nextDocument === cachedDocument) return
    cachedDocument = nextDocument
    for (const listener of listeners) {
      listener()
    }
  }

  return {
    getDocument(): ProjectDocument {
      return cachedDocument
    },

    subscribe(listener: () => void): () => void {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },

    setLoadedDocument(document: ProjectDocument): void {
      if (document === loadedDocument) return
      const projectChanged = document.project.id !== loadedDocument.project.id
      if ((!projectChanged) && (document.project.revision < loadedDocument.project.revision)) {
        return
      }
      loadedDocument = document
      if (projectChanged) {
        pending = []
        drafts.clear()
      } else {
        pending = settleMutations(pending, document.project.revision)
      }
      recomputeAndNotify()
    },

    beginMutation(mutation: DocumentMutation): symbol {
      const id = Symbol()
      pending = enqueueMutation(pending, id, mutation)
      recomputeAndNotify()
      return id
    },

    commitMutation(id: symbol, revision?: number): void {
      if (revision === undefined) {
        const nextPending = removeMutation(pending, id)
        if (nextPending === pending) return
        pending = nextPending
        recomputeAndNotify()
        return
      }
      const marked = markMutationCommitted(pending, id, revision)
      const settled = settleMutations(marked, loadedDocument.project.revision)
      const removedAny = settled.length !== pending.length
      pending = settled
      if (removedAny) recomputeAndNotify()
    },

    rollbackMutation(id: symbol): void {
      const nextPending = removeMutation(pending, id)
      if (nextPending === pending) return
      pending = nextPending
      recomputeAndNotify()
    },

    setDraft(key: string, draft: TransientDraft | undefined): void {
      const previous = drafts.get(key)
      if (sameTransientDraft(previous, draft)) return
      if (draft === undefined) {
        drafts.delete(key)
      } else {
        drafts.set(key, draft)
      }
      recomputeAndNotify()
    },

    clearDrafts(): void {
      if (drafts.size === 0) return
      drafts.clear()
      recomputeAndNotify()
    },
  }
}
