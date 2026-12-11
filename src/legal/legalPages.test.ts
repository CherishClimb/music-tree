// MUSIC-TREE-LEGAL-001: static checks of the standalone legal pages in
// public/. They must load without React, Auth, Supabase or remote assets,
// carry the owner-confirmed identity exactly, and state the final reviewed text
// (MUSIC-TREE-LEGAL-FINALIZE-IMPL-001) without draft markers or invented claims.
// Passing tests are not legal clearance: see docs/legal/FINAL-RELEASE-CHECK.md.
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
// Plain links to provider documents. Nothing is loaded from them.
const PROVIDER_LINKS = [
  'https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement',
  'https://policies.google.com/privacy/frameworks?hl=de',
  'https://policies.google.com/privacy?hl=de',
  'https://policies.google.com/technologies/retention?hl=de',
  'https://porkbun.com/legal/agreement/data_processing_addendum',
  'https://supabase.com/legal/customer-resources/data-processing-addendum',
  'https://supabase.com/legal/customer-resources/subprocessor-list',
  'https://supabase.com/legal/privacy-resources/data-residency-and-transfers-faq',
]
const section = (id: string) => new RegExp(`<h2 id="${id}">([\\s\\S]*?)(?=<h2 |</main>)`).exec(datenschutz)?.[1] ?? ''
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
    expect(html).not.toMatch(/<(iframe|img|object|embed|form|input|video|audio|source|base)\b/i)
    expect(html).not.toMatch(/\ssrcset=|\sstyle=|<style\b|http-equiv|\son[a-z]+=/i)
    // No backend address; supabase.com documents are ordinary links.
    expect(html).not.toMatch(/supabase\.co(?!m\b)/i)
    expect(attributeValues(html, 'src')).toEqual([])
    // Everything the browser loads by itself is local.
    const loaded = [...html.matchAll(/<link\b[^>]*>/g)].flatMap((match) => attributeValues(match[0], 'href'))
    expect(loaded).toEqual(['../favicon.svg', '../legal.css'])
    // Only relative links, the confirmed mailto contact and the listed provider documents.
    const external = attributeValues(html, 'href').filter((href) => href !== 'mailto:contact@curigrove.com' && !/^\.\.\/[a-z./-]*$/.test(href))
    expect([...new Set(external)].sort()).toEqual(name === 'impressum' ? [] : PROVIDER_LINKS)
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

  it.each(PAGE_NAMES)('%s is the dated final text without draft markers or internal review notes', (name) => {
    const html = page(name)
    expect(html).not.toMatch(/Entwurf –|Entwurfsstand|Lokaler Entwurf|Local draft|legal-(draft|open)|(zu|noch) (prüfen|ergänzen|bestätigen|offen)/)
    expect(html).toContain('<meta name="robots" content="noindex, nofollow" />')
    expect(html.match(/\d{1,2}\. Dezember 2026/g)).toEqual(['11. Dezember 2026'])
    expect(html).toContain('Stand: 11. Dezember 2026')
  })

  it.each(PAGE_NAMES)('%s invents no legal form, register, VAT, phone or DPO identity and drops the obsolete name/address placeholders', (name) => {
    const html = page(name)
    expect(html).not.toMatch(/Handelsregister|Registernummer|USt-IdNr|Umsatzsteuer-Identifikationsnummer|Telefon|GmbH|UG \(|Inhaber:/)
    expect(html).not.toMatch(/Name des Betreibers|Anschrift folgt|\[Name\]|\[Anschrift\]/)
    // The withdrawn contact-form and e-mail providers stay out; the form is in-house.
    expect(html).not.toMatch(/form\.?taxi|brevo|mailjet/i)
    // The brand never replaces the legal name.
    expect(addressLines(html)[0]).toBe('Chu Lu')
  })

  it('the Impressum names the operator and both sites and contains no contract or legal-clearance claims', () => {
    expect(impressum).toContain('Music Tree ist ein Angebot von Chu Lu als natürlicher Person unter der Marke Curigrove.')
    expect(impressum).toContain('www.curigrove.com und music.curigrove.com')
    expect([...impressum.matchAll(/<h2>(.*?)<\/h2>/g)].map((match) => match[1])).toEqual(['Anbieter', 'Kontakt', 'Geltungsbereich', 'Datenschutz'])
    expect(impressum).not.toMatch(/FlexPlus|Bevollmächtigung|rechtlich geprüft|§ 18|§ 5 DDG/)
  })

  it('the privacy notice covers the verified processing without unsupported claims', () => {
    for (const text of [
      'GitHub Pages', 'Supabase', 'localStorage', 'Gast-Daten <strong>nicht</strong> in das Konto übernommen',
      'löscht <strong>nicht</strong> Ihr Konto', 'nur im Arbeitsspeicher', 'kein Foto',
      'keine eigenen Konten für Lehrkräfte', 'keine Funktion zum Hochladen', 'Region West EU (Irland, eu-west-1)',
    ]) expect(datenschutz).toContain(text)
    // No EU-only storage, encryption or tested-isolation claim.
    expect(datenschutz).not.toMatch(/ausschließlich in der EU|nur in der EU|verschlüsselt gespeichert/)
    expect(section('cloud')).toContain('auf die Datensätze ihres eigenen Kontos beschränken sollen')
    expect(section('cloud')).toContain('Der Betreiber kann als Verwalter des Projekts technisch')
  })

  it('names role, transfer safeguards and retention limits for each provider', () => {
    for (const text of ['GitHub, Inc., USA', 'IP-Adresse', 'EU-Standardvertragsklauseln', 'Data Privacy Framework', 'feste Frist für Besucherprotokolle wird dort nicht genannt']) expect(section('hosting')).toContain(text)
    for (const text of ['in unserem Auftrag', 'Supabase Pte. Ltd., Singapur', 'Supabase, Inc., USA', 'EU-Standardvertragsklauseln', 'außerhalb der EU']) expect(section('konto')).toContain(text)
    for (const text of ['GitHub, Inc., USA', 'Supabase als Auftragsverarbeiter', 'Porkbun (Weiterleitung) und Google/Gmail (Empfang und Versand) für Kontakt-E-Mails']) expect(section('empfaenger')).toContain(text)
  })

  it('states exactly the approved legal bases and never extends the parent contract to the child', () => {
    const text = section('zwecke')
    // A new basis must be added here deliberately. The child's records rest on
    // docs/legal/LEGITIMATE-INTEREST-ASSESSMENT.md (PO decision, 2026-12-07).
    const bases = [...text.matchAll(/<li><strong>(.*?):<\/strong>(.*?)<\/li>/g)].map((match) => [match[1], match[2].match(/lit\. [a-f](?:, [a-f])*(?: oder [a-f])?/g)?.join()])
    expect(bases).toEqual([
      ['Auslieferung der Website', 'lit. f'],
      ['Konto der Eltern', 'lit. b'],
      ['Angaben über das Kind bei Konten', 'lit. f'],
      ['Kontakt-E-Mails und Kontaktformular', 'lit. f, b oder c'],
    ])
    expect(text).toContain('Das Kind ist nicht Vertragspartner.')
    expect(text).toContain('Music Tree holt derzeit keine Einwilligung ein.')
    // Art. 13(1)(d): the specific interests, the balancing and the objection are named.
    for (const part of ['das von den Eltern gewünschte Übungstagebuch bereitzustellen', 'das Üben ihres Kindes zu begleiten', 'seinen eigenen Fortschritt', 'seinen Schutz besonders berücksichtigt', 'nicht für Werbung', 'Informationen zur Abwägung erhalten Sie auf Anfrage', 'Eltern und Kind können widersprechen']) expect(text).toContain(part)
    expect(text).toContain('Anfragen per E-Mail oder Kontaktformular zu beantworten (Abschnitt 9)')
  })

  it('describes browser storage as the app uses it (§ 25 TDDDG)', () => {
    expect(section('zwecke')).toContain('unbedingt erforderlich')
    expect(section('zwecke')).toContain('§ 25 Abs. 2 Nr. 2 TDDDG')
    // The Supabase SDK tests storage when it loads; GuestEntry only when a guest tree is opened.
    expect(section('gast')).toContain('prüft die eingebundene Anmelde-Software von Supabase kurz')
    expect(section('gast')).toContain('Erst wenn Sie einen Gast-Baum öffnen, prüft Music Tree kurz')
    expect(datenschutz).not.toContain('Speichertest beim Öffnen der Startseite')
    // AuthGate/CloudGate remove only the copy that the cloud has confirmed.
    for (const part of ['alle Änderungen in der Cloud gespeichert sind, entfernt Music Tree die aktuelle lokale Kopie', 'Noch nicht gespeicherte Änderungen, Sicherheitskopien, Positionen und die Zuordnung bleiben', 'Auf gemeinsam genutzten Geräten']) expect(section('cloud')).toContain(part)
    expect(datenschutz).not.toContain('Diese Kopien bleiben auch nach dem Abmelden im Browser')
  })

  it('describes children\'s data, its source and the missing age check, with a text for children', () => {
    const text = section('kinder')
    for (const part of ['von Eltern verwaltete Konten', 'stammen von den Eltern', 'mittelbar erhobenen Daten', 'weder das Alter noch die Elterneigenschaft', '<strong>Für Kinder:</strong>', 'zusammen mit deinen Eltern']) expect(text).toContain(part)
    expect(text).toContain('wenn du nicht möchtest, dass wir deine Übungen speichern')
    // The app has no screen to correct saved practice entries.
    expect(text).not.toContain('berichtigen')
    expect(section('rechte')).toContain('in der App derzeit nicht einzeln ändern oder löschen')
  })

  it('describes postcards as local pictures that only the user passes on', () => {
    const text = section('geschichte')
    for (const part of ['nur im Arbeitsspeicher Ihres Browsers', 'lädt keine Postkarte hoch', 'keine Online-Galerie', 'PNG-Datei heruntergeladen', 'Teilen-Menü', 'Übergeben wird nur dieses Bild', 'keine Übungseinträge, Kontodaten oder Empfänger', 'nach ihren eigenen Bedingungen', 'können persönliche Angaben enthalten']) expect(text).toContain(part)
    expect(datenschutz).not.toContain('keine Funktion, Daten mit anderen Personen zu teilen')
    expect(datenschutz).not.toMatch(/Zeitkapsel|Tonaufnahme/)
  })

  it('keeps manual deletion, its limits and all data-subject rights', () => {
    const deletion = section('speicherdauer')
    for (const text of ['keine Funktion, ein Konto selbst zu löschen', 'bearbeitet die Anfrage manuell', 'innerhalb eines Monats', 'keine Passwörter', 'keine lokalen Browser- oder Sicherheitskopien', 'wird nicht zugesagt']) expect(deletion).toContain(text)
    const rights = section('rechte')
    for (const article of ['Art. 15', 'Art. 16', 'Art. 17', 'Art. 18', 'Art. 20', 'Art. 21', 'Art. 7 Abs. 3', 'Art. 77']) expect(rights).toContain(`${article} DSGVO`)
    expect(rights).toContain('<strong>Widerspruchsrecht:</strong>')
    expect(rights).toContain('auch das Kind selbst kann widersprechen')
  })

  it('the privacy notice describes the confirmed forwarding flow, the private Gmail role and retention', () => {
    const text = section('kontakt')
    expect(text).toContain('Kontakt per E-Mail')
    expect(text).toContain('<a href="mailto:contact@curigrove.com">contact@curigrove.com</a>')
    // Data supplied, purpose and voluntariness.
    for (const part of ['E-Mail-Adresse', 'Inhalt Ihrer Nachricht', 'Anhänge', 'Anfrage zu beantworten', 'freiwillig']) expect(text).toContain(part)
    // Distinct from the Supabase auth emails.
    expect(text).toContain('von den automatischen E-Mails der Anmeldung (Abschnitt 6) getrennt')
    // Roles as the providers state them; no Workspace contract is claimed.
    for (const part of ['nicht um Google Workspace', 'Porkbun übernimmt die Weiterleitung als Auftragsverarbeiter', 'keinen Auftragsverarbeitungsvertrag', 'nicht als Auftragsverarbeiter zu handeln', 'außerhalb der EU']) expect(text).toContain(part)
    for (const part of ['durch Porkbun an Gmail weitergeleitet', 'Antworten werden über Gmail versendet', 'sobald das Anliegen abgeschlossen ist', 'Art. 6 Abs. 1 lit. f DSGVO', 'Art. 6 Abs. 1 lit. b DSGVO', 'Art. 6 Abs. 1 lit. c DSGVO']) expect(text).toContain(part)
    expect(section('speicherdauer')).toContain('<strong>Kontakt-E-Mails:</strong> Nachrichten und Anhänge werden gelöscht, sobald das Anliegen abgeschlossen ist')
  })

  it('describes the shared contact form as it works: Supabase in Ireland, Gmail, no stored message', () => {
    const text = section('kontakt')
    expect(text).toContain('<h3 id="kontaktformular">Kontaktformular</h3>')
    expect(text).toContain('<a href="../kontakt/index.html">Kontaktformular</a>')
    for (const part of ['das gewählte Thema, Ihre E-Mail-Adresse, ein freiwillig angegebener Name und Ihre Nachricht', 'Region West EU (Irland)', 'IP-Adresse', 'über Gmail an unser Postfach', 'als Antwortadresse', 'Porkbun ist daran nicht beteiligt', 'nicht in der Datenbank von Music Tree gespeichert', 'ohne Angaben zu Ihrer Person', 'Zählungen, die älter als zwei Tage sind, werden gelöscht, sobald über das Formular die nächste gültige Nachricht abgeschickt wird', 'bleiben sie bis dahin gespeichert', 'Supabase handelt dabei als Auftragsverarbeiter']) expect(text).toContain(part)
    // The counts are removed only when a later message runs the limit check (supabase/contact-form.sql), not on a timer.
    expect(datenschutz).not.toMatch(/Zählung[^<]*(wird|werden) nach zwei Tagen gelöscht/)
    expect(section('empfaenger')).toContain('und für das Kontaktformular')
    expect(section('empfaenger')).toContain('Google/Gmail auch für Nachrichten aus dem Kontaktformular')
    expect(section('speicherdauer')).toContain('<strong>Kontaktformular:</strong> Die Nachricht wird nicht in der Datenbank gespeichert')
    expect(section('speicherdauer')).toContain('Zählungen, die älter als zwei Tage sind, werden beim nächsten gültigen Absenden des Formulars gelöscht und können bis dahin länger gespeichert bleiben.')
    expect(impressum).toContain('<p>Kontaktformular: <a href="../kontakt/index.html">music.curigrove.com/kontakt</a></p>')
  })

  it('the stylesheet uses no remote asset, font or import', () => {
    expect(css).not.toMatch(/@import|url\(|https?:\/\//i)
    expect(css).toMatch(/:focus-visible/)
  })
})
