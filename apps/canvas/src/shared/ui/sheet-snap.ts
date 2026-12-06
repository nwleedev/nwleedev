import type { Subscription } from "@/shared/observe"

const snapTolerance = 1
const scrollIdleDelay = 120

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
  let gestureBeforeTouch = false
  let settleAfterTouch = false
  let gesture = false
  let idle = 0
  const supportsScrollEnd = Reflect.has(stage, "onscrollend")

  function align() {
    const position = snap === "expanded" ? expandedPosition() : resting.offsetTop
    if (!near(position)) stage.scrollTop = position
  }

  function settle() {
    if (touchActive) {
      settleAfterTouch = true
      return
    }
    if (!gesture) {
      align()
      return
    }

    gesture = false
    if (!stage.hasAttribute("data-locked") && near(0) && resting.offsetTop > snapTolerance) {
      onSnap("closed")
      return
    }
    snap = near(expandedPosition()) ? "expanded" : "resting"
    onSnap(snap)
  }

  function scheduleSettle() {
    if (supportsScrollEnd || touchActive) return
    window.clearTimeout(idle)
    idle = window.setTimeout(settle, scrollIdleDelay)
  }

  function startTouch() {
    touchActive = true
    touchStartTop = stage.scrollTop
    gestureBeforeTouch = gesture
  }

  function moveTouch(event: TouchEvent) {
    if (event.touches.length === 1) gesture = true
  }

  function endTouch(event: TouchEvent) {
    touchActive = event.touches.length > 0
    if (touchActive) return
    if (!gestureBeforeTouch && near(touchStartTop)) gesture = false
    if (settleAfterTouch) {
      settleAfterTouch = false
      settle()
    } else scheduleSettle()
  }

  function moveWheel(event: WheelEvent) {
    if (event.deltaY !== 0 && !event.ctrlKey) gesture = true
  }

  align()
  const resize = new ResizeObserver(() => {
    if (!touchActive && !gesture) align()
  })
  resize.observe(stage)
  stage.addEventListener("touchstart", startTouch, { passive: true })
  stage.addEventListener("touchmove", moveTouch, { passive: true })
  stage.addEventListener("touchend", endTouch, { passive: true })
  stage.addEventListener("touchcancel", endTouch, { passive: true })
  stage.addEventListener("wheel", moveWheel, { passive: true })
  if (supportsScrollEnd) stage.addEventListener("scrollend", settle)
  else stage.addEventListener("scroll", scheduleSettle, { passive: true })

  return {
    unsubscribe() {
      window.clearTimeout(idle)
      resize.disconnect()
      stage.removeEventListener("touchstart", startTouch)
      stage.removeEventListener("touchmove", moveTouch)
      stage.removeEventListener("touchend", endTouch)
      stage.removeEventListener("touchcancel", endTouch)
      stage.removeEventListener("wheel", moveWheel)
      stage.removeEventListener("scrollend", settle)
      stage.removeEventListener("scroll", scheduleSettle)
    },
  }
}
