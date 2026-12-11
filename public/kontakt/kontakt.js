// Shared contact form (docs/planning/CONTACT-FORM-PLAN.md). Sends the form
// to the Supabase function "contact" and shows the result. It stores nothing
// in the browser. The key is the public app key that the app already uses.
const ENDPOINT = 'https://elvfdppwiuhsdzoejwcb.supabase.co/functions/v1/contact'
const PUBLIC_KEY = 'sb_publishable_nwG6Ymm9ol0EnHbL6eC12Q_cwzhAU2j'
const FALLBACK = 'Bitte schreiben Sie uns stattdessen an contact@curigrove.com.'
const MESSAGES = {
  invalid: 'Bitte prüfen Sie Ihre Angaben: eine gültige E-Mail-Adresse und eine Nachricht mit mindestens 10 Zeichen.',
  limit: 'Gerade gehen sehr viele Nachrichten ein, deshalb ist das Formular kurz pausiert. ' + FALLBACK,
  failed: 'Die Nachricht konnte nicht gesendet werden. ' + FALLBACK,
}

const form = document.getElementById('contact-form')
const status = document.getElementById('contact-status')
const button = form.querySelector('button[type="submit"]')
const field = (name) => form.elements.namedItem(name)
const topic = new URLSearchParams(location.search).get('thema')
if (topic && Object.hasOwn({ 'music-tree': 1, curigrove: 1, other: 1 }, topic)) field('topic').value = topic
form.hidden = false

const show = (text, kind) => {
  status.textContent = text
  status.dataset.kind = kind
}

form.addEventListener('submit', async (event) => {
  event.preventDefault()
  if (button.disabled) return
  const email = field('email').value.trim()
  const message = field('message').value.trim()
  if (!field('email').checkValidity() || !email || message.length < 10) {
    show(MESSAGES.invalid, 'error')
    return
  }
  button.disabled = true
  show('Wird gesendet …', 'busy')
  let result = 'failed'
  try {
    const response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { apikey: PUBLIC_KEY, 'content-type': 'application/json', 'x-region': 'eu-west-1' },
      body: JSON.stringify({ topic: field('topic').value, email, name: field('name').value.trim(), message, website: field('website').value }),
    })
    const body = await response.json().catch(() => ({}))
    result = response.ok && body.ok === true ? 'sent' : (MESSAGES[body.error] ? body.error : 'failed')
  } catch {
    result = 'failed'
  }
  button.disabled = false
  if (result === 'sent') {
    form.reset()
    form.hidden = true
    show('Danke! Ihre Nachricht wurde gesendet. Wir antworten per E-Mail.', 'sent')
  } else {
    show(MESSAGES[result], 'error')
  }
})
