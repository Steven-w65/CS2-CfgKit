import { defineConfig, type Plugin } from 'vite'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const codeSplitting = {
  includeDependenciesRecursively: false,
  groups: [
    {
      name: 'editor-icons',
      test: /[/\\]icons[/\\](?:chevron-(?:right|down|up)|file-code-corner|info|triangle(?:-alert|-exclamation-point)|search|arrow-left)\.m?js$/,
    },
    { name: 'console-catalog', test: /[/\\]console-index\.json$/ },
  ],
}
// Build the module worker as another entry in the same graph so it reuses
// the exact hashed catalog and parser modules fetched by the editor.
function importWorker(): Plugin {
  const id = 'virtual:cfgkit-import-worker'
  return {
    name: 'cfgkit-import-worker',
    enforce: 'pre',
    apply: 'build',
    resolveId(source) {
      if (source === './import.worker.ts?worker&url') return id
    },
    load(source) {
      if (source !== id) return
      const ref = this.emitFile({
        type: 'chunk',
        id: fileURLToPath(new URL('./src/pages/import.worker.ts', import.meta.url)),
        name: 'import.worker',
      })
      return 'export default import.meta.ROLLUP_FILE_URL_' + ref
    },
  }
}
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), importWorker()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting,
      },
    },
  },
})
