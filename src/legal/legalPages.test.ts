// MUSIC-TREE-LEGAL-001: static checks of the standalone legal pages in
// public/. They must load without React, Auth, Supabase or remote assets,
// carry the owner-confirmed identity exactly, and stay visibly a draft.
import { beforeAll, describe, expect, it } from 'vitest'

// Same file-reading pattern as the existing static tests: no Node types are
// needed in the app tsconfig.
let impressum = ''
let datenschutz = ''
let css = ''
beforeAll(async () => {
  const fs: { readFileSync: (path: URL, encoding: 'utf8') => string } = await import(/* @vite-ignore */ ['node', 'fs'].join(':'))
  const read = (relative: string) => fs.readFileSync(new URL(relative, import.meta.url), 'utf8')
  impressum = read('../../public/impressum/index.html')
  datenschutz = read('../../public/datenschutz/index.html')
  css = read('../../public/legal.css')
})
const PAGE_NAMES = ['impressum', 'datenschutz'] as const
const page = (name: (typeof PAGE_NAMES)[number]) => (name === 'impressum' ? impressum : datenschutz)

const ADDRESS_LINES = ['Chu Lu', 'c/o flexdienst – #22787', 'Kurt-Schumacher-Straße 74', '67663 Kaiserslautern', 'Deutschland']
const addressLines = (html: string) => {
  const block = /<address>([\s\S]*?)<\/address>/.exec(html)
  expect(block).not.toBeNull()
  return block![1].split(/<br\s*\/?>/).map((line) => line.trim()).filter(Boolean)
}
const attributeValues = (html: string, attribute: 'href' | 'src') =>
  [...html.matchAll(new RegExp(`\\s${attribute}="([^"]*)"`, 'g'))].map((match) => match[1])

describe('static legal pages', () => {
  it.each(PAGE_NAMES)('%s is a German, self-contained HTML document with a meaningful title and viewport', (name) => {
    const html = page(name)
    expect(html.startsWith('<!doctype html>')).toBe(true)
    expect(html).toContain('<html lang="de">')
    expect(html).toContain('<meta charset="UTF-8" />')
    expect(html).toContain('<meta name="viewport" content="width=device-width, initial-scale=1.0" />')
    expect(html).toContain(name === 'impressum' ? '<title>Impressum – Music Tree</title>' : '<title>Datenschutzerklärung – Music Tree</title>')
    expect(html.match(/<h1\b/g)).toHaveLength(1)
    expect(html).toMatch(/<main\b/)
  })

  it.each(PAGE_NAMES)('%s loads no script, React, Supabase or remote asset', (name) => {
    const html = page(name)
    expect(html).not.toMatch(/<script\b/i)
    expect(html).not.toMatch(/<(iframe|img|object|embed|form|input)\b/i)
    expect(html.toLowerCase()).not.toContain('supabase.co')
    expect(attributeValues(html, 'src')).toEqual([])
    // Only relative links and the confirmed mailto contact.
    for (const href of attributeValues(html, 'href')) {
      expect(href === 'mailto:contact@curigrove.com' || /^\.\.\/[a-z./-]*$/.test(href)).toBe(true)
    }
    expect(html).toContain('<link rel="stylesheet" href="../legal.css" />')
  })

  it.each(PAGE_NAMES)('%s offers home and cross-legal navigation', (name) => {
    const hrefs = attributeValues(page(name), 'href')
    expect(hrefs).toContain('../')
    expect(hrefs).toContain(name === 'impressum' ? '../datenschutz/index.html' : '../impressum/index.html')
    expect(hrefs).not.toContain('../impressum/')
    expect(hrefs).not.toContain('../datenschutz/')
  })

  it.each(PAGE_NAMES)('%s keeps the exact owner-confirmed address and mailto contact', (name) => {
    const html = page(name)
    expect(addressLines(html)).toEqual(ADDRESS_LINES)
    expect(html).toContain('<a href="mailto:contact@curigrove.com">contact@curigrove.com</a>')
  })

  it.each(PAGE_NAMES)('%s is visibly a local, not-for-publication draft with marked open items', (name) => {
    const html = page(name)
    expect(html).toContain('Lokaler Entwurf – nicht zur Veröffentlichung freigegeben.')
    expect(html).toContain('<meta name="robots" content="noindex, nofollow" />')
    expect((html.match(/class="legal-open"/g) ?? []).length).toBeGreaterThan(0)
    expect(html).toContain('Entwurfsstand: 4. Dezember 2026')
  })

  it.each(PAGE_NAMES)('%s invents no legal form, register, VAT, phone or DPO identity and drops the obsolete name/address placeholders', (name) => {
    const html = page(name)
    expect(html).not.toMatch(/Handelsregister|Registernummer|USt-IdNr|Umsatzsteuer-Identifikationsnummer|Telefon|GmbH|UG \(|Inhaber:/)
    expect(html).not.toMatch(/Name des Betreibers|Anschrift folgt|\[Name\]|\[Anschrift\]/)
    // The brand never replaces the legal name.
    expect(addressLines(html)[0]).toBe('Chu Lu')
  })

  it('the Impressum marks § 5 DDG applicability, address suitability, a second channel and § 18 MStV as open', () => {
    expect(impressum).toContain('§ 5 DDG')
    expect(impressum).toMatch(/zustellungsfähige Anschrift/)
    expect(impressum).toMatch(/weiterer Weg zur schnellen, unmittelbaren Kommunikation/)
    expect(impressum).toContain('§ 18 Abs. 2 MStV')
  })

  it('the privacy notice covers the verified processing and keeps unresolved facts open', () => {
    for (const text of [
      'GitHub Pages', 'Supabase', 'localStorage', 'Gast-Daten <strong>nicht</strong> in das Konto übernommen',
      'löscht <strong>nicht</strong> Ihr Konto', 'nur im Arbeitsspeicher', 'kein Foto',
      'keine eigenen Konten für Lehrkräfte', 'keine Funktion zum Hochladen', 'Art. 77 DSGVO',
      'Art. 8 DSGVO', 'Art. 14 DSGVO', '§ 25 TDDDG', 'keine Funktion, ein Konto selbst zu löschen',
    ]) expect(datenschutz).toContain(text)
    // Legal bases, transfers and retention are not asserted as settled.
    expect(datenschutz).not.toMatch(/Art\. 6 Abs\. 1 (S\. 1 )?lit\. [a-f] DSGVO\)? (ist|bildet|dient als)/)
    expect(datenschutz).not.toMatch(/ausschließlich in der EU|Standardvertragsklauseln|Data Privacy Framework|verschlüsselt gespeichert/)
  })

  it('the privacy notice describes the confirmed forwarding flow and retention while keeping unresolved provider terms open', () => {
    const section = /<h2 id="kontakt">([\s\S]*?)<h2 /.exec(datenschutz)?.[1] ?? ''
    expect(section).toContain('Kontakt per E-Mail')
    expect(section).toContain('<a href="mailto:contact@curigrove.com">contact@curigrove.com</a>')
    // Data supplied, purpose and voluntariness.
    for (const text of ['E-Mail-Adresse', 'Inhalt Ihrer Nachricht', 'Anhänge', 'Anfrage zu beantworten', 'freiwillig']) expect(section).toContain(text)
    // Distinct from the Supabase auth emails.
    expect(section).toContain('von den automatischen E-Mails der Anmeldung (Abschnitt 6) getrennt')
    // Unknown facts stay visibly open, not invented.
    const open = /<p class="legal-open">([\s\S]*?)<\/p>/.exec(section)?.[1] ?? ''
    for (const text of ['E-Mail-Anbieter', 'Rolle', 'Gmail', 'privaten Google-Kontos', 'Drittländer']) expect(open).toContain(text)
    for (const text of ['durch Porkbun an Gmail weitergeleitet', 'Antworten werden über Gmail versendet', 'sobald das Anliegen abgeschlossen ist', 'Art. 6 Abs. 1 lit. c DSGVO']) expect(section).toContain(text)
    // Purposes, legal bases, recipients and retention refer to it.
    expect(datenschutz).toContain('Anfragen per E-Mail zu beantworten (Abschnitt 9)')
    expect(datenschutz).toContain('Gast-Speicherung, Kontakt-E-Mails und Daten über Kinder')
    expect(datenschutz).toContain('Porkbun (Weiterleitung) und Google/Gmail (Empfang und Versand) für Kontakt-E-Mails')
    expect(datenschutz).toContain('<strong>Kontakt-E-Mails:</strong> Nachrichten und Anhänge werden gelöscht, sobald das Anliegen abgeschlossen ist')
  })

  it('the stylesheet uses no remote asset, font or import', () => {
    expect(css).not.toMatch(/@import|url\(|https?:\/\//i)
    expect(css).toMatch(/:focus-visible/)
  })
})
