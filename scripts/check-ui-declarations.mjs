// The library distributes a single declaration rollup. A relative import
// here would point consumers at files outside the published entry point.
import { readFileSync } from 'node:fs'
import ts from 'typescript'

const entry = new URL('../packages/atlas-ui/dist/atlas-ui.d.ts', import.meta.url)
const source = readFileSync(entry, 'utf8')
const { importedFiles } = ts.preProcessFile(source)
const local = importedFiles.map(file => file.fileName)
  .filter(name => /^(?:\.|\/|@\/|[a-z]:[\\/])/i.test(name))
if (local.length) {
  throw new Error('Unbundled Atlas UI declarations for ' + [...new Set(local)].join(', '))
}
