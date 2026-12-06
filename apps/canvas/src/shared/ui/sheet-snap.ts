import type { Subscription } from "@/shared/observe"

const snapTolerance = 1
const scrollIdleDelay = 120
const snapSpacerHeight = "--sheet-snap-spacer-height"
const snapRestingOffset = "--sheet-snap-resting-offset"

type SheetSnap = "resting" | "expanded" | "closed"

export function observeSheetSnap(
  stage: HTMLElement,
  resting: HTMLElement,
  initial: Exclude<SheetSnap, "closed">,
  onSnap: (snap: SheetSnap) => void,
): Subscription {
  const near = (position: number) => Math.abs(stage.scrollTop - position) <= snapTolerance
  const expandedPosition = () => stage.scrollHeight - stage.clientHeight
  let snap = initial
  let touchActive = false
  let touchStartTop = stage.scrollTop
  let settleAfterTouch = false
  let touchCancelled = false
  let gesture = false
  let idle = 0
  let capturedGeometry: { spacerHeight: number; restingOffset: number } | undefined
  const supportsScrollEnd = Reflect.has(stage, "onscrollend")

  function align() {
    const position = snap === "expanded" ? expandedPosition() : resting.offsetTop
    if (!near(position)) stage.scrollTop = position
  }

  function snapAtCurrentPosition(): SheetSnap | undefined {
    const atResting = near(resting.offsetTop)
    const atExpanded = near(expandedPosition())
    if (!stage.hasAttribute("data-locked") && near(0) && resting.offsetTop > snapTolerance) {
      return "closed"
    }
    if (atResting && atExpanded) return snap === "expanded" ? "expanded" : "resting"
    if (atResting) return "resting"
    if (atExpanded) return "expanded"
    return undefined
  }

  function captureSnapGeometry() {
    capturedGeometry ??= { spacerHeight: expandedPosition(), restingOffset: resting.offsetTop }
  }

  function preserveSnapGeometry() {
    if (!capturedGeometry || stage.style.getPropertyValue(snapSpacerHeight)) return
    const { spacerHeight, restingOffset } = capturedGeometry
    if (spacerHeight === expandedPosition() && restingOffset === resting.offsetTop) return
    stage.style.setProperty(snapSpacerHeight, `${spacerHeight}px`)
    stage.style.setProperty(snapRestingOffset, `${restingOffset}px`)
  }

  function releaseSnapGeometry() {
    capturedGeometry = undefined
    stage.style.removeProperty(snapSpacerHeight)
    stage.style.removeProperty(snapRestingOffset)
  }

  function clearPendingSettle() {
    window.clearTimeout(idle)
    idle = 0
    settleAfterTouch = false
  }

  function settle() {
    window.clearTimeout(idle)
    idle = 0
    if (touchActive) {
      if (gesture && snapAtCurrentPosition()) settleAfterTouch = true
      return
    }
    if (touchCancelled) {
      touchCancelled = false
      gesture = false
      releaseSnapGeometry()
      align()
      return
    }
    if (!gesture) {
      releaseSnapGeometry()
      align()
      return
    }

    const nextSnap = snapAtCurrentPosition()
    if (!nextSnap) return
    gesture = false
    if (nextSnap === "closed") {
      releaseSnapGeometry()
      onSnap("closed")
      return
    }
    snap = nextSnap
    releaseSnapGeometry()
    align()
    onSnap(snap)
  }

  function scheduleSettle() {
    if (supportsScrollEnd || touchActive) return
    window.clearTimeout(idle)
    idle = window.setTimeout(settle, scrollIdleDelay)
  }

  function startTouch() {
    clearPendingSettle()
    touchCancelled = false
    gesture = false
    touchActive = true
    touchStartTop = stage.scrollTop
    captureSnapGeometry()
  }

  function moveTouch(event: TouchEvent) {
    if (event.touches.length === 1) gesture = true
  }

  function endTouch(event: TouchEvent) {
    touchActive = event.touches.length > 0
    if (touchActive) return
    if (near(touchStartTop)) gesture = false
    if (settleAfterTouch) {
      settleAfterTouch = false
      settle()
    } else if (!gesture) {
      settle()
    } else scheduleSettle()
  }

  function cancelTouch(event: TouchEvent) {
    const settledDuringTouch = settleAfterTouch
    clearPendingSettle()
    gesture = false
    touchActive = event.touches.length > 0
    if (touchActive) return
    touchCancelled = true
    if (settledDuringTouch || near(touchStartTop)) settle()
    else scheduleSettle()
  }

  function moveWheel(event: WheelEvent) {
    if (event.deltaY !== 0 && !event.ctrlKey) {
      clearPendingSettle()
      touchCancelled = false
      gesture = true
    }
  }

  align()
  const resize = new ResizeObserver(() => {
    if (capturedGeometry) preserveSnapGeometry()
    else if (!touchActive && !touchCancelled && !gesture) align()
  })
  resize.observe(stage)
  if (stage.firstElementChild) resize.observe(stage.firstElementChild)
  stage.addEventListener("touchstart", startTouch, { passive: true })
  stage.addEventListener("touchmove", moveTouch, { passive: true })
  stage.addEventListener("touchend", endTouch, { passive: true })
  stage.addEventListener("touchcancel", cancelTouch, { passive: true })
  stage.addEventListener("wheel", moveWheel, { passive: true })
  if (supportsScrollEnd) stage.addEventListener("scrollend", settle)
  else stage.addEventListener("scroll", scheduleSettle, { passive: true })

  return {
    unsubscribe() {
      clearPendingSettle()
      resize.disconnect()
      releaseSnapGeometry()
      stage.removeEventListener("touchstart", startTouch)
      stage.removeEventListener("touchmove", moveTouch)
      stage.removeEventListener("touchend", endTouch)
      stage.removeEventListener("touchcancel", cancelTouch)
      stage.removeEventListener("wheel", moveWheel)
      stage.removeEventListener("scrollend", settle)
      stage.removeEventListener("scroll", scheduleSettle)
    },
  }
}
