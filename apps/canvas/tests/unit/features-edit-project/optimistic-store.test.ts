import { describe, expect, it } from "vitest"

import {
  applyDocumentMutation,
  createDetachedMemo,
  defaultBorderStyle,
  defaultOpacity,
  maximumQuality,
  type DocumentMutation,
  type ProjectDocument,
} from "@/entities/project"
import {
  createOptimisticStore,
  enqueueMutation,
  markMutationCommitted,
  removeMutation,
  settleMutations,
} from "@/features/edit-project"

function createProjectDocument(
  projectId: string,
  revision: number,
  placementPosition: { x: number; y: number } = { x: 20, y: 30 },
): ProjectDocument {
  return {
    project: {
      id: projectId,
      title: `Project ${projectId}`,
      updatedAt: revision * 100,
      revision,
    },
    assets: [
      {
        id: `${projectId}-asset-1`,
        projectId,
        mimeType: "image/png",
        originalWidth: 300,
        originalHeight: 200,
        original: new Blob(),
      },
    ],
    placements: [
      {
        id: `${projectId}-placement-1`,
        projectId,
        assetId: `${projectId}-asset-1`,
        registrationOrder: 1,
        border: { ...defaultBorderStyle },
        x: placementPosition.x,
        y: placementPosition.y,
        width: 200,
        height: 120,
        zIndex: 0,
        quality: maximumQuality,
        opacity: defaultOpacity,
      },
    ],
    groups: [],
    memos: [
      createDetachedMemo(`${projectId}-memo-1`, projectId, { x: 50, y: 200 }, 1),
    ],
    memoUpdates: [],
  }
}

describe("pending mutations queue", () => {
  it("settles committed entries only when loadedRevision reaches committedRevision", () => {
    const moveId = Symbol("move")
    const moveMutation: DocumentMutation = {
      kind: "updatePlacement",
      id: "project-1-placement-1",
      change: { kind: "position", x: 110, y: 140 },
    }

    const queued = enqueueMutation([], moveId, moveMutation)
    expect(settleMutations(queued, 10)).toBe(queued)

    const committed = markMutationCommitted(queued, moveId, 4)
    expect(committed).not.toBe(queued)
    expect(markMutationCommitted(committed, moveId, 4)).toBe(committed)
    expect(settleMutations(committed, 3)).toBe(committed)

    const settledAtRevision = settleMutations(committed, 4)
    expect(settledAtRevision).toEqual([])
    expect(settleMutations(committed, 5)).toEqual([])
  })

  it("prevents a delayed response from an earlier save from overwriting a subsequent edit", () => {
    const firstId = Symbol("first-move")
    const secondId = Symbol("second-move")
    const firstMutation: DocumentMutation = {
      kind: "updatePlacement",
      id: "project-1-placement-1",
      change: { kind: "position", x: 80, y: 90 },
    }
    const secondMutation: DocumentMutation = {
      kind: "updatePlacement",
      id: "project-1-placement-1",
      change: { kind: "position", x: 175, y: 210 },
    }

    const withFirst = enqueueMutation([], firstId, firstMutation)
    const withBoth = enqueueMutation(withFirst, secondId, secondMutation)
    const firstCommitted = markMutationCommitted(withBoth, firstId, 3)

    const stillPendingBeforeLoad = settleMutations(firstCommitted, 2)
    expect(stillPendingBeforeLoad.map((entry) => entry.id)).toEqual([firstId, secondId])

    const afterEarlierLoad = settleMutations(firstCommitted, 3)
    expect(afterEarlierLoad.map((entry) => entry.id)).toEqual([secondId])

    const loadedAtRevision3 = createProjectDocument("project-1", 3, { x: 80, y: 90 })
    const projected = afterEarlierLoad.reduce(
      (doc, entry) => applyDocumentMutation(doc, entry.mutation),
      loadedAtRevision3,
    )
    expect(projected.placements[0]).toMatchObject({ x: 175, y: 210 })
  })

  it("rolls back only the failed entry when removeMutation is called", () => {
    const firstId = Symbol("first")
    const failedId = Symbol("failed")
    const thirdId = Symbol("third")
    const firstMutation: DocumentMutation = {
      kind: "updatePlacement",
      id: "project-1-placement-1",
      change: { kind: "position", x: 60, y: 70 },
    }
    const failedMutation: DocumentMutation = {
      kind: "updatePlacementOpacity",
      id: "project-1-placement-1",
      opacity: 40,
    }
    const thirdMutation: DocumentMutation = {
      kind: "updatePlacementLabel",
      id: "project-1-placement-1",
      label: "Kept",
    }

    const entries = enqueueMutation(
      enqueueMutation(enqueueMutation([], firstId, firstMutation), failedId, failedMutation),
      thirdId,
      thirdMutation,
    )

    const rolledBack = removeMutation(entries, failedId)
    expect(rolledBack.map((entry) => entry.id)).toEqual([firstId, thirdId])
    expect(removeMutation(rolledBack, failedId)).toBe(rolledBack)
  })
})

describe("createOptimisticStore", () => {
  it("reflects beginMutation synchronously, keeps committed edits until revision loads, and rolls back only failed mutations", () => {
    const initial = createProjectDocument("project-1", 2, { x: 20, y: 30 })
    const store = createOptimisticStore(initial)
    let notifications = 0
    store.subscribe(() => {
      notifications += 1
    })

    const moveId = store.beginMutation({
      kind: "updatePlacement",
      id: "project-1-placement-1",
      change: { kind: "position", x: 150, y: 180 },
    })
    expect(store.getDocument().placements[0]).toMatchObject({ x: 150, y: 180 })
    expect(notifications).toBe(1)

    const failedOpacityId = store.beginMutation({
      kind: "updatePlacementOpacity",
      id: "project-1-placement-1",
      opacity: 50,
    })
    expect(store.getDocument().placements[0]).toMatchObject({ x: 150, y: 180, opacity: 50 })
    expect(notifications).toBe(2)

    store.rollbackMutation(failedOpacityId)
    expect(store.getDocument().placements[0]).toMatchObject({
      x: 150,
      y: 180,
      opacity: defaultOpacity,
    })
    expect(notifications).toBe(3)

    const secondMoveId = store.beginMutation({
      kind: "updatePlacement",
      id: "project-1-placement-1",
      change: { kind: "position", x: 260, y: 290 },
    })
    expect(store.getDocument().placements[0]).toMatchObject({ x: 260, y: 290 })

    store.commitMutation(moveId, 3)
    expect(store.getDocument().placements[0]).toMatchObject({ x: 260, y: 290 })

    store.setLoadedDocument(createProjectDocument("project-1", 3, { x: 150, y: 180 }))
    expect(store.getDocument().placements[0]).toMatchObject({ x: 260, y: 290 })

    store.commitMutation(secondMoveId, 4)
    const loadedAt4 = createProjectDocument("project-1", 4, { x: 260, y: 290 })
    store.setLoadedDocument(loadedAt4)
    expect(store.getDocument()).toBe(loadedAt4)
  })

  it("projects real-time transient drafts via setDraft and clears them cleanly", () => {
    const initial = createProjectDocument("project-1", 1)
    const store = createOptimisticStore(initial)
    let notifications = 0
    store.subscribe(() => {
      notifications += 1
    })

    store.setDraft("memo:project-1-memo-1", {
      kind: "memoBackgroundColor",
      id: "project-1-memo-1",
      color: "#E0F2FE",
    })
    const withMemoDraft = store.getDocument()
    expect(withMemoDraft.memos[0].backgroundColor).toBe("#E0F2FE")
    expect(notifications).toBe(1)

    store.setDraft("memo:project-1-memo-1", {
      kind: "memoBackgroundColor",
      id: "project-1-memo-1",
      color: "#E0F2FE",
    })
    expect(store.getDocument()).toBe(withMemoDraft)
    expect(notifications).toBe(1)

    store.setDraft("placement:project-1-placement-1", {
      kind: "placementBorderColor",
      id: "project-1-placement-1",
      color: "#EE5165",
    })
    expect(store.getDocument().placements[0].border?.color).toBe("#EE5165")
    expect(notifications).toBe(2)

    store.setDraft("memo:project-1-memo-1", undefined)
    expect(store.getDocument().memos[0].backgroundColor).toBe("#FFFFFF")
    expect(store.getDocument().placements[0].border?.color).toBe("#EE5165")
    expect(notifications).toBe(3)

    store.clearDrafts()
    expect(store.getDocument()).toBe(initial)
    expect(notifications).toBe(4)

    store.clearDrafts()
    expect(notifications).toBe(4)
  })

  it("ignores older revisions for the same project", () => {
    const rev5 = createProjectDocument("project-1", 5, { x: 240, y: 160 })
    const store = createOptimisticStore(rev5)
    let notifications = 0
    store.subscribe(() => {
      notifications += 1
    })

    const staleRev3 = createProjectDocument("project-1", 3, { x: 10, y: 15 })
    store.setLoadedDocument(staleRev3)

    expect(store.getDocument()).toBe(rev5)
    expect(store.getDocument().placements[0]).toMatchObject({ x: 240, y: 160 })
    expect(notifications).toBe(0)
  })

  it("clears pending mutations and transient drafts when switching to another project", () => {
    const projectA = createProjectDocument("project-a", 3, { x: 30, y: 40 })
    const store = createOptimisticStore(projectA)

    store.beginMutation({
      kind: "updatePlacement",
      id: "project-a-placement-1",
      change: { kind: "position", x: 500, y: 600 },
    })
    store.setDraft("memo:project-a-memo-1", {
      kind: "memoBackgroundColor",
      id: "project-a-memo-1",
      color: "#FCE7F3",
    })

    const projectB = createProjectDocument("project-b", 1, { x: 12, y: 18 })
    store.setLoadedDocument(projectB)

    expect(store.getDocument()).toBe(projectB)
    expect(store.getDocument().project.id).toBe("project-b")
    expect(store.getDocument().placements[0]).toMatchObject({ x: 12, y: 18 })
    expect(store.getDocument().memos[0].backgroundColor).toBe("#FFFFFF")

    const projectAReloaded = createProjectDocument("project-a", 3, { x: 30, y: 40 })
    store.setLoadedDocument(projectAReloaded)
    expect(store.getDocument()).toBe(projectAReloaded)
    expect(store.getDocument().placements[0]).toMatchObject({ x: 30, y: 40 })
    expect(store.getDocument().memos[0].backgroundColor).toBe("#FFFFFF")
  })

  it("caches stable document references for useSyncExternalStore and respects unsubscribe", () => {
    const initial = createProjectDocument("project-1", 1, { x: 20, y: 30 })
    const store = createOptimisticStore(initial)
    let notifications = 0
    const unsubscribe = store.subscribe(() => {
      notifications += 1
    })

    expect(Object.is(store.getDocument(), store.getDocument())).toBe(true)

    const snapshotBeforeNoOp = store.getDocument()
    store.setLoadedDocument(initial)
    store.rollbackMutation(Symbol("unknown"))
    store.commitMutation(Symbol("unknown"))
    expect(Object.is(store.getDocument(), snapshotBeforeNoOp)).toBe(true)
    expect(notifications).toBe(0)

    store.beginMutation({
      kind: "updatePlacement",
      id: "project-1-placement-1",
      change: { kind: "position", x: 90, y: 95 },
    })
    const snapshotAfterMutation = store.getDocument()
    expect(Object.is(store.getDocument(), snapshotAfterMutation)).toBe(true)
    expect(notifications).toBe(1)

    unsubscribe()
    store.beginMutation({
      kind: "updatePlacement",
      id: "project-1-placement-1",
      change: { kind: "position", x: 120, y: 130 },
    })
    expect(notifications).toBe(1)
    expect(store.getDocument().placements[0]).toMatchObject({ x: 120, y: 130 })
  })
})
