export type Subscription = {
  unsubscribe: () => void
}

export function observeSize(
  element: Element,
  onResize: (entry: ResizeObserverEntry) => void,
  box?: ResizeObserverBoxOptions,
): Subscription {
  let subscribed = true
  const observer = new ResizeObserver(([entry]) => {
    if (subscribed && entry) onResize(entry)
  })
  observer.observe(element, { box })

  return {
    unsubscribe() {
      if (!subscribed) return
      subscribed = false
      observer.disconnect()
    },
  }
}
