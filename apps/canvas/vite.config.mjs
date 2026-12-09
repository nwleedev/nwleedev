import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

const localPort = 5173
const localServer = { host: "127.0.0.1", port: localPort, strictPort: true }

const fixedLocalPort = {
  name: "canvas-fixed-local-port",
  configResolved({ command, server, preview }) {
    if (command !== "serve") return
    for (const options of [server, preview]) {
      if (options.port !== localPort || !options.strictPort) {
        throw new Error(`Canvas must use port ${localPort} without automatic fallback.`)
      }
    }
  },
}

export default defineConfig({
  plugins: [react(), fixedLocalPort],
  server: localServer,
  preview: localServer,
  resolve: { tsconfigPaths: true },
})
