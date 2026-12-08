// @vitest-environment jsdom
// V29 (1.2): localization, accessibility and mobile rules for the new M1.2
// surfaces, updated for the M1.2-R1 winter Welcome (W1-W5, H7 order) and the
// M1.3-R1 growth story control ("Watch the Magic Unfold") that replaced the legacy tutorial block,
// and for WELCOME-DEMO-REFINE-001 (new copy, "Create an account" beside the
// guest start/continue, no Welcome "Discover the magic", the account sync note)
// and for the Welcome Page Refinement (new heading, no description paragraph,
// the storage and sync explanations as tooltips with information controls).
// Component-level and static checks only; rendered evidence is in the task's
// visual/ folder.
import { useState } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { WelcomeScreen } from './WelcomeScreen'
import { GuestPanel } from '../guest/GuestStatus'
import { createSaveTracker } from '../guest/saveTracker'
import { LoginReturn } from '../guest/GuestEntry'
import { detectLocale, LANG_ATTRIBUTE, LOCALES, MESSAGES, type Locale } from '../i18n/messages'

// The first load of the lazy scene can outlast findByRole's 1 s on a busy machine. Timing only.
beforeAll(async () => { await import('./WelcomeScene') }, 30_000)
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
const SYNC_NOTE = 'Create an account to keep your account tree synced across devices. Guest progress is not transferred automatically.'

describe('S01 Welcome (V29, M1.2-R1)', () => {
  it.each(LOCALES)('renders %s with a meaningful lang attribute, one h1 and no growth story entry without its prop', async (locale) => {
    render(<Harness initial={locale} />)
    const t = MESSAGES[locale]
    expect(screen.getByRole('main').getAttribute('lang')).toBe(LANG_ATTRIBUTE[locale])
    expect(screen.getAllByRole('heading', { level: 1 }).map((heading) => heading.textContent)).toEqual([t.welcomeTitle])
    expect(screen.getByText(t.welcomeTagline)).toBeTruthy()
    expect(screen.getByRole('button', { name: t.startTree })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Discover|Entdecke|发现其中/ })).toBeNull()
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
    // Welcome Page Refinement: the PO's heading and one italic tagline directly below it; no description paragraph.
    const heading = screen.getByRole('heading', { level: 1 })
    expect(heading.textContent).toBe('A Music Tree, waiting just for you')
    const tagline = heading.nextElementSibling!
    expect(tagline.className).toBe('entry-tagline')
    expect(tagline.textContent).toBe('Let your music make it bloom.')
    expect(tagline.firstElementChild!.tagName).toBe('EM')
    expect(screen.getAllByText('Let your music make it bloom.')).toHaveLength(1)
    expect(tagline.nextElementSibling).toBeNull()
    expect(container.querySelector('.entry-lead')).toBeNull()
    expect(document.body.textContent).not.toMatch(/Every practice makes a difference|Adopt your Music Tree|Let their love of music grow|Make everyday practice a little more magical|Discover the magic/)
    expect(screen.getByRole('button', { name: 'Grow my Music Tree' })).toBeTruthy()
    expect(screen.getByText('Free to start · No account needed.')).toBeTruthy()
    // One native button whose accessible name is the full sentence.
    expect(screen.getByRole('button', { name: 'Already have a tree? Sign in.' }).tagName).toBe('BUTTON')
    // The accurate local-storage explanation stays, unchanged, as the start button's tooltip.
    const tip = screen.getByText('A guest tree is kept only in this browser on this device. Clearing browser data removes it. Nothing is sent to an account.')
    expect(tip.getAttribute('role')).toBe('tooltip')
    expect(tip.className).toBe('entry-tip')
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

  it('H7: native controls in a logical keyboard order: language, primary, sign in', async () => {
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
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'About guest trees' }))
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Already have a tree? Sign in.' }))
    await user.keyboard(' ')
    expect(onSignIn).toHaveBeenCalledTimes(1)
    for (const control of screen.getAllByRole('button')) expect(control.tagName).toBe('BUTTON')
    expect(screen.getByLabelText('Language').tagName).toBe('SELECT')
    // The illustration contains nothing focusable.
    expect(screen.getByRole('img', SCENE).querySelector('button, a, input, select, [tabindex]')).toBeNull()
  })

  it('W6 / M1.3-R1 (component): "Watch the Magic Unfold" is one discreet text control between the actions and sign in; no legacy tutorial block', async () => {
    const onGrowthStory = vi.fn()
    const user = userEvent.setup()
    render(<Harness onGrowthStory={onGrowthStory} />)
    const story = screen.getByRole('button', { name: 'Watch the Magic Unfold' })
    // A native text button: not a card, note, or second "Discover" action.
    expect(story.tagName).toBe('BUTTON')
    expect(story.className).toBe('entry-text-button entry-growth-story')
    expect(story.getAttribute('aria-describedby')).toBeNull()
    expect(document.querySelector('.entry-tutorial, #entry-tutorial-note')).toBeNull()
    expect(screen.queryByText(/tutorial/i)).toBeNull()
    expect(screen.queryByRole('button', { name: /Discover/ })).toBeNull()
    await user.tab(); await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Grow my Music Tree' }))
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'About guest trees' }))
    await user.tab()
    expect(document.activeElement).toBe(story)
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Already have a tree? Sign in.' }))
    await user.click(story)
    expect(onGrowthStory).toHaveBeenCalledTimes(1)
    // It does not open the MusicTreeStory dialog.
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

  it('W4/D8: unavailable storage disables the primary with an alert that describes it; Sign in stays usable', async () => {
    const onStart = vi.fn()
    const onSignIn = vi.fn()
    const user = userEvent.setup()
    render(<Harness storageAvailable={false} onStart={onStart} onSignIn={onSignIn} />)
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toBe(MESSAGES.en.storageUnavailable)
    const start = screen.getByRole('button', { name: 'Grow my Music Tree' }) as HTMLButtonElement
    expect(start.disabled).toBe(true)
    expect(start.getAttribute('aria-describedby')).toBe(alert.id)
    // The disabled primary is skipped; its information control stays reachable.
    await user.tab()
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'About guest trees' }))
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Already have a tree? Sign in.' }))
    await user.keyboard('{Enter}')
    expect(onSignIn).toHaveBeenCalledTimes(1)
    expect(onStart).not.toHaveBeenCalled()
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

  it('WELCOME-DEMO-REFINE-001: Welcome has no "Discover the magic" control and never opens MusicTreeStory', async () => {
    const user = userEvent.setup()
    render(<Harness onGrowthStory={vi.fn()} onCreateAccount={vi.fn()} />)
    await screen.findByRole('img', SCENE)
    // "Watch the Magic Unfold" (the growth story) is not the retired "Discover the magic".
    expect(screen.queryByRole('button', { name: /Discover/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /the magic$/i })).toBeNull()
    for (const control of screen.getAllByRole('button')) await user.click(control)
    expect(screen.queryByRole('heading', { name: STORY_TITLE })).toBeNull()
    expect(screen.queryByText(/Once upon a time, in a magical garden/)).toBeNull()
    expect(document.querySelector('dialog')).toBeNull()
  })

  it('W3: Welcome, its scene and language switches read and write no storage and make no request', async () => {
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
      await user.tab()
      await user.tab()
      expect(getItem).not.toHaveBeenCalled()
      expect(setItem).not.toHaveBeenCalled()
      expect(removeItem).not.toHaveBeenCalled()
      expect(fetchSpy).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

// ACCOUNT-ENTRY-PLAN §5 W1-W2, revised by WELCOME-DEMO-REFINE-001: "Create an
// account" is a prominent button beside the guest start/continue (component level).
describe('Welcome account entry', () => {
  const CREATE = { name: 'Create an account' }
  const SIGN_IN = { name: 'Already have a tree? Sign in.' }

  it('W1: without onCreateAccount there is no account button and no sync note; Sign in stays the last control', () => {
    const { container } = render(<Harness />)
    expect(screen.queryByRole('button', CREATE)).toBeNull()
    expect(container.querySelector('.entry-account-primary, .entry-sync-note, .entry-account, .entry-create-account')).toBeNull()
    expect(screen.queryByText(SYNC_NOTE)).toBeNull()
    expect(container.querySelector('#entry-sync-body')).toBeNull()
    expect(screen.queryByRole('button', { name: 'About accounts' })).toBeNull()
    const group = container.querySelector('.entry-cta-group')!
    expect([...group.children].map((element) => element.firstElementChild)).toEqual([screen.getByRole('button', { name: 'Grow my Music Tree' })])
    const signIn = screen.getByRole('button', SIGN_IN)
    expect(signIn.parentElement!.className).toBe('entry-actions')
    expect(signIn.parentElement!.lastElementChild).toBe(signIn)
    expect(signIn.outerHTML).toBe('<button type="button" class="entry-text-button entry-signin">Already have a tree? Sign in.</button>')
  })

  it.each(LOCALES)('W2 (%s): one prominent native button beside the guest start in a shared group; Sign in stays; no duplicate link', (locale) => {
    const { container } = render(<Harness initial={locale} onCreateAccount={vi.fn()} />)
    const t = MESSAGES[locale]
    const create = screen.getByRole('button', { name: t.welcomeCreateAccount })
    const start = screen.getByRole('button', { name: t.startTree })
    expect(screen.getAllByRole('button', { name: t.welcomeCreateAccount })).toHaveLength(1)
    expect(create.tagName).toBe('BUTTON')
    expect(create.getAttribute('type')).toBe('button')
    expect(create.className).toBe('entry-account-primary')
    expect(start.className).toBe('entry-primary')
    // Each action sits in its own wrapper with its information control and tooltip.
    // The guest tip opens above its button, the account tip below, so neither covers the other action.
    expect(start.parentElement!.className).toBe('entry-cta entry-cta-tip-above')
    expect(create.parentElement!.className).toBe('entry-cta')
    const group = create.parentElement!.parentElement!
    expect(group.className).toBe('entry-cta-group')
    expect([...group.children].map((element) => element.firstElementChild)).toEqual([start, create])
    expect(group.parentElement!.className).toBe('entry-actions')
    // Sign in is still available, after the notes, as the last control.
    const signIn = screen.getByRole('button', { name: t.welcomeSignIn })
    expect(signIn.parentElement!.lastElementChild).toBe(signIn)
    expect(container.querySelector('.entry-account, .entry-create-account, form, input, .entry-card')).toBeNull()
    // The unchanged storage explanations are the tooltips that describe each action.
    const local = screen.getByText(t.localOnlyBody)
    const sync = screen.getByText(t.accountSyncNote)
    expect(local.id).toBe('entry-local-body')
    expect(sync.id).toBe('entry-sync-body')
    for (const tip of [local, sync]) expect(tip.getAttribute('role')).toBe('tooltip')
    expect(start.getAttribute('aria-describedby')).toBe('entry-local-body')
    expect(create.getAttribute('aria-describedby')).toBe('entry-sync-body')
    expect(local.parentElement).toBe(start.parentElement)
    expect(sync.parentElement).toBe(create.parentElement)
    const localInfo = screen.getByRole('button', { name: t.welcomeLocalInfo })
    const accountInfo = screen.getByRole('button', { name: t.welcomeAccountInfo })
    expect(localInfo.getAttribute('aria-controls')).toBe('entry-local-body')
    expect(accountInfo.getAttribute('aria-controls')).toBe('entry-sync-body')
  })

  it('W2: the exact sync note promises no transfer, migration, backup or sync of guest progress', () => {
    render(<Harness onCreateAccount={vi.fn()} />)
    const note = screen.getByText(SYNC_NOTE)
    expect(note.className).toBe('entry-tip')
    expect(note.id).toBe('entry-sync-body')
    expect(MESSAGES.en.accountSyncNote).toBe(SYNC_NOTE)
    const text = document.querySelector('.entry-actions')!.textContent!
    expect(text).not.toMatch(/(?<!not )transferred|migrat|backed up|moved to (your|the) account|guest (tree|progress) (is|will be) (synced|saved to)/i)
    expect(text).toContain('Guest progress is not transferred automatically.')
  })

  it('W2: the account button calls only onCreateAccount; the guest start calls only onStart', async () => {
    const onStart = vi.fn()
    const onSignIn = vi.fn()
    const onCreateAccount = vi.fn()
    const user = userEvent.setup()
    render(<Harness onStart={onStart} onSignIn={onSignIn} onCreateAccount={onCreateAccount} />)
    await user.click(screen.getByRole('button', CREATE))
    expect(onCreateAccount).toHaveBeenCalledTimes(1)
    expect(onStart).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Grow my Music Tree' }))
    expect(onStart).toHaveBeenCalledTimes(1)
    expect(onCreateAccount).toHaveBeenCalledTimes(1)
    await user.click(screen.getByRole('button', SIGN_IN))
    expect(onSignIn).toHaveBeenCalledTimes(1)
    expect(onCreateAccount).toHaveBeenCalledTimes(1)
  })

  it('W2: keyboard order language -> primary -> its info -> Create an account -> its info -> Sign in; Enter and Space activate it', async () => {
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
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'About guest trees' }))
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', CREATE))
    await user.keyboard('{Enter}')
    await user.keyboard(' ')
    expect(onCreateAccount).toHaveBeenCalledTimes(2)
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'About accounts' }))
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', SIGN_IN))
    expect(onSignIn).not.toHaveBeenCalled()
  })

  it('W2: with the growth story entry the order is primary -> Create an account -> Watch the Magic Unfold -> Sign in', async () => {
    const user = userEvent.setup()
    render(<Harness onGrowthStory={vi.fn()} onCreateAccount={vi.fn()} />)
    await user.tab(); await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Grow my Music Tree' }))
    await user.tab(); await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', CREATE))
    await user.tab(); await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Watch the Magic Unfold' }))
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', SIGN_IN))
  })

  it('W2: with a saved guest tree the group is Continue my tree + Create an account', () => {
    render(<Harness guestExists onCreateAccount={vi.fn()} />)
    const group = document.querySelector('.entry-cta-group')!
    expect([...group.children].map((element) => element.firstElementChild!.textContent)).toEqual(['Continue my tree', 'Create an account'])
  })

  it('W2: stays usable when storage is unavailable, like Sign in; the disabled primary keeps its alert', async () => {
    const onCreateAccount = vi.fn()
    const user = userEvent.setup()
    render(<Harness storageAvailable={false} onCreateAccount={onCreateAccount} />)
    const create = screen.getByRole('button', CREATE) as HTMLButtonElement
    const start = screen.getByRole('button', { name: 'Grow my Music Tree' }) as HTMLButtonElement
    expect(create.disabled).toBe(false)
    expect(start.disabled).toBe(true)
    expect(start.getAttribute('aria-describedby')).toBe('entry-storage-alert')
    await user.tab(); await user.tab(); await user.tab()
    expect(document.activeElement).toBe(create)
    await user.keyboard('{Enter}')
    expect(onCreateAccount).toHaveBeenCalledTimes(1)
  })

  it('W2: a failed save stays an alert above the group; both buttons keep working', async () => {
    const onStart = vi.fn()
    const onCreateAccount = vi.fn()
    render(<Harness guestExists saveFailed onStart={onStart} onCreateAccount={onCreateAccount} />)
    const alert = screen.getByRole('alert')
    const group = document.querySelector('.entry-cta-group')!
    expect(alert.compareDocumentPosition(group) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Continue my tree' }).getAttribute('aria-describedby')).toBe('entry-save-alert')
    fireEvent.click(screen.getByRole('button', CREATE))
    fireEvent.click(screen.getByRole('button', { name: 'Continue my tree' }))
    expect(onCreateAccount).toHaveBeenCalledTimes(1)
    expect(onStart).toHaveBeenCalledTimes(1)
  })
})

// Welcome Page Refinement: the storage explanations as tooltips (component level;
// hover and focus visibility are CSS, checked statically below and in the browser).
describe('Welcome information tooltips', () => {
  const LOCAL_INFO = { name: 'About guest trees' }
  const ACCOUNT_INFO = { name: 'About accounts' }

  it('T1: each information control toggles its own tip and never triggers the action beside it', async () => {
    const onStart = vi.fn()
    const onSignIn = vi.fn()
    const onCreateAccount = vi.fn()
    const user = userEvent.setup()
    render(<Harness onStart={onStart} onSignIn={onSignIn} onCreateAccount={onCreateAccount} />)
    const localInfo = screen.getByRole('button', LOCAL_INFO)
    const accountInfo = screen.getByRole('button', ACCOUNT_INFO)
    // Siblings of the actions, not nested inside them.
    expect(localInfo.closest('.entry-primary, .entry-account-primary')).toBeNull()
    expect(accountInfo.closest('.entry-primary, .entry-account-primary')).toBeNull()
    expect(localInfo.getAttribute('aria-expanded')).toBe('false')
    await user.click(localInfo)
    expect(localInfo.getAttribute('aria-expanded')).toBe('true')
    expect(localInfo.parentElement!.classList.contains('is-open')).toBe(true)
    expect(accountInfo.getAttribute('aria-expanded')).toBe('false')
    await user.click(accountInfo)
    expect(accountInfo.getAttribute('aria-expanded')).toBe('true')
    // Opening the second tip is a tap outside the first, which closes it.
    expect(localInfo.getAttribute('aria-expanded')).toBe('false')
    await user.click(accountInfo)
    expect(accountInfo.getAttribute('aria-expanded')).toBe('false')
    await user.keyboard('{Enter}')
    await user.keyboard(' ')
    expect(onStart).not.toHaveBeenCalled()
    expect(onCreateAccount).not.toHaveBeenCalled()
    expect(onSignIn).not.toHaveBeenCalled()
  })

  it('T2: Escape hides a tip until the next hover or focus; a tap elsewhere closes an opened tip', async () => {
    const user = userEvent.setup()
    render(<Harness onCreateAccount={vi.fn()} />)
    const localInfo = screen.getByRole('button', LOCAL_INFO)
    const wrapper = localInfo.parentElement!
    await user.click(localInfo)
    await user.keyboard('{Escape}')
    expect(localInfo.getAttribute('aria-expanded')).toBe('false')
    expect(wrapper.classList.contains('is-dismissed')).toBe(true)
    fireEvent.pointerEnter(wrapper)
    expect(wrapper.classList.contains('is-dismissed')).toBe(false)
    await user.click(localInfo)
    await user.click(screen.getByRole('heading', { level: 1 }))
    expect(localInfo.getAttribute('aria-expanded')).toBe('false')
  })

  it.each(LOCALES)('T3 (%s): the tips keep the exact storage texts and describe their actions; alerts stay visible outside them', (locale) => {
    const t = MESSAGES[locale]
    render(<Harness initial={locale} storageAvailable={false} onCreateAccount={vi.fn()} />)
    const tips = screen.getAllByRole('tooltip', { hidden: true })
    expect(tips.map((tip) => tip.textContent)).toEqual([t.localOnlyBody, t.accountSyncNote])
    expect(screen.getByRole('button', { name: t.welcomeCreateAccount }).getAttribute('aria-describedby')).toBe('entry-sync-body')
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toBe(t.storageUnavailable)
    expect(alert.closest('.entry-tip, .entry-cta')).toBeNull()
    expect(alert.compareDocumentPosition(document.querySelector('.entry-cta-group')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    cleanup()
    render(<Harness initial={locale} guestExists saveFailed onCreateAccount={vi.fn()} />)
    const saveAlert = screen.getByRole('alert')
    expect(saveAlert.textContent).toContain(t.statusNotSaved)
    expect(saveAlert.closest('.entry-tip, .entry-cta')).toBeNull()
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

  it('W3 (account entry): the action group wraps and stacks on narrow screens, starts left on wide ones; the account button matches the primary', async () => {
    const text = await readSource('./entry.css')
    expect(text).toMatch(/\.entry-cta-group \{ display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; \}/)
    expect(text).toMatch(/@media \(max-width: 480px\) \{[^}]*\.entry-cta-group \{ flex-direction: column; \}[\s\S]*?\.entry-screen \.entry-account-primary \{ width: 100%; \}/)
    expect(text).toMatch(/@media \(min-width: 900px\)[\s\S]*\.entry-cta-group \{ justify-content: flex-start; \}/)
    // Comparable prominence: the primary's size and weight, inheriting the 44px minimum height.
    expect(text).toMatch(/\.entry-screen \.entry-account-primary \{[^}]*font-weight: 700; font-size: 1\.05rem;/)
    expect(text).toMatch(/\.entry-screen button \{ min-height: 44px;/)
    expect(text).not.toMatch(/\.entry-account \{|\.entry-create-account|\.entry-secondary/)
  })

  it('Welcome Page Refinement: the heading is sized to its column with a readable floor and may wrap; tips show on hover, focus or toggle', async () => {
    const text = await readSource('./entry.css')
    expect(text).toMatch(/\.entry-intro \{ container-type: inline-size; \}/)
    expect(text).toMatch(/\.entry-intro h1 \{ font-size: clamp\(1\.2rem, 5\.4vw, 2\.1rem\); font-size: clamp\(1\.2rem, 5\.9cqi, 2\.1rem\);/)
    // The headline wraps on exceptionally narrow screens rather than clipping.
    for (const rule of text.match(/[^{}]*\.entry-intro h1[^{]*\{[^}]*\}/g) ?? []) expect(rule).not.toMatch(/white-space|text-overflow|overflow:/)
    expect(text).not.toMatch(/\.entry-lead/)
    expect(text).toMatch(/\.entry-tip \{[^}]*visibility: hidden;[^}]*opacity: 0;/)
    // Hover on the information control or the tip itself, not the whole action, so a tip never blocks a pointer heading for the other action.
    expect(text).toMatch(/@media \(hover: hover\) \{\s*\.entry-info:hover ~ \.entry-tip,\s*\.entry-tip:hover \{ visibility: visible;/)
    expect(text).not.toMatch(/\.entry-cta:hover/)
    expect(text).toMatch(/\.entry-cta-tip-above \.entry-tip \{ top: auto; bottom: calc\(100% \+ 8px\); \}/)
    expect(text).toMatch(/\.entry-cta:has\(:focus-visible\) \.entry-tip,\s*\.entry-cta\.is-open \.entry-tip \{ visibility: visible;/)
    expect(text).toMatch(/\.entry-screen \.entry-info \{[^}]*width: 44px; min-height: 44px;/)
    expect(text).toMatch(/@media \(prefers-reduced-motion: reduce\) \{ \.entry-tip \{ transition: none; \} \}/)
  })

  it('W5: the preserved session host has no display rule, so the hidden attribute always applies', async () => {
    const text = await readSource('../guest/guest.css')
    for (const rule of text.match(/[^{}]*\.guest-session-host[^{]*\{[^}]*\}/g) ?? []) expect(rule).not.toMatch(/display\s*:/)
  })

  it('W5: the winter Welcome is a full-page scene with the planned wide grid and no card box', async () => {
    const text = await readSource('./entry.css')
    expect(text).not.toMatch(/\.entry-card|\.entry-note|\.entry-mark/)
    expect(text).toMatch(/\.entry-screen \{[^}]*min-height: 100dvh/)
    expect(text).toMatch(/@media \(min-width: 900px\)[\s\S]*grid-template-columns: minmax\(300px, 1\.3fr\) minmax\(0, 520px\) minmax\(80px, 0\.7fr\)/)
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
