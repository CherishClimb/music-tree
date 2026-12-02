// @vitest-environment jsdom
// V29 (1.2): localization, accessibility and mobile rules for the new M1.2
// surfaces, updated for the M1.2-R1 winter Welcome (W1-W5, H7 order) and the
// M1.3-R1 "How your tree grows" control that replaced the legacy tutorial block.
// Component-level and static checks only; no screenshots were captured
// (visual evidence needs separate PO permission).
import { useState } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { WelcomeScreen } from './WelcomeScreen'
import { GuestPanel } from '../guest/GuestStatus'
import { createSaveTracker } from '../guest/saveTracker'
import { LoginReturn } from '../guest/GuestEntry'
import { detectLocale, LANG_ATTRIBUTE, LOCALES, MESSAGES, type Locale } from '../i18n/messages'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

type HarnessProps = { initial?: Locale; storageAvailable?: boolean; guestExists?: boolean; saveFailed?: boolean; focusHeading?: boolean
  onStart?: () => void; onSignIn?: () => void; onGrowthStory?: () => void; onCreateAccount?: () => void }
function Harness({ initial = 'en', storageAvailable = true, guestExists = false, saveFailed = false, focusHeading = false, onStart = vi.fn(), onSignIn = vi.fn(), onGrowthStory, onCreateAccount }: HarnessProps) {
  const [locale, setLocale] = useState<Locale>(initial)
  return <WelcomeScreen locale={locale} onLocaleChange={setLocale} storageAvailable={storageAvailable}
    guestExists={guestExists} saveFailed={saveFailed} focusHeading={focusHeading} onStart={onStart} onSignIn={onSignIn} onGrowthStory={onGrowthStory}
    onCreateAccount={onCreateAccount} />
}
const SCENE = { name: 'A Music Tree with music friends in a snowy garden' }
const STORY_TITLE = 'The Secret of the Music Tree'

describe('S01 Welcome (V29, M1.2-R1)', () => {
  it.each(LOCALES)('renders %s with a meaningful lang attribute, one h1 and no growth story entry without its prop', async (locale) => {
    render(<Harness initial={locale} />)
    const t = MESSAGES[locale]
    expect(screen.getByRole('main').getAttribute('lang')).toBe(LANG_ATTRIBUTE[locale])
    expect(screen.getAllByRole('heading', { level: 1 }).map((heading) => heading.textContent)).toEqual([t.welcomeTitle])
    expect(screen.getByRole('button', { name: t.startTree })).toBeTruthy()
    expect(screen.getByRole('button', { name: t.discoverMagic })).toBeTruthy()
    expect(screen.getByRole('button', { name: t.welcomeSignIn })).toBeTruthy()
    expect(screen.getByText(t.welcomeSupport)).toBeTruthy()
    expect(screen.getByText(t.localOnlyBody)).toBeTruthy()
    expect(screen.queryByText(/tutorial|Tutorial|教程/)).toBeNull()
    expect(screen.queryByRole('button', { name: t.growthStoryOpen })).toBeNull()
    for (const option of screen.getAllByRole('option') as HTMLOptionElement[]) expect(option.lang).toBe(LANG_ATTRIBUTE[option.value as Locale])
    expect(await screen.findByRole('img', { name: t.welcomeSceneLabel })).toBeTruthy()
  })

  it('W1: uses the exact approved English wording, with no card, mark or info box', async () => {
    const { container } = render(<Harness />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Let their love of music grow.')
    expect(screen.getByText('Make everyday practice a little more magical.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Grow my Music Tree' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Discover the magic' })).toBeTruthy()
    expect(screen.getByText('Free to start · No account needed.')).toBeTruthy()
    // One native button whose accessible name is the full sentence.
    expect(screen.getByRole('button', { name: 'Already have a tree? Sign in.' }).tagName).toBe('BUTTON')
    // The unobtrusive, accurate local-storage note stays.
    expect(screen.getByText('A guest tree is kept only in this browser on this device. Clearing browser data removes it. Nothing is sent to an account.')).toBeTruthy()
    expect(container.querySelector('.entry-card, .entry-mark, .entry-note, form, input')).toBeNull()
    expect(document.body.textContent).not.toMatch(/Grow a tree with every practice|Start my tree|Already have an account/)
    await screen.findByRole('img', SCENE)
  })

  it('switches language from the selector without storing anything', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    render(<Harness />)
    fireEvent.change(screen.getByLabelText('Language'), { target: { value: 'de' } })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(MESSAGES.de.welcomeTitle)
    expect(screen.getByRole('main').getAttribute('lang')).toBe('de')
    fireEvent.change(screen.getByLabelText(MESSAGES.de.languageLabel), { target: { value: 'zh' } })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(MESSAGES.zh.welcomeTitle)
    expect(screen.getByRole('main').getAttribute('lang')).toBe('zh-Hans')
    expect(await screen.findByRole('img', { name: MESSAGES.zh.welcomeSceneLabel })).toBeTruthy()
    expect(setItem).not.toHaveBeenCalled()
  })

  it('offers Continue my tree when the guest tree exists or a session is preserved', () => {
    render(<Harness guestExists />)
    expect(screen.getByRole('button', { name: 'Continue my tree' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Grow my Music Tree' })).toBeNull()
  })

  it('H7: native controls in a logical keyboard order: language, primary, Discover, sign in', async () => {
    const onStart = vi.fn()
    const onSignIn = vi.fn()
    const user = userEvent.setup()
    render(<Harness onStart={onStart} onSignIn={onSignIn} />)
    await screen.findByRole('img', SCENE)
    await user.tab()
    expect(document.activeElement).toBe(screen.getByLabelText('Language'))
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Grow my Music Tree' }))
    await user.keyboard('{Enter}')
    expect(onStart).toHaveBeenCalledTimes(1)
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Discover the magic' }))
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Already have a tree? Sign in.' }))
    await user.keyboard(' ')
    expect(onSignIn).toHaveBeenCalledTimes(1)
    for (const control of screen.getAllByRole('button')) expect(control.tagName).toBe('BUTTON')
    expect(screen.getByLabelText('Language').tagName).toBe('SELECT')
    // The illustration contains nothing focusable.
    expect(screen.getByRole('img', SCENE).querySelector('button, a, input, select, [tabindex]')).toBeNull()
  })

  it('W6 / M1.3-R1 (component): "How your tree grows" is one discreet text control between Discover and sign in; no legacy tutorial block', async () => {
    const onGrowthStory = vi.fn()
    const user = userEvent.setup()
    render(<Harness onGrowthStory={onGrowthStory} />)
    const story = screen.getByRole('button', { name: 'How your tree grows' })
    // A native text button: not a card, note, or second "Discover" action.
    expect(story.tagName).toBe('BUTTON')
    expect(story.className).toBe('entry-text-button entry-growth-story')
    expect(story.getAttribute('aria-describedby')).toBeNull()
    expect(document.querySelector('.entry-tutorial, #entry-tutorial-note')).toBeNull()
    expect(screen.queryByText(/tutorial/i)).toBeNull()
    expect(screen.getAllByRole('button', { name: /Discover/ })).toHaveLength(1)
    await user.tab(); await user.tab(); await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Discover the magic' }))
    await user.tab()
    expect(document.activeElement).toBe(story)
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Already have a tree? Sign in.' }))
    await user.click(story)
    expect(onGrowthStory).toHaveBeenCalledTimes(1)
    // It does not open the Discover-the-magic story.
    expect(screen.queryByRole('heading', { name: STORY_TITLE })).toBeNull()
  })

  it.each(LOCALES)('M1.3-R1: the %s control label comes from the typed dictionary and stays usable when storage is unavailable', (locale) => {
    const onGrowthStory = vi.fn()
    render(<Harness initial={locale} storageAvailable={false} onGrowthStory={onGrowthStory} />)
    const story = screen.getByRole('button', { name: MESSAGES[locale].growthStoryOpen }) as HTMLButtonElement
    expect(story.disabled).toBe(false)
    fireEvent.click(story)
    expect(onGrowthStory).toHaveBeenCalledTimes(1)
  })

  it('W4/D8: unavailable storage disables the primary with an alert that describes it; Discover and Sign in stay usable', async () => {
    const onStart = vi.fn()
    const onSignIn = vi.fn()
    const user = userEvent.setup()
    render(<Harness storageAvailable={false} onStart={onStart} onSignIn={onSignIn} />)
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toBe(MESSAGES.en.storageUnavailable)
    const start = screen.getByRole('button', { name: 'Grow my Music Tree' }) as HTMLButtonElement
    expect(start.disabled).toBe(true)
    expect(start.getAttribute('aria-describedby')).toBe(alert.id)
    await user.tab()
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Discover the magic' }))
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Already have a tree? Sign in.' }))
    await user.keyboard('{Enter}')
    expect(onSignIn).toHaveBeenCalledTimes(1)
    expect(onStart).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Discover the magic' }))
    expect(screen.getByRole('heading', { name: STORY_TITLE })).toBeTruthy()
  })

  it('H4 (component): a failed save stays visible above the primary as an alert that describes it', () => {
    render(<Harness guestExists saveFailed />)
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toContain(MESSAGES.en.statusNotSaved)
    expect(alert.textContent).toContain(MESSAGES.en.statusNotSavedHelp)
    const primary = screen.getByRole('button', { name: 'Continue my tree' })
    expect(primary.getAttribute('aria-describedby')).toBe(alert.id)
    expect(alert.compareDocumentPosition(primary) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('H7: focuses the heading only when reached through Back to Home', () => {
    render(<Harness />)
    expect(document.activeElement).toBe(document.body)
    cleanup()
    render(<Harness focusHeading />)
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }))
    expect(screen.getByRole('heading', { level: 1 }).getAttribute('tabindex')).toBe('-1')
  })

  it('W2: Discover opens the unchanged MusicTreeStory; Escape and Close return focus; re-renders never re-run its effect', async () => {
    const showModal = vi.fn(function (this: HTMLDialogElement) { this.setAttribute('open', '') })
    const close = vi.fn(function (this: HTMLDialogElement) { this.removeAttribute('open') })
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: showModal })
    Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: close })
    try {
      const user = userEvent.setup()
      const view = render(<WelcomeScreen locale="en" onLocaleChange={vi.fn()} storageAvailable guestExists={false} onStart={vi.fn()} onSignIn={vi.fn()} />)
      const discover = screen.getByRole('button', { name: 'Discover the magic' })
      await user.click(discover)
      expect(screen.getByRole('heading', { name: STORY_TITLE })).toBeTruthy()
      expect(screen.getByText(/Once upon a time, in a magical garden/)).toBeTruthy()
      const closeButton = screen.getByRole('button', { name: 'Close story' })
      expect(document.activeElement).toBe(closeButton)
      // A tracker or locale-driven re-render while open keeps the dialog's state.
      view.rerender(<WelcomeScreen locale="en" onLocaleChange={vi.fn()} storageAvailable guestExists saveFailed onStart={vi.fn()} onSignIn={vi.fn()} />)
      expect(showModal).toHaveBeenCalledTimes(1)
      expect(close).not.toHaveBeenCalled()
      expect(document.activeElement).toBe(closeButton)
      // The story is outside <main>, so no Welcome style reaches it.
      expect(screen.getByRole('main').contains(closeButton)).toBe(false)
      fireEvent.keyDown(document, { key: 'Escape' })
      expect(screen.queryByRole('heading', { name: STORY_TITLE })).toBeNull()
      expect(document.activeElement).toBe(discover)
      await user.click(discover)
      await user.click(screen.getByRole('button', { name: 'Close story' }))
      expect(screen.queryByRole('heading', { name: STORY_TITLE })).toBeNull()
      expect(document.activeElement).toBe(discover)
    } finally {
      Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal')
      Reflect.deleteProperty(HTMLDialogElement.prototype, 'close')
    }
  })

  it('W3: Welcome, its scene, the story and language switches read and write no storage and make no request', async () => {
    const getItem = vi.spyOn(Storage.prototype, 'getItem')
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    const removeItem = vi.spyOn(Storage.prototype, 'removeItem')
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    try {
      const user = userEvent.setup()
      render(<Harness />)
      await screen.findByRole('img', SCENE)
      fireEvent.change(screen.getByLabelText('Language'), { target: { value: 'de' } })
      await user.click(screen.getByRole('button', { name: MESSAGES.de.discoverMagic }))
      await user.click(screen.getByRole('button', { name: 'Close story' }))
      expect(getItem).not.toHaveBeenCalled()
      expect(setItem).not.toHaveBeenCalled()
      expect(removeItem).not.toHaveBeenCalled()
      expect(fetchSpy).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

// ACCOUNT-ENTRY-PLAN §5 W1-W2 (component level; no rendered-layout evidence).
describe('Welcome account entry', () => {
  const CREATE = { name: 'Create an account' }
  const SIGN_IN = { name: 'Already have a tree? Sign in.' }

  it('W1: without onCreateAccount the Sign in markup is the baseline: no wrapper and no new control', () => {
    const { container } = render(<Harness />)
    expect(screen.queryByRole('button', CREATE)).toBeNull()
    expect(container.querySelector('.entry-account, .entry-create-account')).toBeNull()
    const signIn = screen.getByRole('button', SIGN_IN)
    expect(signIn.parentElement!.className).toBe('entry-actions')
    expect(signIn.parentElement!.lastElementChild).toBe(signIn)
    expect(signIn.outerHTML).toBe('<button type="button" class="entry-text-button entry-signin">Already have a tree? Sign in.</button>')
  })

  it.each(LOCALES)('W2 (%s): one native text button directly after Sign in, inside .entry-account; no form', (locale) => {
    const { container } = render(<Harness initial={locale} onCreateAccount={vi.fn()} />)
    const t = MESSAGES[locale]
    const create = screen.getByRole('button', { name: t.welcomeCreateAccount })
    const signIn = screen.getByRole('button', { name: t.welcomeSignIn })
    expect(screen.getAllByRole('button', { name: t.welcomeCreateAccount })).toHaveLength(1)
    expect(create.tagName).toBe('BUTTON')
    expect(create.getAttribute('type')).toBe('button')
    expect(create.className).toBe('entry-text-button entry-create-account')
    const wrapper = create.parentElement!
    expect(wrapper.className).toBe('entry-account')
    expect([...wrapper.children]).toEqual([signIn, create])
    expect(wrapper.parentElement!.className).toBe('entry-actions')
    expect(wrapper.parentElement!.lastElementChild).toBe(wrapper)
    expect(container.querySelector('form, input, .entry-card')).toBeNull()
    expect(screen.getByRole('button', { name: t.startTree }).className).toBe('entry-primary')
  })

  it('W2: keyboard order language -> primary -> Discover -> Sign in -> Create an account; Enter and Space activate it', async () => {
    const onSignIn = vi.fn()
    const onCreateAccount = vi.fn()
    const user = userEvent.setup()
    render(<Harness onSignIn={onSignIn} onCreateAccount={onCreateAccount} />)
    await screen.findByRole('img', SCENE)
    await user.tab()
    expect(document.activeElement).toBe(screen.getByLabelText('Language'))
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Grow my Music Tree' }))
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Discover the magic' }))
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', SIGN_IN))
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', CREATE))
    await user.keyboard('{Enter}')
    await user.keyboard(' ')
    expect(onCreateAccount).toHaveBeenCalledTimes(2)
    expect(onSignIn).not.toHaveBeenCalled()
  })

  it('W2: with the growth story entry the order is Discover -> How your tree grows -> Sign in -> Create an account', async () => {
    const user = userEvent.setup()
    render(<Harness onGrowthStory={vi.fn()} onCreateAccount={vi.fn()} />)
    await user.tab(); await user.tab(); await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Discover the magic' }))
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'How your tree grows' }))
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', SIGN_IN))
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', CREATE))
  })

  it('W2: stays usable when storage is unavailable, like Sign in', async () => {
    const onCreateAccount = vi.fn()
    render(<Harness storageAvailable={false} onCreateAccount={onCreateAccount} />)
    const create = screen.getByRole('button', CREATE) as HTMLButtonElement
    expect(create.disabled).toBe(false)
    await userEvent.click(create)
    expect(onCreateAccount).toHaveBeenCalledTimes(1)
  })
})

describe('S04 guest notices (V29)', () => {
  const panel = (locale: Locale, tracker = createSaveTracker()) => render(<GuestPanel tracker={tracker} locale={locale}
    reloadError="" onReloadLastSaved={vi.fn()} onExport={vi.fn()} onUseAccount={vi.fn()} />)

  it.each(LOCALES)('%s: status role for the saved state, alert role for Not saved, with a lang attribute', (locale) => {
    const tracker = createSaveTracker()
    panel(locale, tracker)
    const t = MESSAGES[locale]
    expect(screen.getByRole('region', { name: t.guestHeading }).getAttribute('lang')).toBe(LANG_ATTRIBUTE[locale])
    // No write yet: nothing claims "saved".
    expect(screen.getByRole('status').textContent).toBe(t.statusLocalOnly)
    act(() => tracker.record(true, 'music-tree:mvp:v1'))
    expect(screen.getByRole('status').textContent).toBe(t.statusSaved)
    act(() => tracker.record(false, 'music-tree:mvp:v1'))
    expect(screen.queryByRole('status')).toBeNull()
    expect(screen.getByRole('alert').textContent).toContain(t.statusNotSaved)
    expect(screen.getByRole('button', { name: t.reloadLastSaved })).toBeTruthy()
    expect(screen.getByRole('button', { name: t.exportCurrent })).toBeTruthy()
  })

  it('the D6 warning takes focus and Stay returns focus to Use an account instead', async () => {
    const user = userEvent.setup()
    panel('en')
    await user.click(screen.getByRole('button', { name: 'Use an account instead' }))
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Your guest tree stays here' }))
    expect(screen.getByRole('group', { name: 'Your guest tree stays here' }).textContent).toContain(MESSAGES.en.useAccountWarning)
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Continue to sign in' }))
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Stay in guest mode' }))
    await user.keyboard('{Enter}')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Use an account instead' }))
  })

  it('the login return control is a localized native button in a labelled nav', () => {
    const onReturn = vi.fn()
    render(<LoginReturn locale="zh" onReturn={onReturn} />)
    const nav = screen.getByRole('navigation', { name: MESSAGES.zh.loginReturn })
    expect(nav.getAttribute('lang')).toBe('zh-Hans')
    fireEvent.click(screen.getByRole('button', { name: MESSAGES.zh.loginReturn }))
    expect(onReturn).toHaveBeenCalledTimes(1)
  })
})

describe('locale detection', () => {
  it('uses the first supported browser language and falls back to English', () => {
    expect(detectLocale(['de-AT', 'en'])).toBe('de')
    expect(detectLocale(['fr-FR', 'zh-CN'])).toBe('zh')
    expect(detectLocale(['zh_TW'])).toBe('zh')
    expect(detectLocale(['fr', 'es'])).toBe('en')
    expect(detectLocale([])).toBe('en')
    expect(detectLocale([undefined])).toBe('en')
  })
})

describe('mobile layout rules (static; no rendered-layout or screenshot evidence)', () => {
  // Vitest stubs CSS modules, so read the source files directly (Node runtime;
  // typed locally because the app tsconfig has no Node types).
  const readSource = async (relative: string) => {
    const fs: { readFileSync: (path: URL, encoding: 'utf8') => string } = await import(/* @vite-ignore */ ['node', 'fs'].join(':'))
    return fs.readFileSync(new URL(relative, import.meta.url), 'utf8')
  }
  it.each(['./entry.css', '../guest/guest.css'])('%s keeps 44px touch targets, wraps long words and stacks controls at narrow widths', async (path) => {
    const text = await readSource(path)
    expect(text.length).toBeGreaterThan(200)
    expect(text).toMatch(/min-height: 44px/)
    expect(text).toMatch(/overflow-wrap: anywhere/)
    expect(text).toMatch(/@media \(max-width: 480px\)/)
    expect(text).toMatch(/width: 100%/)
    expect(text).toMatch(/:focus-visible \{ outline: 3px solid/)
    // No fixed widths wider than a 390px viewport outside min()/max().
    expect(text.replace(/min\([^)]*\)|max\([^)]*\)/g, '')).not.toMatch(/(?<![-\w])width: (39[1-9]|[4-9]\d\d|\d{4,})px/)
  })

  it('W3 (account entry): .entry-account wraps, centers on narrow screens, starts left on wide ones and sets no width', async () => {
    const text = await readSource('./entry.css')
    const rules = text.match(/\.entry-account \{[^}]*\}/g) ?? []
    expect(rules).toEqual([
      '.entry-account { display: flex; flex-wrap: wrap; justify-content: center; gap: 0 12px; }',
      '.entry-account { justify-content: flex-start; }',
    ])
    expect(text).toMatch(/@media \(min-width: 900px\)[\s\S]*\.entry-account \{ justify-content: flex-start; \}/)
    for (const rule of rules) expect(rule).not.toMatch(/width/)
    // The new button has no own rule: it inherits .entry-text-button (44px min height, underline).
    expect(text).not.toMatch(/\.entry-create-account/)
  })

  it('W5: the preserved session host has no display rule, so the hidden attribute always applies', async () => {
    const text = await readSource('../guest/guest.css')
    for (const rule of text.match(/[^{}]*\.guest-session-host[^{]*\{[^}]*\}/g) ?? []) expect(rule).not.toMatch(/display\s*:/)
  })

  it('W5: the winter Welcome is a full-page scene with the planned wide grid and no card box', async () => {
    const text = await readSource('./entry.css')
    expect(text).not.toMatch(/\.entry-card|\.entry-note|\.entry-mark/)
    expect(text).toMatch(/\.entry-screen \{[^}]*min-height: 100dvh/)
    expect(text).toMatch(/@media \(min-width: 900px\)[\s\S]*grid-template-columns: minmax\(260px, 1fr\) minmax\(0, 560px\) minmax\(120px, 1fr\)/)
    // No image file, font or external asset.
    expect(text).not.toMatch(/url\(|@import|@font-face/)
    // Every selector is scoped to the Welcome or the login return.
    const selectors = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@media[^{]*\{/g, '').match(/[^{}]+(?=\{)/g) ?? []
    // Split top-level selector lists only (commas inside :is() belong to one selector).
    for (const selector of selectors) for (const part of selector.replace(/\(([^()]*)\)/g, (group) => group.replace(/,/g, ' ')).split(',')) {
      expect(part.trim(), part).toMatch(/^(:is\()?\.entry-/)
    }
  })
})
