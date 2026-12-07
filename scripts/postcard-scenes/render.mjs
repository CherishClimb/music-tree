// Paints the postcard backgrounds with local headless Chrome and writes them to
// src/memories/postcards/scenes. Needs no dependency and no network.
// Usage: node scripts/postcard-scenes/render.mjs <scratch-dir> [chrome-path]
import { spawn } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, extname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const out = resolve(here, '../../src/memories/postcards/scenes')
const profile = resolve(process.argv[2], `scene-profile-${Date.now()}`)
const chrome = spawn(process.argv[3] ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', `--user-data-dir=${profile}`, '--remote-debugging-port=0', '--no-first-run', '--disable-background-networking', '--force-color-profile=srgb', 'about:blank'], { stdio: 'ignore' })
const sleep = (ms) => new Promise((done) => setTimeout(done, ms))
try {
  const portFile = resolve(profile, 'DevToolsActivePort')
  for (let tries = 0; !existsSync(portFile) && tries < 200; tries += 1) await sleep(100)
  const port = readFileSync(portFile, 'utf8').split('\n')[0].trim()
  const page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((target) => target.type === 'page')
  const socket = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail })
  let id = 0
  const evaluate = (expression) => new Promise((done, fail) => {
    const call = ++id
    const listen = ({ data }) => {
      const message = JSON.parse(data)
      if (message.id !== call) return
      socket.removeEventListener('message', listen)
      if (message.error || message.result.exceptionDetails) fail(new Error(JSON.stringify(message.error ?? message.result.exceptionDetails.exception?.description)))
      else done(message.result.result.value)
    }
    socket.addEventListener('message', listen)
    socket.send(JSON.stringify({ id: call, method: 'Runtime.evaluate', params: { expression, returnByValue: true, awaitPromise: true } }))
  })
  await evaluate(['art.js', 'paint.js'].map((file) => readFileSync(resolve(here, file), 'utf8')).join('\n') + '\n;0')
  // The PO's pictures: artwork/<scene>.png, .jpg or .webp, at any resolution.
  const artwork = Object.fromEntries(readdirSync(resolve(here, 'artwork')).filter((file) => /\.(png|jpe?g|webp)$/.test(file))
    .map((file) => [file.slice(0, -extname(file).length), `data:image/${extname(file).slice(1).replace('jpg', 'jpeg')};base64,${readFileSync(resolve(here, 'artwork', file), 'base64')}`]))
  await evaluate(`window.artwork = ${JSON.stringify(artwork)};0`)
  for (const name of await evaluate('window.sceneNames')) {
    const { full, thumb } = await evaluate(`window.paintScene(${JSON.stringify(name)})`)
    for (const [file, url] of [[`${name}.webp`, full], [`${name}-thumb.webp`, thumb]]) {
      const bytes = Buffer.from(url.split(',')[1], 'base64')
      writeFileSync(resolve(out, file), bytes)
      console.log(file, bytes.length)
    }
  }
  socket.close()
} finally {
  chrome.kill()
  await sleep(600)
  try { rmSync(profile, { recursive: true, force: true }) } catch { /* Chrome may still hold the throwaway profile */ }
}
