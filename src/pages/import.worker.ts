import { importWorkspace } from '../core/workspace'
import type { InputFile } from '../domain'

self.onmessage = (event: MessageEvent<InputFile[]>) => {
  try {
    self.postMessage({ workspace: importWorkspace(event.data) })
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) })
  }
}
