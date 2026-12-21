import type { ConsoleSnapshot } from './consoleTypes'

let loadingSnapshot: Promise<ConsoleSnapshot> | undefined

let loadedSnapshot: ConsoleSnapshot | undefined

// A reopened editor can lay out cached suggestions before the first popover measurement.
export function getLoadedConsoleSnapshot() {
  return loadedSnapshot
}

export function fetchConsoleSnapshot() {
  loadingSnapshot ??= fetch(`${import.meta.env.BASE_URL}data/console-snapshot.json`)
    .then((response) => {
      if (!response.ok) throw new Error('Failed to open console snapshot')
      return response.json() as Promise<ConsoleSnapshot>
    })
    .then((snapshot) => {
      loadedSnapshot = snapshot
      return snapshot
    })
    .catch((error) => {
      loadingSnapshot = undefined
      throw error
    })
  return loadingSnapshot
}
