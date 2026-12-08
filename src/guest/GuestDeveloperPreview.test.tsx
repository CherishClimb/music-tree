// @vitest-environment jsdom
// WELCOME-DEMO-REFINE-001: Guest -> Parent never shows or applies the DEV
// stage preview, even in the development build, while the account App keeps
// its DEV-only tooling and every view keeps the normal Parent settings.
// Synthetic in-memory storage only; no account, network or real data.
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { RepositoryProvider } from '../data/RepositoryProvider'
import { createMemoryStorage } from '../storage/scopedStorage'
import GuestApp from './GuestApp'
import { createSaveTracker } from './saveTracker'

vi.setConfig({ testTimeout: 30_000 })
afterEach(() => { cleanup(); vi.restoreAllMocks() })

const PREVIEW_TEXT = /Developer preview|visual state override|Stage preview/
const treeStage = () => screen.getByRole('img', { name: /^Music tree stage \d$/ }).getAttribute('aria-label')
const stats = () => document.querySelector('.tree-stats')!.textContent

function expectNoPreview() {
  expect(document.querySelector('.developer-preview, .stage-preview-controls, .stage-preview, .preview-toggle')).toBeNull()
  expect(screen.queryByRole('checkbox')).toBeNull()
  expect(screen.queryByLabelText('Stage preview selector')).toBeNull()
  expect(document.body.textContent).not.toMatch(PREVIEW_TEXT)
  // No synthetic stage: the tree and the stats show the real earned Stage 1.
  expect(treeStage()).toBe('Music tree stage 1')
  expect(stats()).toMatch(/^Stage 1/)
  // No preview stage transition overlay inside the tree.
  expect(document.querySelectorAll('.tree-stage-transition')).toHaveLength(0)
}

async function expectSettingsWork() {
  const user = userEvent.setup()
  const toggle = screen.getByRole('button', { name: 'Settings' })
  await user.click(toggle)
  const dialog = screen.getByRole('dialog', { name: 'Settings' })
  expect(within(dialog).getByRole('heading', { name: 'Child Profile' })).toBeTruthy()
  expect(within(dialog).getByRole('heading', { name: 'Data & Backup' })).toBeTruthy()
  await user.click(within(dialog).getByRole('button', { name: 'Close' }))
  expect(document.activeElement).toBe(toggle)
}

describe('Guest Parent: no developer preview (WELCOME-DEMO-REFINE-001)', () => {
  it('runs in the development build, where the account App shows the preview', () => {
    expect(import.meta.env.DEV).toBe(true)
  })

  it('the real guest chain (GuestApp -> App) renders no preview controls, hint or override, even in DEV', async () => {
    render(<GuestApp base={createMemoryStorage()} tracker={createSaveTracker()} locale="en" onUseAccount={vi.fn()} onHome={vi.fn()} />)
    expect(screen.getByRole('heading', { name: /^Magical (spring|summer|autumn|winter) practice$/ })).toBeTruthy()
    expect(screen.getByText('Parent view')).toBeTruthy()
    expectNoPreview()
    // Normal Parent settings and sections stay available.
    expect(document.querySelector('[data-parent-section="daily-practice"]')).not.toBeNull()
    await expectSettingsWork()
    expectNoPreview()
  })

  it('switching roles in the guest App never brings the preview back', async () => {
    const user = userEvent.setup()
    render(<GuestApp base={createMemoryStorage()} tracker={createSaveTracker()} locale="en" onUseAccount={vi.fn()} onHome={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: 'Child' }))
    await user.click(screen.getByRole('button', { name: 'Parent' }))
    expectNoPreview()
  })

  it('App with hideDeveloperTools: no controls and the real stage, with normal Settings', async () => {
    render(<RepositoryProvider storage={createMemoryStorage()}><App hideDeveloperTools /></RepositoryProvider>)
    expectNoPreview()
    await expectSettingsWork()
  })
})

describe('Account (non-guest) App keeps the DEV-only preview unchanged', () => {
  it('shows the toggle, applies a selected stage only while on, and returns to the real stage when off', async () => {
    const user = userEvent.setup()
    render(<RepositoryProvider storage={createMemoryStorage()}><App /></RepositoryProvider>)
    const toggle = screen.getByRole('checkbox', { name: /Developer preview \(off\)/ })
    expect(treeStage()).toBe('Music tree stage 1')
    await user.click(toggle)
    expect(screen.getByText(/Developer preview — visual state override active/)).toBeTruthy()
    await user.click(within(screen.getByLabelText('Stage preview selector')).getByRole('button', { name: 'Stage 4' }))
    expect(treeStage()).toBe('Music tree stage 4')
    expect(stats()).toMatch(/^Stage 4/)
    await user.click(screen.getByRole('checkbox'))
    expect(treeStage()).toBe('Music tree stage 1')
    expect(stats()).toMatch(/^Stage 1/)
    await expectSettingsWork()
  })
})
