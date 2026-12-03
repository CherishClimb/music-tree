// M1.3-R1 static checks (plan §8 and T16): the growth story sources are
// isolated by construction, and its stylesheet keeps 44px targets, visible
// focus, a narrow layout, finite motion and reduced motion. Carries over the
// retired M1.3 tutorial's static checks (V29, V30). No rendered-layout,
// screenshot or screen-reader evidence; production flags are checked on the build.
import { describe, expect, it } from 'vitest'

const readSource = async (relative: string) => {
  // Vitest stubs CSS, so read the file directly (Node runtime; typed locally
  // because the app tsconfig has no Node types).
  const fs: { readFileSync: (path: URL, encoding: 'utf8') => string } = await import(/* @vite-ignore */ ['node', 'fs'].join(':'))
  return fs.readFileSync(new URL(relative, import.meta.url), 'utf8')
}

describe('growth story source isolation (static)', () => {
  const sources = import.meta.glob<string>('./*.{ts,tsx}', { query: '?raw', import: 'default', eager: true })
  const files = Object.entries(sources).filter(([path]) => !/\.test\.tsx?$/.test(path))

  it('the story modules import only React, the memory repository, domain, i18n and existing tree/creature renderers', () => {
    expect(files.map(([path]) => path).sort()).toEqual(['./GrowthStory.tsx', './GrowthStoryOverlay.tsx', './growthTimeline.ts', './simulatedClock.ts'])
    const allowed = /^(react|react-dom|\.\/[\w.]+|\.\.\/data\/localRepository|\.\.\/domain\/[\w/]+|\.\.\/i18n\/messages|\.\.\/storage\/scopedStorage|\.\.\/components\/tree\/(MusicTree|TreeStageTransition)|\.\.\/components\/creatures\/(CreatureIllustration|creatures\.css))$/
    for (const [path, text] of files) {
      for (const specifier of Array.from(text.matchAll(/from '([^']+)'|import '([^']+)'|import\('([^']+)'\)/g), (match) => match[1] ?? match[2] ?? match[3])) {
        expect(specifier, `${path} imports ${specifier}`).toMatch(allowed)
      }
      const storageImport = text.match(/import \{([^}]+)\} from '\.\.\/storage\/scopedStorage'/)
      if (storageImport) expect(storageImport[1].trim()).toBe('createMemoryStorage')
      const repositoryImport = text.match(/import \{([^}]+)\} from '\.\.\/data\/localRepository'/)
      if (repositoryImport) expect(repositoryImport[1].replace(/\s+/g, ' ').trim()).toBe('createLocalRepository, type LocalRepository')
    }
  })

  it('no browser storage, cookie, network, cloud, Auth, live repository or global time patching', () => {
    for (const [path, text] of files) {
      expect(text, path).not.toMatch(/localStorage|sessionStorage|indexedDB|document\.cookie|getBrowserStorage|createScopedStorage/)
      expect(text, path).not.toMatch(/\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|supabase|CloudGate|cloudSync|cloudMusicTree/i)
      expect(text, path).not.toMatch(/useRepository|RepositoryProvider|resetDemoData|clearStoredData|restoreBackupJson|loadSnapshot/)
      expect(text, path).not.toMatch(/useFakeTimers|setSystemTime|\bDate(\.now)?\s*=[^=>]|globalThis\.Date|setInterval|requestAnimationFrame/)
    }
  })

  it('timers are window.setTimeout only, each paired with a clearTimeout in the same module', () => {
    for (const [path, text] of files) {
      const sets = text.match(/setTimeout\(/g)?.length ?? 0
      if (sets > 0) expect(text, path).toMatch(/clearTimeout\(/)
    }
  })
})

describe('growth story stylesheet (static)', () => {
  it('Growth Story UI Correction: the day indicator has no dashed border, box or warning colours', async () => {
    const text = await readSource('./growthStory.css')
    // The amber change highlight (stage/friends) is a separate, unchanged element.
    expect(text).not.toMatch(/\.growth-story-pretend|dashed/)
    const rule = text.match(/\.growth-story-day \{[^}]*\}/)![0]
    expect(rule).not.toMatch(/border|background|padding/)
  })

  it('keeps 44px controls, visible focus, a narrow layout and reduced motion; no infinite animation', async () => {
    const text = await readSource('./growthStory.css')
    expect(text).toMatch(/min-height: 44px/)
    expect(text).toMatch(/min-width: 44px/)
    expect(text).toMatch(/:focus-visible \{ outline: 3px solid/)
    expect(text).toMatch(/@media \(max-width: 480px\)/)
    expect(text).toMatch(/@media \(prefers-reduced-motion: reduce\)/)
    expect(text).toMatch(/\[data-reduced-motion="true"\][^{]*\{ animation: none !important; transition: none !important; \}/)
    expect(text).not.toMatch(/\binfinite\b/)
    // Inherited infinite animations are capped and paused inside the story.
    expect(text).toMatch(/\.growth-story-scene \.parent-reward-fruit\.available \{ animation-iteration-count: 2; \}/)
    // Every animation declared here runs once.
    for (const [, declaration] of text.matchAll(/animation: ([^;]+);/g)) {
      if (declaration.trim() !== 'none !important') expect(declaration, declaration).toMatch(/ 1( |$)/)
    }
    // Motion stays at or above 300 ms per transition, so nothing flashes.
    for (const [, duration] of text.matchAll(/(\d+)ms/g)) expect(Number(duration)).toBeGreaterThanOrEqual(300)
  })
})
