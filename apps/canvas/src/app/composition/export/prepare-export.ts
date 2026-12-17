import type { ExportRequest, ExportResult, RenderExport } from "@/features/export-image"

import { requestWorker } from "@/shared/worker"
import ExportWorker from "./export-worker?worker&inline"

const idleTerminateDelay = 30_000

type WorkerResponse =
  | { requestId: number; result: ExportResult }
  | { requestId: number; failed: true }

type PendingExport = {
  requestId: number
  request: ExportRequest
  resolve: (result: ExportResult) => void
  reject: (reason: unknown) => void
  attach: (target: Worker) => void
  cleanup: () => void
}

function decode(value: unknown): ExportResult | undefined {
  if (!value || (typeof value !== "object")) return undefined
  if (!("clippedMemo" in value) || (typeof value.clippedMemo !== "boolean")) return undefined
  if (!("blob" in value) || !(value.blob instanceof Blob)) return undefined
  return { blob: value.blob, clippedMemo: value.clippedMemo }
}

function decodeResponse(value: unknown): WorkerResponse | undefined {
  if (!value || (typeof value !== "object")) return undefined
  if (!("requestId" in value) || (typeof value.requestId !== "number")) return undefined
  if (("failed" in value) && (value.failed === true)) {
    return { requestId: value.requestId, failed: true }
  }
  const flatResult = decode(value)
  if (flatResult) {
    return { requestId: value.requestId, result: flatResult }
  }
  if (!("result" in value)) return undefined
  const nestedResult = decode(value.result)
  if (!nestedResult) return undefined
  return { requestId: value.requestId, result: nestedResult }
}

function createExportWorkerPool(): RenderExport {
  let worker: Worker | undefined
  let idleTimer: ReturnType<typeof setTimeout> | undefined
  let nextRequestId = 1
  const pending = new Map<number, PendingExport>()

  function clearIdleTimer() {
    if (idleTimer === undefined) return
    clearTimeout(idleTimer)
    idleTimer = undefined
  }

  function disposeWorker() {
    clearIdleTimer()
    if (!worker) return
    const current = worker
    worker = undefined
    current.terminate()
  }

  function scheduleIdleTermination() {
    clearIdleTimer()
    if (!worker || (pending.size > 0)) return
    idleTimer = setTimeout(() => {
      idleTimer = undefined
      if (pending.size > 0) return
      disposeWorker()
    }, idleTerminateDelay)
  }

  function failAllPending(error: Error) {
    const entries = Array.from(pending.values())
    pending.clear()
    for (const entry of entries) {
      entry.cleanup()
      entry.reject(error)
    }
  }

  function ensureWorker() {
    clearIdleTimer()
    if (worker) return worker
    const created = new ExportWorker()
    const handleFailure = () => {
      if (worker !== created) return
      disposeWorker()
      failAllPending(new Error("Worker request failed"))
    }
    created.addEventListener("error", handleFailure)
    created.addEventListener("messageerror", handleFailure)
    worker = created
    return created
  }

  function recycleWorkerAfterAbort() {
    disposeWorker()
    if (pending.size === 0) return
    const replacement = ensureWorker()
    for (const entry of Array.from(pending.values())) {
      try {
        entry.attach(replacement)
        replacement.postMessage({ requestId: entry.requestId, request: entry.request })
      } catch (error) {
        pending.delete(entry.requestId)
        entry.cleanup()
        entry.reject(error)
      }
    }
    scheduleIdleTermination()
  }

  return (request, signal) => {
    if (signal.aborted) return Promise.reject(signal.reason)
    const requestId = nextRequestId
    nextRequestId += 1

    return new Promise<ExportResult>((resolve, reject) => {
      let boundWorker: Worker | undefined
      const handleMessage = ({ data }: MessageEvent<unknown>) => {
        if (!pending.has(requestId)) return
        if (data === null) {
          pending.delete(requestId)
          cleanup()
          scheduleIdleTermination()
          reject(new Error("Worker request failed"))
          return
        }
        const response = decodeResponse(data)
        if (!response) {
          disposeWorker()
          failAllPending(new Error("Worker request failed"))
          return
        }
        if (response.requestId !== requestId) return
        pending.delete(requestId)
        cleanup()
        if ("failed" in response) {
          reject(new Error("Worker request failed"))
        } else {
          resolve(response.result)
        }
        scheduleIdleTermination()
      }
      const handleAbort = () => {
        const entry = pending.get(requestId)
        if (!entry) return
        pending.delete(requestId)
        entry.cleanup()
        recycleWorkerAfterAbort()
        reject(signal.reason)
      }
      const detachWorker = () => {
        if (!boundWorker) return
        boundWorker.removeEventListener("message", handleMessage)
        boundWorker = undefined
      }
      const attach = (target: Worker) => {
        detachWorker()
        boundWorker = target
        target.addEventListener("message", handleMessage)
      }
      const cleanup = () => {
        detachWorker()
        signal.removeEventListener("abort", handleAbort)
      }
      pending.set(requestId, { requestId, request, resolve, reject, attach, cleanup })
      signal.addEventListener("abort", handleAbort, { once: true })
      try {
        const activeWorker = ensureWorker()
        attach(activeWorker)
        activeWorker.postMessage({ requestId, request })
      } catch (error) {
        pending.delete(requestId)
        cleanup()
        scheduleIdleTermination()
        reject(error)
      }
    })
  }
}

const previewPool = createExportWorkerPool()
const finalPool = createExportWorkerPool()

export const prepareExport: RenderExport = (request, signal) => (
  request.previewOnly ? previewPool(request, signal) : finalPool(request, signal)
)

export function prepareThumbnail(request: ExportRequest, scale: number, signal: AbortSignal) {
  return requestWorker(() => new ExportWorker(), { request, scale }, decode, signal)
}
