export function respondToWorkerRequest<Request, Result>(run: (request: Request) => Promise<Result>) {
  self.addEventListener("message", async ({ data }: MessageEvent<Request>) => {
    try {
      self.postMessage(await run(data))
    } catch {
      self.postMessage(null)
    }
  }, { once: true })
}
