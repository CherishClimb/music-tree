// @vitest-environment jsdom
// MUSIC-TREE-LEGAL-001: the footer is native, relative, new-tab and inert
// towards storage and network.
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LegalLinks } from './LegalLinks'

afterEach(cleanup)

describe('LegalLinks', () => {
  it('renders a labelled footer navigation with two native links built from the default BASE_URL', () => {
    render(<LegalLinks />)
    const footer = screen.getByRole('contentinfo')
    expect(footer).toHaveProperty('lang', 'de')
    const nav = within(footer).getByRole('navigation', { name: 'Rechtliches' })
    const links = within(nav).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual([
      'Impressum (öffnet in einem neuen Tab)',
      'Datenschutz (öffnet in einem neuen Tab)',
    ])
    const base = import.meta.env.BASE_URL.endsWith('/') ? import.meta.env.BASE_URL : `${import.meta.env.BASE_URL}/`
    expect(links.map((link) => link.getAttribute('href'))).toEqual([`${base}impressum/index.html`, `${base}datenschutz/index.html`])
    for (const link of links) {
      expect(link.tagName).toBe('A')
      expect(link.getAttribute('target')).toBe('_blank')
      expect(link.getAttribute('rel')).toBe('noopener')
      expect(link.getAttribute('href')).not.toMatch(/^[a-z]+:/i)
      expect(link.tabIndex).toBe(0)
    }
  })

  it.each([
    ['./', ['./impressum/index.html', './datenschutz/index.html']],
    ['/', ['/impressum/index.html', '/datenschutz/index.html']],
    ['/music-tree/', ['/music-tree/impressum/index.html', '/music-tree/datenschutz/index.html']],
    ['/music-tree', ['/music-tree/impressum/index.html', '/music-tree/datenschutz/index.html']],
  ])('keeps the base %s for root and repository-subpath hosting', (baseUrl, expected) => {
    render(<LegalLinks baseUrl={baseUrl} />)
    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(expected)
  })

  it('touches no storage and sends no request', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(() => Promise.reject(new Error('no network')))
    const getItem = vi.spyOn(Storage.prototype, 'getItem')
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    const removeItem = vi.spyOn(Storage.prototype, 'removeItem')
    const before = document.cookie
    render(<LegalLinks />)
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(getItem).not.toHaveBeenCalled()
    expect(setItem).not.toHaveBeenCalled()
    expect(removeItem).not.toHaveBeenCalled()
    expect(document.cookie).toBe(before)
    vi.restoreAllMocks()
  })
})
