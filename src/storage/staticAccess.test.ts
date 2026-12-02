// V18: static access. Production source may reach browser storage only through
// scopedStorage.ts, and no module may export a repository instance.
import { describe, expect, it } from 'vitest'

// Raw text of every TypeScript source file under src/ (Vite glob, no Node APIs).
const sources = import.meta.glob<string>('../**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true })
// Vite names files in this directory './x' and elsewhere '../dir/x'.
const srcPath = (path: string) => path.startsWith('./') ? `storage/${path.slice(2)}` : path.replace(/^\.\.\//, '')
const isTestFile = (path: string) => /\.test\.tsx?$/.test(path) || path.startsWith('test/')
const files = Object.entries(sources)
  .map(([path, text]) => ({ path: srcPath(path), text }))
  .filter((file) => !isTestFile(file.path))

describe('static storage access (M1.1 V18)', () => {
  it('scans the production source tree', () => {
    expect(files.map((file) => file.path)).toEqual(expect.arrayContaining(['storage/scopedStorage.ts', 'data/localRepository.ts', 'cloud/CloudGate.tsx', 'cloud/CloudApp.tsx', 'App.tsx', 'main.tsx']))
    expect(files.some((file) => file.path.endsWith('.test.ts') || file.path.endsWith('.test.tsx'))).toBe(false)
  })

  it('references localStorage and sessionStorage only in scopedStorage.ts', () => {
    const offenders = files.filter((file) => /\b(localStorage|sessionStorage|indexedDB)\b/.test(file.text)).map((file) => file.path)
    expect(offenders).toEqual(['storage/scopedStorage.ts'])
  })

  it('exports no repository instance and has no module-level repository construction', () => {
    for (const file of files) {
      // Factories (createXRepository) are allowed; instances are not.
      expect(file.text, file.path).not.toMatch(/export\s+(const|let|var)\s+(?!create)\w*[Rr]epository\s*[=:]/)
      // createLocalRepository( may be called only inside a function or component body.
      for (const line of file.text.split(/\r?\n/)) {
        if (/^(export\s+)?(const|let|var)\s+\w+\s*=\s*createLocalRepository\(/.test(line)) throw new Error(`Module-level repository in ${file.path}`)
      }
    }
    expect(files.find((file) => file.path === 'data/localRepository.ts')!.text).not.toMatch(/export const localRepository\b/)
  })

  it('has no remaining legacy mutator: the base storage is written only through the prefixing adapter', () => {
    const scoped = files.find((file) => file.path === 'storage/scopedStorage.ts')!.text
    expect(scoped).toMatch(/base\.setItem\(prefix \+ key, value\)/)
    expect(scoped).toMatch(/base\.removeItem\(prefix \+ key\)/)
    // M1.2 (plan §6.3 #2): the only other mutations are the entry probe's,
    // and they address only its disposable PROBE_KEY outside every scope.
    expect(scoped.match(/base\.(setItem|removeItem|clear)\([^)]*\)/g)!.sort()).toEqual([
      'base.removeItem(PROBE_KEY)', 'base.removeItem(PROBE_KEY)', 'base.removeItem(prefix + key)',
      'base.setItem(PROBE_KEY, value)', 'base.setItem(prefix + key, value)',
    ])
    expect(scoped).toMatch(/export const PROBE_KEY = `\$\{SCOPE_ROOT\}probe`/)
    for (const file of files) expect(file.text, file.path).not.toMatch(/\.clear\(\)/)
  })
})
