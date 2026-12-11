// Local test of the contact function with a fake mail server and a fake
// counting endpoint. No real mail, account or network service is used.
// Run: npx deno@2 test --no-config --allow-all supabase/functions/contact/index_test.ts
import { SMTPServer, type SMTPServerAuthentication, type SMTPServerAuthenticationResponse, type SMTPServerDataStream } from 'npm:smtp-server@3.21.9'
import { simpleParser } from 'npm:mailparser@3.15.2'

const SMTP_PORT = 2526
const RPC_PORT = 8787
const FUNCTION_PORT = 8790
const FUNCTION_URL = `http://127.0.0.1:${FUNCTION_PORT}/`
const ORIGIN = 'https://music.curigrove.com'

type Mail = { from: string; to: string; replyTo: string; subject: string; text: string; headers: string[]; auth: string }
const mails: Mail[] = []
let allowNext = true
let rpcCalls = 0
let smtpFails = false
let smtpAuthFails = false

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message)
}

const GMAIL_ENV = { GMAIL_USER: 'owner@example.test', GMAIL_APP_PASSWORD: 'abcd efgh ijkl mnop' }
let log = ''

// `gmail` replaces the two Gmail secrets, so a test can leave one out or empty.
async function withServices(run: () => Promise<void>, gmail: Record<string, string> = GMAIL_ENV) {
  let auth = ''
  const smtp = new SMTPServer({
    disabledCommands: ['STARTTLS'],
    allowInsecureAuth: true,
    onAuth(login: SMTPServerAuthentication, _session: unknown, done: (error: Error | null | undefined, result?: SMTPServerAuthenticationResponse) => void) {
      auth = `${login.username}:${login.password}`
      if (smtpAuthFails) {
        const refused = Object.assign(new Error('Username and Password not accepted'), { responseCode: 535 })
        done(refused)
        return
      }
      done(null, { user: login.username ?? '' })
    },
    onData(stream: SMTPServerDataStream, _session: unknown, done: (error?: Error) => void) {
      if (smtpFails) {
        stream.resume()
        stream.on('end', () => done(new Error('rejected')))
        return
      }
      simpleParser(stream).then((parsed) => {
        mails.push({
          from: parsed.from?.text ?? '', to: (parsed.to as { text: string } | undefined)?.text ?? '',
          replyTo: parsed.replyTo?.text ?? '', subject: parsed.subject ?? '', text: parsed.text ?? '',
          headers: [...parsed.headerLines].map((line) => line.line), auth,
        })
        done()
      })
    },
  })
  await new Promise<void>((done) => smtp.listen(SMTP_PORT, '127.0.0.1', done))
  const rpc = Deno.serve({ port: RPC_PORT, hostname: '127.0.0.1', onListen() {} }, (request) => {
    rpcCalls += 1
    const ok = new URL(request.url).pathname === '/rest/v1/rpc/contact_form_allow' && request.headers.get('apikey') === 'sb_secret_test'
    return Response.json(ok ? allowNext : { code: 'denied' }, { status: ok ? 200 : 401 })
  })
  const fn = new Deno.Command(Deno.execPath(), {
    args: ['run', '--no-config', '--allow-net', '--allow-env', '--allow-read', '--allow-sys', decodeURIComponent(new URL('./index.ts', import.meta.url).pathname).replace(/^\/([A-Za-z]:)/, '$1')],
    env: {
      DENO_SERVE_ADDRESS: `tcp:127.0.0.1:${FUNCTION_PORT}`,
      PORT: String(FUNCTION_PORT),
      SUPABASE_URL: `http://127.0.0.1:${RPC_PORT}`,
      SUPABASE_SECRET_KEYS: JSON.stringify({ default: 'sb_secret_test' }),
      ...gmail,
      CONTACT_SMTP_HOST: '127.0.0.1',
      CONTACT_SMTP_PORT: String(SMTP_PORT),
    },
    stdout: 'null',
    stderr: 'piped',
  }).spawn()
  try {
    for (let tries = 0; ; tries += 1) {
      try {
        await (await fetch(FUNCTION_URL, { method: 'OPTIONS', headers: { origin: ORIGIN }, signal: AbortSignal.timeout(1000) })).body?.cancel()
        break
      } catch {
        if (tries > 60) throw new Error('function did not start')
        await new Promise((done) => setTimeout(done, 200))
      }
    }
    await run()
  } finally {
    fn.kill()
    log = new TextDecoder().decode((await fn.output()).stderr)
    await rpc.shutdown()
    await new Promise<void>((done) => smtp.close(done))
    // Logs may name an error code or a secret's name, never a message, an address or a secret's value.
    assert(!/visitor@example|Hallo|Bitte|owner@example|abcd|efgh|mnop/.test(log), `personal data or a secret in the log: ${log}`)
  }
}

const valid = { topic: 'music-tree', email: 'visitor@example.test', name: 'Ada Muster', message: 'Hallo, eine Frage zu Music Tree.', website: '' }
const post = async (body: unknown, headers: Record<string, string> = {}) => {
  const response = await fetch(FUNCTION_URL, {
    method: 'POST',
    headers: { origin: ORIGIN, 'content-type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
  return { status: response.status, body: await response.json(), allowOrigin: response.headers.get('access-control-allow-origin') }
}

Deno.test('contact function', { sanitizeOps: false, sanitizeResources: false }, async (t) => {
  await withServices(async () => {
    await t.step('a valid message is sent to the owner with the visitor as reply address', async () => {
      const result = await post(valid)
      assert(result.status === 200 && result.body.ok === true, JSON.stringify(result))
      assert(result.allowOrigin === ORIGIN, 'CORS origin')
      assert(mails.length === 1, 'one mail')
      const [mail] = mails
      assert(mail.to === 'owner@example.test', mail.to)
      assert(mail.from.includes('owner@example.test'), mail.from)
      assert(mail.replyTo.includes('visitor@example.test') && mail.replyTo.includes('Ada Muster'), mail.replyTo)
      assert(mail.subject === 'Kontaktformular: Music Tree', mail.subject)
      assert(mail.text.includes('Hallo, eine Frage zu Music Tree.') && mail.text.includes('Thema: Music Tree'), mail.text)
      assert(mail.auth === 'owner@example.test:abcdefghijklmnop', 'app password without spaces')
    })

    await t.step('the other topics and a missing name work', async () => {
      for (const [topic, label] of [['curigrove', 'Curigrove'], ['other', 'Sonstiges']]) {
        const result = await post({ ...valid, topic, name: '' })
        assert(result.status === 200, JSON.stringify(result))
        assert(mails.at(-1)!.subject === `Kontaktformular: ${label}`, mails.at(-1)!.subject)
        assert(mails.at(-1)!.replyTo === 'visitor@example.test', mails.at(-1)!.replyTo)
      }
    })

    await t.step('the hidden field returns success but sends and counts nothing', async () => {
      const before = [mails.length, rpcCalls]
      const result = await post({ ...valid, website: 'https://spam.example' })
      assert(result.status === 200 && result.body.ok === true, JSON.stringify(result))
      assert(mails.length === before[0] && rpcCalls === before[1], 'nothing sent or counted')
    })

    await t.step('invalid input is refused before counting', async () => {
      const before = [mails.length, rpcCalls]
      const cases: unknown[] = [
        { ...valid, topic: 'sales' }, { ...valid, topic: 'constructor' }, { ...valid, email: 'not-an-address' },
        { ...valid, email: 'a@b.test\r\nBcc: x@y.test' }, { ...valid, email: 'x'.repeat(250) + '@b.test' },
        { ...valid, name: 'Ada\r\nBcc: x@y.test' }, { ...valid, name: 'x'.repeat(101) }, { ...valid, message: 'kurz' },
        { ...valid, message: 'x'.repeat(5001) }, { ...valid, message: 'Hallo\u0000 Welt, wie geht es?' }, { ...valid, email: 42 },
        { topic: 'music-tree' }, [valid], null, 'not json',
      ]
      for (const body of cases) {
        const result = await post(body)
        assert(result.status === 400 && result.body.error === 'invalid', `${JSON.stringify(body).slice(0, 60)} -> ${result.status}`)
      }
      assert(mails.length === before[0] && rpcCalls === before[1], 'nothing sent or counted')
    })

    await t.step('line breaks in the message are kept; no extra header can be added', async () => {
      const result = await post({ ...valid, message: 'Zeile eins\nBcc: x@y.test\nZeile drei' })
      assert(result.status === 200, JSON.stringify(result))
      const mail = mails.at(-1)!
      assert(!mail.headers.some((line) => /^bcc:/i.test(line)), 'no Bcc header')
      assert(mail.text.includes('Bcc: x@y.test'), 'stays in the body')
    })

    await t.step('wrong origin, method, type and size are refused', async () => {
      const before = mails.length
      let response = await fetch(FUNCTION_URL, { method: 'POST', headers: { origin: 'https://evil.example', 'content-type': 'application/json' }, body: JSON.stringify(valid) })
      assert(response.status === 403 && !response.headers.get('access-control-allow-origin'), 'origin')
      await response.body?.cancel()
      response = await fetch(FUNCTION_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(valid) })
      assert(response.status === 403, 'no origin')
      await response.body?.cancel()
      response = await fetch(FUNCTION_URL, { headers: { origin: ORIGIN } })
      assert(response.status === 405, 'GET')
      await response.body?.cancel()
      assert((await post(JSON.stringify(valid), { 'content-type': 'text/plain' })).status === 415, 'type')
      assert((await post({ ...valid, padding: 'x'.repeat(20_000) })).status === 413, 'size')
      const preflight = await fetch(FUNCTION_URL, { method: 'OPTIONS', headers: { origin: 'https://www.curigrove.com' } })
      assert(preflight.status === 204 && preflight.headers.get('access-control-allow-origin') === 'https://www.curigrove.com', 'preflight')
      assert(/x-region/.test(preflight.headers.get('access-control-allow-headers') ?? ''), 'x-region allowed')
      await preflight.body?.cancel()
      assert(mails.length === before, 'nothing sent')
    })

    await t.step('the limit stops sending', async () => {
      allowNext = false
      const before = mails.length
      const result = await post(valid)
      allowNext = true
      assert(result.status === 429 && result.body.error === 'limit', JSON.stringify(result))
      assert(mails.length === before, 'nothing sent')
    })

    await t.step('a mail server error is reported, never as success', async () => {
      smtpFails = true
      const result = await post(valid)
      smtpFails = false
      assert(result.status === 502 && result.body.error === 'send', JSON.stringify(result))
      assert(/^E[A-Z]+$/.test(result.body.code), `error code: ${JSON.stringify(result.body)}`)
    })

    await t.step('a refused Gmail login is reported as EAUTH 535, never as success', async () => {
      smtpAuthFails = true
      const before = mails.length
      const result = await post(valid)
      smtpAuthFails = false
      assert(result.status === 502 && result.body.error === 'send' && result.body.code === 'EAUTH' && result.body.smtp === 535, JSON.stringify(result))
      assert(Object.keys(result.body).sort().join() === 'code,error,ok,smtp', 'nothing else in the reply')
      assert(mails.length === before, 'nothing sent')
    })
  })
  assert(log.includes('contact: secret GMAIL_USER: set') && log.includes('contact: secret GMAIL_APP_PASSWORD: set'), log)
  assert(log.includes('contact: sending failed EAUTH 535'), log)
})

Deno.test('missing or empty Gmail secrets are reported by name only, before counting', { sanitizeOps: false, sanitizeResources: false }, async () => {
  // GMAIL_USER is left out, the app password is only spaces, and a lookalike name is present.
  await withServices(async () => {
    const before = [mails.length, rpcCalls]
    const result = await post(valid)
    assert(result.status === 503 && result.body.ok === false && result.body.error === 'setup', JSON.stringify(result))
    assert(JSON.stringify(result.body.missing) === '["GMAIL_USER","GMAIL_APP_PASSWORD"]', JSON.stringify(result.body))
    assert(Object.keys(result.body).sort().join() === 'error,missing,ok', 'nothing else in the reply')
    assert(mails.length === before[0] && rpcCalls === before[1], 'nothing sent or counted')
  }, { GMAIL_APP_PASSWORD: '   ', GMAIL_USERNAME: 'owner@example.test' })
  assert(log.includes('contact: secret GMAIL_USER: absent'), log)
  assert(log.includes('contact: secret GMAIL_APP_PASSWORD: empty'), log)
  assert(log.includes('"GMAIL_USERNAME"') && log.includes('project 127'), log)
})
