// Shared contact form for Curigrove and its subprojects
// (docs/planning/CONTACT-FORM-PLAN.md). Each valid message is sent to the
// operator's Gmail mailbox; nothing is stored except an hourly count
// (supabase/contact-form.sql).
//
// Deploy: Supabase dashboard -> Edge Functions -> contact -> paste this file.
// Secrets (Edge Functions -> Secrets): GMAIL_USER, GMAIL_APP_PASSWORD.
// CONTACT_SMTP_HOST and CONTACT_SMTP_PORT exist only for local tests.
import nodemailer from 'npm:nodemailer@10.6.4'
import { createClient } from 'npm:@supabase/supabase-js@2.117.3'

const ORIGINS = new Set(['https://music.curigrove.com', 'https://www.curigrove.com', 'https://curigrove.com'])
const TOPICS: Record<string, string> = { 'music-tree': 'Music Tree', curigrove: 'Curigrove', other: 'Sonstiges' }
const MAX = { body: 16_000, name: 100, email: 254, message: 5_000 }
const MIN_MESSAGE = 10
const EMAIL = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/

type Contact = { topic: string; email: string; name: string; message: string }

const env = (name: string) => Deno.env.get(name)?.trim() ?? ''

// Line breaks are allowed in the message only; no field may carry other control characters.
const hasControl = (text: string, allowLineBreaks: boolean) =>
  [...text].some((char) => {
    const code = char.charCodeAt(0)
    if (allowLineBreaks && (char === '\n' || char === '\r' || char === '\t')) return false
    return code < 32 || code === 127
  })

const cors = (origin: string) => ({
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'apikey, authorization, content-type, x-client-info, x-region',
  'Access-Control-Max-Age': '86400',
  Vary: 'Origin',
})

// `detail` carries only secret names or a mail error code, never a value or an address.
const reply = (status: number, error: string | null, origin?: string, detail: Record<string, unknown> = {}) =>
  Response.json(error ? { ok: false, error, ...detail } : { ok: true }, { status, headers: origin ? cors(origin) : { Vary: 'Origin' } })

const SECRETS = ['GMAIL_USER', 'GMAIL_APP_PASSWORD'] as const

// Whether each Gmail secret reaches the function: 'set', 'empty' or 'absent'. Values are never logged.
function missingSecrets(): string[] {
  const missing: string[] = []
  for (const name of SECRETS) {
    const value = Deno.env.get(name)
    const state = value === undefined ? 'absent' : value.trim() ? 'set' : 'empty'
    console.error(`contact: secret ${name}: ${state}`)
    if (state !== 'set') missing.push(name)
  }
  if (missing.length) {
    let similar: string[]
    try {
      similar = Object.keys(Deno.env.toObject()).filter((name) => /gmail|mail|smtp|pass/i.test(name))
    } catch {
      similar = ['(names not readable)']
    }
    let project = 'unknown'
    try {
      project = new URL(env('SUPABASE_URL')).hostname.split('.')[0]
    } catch {
      // keep 'unknown'
    }
    console.error(`contact: Gmail secrets missing; project ${project}; similar secret names ${JSON.stringify(similar)}`)
  }
  return missing
}

// Mail errors are reduced to their code (e.g. EAUTH) and the server's reply number (e.g. 535).
const mailError = (error: unknown) => {
  const { code, responseCode } = (error ?? {}) as { code?: unknown; responseCode?: unknown }
  return {
    code: typeof code === 'string' && /^E[A-Z]{2,15}$/.test(code) ? code : 'unknown',
    smtp: typeof responseCode === 'number' && Number.isInteger(responseCode) ? responseCode : null,
  }
}

// Returns the checked fields, 'trap' for a filled hidden field, or null.
function readContact(data: unknown): Contact | 'trap' | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null
  const record = data as Record<string, unknown>
  const field = (key: string) => {
    const value = record[key]
    if (value === undefined) return ''
    return typeof value === 'string' ? value.trim() : null
  }
  const [topic, email, name, message, website] = ['topic', 'email', 'name', 'message', 'website'].map(field)
  if (website === null || website) return 'trap'
  if (topic === null || email === null || name === null || message === null) return null
  if (!Object.hasOwn(TOPICS, topic)) return null
  if (email.length > MAX.email || !EMAIL.test(email) || hasControl(email, false)) return null
  if (name.length > MAX.name || hasControl(name, false)) return null
  if (message.length < MIN_MESSAGE || message.length > MAX.message || hasControl(message, true)) return null
  return { topic, email, name, message }
}

// Counts the message in the database; false when the hourly or daily limit is reached.
async function withinLimit(): Promise<boolean> {
  let key: string
  try {
    key = (JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}') as Record<string, string>).default ?? ''
  } catch {
    key = ''
  }
  key ||= env('SUPABASE_SERVICE_ROLE_KEY')
  if (!env('SUPABASE_URL') || !key) return false
  const client = createClient(env('SUPABASE_URL'), key, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await client.rpc('contact_form_allow')
  if (error) console.error('contact: limit check failed', error.code ?? 'unknown')
  return !error && data === true
}

// Returns null when Gmail accepted the message, otherwise the reduced error.
async function send(contact: Contact): Promise<ReturnType<typeof mailError> | null> {
  const user = env('GMAIL_USER')
  const pass = env('GMAIL_APP_PASSWORD').replace(/\s+/g, '')
  const port = Number(env('CONTACT_SMTP_PORT') || 465)
  const transport = nodemailer.createTransport({
    host: env('CONTACT_SMTP_HOST') || 'smtp.gmail.com',
    port,
    secure: port === 465,
    auth: { user, pass },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  })
  const topic = TOPICS[contact.topic]
  try {
    await transport.sendMail({
      from: { name: 'Curigrove Kontaktformular', address: user },
      to: user,
      replyTo: contact.name ? { name: contact.name, address: contact.email } : contact.email,
      subject: `Kontaktformular: ${topic}`,
      text: [`Thema: ${topic}`, `Name: ${contact.name || '-'}`, `E-Mail: ${contact.email}`, '', contact.message].join('\n'),
    })
    return null
  } catch (error) {
    // Only the error code and reply number are logged, never the message or an address.
    const reduced = mailError(error)
    console.error(`contact: sending failed ${reduced.code} ${reduced.smtp ?? ''}`.trim())
    return reduced
  } finally {
    transport.close()
  }
}

Deno.serve(async (request) => {
  const origin = request.headers.get('origin') ?? ''
  if (!ORIGINS.has(origin)) return reply(403, 'origin')
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) })
  if (request.method !== 'POST') return reply(405, 'method', origin)
  if (!(request.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) return reply(415, 'invalid', origin)
  if (Number(request.headers.get('content-length') ?? 0) > MAX.body) return reply(413, 'invalid', origin)
  const raw = await request.text()
  if (raw.length > MAX.body) return reply(413, 'invalid', origin)
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return reply(400, 'invalid', origin)
  }
  const contact = readContact(data)
  // A filled hidden field looks like success to the sender, but nothing is sent or counted.
  if (contact === 'trap') return reply(200, null, origin)
  if (!contact) return reply(400, 'invalid', origin)
  // A setup problem is reported by secret name only, before anything is counted.
  const missing = missingSecrets()
  if (missing.length) return reply(503, 'setup', origin, { missing })
  if (!(await withinLimit())) return reply(429, 'limit', origin)
  const failure = await send(contact)
  if (failure) return reply(502, 'send', origin, failure)
  return reply(200, null, origin)
})
