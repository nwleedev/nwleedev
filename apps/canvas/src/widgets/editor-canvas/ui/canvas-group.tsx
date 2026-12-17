import { memo, useCallback } from "react"
import { Group, Rect, Text } from "react-konva"

import {
  badgePaddingX,
  borderOutsetRect,
  effectiveWorldStroke,
  groupContentBounds,
  outsideBadgeRect,
  resolveBorderStyle,
  resolveGroupBadgeLabel,
  type Asset,
  type BorderStyle,
  type ImageGroup,
  type Placement,
} from "@/entities/project"

import { CanvasAsset } from "./canvas-asset"
import type { CanvasPaint } from "./canvas-paint"

const badgeFontSize = 11.5

export type CanvasGroupProps = {
  group: ImageGroup
  groupOrder: number
  members: readonly Placement[]
  assets: ReadonlyMap<string, Asset>
  paint: CanvasPaint
  cameraScale: number
  pixelRatio: number
  onDblClickPlacement?: (placementId: string) => void
}

type GroupMemberAssetProps = {
  asset: Asset
  placement: Placement
  paint: CanvasPaint
  cameraScale: number
  pixelRatio: number
  onDblClickPlacement?: (placementId: string) => void
}

function sameBorder(previous: BorderStyle | undefined, next: BorderStyle | undefined) {
  if (previous === next) return true
  const left = resolveBorderStyle(previous)
  const right = resolveBorderStyle(next)
  const sameShape = (left.enabled === right.enabled) && (left.width === right.width)
  return sameShape && (left.color === right.color)
}

function resolveEffectiveStroke(
  border: BorderStyle | undefined,
  cameraScale: number,
  pixelRatio: number,
): number {
  const resolved = resolveBorderStyle(border)
  return resolved.enabled ? effectiveWorldStroke(resolved.width, cameraScale, pixelRatio) : 0
}

function sameCanvasGroup(previous: CanvasGroupProps, next: CanvasGroupProps) {
  if ((previous.groupOrder !== next.groupOrder) || (previous.paint !== next.paint)) return false
  if (previous.onDblClickPlacement !== next.onDblClickPlacement) return false
  if ((previous.group.id !== next.group.id) || (previous.group.label !== next.group.label)) return false
  if ((previous.group.order !== next.group.order) || (previous.group.zIndex !== next.group.zIndex)) return false
  if (!sameBorder(previous.group.border, next.group.border)) return false
  const previousGroupStroke = resolveEffectiveStroke(previous.group.border, previous.cameraScale, previous.pixelRatio)
  const nextGroupStroke = resolveEffectiveStroke(next.group.border, next.cameraScale, next.pixelRatio)
  if (previousGroupStroke !== nextGroupStroke) return false
  if (previous.members.length !== next.members.length) return false
  const scaleChanged = (previous.cameraScale !== next.cameraScale) || (previous.pixelRatio !== next.pixelRatio)
  for (let index = 0; index < next.members.length; index += 1) {
    const previousMember = previous.members[index]
    const nextMember = next.members[index]
    if (previousMember !== nextMember) return false
    if (previous.assets.get(previousMember.assetId) !== next.assets.get(nextMember.assetId)) return false
    if (scaleChanged) {
      const previousMemberStroke = resolveEffectiveStroke(previousMember.border, previous.cameraScale, previous.pixelRatio)
      const nextMemberStroke = resolveEffectiveStroke(nextMember.border, next.cameraScale, next.pixelRatio)
      if (previousMemberStroke !== nextMemberStroke) return false
    }
  }
  return true
}

function GroupMemberAsset({
  asset,
  placement,
  paint,
  cameraScale,
  pixelRatio,
  onDblClickPlacement,
}: GroupMemberAssetProps) {
  const handleDblClick = useCallback(() => {
    onDblClickPlacement?.(placement.id)
  }, [onDblClickPlacement, placement.id])

  return (
    <CanvasAsset
      asset={asset}
      placement={placement}
      paint={paint}
      cameraScale={cameraScale}
      pixelRatio={pixelRatio}
      onDblClick={onDblClickPlacement ? handleDblClick : undefined}
    />
  )
}

export const CanvasGroup = memo(function CanvasGroup({
  group,
  groupOrder,
  members,
  assets,
  paint,
  cameraScale,
  pixelRatio,
  onDblClickPlacement,
}: CanvasGroupProps) {
  const bounds = groupContentBounds(members)
  if (!bounds) return null

  const sortedMembers = [...members].sort((left, right) => left.zIndex - right.zIndex)
  const border = resolveBorderStyle(group.border)
  const effectiveStroke = border.enabled ? effectiveWorldStroke(border.width, cameraScale, pixelRatio) : 0
  const outset = border.enabled ? borderOutsetRect(bounds, effectiveStroke) : undefined
  const badgeText = resolveGroupBadgeLabel({ label: group.label, order: groupOrder })
  const badgeRect = outsideBadgeRect(bounds, badgeText)
  const badgeTextWidth = Math.max(0, badgeRect.width - (badgePaddingX * 2))

  return (
    <Group name="image-group" id={group.id}>
      {outset && (
        <Rect
          listening={false}
          x={outset.x}
          y={outset.y}
          width={outset.width}
          height={outset.height}
          fillEnabled={false}
          stroke={border.color}
          strokeWidth={effectiveStroke}
          strokeScaleEnabled={true}
        />
      )}
      {sortedMembers.map((member) => {
        const asset = assets.get(member.assetId)
        if (!asset) return null
        return (
          <GroupMemberAsset
            key={`${member.id}:${asset.id}`}
            asset={asset}
            placement={member}
            paint={paint}
            cameraScale={cameraScale}
            pixelRatio={pixelRatio}
            onDblClickPlacement={onDblClickPlacement}
          />
        )
      })}
      <Rect
        listening={false}
        x={badgeRect.x}
        y={badgeRect.y}
        width={badgeRect.width}
        height={badgeRect.height}
        fill={paint.groupBadgeSurface}
        stroke={paint.groupBadgeBorder}
        strokeWidth={1}
        strokeScaleEnabled={false}
        cornerRadius={0}
      />
      <Text
        listening={false}
        x={badgeRect.x + badgePaddingX}
        y={badgeRect.y}
        width={badgeTextWidth}
        height={badgeRect.height}
        text={badgeText}
        fill={paint.badgeInk}
        fontFamily={paint.memo.fontFamily}
        fontSize={badgeFontSize}
        fontStyle="600"
        verticalAlign="middle"
        ellipsis={true}
        wrap="none"
      />
    </Group>
  )
}, sameCanvasGroup)
