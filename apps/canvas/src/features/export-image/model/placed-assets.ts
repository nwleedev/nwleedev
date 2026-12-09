import type { Asset, Placement, ProjectDocument } from "@/entities/project"

export function mapPlacedAssets<Result>(
  { assets, placements }: Pick<ProjectDocument, "assets" | "placements">,
  map: (placement: Placement, asset: Asset) => Result,
): Result[] {
  const assetsById = new Map(assets.map((asset) => [asset.id, asset]))
  const orderedPlacements = [...placements].sort((left, right) => left.zIndex - right.zIndex)
  const result: Result[] = []

  for (const placement of orderedPlacements) {
    const asset = assetsById.get(placement.assetId)
    if (asset) result.push(map(placement, asset))
  }
  return result
}
