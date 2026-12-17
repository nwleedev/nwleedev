import { memo } from "react"
import { Group, Image, Rect, Text } from "react-konva"

import {
  badgePaddingX,
  borderInsetRect,
  defaultOpacity,
  effectiveWorldStroke,
  outsideBadgeRect,
  resolveBorderStyle,
  resolvePlacementBadgeLabel,
  samePlacementGeometry,
  type Asset,
  type BorderStyle,
  type Placement,
} from "@/entities/project"

import { registerPhotoPaint } from "../model/photo-paint"
import { useOriginal } from "../model/use-original"
import type { CanvasPaint } from "./canvas-paint"

const badgeFontSize = 11.5

export type CanvasAssetProps = {
  asset: Asset
  placement: Placement
  paint: CanvasPaint
  cameraScale: number
  pixelRatio: number
  onDblClick?: () => void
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

function sameCanvasAsset(previous: CanvasAssetProps, next: CanvasAssetProps) {
  if ((previous.paint !== next.paint) || (previous.onDblClick !== next.onDblClick)) return false
  const { asset, placement } = next
  if ((previous.asset.id !== asset.id) || (previous.placement.id !== placement.id)) return false
  const sameOriginalWidth = previous.asset.originalWidth === asset.originalWidth
  const sameOriginalHeight = previous.asset.originalHeight === asset.originalHeight
  if ((!sameOriginalWidth) || (!sameOriginalHeight)) {
    return false
  }
  if (previous.placement.opacity !== placement.opacity) return false
  if (previous.placement.registrationOrder !== placement.registrationOrder) return false
  if ((previous.placement.zIndex !== placement.zIndex) || (previous.placement.label !== placement.label)) return false
  if (!sameBorder(previous.placement.border, placement.border)) return false
  const previousStroke = resolveEffectiveStroke(previous.placement.border, previous.cameraScale, previous.pixelRatio)
  const nextStroke = resolveEffectiveStroke(placement.border, next.cameraScale, next.pixelRatio)
  if (previousStroke !== nextStroke) return false
  return samePlacementGeometry(previous.placement, placement)
}

export const CanvasAsset = memo(function CanvasAsset({
  asset,
  placement,
  paint,
  cameraScale,
  pixelRatio,
  onDblClick,
}: CanvasAssetProps) {
  const image = useOriginal(asset)
  const opacity = (placement.opacity ?? defaultOpacity) / 100
  const localFrame = { x: 0, y: 0, width: placement.width, height: placement.height }
  const border = resolveBorderStyle(placement.border)
  const effectiveStroke = border.enabled ? effectiveWorldStroke(border.width, cameraScale, pixelRatio) : 0
  const inset = border.enabled ? borderInsetRect(localFrame, effectiveStroke) : undefined
  const showFilledBorder = Boolean(inset?.filled)
  const hasInsetSize = (inset !== undefined) && ((inset.rect.width > 0) && (inset.rect.height > 0))
  const hasVisibleStroke = (inset !== undefined) && ((!inset.filled) && (inset.strokeWidth > 0))
  const showStrokedBorder = hasVisibleStroke && hasInsetSize
  const badgeText = resolvePlacementBadgeLabel(placement)
  const badgeRect = outsideBadgeRect(localFrame, badgeText)
  const badgeTextWidth = Math.max(0, badgeRect.width - (badgePaddingX * 2))

  return (
    <Group x={placement.x} y={placement.y} name="placement" id={placement.id}>
      <Image
        ref={registerPhotoPaint}
        image={image}
        x={0}
        y={0}
        width={placement.width}
        height={placement.height}
        crop={placement.crop}
        opacity={opacity}
        onDblClick={onDblClick}
      />
      {showFilledBorder && inset && (
        <Rect
          listening={false}
          x={inset.rect.x}
          y={inset.rect.y}
          width={inset.rect.width}
          height={inset.rect.height}
          fill={border.color}
          strokeEnabled={false}
        />
      )}
      {showStrokedBorder && inset && (
        <Rect
          listening={false}
          x={inset.rect.x}
          y={inset.rect.y}
          width={inset.rect.width}
          height={inset.rect.height}
          fillEnabled={false}
          stroke={border.color}
          strokeWidth={inset.strokeWidth}
          strokeScaleEnabled={true}
        />
      )}
      <Rect
        listening={false}
        x={badgeRect.x}
        y={badgeRect.y}
        width={badgeRect.width}
        height={badgeRect.height}
        fill={paint.badgeSurface}
        stroke={paint.badgeBorder}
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
}, sameCanvasAsset)
