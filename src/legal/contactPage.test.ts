// @vitest-environment jsdom
// Shared contact form (docs/planning/CONTACT-FORM-PLAN.md): the static page
// and its script, with a mocked network. No real message is sent.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

let html = ''
let script = ''
beforeAll(async () => {
  // jsdom replaces URL, so the path goes to Node's fs as a string.
  const fs: { readFileSync: (path: string, encoding: 'utf8') => string } = await import(/* @vite-ignore */ ['node', 'fs'].join(':'))
  const { fileURLToPath }: { fileURLToPath: (url: string) => string } = await import(/* @vite-ignore */ ['node', 'url'].join(':'))
  const read = (relative: string) => fs.readFileSync(fileURLToPath(new URL(relative, import.meta.url).href), 'utf8')
  html = read('../../public/kontakt/index.html')
  script = read('../../public/kontakt/kontakt.js')
})

const ENDPOINT = /^https:\/\/[a-z0-9]+\.supabase\.co\/functions\/v1\/contact$/
let fetchMock: ReturnType<typeof vi.fn>

function load(search = '') {
  window.history.replaceState(null, '', `/kontakt/index.html${search}`)
  document.documentElement.innerHTML = /<html[^>]*>([\s\S]*)<\/html>/.exec(html)![1]
  new Function(script)()
}
const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const fill = (email: string, message: string, name = '') => {
  el<HTMLInputElement>('contact-email').value = email
  el<HTMLTextAreaElement>('contact-message').value = message
  el<HTMLInputElement>('contact-name').value = name
}
const submit = async () => {
  el<HTMLFormElement>('contact-form').dispatchEvent(new Event('submit', { cancelable: true }))
  await vi.waitFor(() => expect(el<HTMLButtonElement>('contact-form').querySelector('button')!.disabled).toBe(false))
  await new Promise((done) => setTimeout(done, 0))
}
const status = () => el('contact-status').textContent

beforeEach(() => {
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

describe('contact page', () => {
  it('is a self-contained German page that loads only its own files', () => {
    expect(html).toContain('<html lang="de">')
    expect(html).toContain('<meta name="robots" content="noindex, nofollow" />')
    const loaded = [...html.matchAll(/\s(?:src|href)="([^"]*)"/g)].map((match) => match[1]).filter((href) => !href.startsWith('../') || href.endsWith('.css') || href.endsWith('.svg'))
    expect(loaded.filter((href) => !href.startsWith('#'))).toEqual(['../favicon.svg', '../legal.css', './kontakt.js', 'mailto:contact@curigrove.com'])
    expect(html).not.toMatch(/<iframe|<img|https?:\/\//i)
    // The e-mail alternative is always visible, also without JavaScript.
    expect(html.indexOf('mailto:contact@curigrove.com')).toBeLessThan(html.indexOf('<form'))
    expect(html).toContain('<form id="contact-form" class="contact-form" novalidate hidden>')
  })

  it('limits the fields, hides the trap field and warns about sensitive data', () => {
    for (const part of ['name="email" type="email"', 'maxlength="254" required', 'name="name"', 'maxlength="100"', 'name="message"', 'maxlength="5000" required', 'tabindex="-1" autocomplete="off"', 'class="contact-trap" aria-hidden="true"', 'keine Passwörter und keine sensiblen Angaben über Ihr Kind', 'nicht in einer Datenbank gespeichert', '../datenschutz/index.html#kontakt']) expect(html).toContain(part)
    expect([...html.matchAll(/<option value="([^"]+)"/g)].map((match) => match[1])).toEqual(['music-tree', 'curigrove', 'other'])
  })

  it('the script talks only to the contact function, in Ireland, and stores nothing', () => {
    expect(script.match(/https:\/\/[^'"`\s]+/g)).toHaveLength(1)
    expect(script).toMatch(/'x-region': 'eu-west-1'/)
    expect(script).toMatch(/const PUBLIC_KEY = 'sb_publishable_[A-Za-z0-9_-]+'/)
    expect(script).not.toMatch(/sb_secret|service_role|localStorage|sessionStorage|indexedDB|document\.cookie|innerHTML/)
  })

  it('sends a valid message once and shows success only after the function confirms it', async () => {
    load()
    expect(el('contact-form').hidden).toBe(false)
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }))
    fill(' visitor@example.test ', 'Hallo, eine Frage.', 'Ada')
    await submit()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toMatch(ENDPOINT)
    expect(init.method).toBe('POST')
    expect(init.headers).toMatchObject({ 'content-type': 'application/json', 'x-region': 'eu-west-1' })
    expect(JSON.parse(init.body)).toEqual({ topic: 'music-tree', email: 'visitor@example.test', name: 'Ada', message: 'Hallo, eine Frage.', website: '' })
    expect(status()).toContain('Danke! Ihre Nachricht wurde gesendet.')
    expect(el('contact-form').hidden).toBe(true)
  })

  it.each([
    ['a server error', () => new Response(JSON.stringify({ ok: false, error: 'send' }), { status: 502 }), 'konnte nicht gesendet werden'],
    ['the limit', () => new Response(JSON.stringify({ ok: false, error: 'limit' }), { status: 429 }), 'kurz pausiert'],
    ['an unreadable answer', () => new Response('<html>', { status: 200 }), 'konnte nicht gesendet werden'],
    ['ok status without confirmation', () => new Response(JSON.stringify({}), { status: 200 }), 'konnte nicht gesendet werden'],
    ['no network', () => Promise.reject(new TypeError('offline')), 'konnte nicht gesendet werden'],
  ])('%s never shows success, keeps the text and offers the e-mail address', async (_name, answer, text) => {
    load()
    fetchMock.mockImplementation(answer)
    fill('visitor@example.test', 'Hallo, eine Frage.')
    await submit()
    expect(status()).toContain(text)
    expect(status()).toContain('contact@curigrove.com')
    expect(status()).not.toContain('Danke')
    expect(el('contact-form').hidden).toBe(false)
    expect(el<HTMLTextAreaElement>('contact-message').value).toBe('Hallo, eine Frage.')
  })

  it('checks the input in the browser before sending', async () => {
    load()
    for (const [email, message] of [['', 'Hallo, eine Frage.'], ['kein-at', 'Hallo, eine Frage.'], ['visitor@example.test', 'kurz']]) {
      fill(email, message)
      await submit()
      expect(status()).toContain('Bitte prüfen Sie Ihre Angaben')
    }
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('preselects a known topic from the address and ignores unknown ones', () => {
    load('?thema=curigrove')
    expect(el<HTMLSelectElement>('contact-topic').value).toBe('curigrove')
    load('?thema=%22%3E%3Cscript%3E')
    expect(el<HTMLSelectElement>('contact-topic').value).toBe('music-tree')
  })
})
