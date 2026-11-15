import { applyPlacementGeometry, attachMemo, maximumQuality, placeOriginal, validateAsset, validateImageName, validatePlacementGeometry, validateQuality, type Asset, type PlacementGeometry } from "@/entities/project"

import type { createCommitEdit } from "./commit-edit"
import { deletePlacementRecords, keyPrefix } from "./placement-records"

export function placementStorage(commitEdit: ReturnType<typeof createCommitEdit>) {
  return {
    async addImage(projectId: string, asset: Asset, memoVisible: boolean) {
      validateAsset(asset, projectId)
      await commitEdit(projectId, async (tx) => {
        const placements = tx.objectStore("placements")
        const previous = await placements.index("projectOrder").openCursor(keyPrefix(projectId), "prev")
        await tx.objectStore("assets").add(asset)
        const placement = placeOriginal(asset, previous?.value.zIndex, maximumQuality)
        await placements.add(placement)
        const memo = attachMemo(crypto.randomUUID(), placement)
        await tx.objectStore("memos").add(memoVisible ? memo : { ...memo, hidden: true })
        return true
      })
    },

    async renameImage(projectId: string, assetId: string, name: string) {
      const nextName = validateImageName(name)
      await commitEdit(projectId, async (tx) => {
        const assets = tx.objectStore("assets")
        const asset = await assets.get([projectId, assetId])
        if (!asset) throw new Error("Image no longer exists")
        if (asset.name === nextName) return false
        await assets.put({ ...asset, name: nextName })
        return true
      })
    },

    async updateQuality(projectId: string, placementId: string, quality: number) {
      validateQuality(quality)
      await commitEdit(projectId, async (tx) => {
        const placements = tx.objectStore("placements")
        const placement = await placements.get(placementId)
        if (placement?.projectId !== projectId) throw new Error("Placement no longer exists")
        if (placement.quality === quality) return false
        await placements.put({ ...placement, quality })
        return true
      })
    },

    async updatePlacement(projectId: string, placementId: string, change: PlacementGeometry) {
      return commitEdit(projectId, async (tx) => {
        const placements = tx.objectStore("placements")
        const placement = await placements.get(placementId)
        if (placement?.projectId !== projectId) throw new Error("Placement no longer exists")
        const asset = await tx.objectStore("assets").get([projectId, placement.assetId])
        if (!asset) throw new Error("Invalid placement reference")

        const next = applyPlacementGeometry(placement, change)
        validatePlacementGeometry(next, asset)
        await placements.put(next)
        return true
      })
    },

    async deletePlacement(projectId: string, placementId: string) {
      const revision = await commitEdit(projectId, async (tx) => {
        const placements = tx.objectStore("placements")
        const placement = await placements.get(placementId)
        if (placement?.projectId !== projectId) return false

        const assetKey: [string, string] = [projectId, placement.assetId]
        await deletePlacementRecords(tx, placementId)
        if (await placements.index("asset").count(assetKey) === 0) {
          await tx.objectStore("assets").delete(assetKey)
        }
        return true
      }, "skip")
      return revision !== undefined
    },
  }
}
