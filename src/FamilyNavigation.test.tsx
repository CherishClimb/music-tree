/// <reference types="node" />
// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import App from './App'
import { FamilyNavigation } from './FamilyNavigation'
import { familyText } from './familyText'
import { readFileSync } from 'node:fs'
import { RepositoryProvider } from './data/RepositoryProvider'
import { createLocalRepository } from './data/localRepository'
import { createMemoryStorage } from './storage/scopedStorage'

const familyStyles = readFileSync('src/family.css', 'utf8')
const button = (name: string) => screen.getByRole('button', { name })
function mount(storage = createMemoryStorage()) {
  const repository = createLocalRepository(storage)
  const view = render(<RepositoryProvider repository={repository}><App familyLocale="en" /></RepositoryProvider>)
  return { repository, ...view }
}
const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms))
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

it('keeps Save on the dashboard and hands an already-saved entry to the child without another write', () => {
  const { repository } = mount()
  const count = repository.getPracticeRecords().length
  fireEvent.click(button('Save'))
  expect(repository.getPracticeRecords()).toHaveLength(count + 1)
  const saved = repository.exportBackupJson()
  const write = vi.spyOn(repository, 'savePracticeRecord')
  fireEvent.click(button('Save & Show Tree'))
  expect(button('Hold 2s for parent')).toBeTruthy()
  expect(write).not.toHaveBeenCalled()
  expect(repository.exportBackupJson()).toBe(saved)
})

it('retains the duplicate-write guard for Save itself', () => {
  const { repository } = mount()
  fireEvent.click(button('Save'))
  const saved = repository.exportBackupJson()
  fireEvent.click(button('Save'))
  expect(screen.getByText(/already been saved/i, { selector: '.form-message' })).toBeTruthy()
  expect(button('Show tree')).toBeTruthy()
  expect(repository.exportBackupJson()).toBe(saved)
})

it('hands off exactly once after persistence, then returns after two seconds', () => {
  vi.useFakeTimers()
  const { repository } = mount()
  const count = repository.getPracticeRecords().length
  fireEvent.click(button('Save & Show Tree'))
  expect(repository.getPracticeRecords()).toHaveLength(count + 1)
  expect(screen.queryByLabelText('Role selector')).toBeNull()
  expect(screen.queryByLabelText('Practice date')).toBeNull()
  expect(screen.queryByText('Teacher tools')).toBeNull()
  const back = button('Hold 2s for parent')
  fireEvent.keyDown(back, { key: 'Enter' })
  advance(1999)
  expect(back.isConnected).toBe(true)
  advance(1)
  expect(button('Show tree')).toBeTruthy()
  expect(repository.getPracticeRecords()).toHaveLength(count + 1)
})

it('keeps a failed local storage write on the parent form with unchanged data', () => {
  const storage = createMemoryStorage()
  const { repository } = mount(storage)
  const before = repository.exportBackupJson()
  vi.spyOn(storage, 'setItem').mockImplementationOnce(() => { throw new Error('Storage unavailable') })
  fireEvent.click(button('Save & Show Tree'))
  expect(button('Save')).toBeTruthy()
  expect(screen.getByText(/Browser storage is unavailable/, { selector: '.form-message' })).toBeTruthy()
  expect(repository.exportBackupJson()).toBe(before)
})

it('opens the tree without saving, and starts on the parent after remount with records intact', () => {
  const storage = createMemoryStorage()
  const { repository, unmount } = mount(storage)
  fireEvent.click(button('Save'))
  const before = repository.exportBackupJson()
  fireEvent.click(button('Show tree'))
  expect(button('Hold 2s for parent')).toBeTruthy()
  expect(repository.exportBackupJson()).toBe(before)
  unmount()
  const reopened = mount(storage)
  expect(button('Show tree')).toBeTruthy()
  expect(reopened.repository.exportBackupJson()).toBe(before)
})

it('saves backdated practice through the same path before showing the tree', () => {
  const { repository } = mount()
  fireEvent.change(screen.getByLabelText('Practice date'), { target: { value: '2024-02-29' } })
  fireEvent.click(button('Save & Show Tree'))
  expect(repository.getPracticeRecords()).toEqual(expect.arrayContaining([expect.objectContaining({ date: '2024-02-29', minutes: 15 })]))
  expect(button('Hold 2s for parent')).toBeTruthy()
})

it('disables both saves for future or missing dates', () => {
  const { repository } = mount()
  const before = repository.exportBackupJson()
  for (const date of ['2999-01-01', '']) {
    fireEvent.change(screen.getByLabelText('Practice date'), { target: { value: date } })
    expect((button('Save') as HTMLButtonElement).disabled).toBe(true)
    expect((button('Save & Show Tree') as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(button('Save & Show Tree'))
  }
  expect(repository.exportBackupJson()).toBe(before)
})

it('keeps teacher navigation under More with a direct return to the parent', () => {
  const { repository } = mount()
  const before = repository.exportBackupJson()
  const more = screen.getByText('More')
  expect(more.closest('details')?.open).toBe(false)
  fireEvent.click(more)
  fireEvent.click(button('Teacher tools'))
  expect(screen.getByRole('heading', { name: 'Weekly lesson evaluation' })).toBeTruthy()
  fireEvent.click(button('← Parent'))
  expect(button('Show tree')).toBeTruthy()
  expect(repository.exportBackupJson()).toBe(before)
})

it.each(['en', 'de', 'zh'] as const)('uses the %s labels for family controls', locale => {
  const change = vi.fn()
  const { rerender } = render(<FamilyNavigation role="parent" locale={locale} change={change} />)
  fireEvent.click(button(familyText[locale].tree))
  expect(change).toHaveBeenCalledWith('child')
  rerender(<FamilyNavigation role="child" locale={locale} change={change} />)
  expect(button(familyText[locale].hold)).toBeTruthy()
})

it.each(['pointerUp', 'pointerCancel', 'pointerLeave', 'lostPointerCapture', 'blur', 'windowBlur', 'visibilitychange', 'outsideMove', 'Escape'])(
  'cancels a pointer hold on %s', interruption => {
    vi.useFakeTimers()
    const back = vi.fn()
    const { getByRole } = render(<FamilyNavigation role="child" locale="en" change={back} />)
    const hold = getByRole('button')
    // jsdom does not expose PointerEvent. MouseEvent supplies the primary button and coordinates.
    vi.stubGlobal('PointerEvent', MouseEvent)
    vi.spyOn(hold, 'getBoundingClientRect').mockReturnValue({ left: 0, right: 100, top: 0, bottom: 50 } as DOMRect)
    fireEvent.pointerDown(hold, { button: 0, clientX: 20, clientY: 20 })
    advance(1999)
    expect(back).not.toHaveBeenCalled()
    if (interruption === 'windowBlur') window.dispatchEvent(new Event('blur'))
    else if (interruption === 'visibilitychange') document.dispatchEvent(new Event('visibilitychange'))
    else if (interruption === 'outsideMove') fireEvent.pointerMove(hold, { clientX: 101, clientY: 20 })
    else if (interruption === 'Escape') fireEvent.keyDown(hold, { key: 'Escape' })
    else fireEvent[interruption as 'pointerUp'](hold)
    advance(2001)
    expect(back).not.toHaveBeenCalled()
  },
)

it('accepts a full pointer hold once and ignores an accidental click or right button', () => {
  vi.useFakeTimers()
  vi.stubGlobal('PointerEvent', MouseEvent)
  const change = vi.fn()
  render(<FamilyNavigation role="child" locale="en" change={change} />)
  const hold = button('Hold 2s for parent')
  fireEvent.click(hold)
  fireEvent.pointerDown(hold, { button: 2 })
  advance(2000)
  expect(change).not.toHaveBeenCalled()
  fireEvent.pointerDown(hold, { button: 0 })
  advance(1999)
  expect(change).not.toHaveBeenCalled()
  advance(1)
  expect(change).toHaveBeenCalledExactlyOnceWith('parent')
  fireEvent.pointerUp(hold)
  advance(2000)
  expect(change).toHaveBeenCalledTimes(1)
})

it.each(['Enter', ' '])('supports %s holds and cancels early keyboard release', key => {
  vi.useFakeTimers()
  const change = vi.fn()
  render(<FamilyNavigation role="child" locale="en" change={change} />)
  const hold = button('Hold 2s for parent')
  fireEvent.keyDown(hold, { key })
  advance(1999)
  fireEvent.keyUp(hold, { key })
  advance(2000)
  expect(change).not.toHaveBeenCalled()
  fireEvent.keyDown(hold, { key })
  advance(1000)
  fireEvent.keyDown(hold, { key, repeat: true })
  advance(1000)
  expect(change).toHaveBeenCalledExactlyOnceWith('parent')
})

it('clears a pending return when the child view unmounts', () => {
  vi.useFakeTimers()
  const change = vi.fn()
  const { unmount } = render(<FamilyNavigation role="child" locale="en" change={change} />)
  fireEvent.keyDown(button('Hold 2s for parent'), { key: 'Enter' })
  unmount()
  advance(2000)
  expect(change).not.toHaveBeenCalled()
})


it('targets account and cloud action controls for hiding only in the signed-in child surface', () => {
  vi.useFakeTimers()
  const style = document.createElement('style')
  style.textContent = familyStyles
  document.head.append(style)
  const root = document.createElement('div')
  root.id = 'root'
  document.body.append(root)
  const repository = createLocalRepository(createMemoryStorage())
  try {
    render(<RepositoryProvider repository={repository}>
      <div className="auth-account-bar">parent@example.test<button>Log out</button></div>
      <section className="cloud-status"><p>Changes are saved on this device.</p><button>Retry cloud save</button></section>
      <App familyLocale="en" />
    </RepositoryProvider>, { container: root })
    const account = screen.getByText('parent@example.test')
    const retry = button('Retry cloud save')
    // jsdom caches computed styles across dynamic :has changes; check selector membership.
    const rule = style.sheet!.cssRules[0] as CSSStyleRule
    expect(rule.style.display).toBe('none')
    const hidden = (element: Element) => element.matches(rule.selectorText)
    expect(hidden(account)).toBe(false)
    fireEvent.click(button('Show tree'))
    expect(hidden(account)).toBe(true)
    expect(hidden(retry)).toBe(true)
    expect(hidden(screen.getByText('Changes are saved on this device.'))).toBe(false)
    fireEvent.keyDown(button('Hold 2s for parent'), { key: 'Enter' })
    advance(2000)
    expect(hidden(account)).toBe(false)
    expect(hidden(retry)).toBe(false)
  } finally { cleanup(); style.remove(); root.remove() }
})




it('opens an identical saved entry after reload without another save or reward', () => {
  const storage = createMemoryStorage()
  const first = mount(storage)
  fireEvent.click(button('Save'))
  const saved = first.repository.exportBackupJson()
  first.unmount()
  const reopened = mount(storage)
  const write = vi.spyOn(reopened.repository, 'savePracticeRecord')
  fireEvent.click(button('Save & Show Tree'))
  expect(button('Hold 2s for parent')).toBeTruthy()
  expect(write).not.toHaveBeenCalled()
  expect(reopened.repository.exportBackupJson()).toBe(saved)
})

it('does not mistake an edited parent note for the already-saved entry', () => {
  const { repository } = mount()
  fireEvent.click(button('Save'))
  fireEvent.change(screen.getByLabelText('Parent note'), { target: { value: 'A different practice moment' } })
  const write = vi.spyOn(repository, 'savePracticeRecord')
  fireEvent.click(button('Save & Show Tree'))
  expect(button('Hold 2s for parent')).toBeTruthy()
  expect(write).toHaveBeenCalledOnce()
  expect(repository.getPracticeRecords()).toHaveLength(2)
})
