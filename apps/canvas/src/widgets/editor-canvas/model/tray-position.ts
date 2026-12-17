import type { Rect, Size } from "@/entities/project"

import type { Viewport } from "./viewport"

export type TrayObstacles = {
  topBarBottom?: number
  bottomDockTop?: number
  rightPanelLeft?: number
}

export type TraySafeArea = {
  left: number
  right: number
  top: number
  bottom: number
}

export type TrayPlacement = "below" | "above" | "clamped"

export type TrayPositionInput = {
  targetRect: Rect
  targetTopBoundary: number
  targetBottomBoundary: number
  view: Viewport
  stageSize: Size
  traySize: Size
  obstacles?: TrayObstacles
  edgeGap?: number
  trayGap?: number
}

export type TrayPositionResult = {
  left: number
  top: number
  placement: TrayPlacement
}

export const defaultTrayEdgeGap = 16
export const defaultTrayGap = 12

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value))
}

function roundCoordinate(value: number): number {
  const rounded = Math.round(value)
  return rounded === 0 ? 0 : rounded
}

export function computeTraySafeArea(
  stageSize: Size,
  obstacles?: TrayObstacles,
  edgeGap: number = defaultTrayEdgeGap,
  trayGap: number = defaultTrayGap,
): TraySafeArea {
  const rightLimit = obstacles?.rightPanelLeft !== undefined ? (obstacles.rightPanelLeft - trayGap) : Infinity
  const topLimit = obstacles?.topBarBottom !== undefined ? (obstacles.topBarBottom + trayGap) : 0
  const bottomLimit = obstacles?.bottomDockTop !== undefined ? (obstacles.bottomDockTop - trayGap) : Infinity

  return {
    left: edgeGap,
    right: Math.min(stageSize.width - edgeGap, rightLimit),
    top: Math.max(edgeGap, topLimit),
    bottom: Math.min(stageSize.height - edgeGap, bottomLimit),
  }
}

export function computeObjectTrayPosition(input: TrayPositionInput): TrayPositionResult {
  const edgeGap = input.edgeGap ?? defaultTrayEdgeGap
  const trayGap = input.trayGap ?? defaultTrayGap
  const safeArea = computeTraySafeArea(input.stageSize, input.obstacles, edgeGap, trayGap)

  const targetCenterWorldX = input.targetRect.x + (input.targetRect.width / 2)
  const centerX = input.view.x + (targetCenterWorldX * input.view.scale)
  const halfWidth = input.traySize.width / 2
  const minLeft = safeArea.left
  const maxLeft = Math.max(safeArea.left, safeArea.right - input.traySize.width)
  const left = roundCoordinate(clamp(centerX - halfWidth, minLeft, maxLeft))

  const belowAnchorY = input.view.y + (input.targetBottomBoundary * input.view.scale)
  const belowTop = belowAnchorY + trayGap
  const belowBottom = belowTop + input.traySize.height
  if ((belowTop >= safeArea.top) && (belowBottom <= safeArea.bottom)) {
    return {
      left,
      top: roundCoordinate(belowTop),
      placement: "below",
    }
  }

  const aboveAnchorY = input.view.y + (input.targetTopBoundary * input.view.scale)
  const aboveOffset = aboveAnchorY - trayGap
  const aboveTop = aboveOffset - input.traySize.height
  const aboveBottom = aboveTop + input.traySize.height
  if ((aboveTop >= safeArea.top) && (aboveBottom <= safeArea.bottom)) {
    return {
      left,
      top: roundCoordinate(aboveTop),
      placement: "above",
    }
  }

  const minTop = safeArea.top
  const maxTop = Math.max(safeArea.top, safeArea.bottom - input.traySize.height)
  const top = roundCoordinate(clamp(belowTop, minTop, maxTop))

  return {
    left,
    top,
    placement: "clamped",
  }
}
