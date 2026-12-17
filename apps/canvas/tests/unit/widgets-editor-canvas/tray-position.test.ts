import { describe, expect, test } from "vitest"

import { badgeGap, badgeHeight } from "@/entities/project"
import {
  computeObjectTrayPosition,
  computeTraySafeArea,
  defaultTrayEdgeGap,
  defaultTrayGap,
  type TrayObstacles,
} from "@/widgets/editor-canvas"

describe("computeObjectTrayPosition", () => {
  test("places the tray centered below a centered target with the default tray gap", () => {
    const stageSize = { width: 1440, height: 900 }
    const obstacles: TrayObstacles = { topBarBottom: 56, bottomDockTop: 836 }
    const safeArea = computeTraySafeArea(stageSize, obstacles)
    const view = { x: 0, y: 0, scale: 1 }
    const targetRect = { x: 600, y: 340, width: 240, height: 180 }
    const targetBottom = targetRect.y + targetRect.height
    const traySize = { width: 220, height: 40 }

    const result = computeObjectTrayPosition({
      targetRect,
      targetTopBoundary: targetRect.y,
      targetBottomBoundary: targetBottom,
      view,
      stageSize,
      traySize,
      obstacles,
    })

    const targetCenterX = targetRect.x + (targetRect.width / 2)
    const expectedLeft = targetCenterX - (traySize.width / 2)
    const expectedTop = targetBottom + defaultTrayGap

    expect(defaultTrayGap).toBeGreaterThan(0)
    expect(defaultTrayEdgeGap).toBeGreaterThan(0)
    expect(safeArea).toEqual({
      left: defaultTrayEdgeGap,
      top: 56 + defaultTrayGap,
      right: stageSize.width - defaultTrayEdgeGap,
      bottom: 836 - defaultTrayGap,
    })
    expect(result).toEqual({
      left: expectedLeft,
      top: expectedTop,
      placement: "below",
    })
  })

  test("shifts the tray left to avoid an open right detail panel", () => {
    const stageSize = { width: 1440, height: 900 }
    const rightPanelLeft = 1120
    const obstacles: TrayObstacles = { topBarBottom: 56, bottomDockTop: 836, rightPanelLeft }
    const safeArea = computeTraySafeArea(stageSize, obstacles)
    const view = { x: 0, y: 0, scale: 1 }
    const targetRect = { x: 960, y: 320, width: 140, height: 120 }
    const targetBottom = targetRect.y + targetRect.height
    const traySize = { width: 240, height: 40 }

    const result = computeObjectTrayPosition({
      targetRect,
      targetTopBoundary: targetRect.y,
      targetBottomBoundary: targetBottom,
      view,
      stageSize,
      traySize,
      obstacles,
    })

    const rightLimit = rightPanelLeft - defaultTrayGap

    expect(safeArea.right).toBe(rightLimit)
    expect(result.placement).toBe("below")
    expect(result.left + traySize.width).toBeLessThanOrEqual(rightLimit)
    expect(result.left).toBe(rightLimit - traySize.width)
    expect(result.top).toBe(targetBottom + defaultTrayGap)
  })

  test("restores the tray to centered below when the right detail panel closes", () => {
    const stageSize = { width: 1440, height: 900 }
    const view = { x: 0, y: 0, scale: 1 }
    const targetRect = { x: 960, y: 320, width: 140, height: 120 }
    const targetBottom = targetRect.y + targetRect.height
    const traySize = { width: 240, height: 40 }

    const openResult = computeObjectTrayPosition({
      targetRect,
      targetTopBoundary: targetRect.y,
      targetBottomBoundary: targetBottom,
      view,
      stageSize,
      traySize,
      obstacles: { topBarBottom: 56, bottomDockTop: 836, rightPanelLeft: 1120 },
    })
    const closedResult = computeObjectTrayPosition({
      targetRect,
      targetTopBoundary: targetRect.y,
      targetBottomBoundary: targetBottom,
      view,
      stageSize,
      traySize,
      obstacles: { topBarBottom: 56, bottomDockTop: 836 },
    })

    const targetCenterX = targetRect.x + (targetRect.width / 2)
    const expectedCenteredLeft = targetCenterX - (traySize.width / 2)

    expect(closedResult).toEqual({
      left: expectedCenteredLeft,
      top: targetBottom + defaultTrayGap,
      placement: "below",
    })
    expect(closedResult.left).toBeGreaterThan(openResult.left)
  })

  test("places the tray above the top badge when bottom space near the dock is insufficient", () => {
    const stageSize = { width: 1440, height: 900 }
    const obstacles: TrayObstacles = { topBarBottom: 56, bottomDockTop: 836 }
    const view = { x: 0, y: 0, scale: 1 }
    const targetRect = { x: 560, y: 660, width: 220, height: 150 }
    const badgeOffset = badgeGap + badgeHeight
    const targetTopBoundary = targetRect.y - badgeOffset
    const targetBottom = targetRect.y + targetRect.height
    const traySize = { width: 220, height: 40 }

    const result = computeObjectTrayPosition({
      targetRect,
      targetTopBoundary,
      targetBottomBoundary: targetBottom,
      view,
      stageSize,
      traySize,
      obstacles,
    })

    const targetCenterX = targetRect.x + (targetRect.width / 2)
    const screenTopBoundary = (targetTopBoundary * view.scale) + view.y
    const expectedLeft = targetCenterX - (traySize.width / 2)
    const expectedTop = (screenTopBoundary - defaultTrayGap) - traySize.height

    expect(result).toEqual({
      left: expectedLeft,
      top: expectedTop,
      placement: "above",
    })
    expect(result.top + traySize.height).toBeLessThanOrEqual(screenTopBoundary - defaultTrayGap)
  })

  test("clamps the tray inside the vertical safe area when neither below nor above fits", () => {
    const badgeOffset = badgeGap + badgeHeight
    const traySize = { width: 220, height: 40 }

    const zoomedStage = { width: 1440, height: 900 }
    const zoomedObstacles: TrayObstacles = { topBarBottom: 56, bottomDockTop: 836 }
    const zoomedSafeArea = computeTraySafeArea(zoomedStage, zoomedObstacles)
    const zoomedTarget = { x: 100, y: 50, width: 300, height: 320 }
    const zoomedResult = computeObjectTrayPosition({
      targetRect: zoomedTarget,
      targetTopBoundary: zoomedTarget.y - badgeOffset,
      targetBottomBoundary: zoomedTarget.y + zoomedTarget.height,
      view: { x: 100, y: -120, scale: 3 },
      stageSize: zoomedStage,
      traySize,
      obstacles: zoomedObstacles,
    })

    expect(zoomedResult.placement).toBe("clamped")
    expect(zoomedResult.top).toBeGreaterThanOrEqual(zoomedSafeArea.top)
    expect(zoomedResult.top).toBeLessThanOrEqual(zoomedSafeArea.bottom - traySize.height)

    const shortStage = { width: 1200, height: 320 }
    const shortObstacles: TrayObstacles = { topBarBottom: 56, bottomDockTop: 260 }
    const shortSafeArea = computeTraySafeArea(shortStage, shortObstacles)
    const shortTarget = { x: 460, y: 90, width: 200, height: 140 }
    const shortResult = computeObjectTrayPosition({
      targetRect: shortTarget,
      targetTopBoundary: shortTarget.y - badgeOffset,
      targetBottomBoundary: shortTarget.y + shortTarget.height,
      view: { x: 0, y: 0, scale: 1 },
      stageSize: shortStage,
      traySize,
      obstacles: shortObstacles,
    })

    expect(shortResult.placement).toBe("clamped")
    expect(shortResult.top).toBeGreaterThanOrEqual(shortSafeArea.top)
    expect(shortResult.top).toBeLessThanOrEqual(shortSafeArea.bottom - traySize.height)
  })

  test("clamps horizontally using the actual tray width for narrow memo trays and wide group trays", () => {
    const stageSize = { width: 1440, height: 900 }
    const obstacles: TrayObstacles = { topBarBottom: 56, bottomDockTop: 836, rightPanelLeft: 1120 }
    const safeArea = computeTraySafeArea(stageSize, obstacles)
    const view = { x: 0, y: 0, scale: 1 }
    const memoTraySize = { width: 180, height: 40 }
    const groupTraySize = { width: 280, height: 40 }

    const leftTarget = { x: 60, y: 300, width: 120, height: 120 }
    const leftMemoResult = computeObjectTrayPosition({
      targetRect: leftTarget,
      targetTopBoundary: leftTarget.y,
      targetBottomBoundary: leftTarget.y + leftTarget.height,
      view,
      stageSize,
      traySize: memoTraySize,
      obstacles,
    })
    const leftGroupResult = computeObjectTrayPosition({
      targetRect: leftTarget,
      targetTopBoundary: leftTarget.y,
      targetBottomBoundary: leftTarget.y + leftTarget.height,
      view,
      stageSize,
      traySize: groupTraySize,
      obstacles,
    })

    const leftCenterX = leftTarget.x + (leftTarget.width / 2)
    expect(leftMemoResult.left).toBe(leftCenterX - (memoTraySize.width / 2))
    expect(leftGroupResult.left).toBe(safeArea.left)
    expect(leftMemoResult.left).toBeGreaterThanOrEqual(safeArea.left)
    expect(leftGroupResult.left + groupTraySize.width).toBeLessThanOrEqual(safeArea.right)

    const rightTarget = { x: 940, y: 300, width: 120, height: 120 }
    const rightMemoResult = computeObjectTrayPosition({
      targetRect: rightTarget,
      targetTopBoundary: rightTarget.y,
      targetBottomBoundary: rightTarget.y + rightTarget.height,
      view,
      stageSize,
      traySize: memoTraySize,
      obstacles,
    })
    const rightGroupResult = computeObjectTrayPosition({
      targetRect: rightTarget,
      targetTopBoundary: rightTarget.y,
      targetBottomBoundary: rightTarget.y + rightTarget.height,
      view,
      stageSize,
      traySize: groupTraySize,
      obstacles,
    })

    const rightCenterX = rightTarget.x + (rightTarget.width / 2)
    expect(rightMemoResult.left).toBe(rightCenterX - (memoTraySize.width / 2))
    expect(rightMemoResult.left + memoTraySize.width).toBeLessThanOrEqual(safeArea.right)
    expect(rightGroupResult.left).toBe(safeArea.right - groupTraySize.width)
    expect(rightGroupResult.left + groupTraySize.width).toBe(safeArea.right)
  })

  test("transforms world target and badge boundaries into screen coordinates under zoom and pan", () => {
    const stageSize = { width: 1440, height: 900 }
    const obstacles: TrayObstacles = { topBarBottom: 56, bottomDockTop: 836 }
    const view = { x: 120, y: -60, scale: 1.5 }
    const traySize = { width: 220, height: 40 }
    const badgeOffset = badgeGap + badgeHeight

    const belowTarget = { x: 200, y: 180, width: 160, height: 120 }
    const belowResult = computeObjectTrayPosition({
      targetRect: belowTarget,
      targetTopBoundary: belowTarget.y - badgeOffset,
      targetBottomBoundary: belowTarget.y + belowTarget.height,
      view,
      stageSize,
      traySize,
      obstacles,
    })

    const worldCenterX = belowTarget.x + (belowTarget.width / 2)
    const screenCenterX = (worldCenterX * view.scale) + view.x
    const worldBottomY = belowTarget.y + belowTarget.height
    const screenBottomY = (worldBottomY * view.scale) + view.y

    expect(belowResult).toEqual({
      left: screenCenterX - (traySize.width / 2),
      top: screenBottomY + defaultTrayGap,
      placement: "below",
    })

    const aboveTarget = { x: 200, y: 460, width: 160, height: 120 }
    const aboveTopBoundary = aboveTarget.y - badgeOffset
    const aboveResult = computeObjectTrayPosition({
      targetRect: aboveTarget,
      targetTopBoundary: aboveTopBoundary,
      targetBottomBoundary: aboveTarget.y + aboveTarget.height,
      view,
      stageSize,
      traySize,
      obstacles,
    })

    const screenTopBoundary = (aboveTopBoundary * view.scale) + view.y
    const expectedAboveTop = (screenTopBoundary - defaultTrayGap) - traySize.height

    expect(aboveResult).toEqual({
      left: screenCenterX - (traySize.width / 2),
      top: expectedAboveTop,
      placement: "above",
    })
  })
})
