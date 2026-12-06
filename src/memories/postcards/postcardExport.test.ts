// @vitest-environment jsdom
// MT-E1.2 local postcard saving: file name, route detection, download link
// and system menu, with synthetic bytes and browser doubles only.
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  detectSaveRoutes, downloadPostcard, isAppleTouchDevice, openSystemSaveMenu, postcardFile, postcardFileName,
  PostcardSaveError, type SavePlatform,
} from './postcardExport'

const PNG_BYTES = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 5, 6, 7])
const png = () => new Blob([PNG_BYTES], { type: 'image/png' })
const bytesOf = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer())

const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
const IPAD_DESKTOP_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15'
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36'
const WINDOWS_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'

const platformOf = (overrides: Partial<SavePlatform>): SavePlatform => ({
  userAgent: WINDOWS_UA, platform: 'Win32', maxTouchPoints: 0, coarsePointer: false,
  share: vi.fn(async () => undefined), canShare: vi.fn(() => true), ...overrides,
})
const iphone = (overrides: Partial<SavePlatform> = {}) => platformOf({ userAgent: IPHONE_UA, platform: 'iPhone', maxTouchPoints: 5, coarsePointer: true, ...overrides })

afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks() })

describe('file name and file', () => {
  it('is a neutral dated .png name without identifiers', () => {
    expect(postcardFileName(new Date(2026, 0, 7, 23, 59))).toBe('music-tree-postcard-2026-01-07.png')
    expect(postcardFileName(new Date(2026, 11, 5))).toBe('music-tree-postcard-2026-12-05.png')
    expect(postcardFileName()).toMatch(/^music-tree-postcard-\d{4}-\d{2}-\d{2}\.png$/)
  })

  it('wraps the composed PNG unchanged as an image/png file', async () => {
    const file = postcardFile(png(), 'music-tree-postcard-2026-12-05.png')
    expect(file.name).toBe('music-tree-postcard-2026-12-05.png')
    expect(file.type).toBe('image/png')
    expect(await bytesOf(file)).toEqual(PNG_BYTES)
  })

  it('refuses a missing, empty or non-PNG image', () => {
    expect(() => postcardFile(new Blob([], { type: 'image/png' }), 'x.png')).toThrow(PostcardSaveError)
    expect(() => postcardFile(new Blob([PNG_BYTES], { type: 'image/svg+xml' }), 'x.png')).toThrow(PostcardSaveError)
    expect(() => postcardFile(null as unknown as Blob, 'x.png')).toThrow(PostcardSaveError)
  })
})

describe('save routes', () => {
  const file = () => postcardFile(png(), 'music-tree-postcard-2026-12-05.png')

  it('offers the Photos menu only on an iPhone/iPad that can share this file', () => {
    const phone = iphone()
    expect(detectSaveRoutes(file(), phone)).toEqual({ photosMenu: true, touch: true })
    const [[data]] = vi.mocked(phone.canShare!).mock.calls
    expect(data.files).toHaveLength(1)
    expect(data.files![0].type).toBe('image/png')
    // iPadOS in desktop mode reports a Mac with touch points.
    expect(detectSaveRoutes(file(), platformOf({ userAgent: IPAD_DESKTOP_UA, platform: 'MacIntel', maxTouchPoints: 5, coarsePointer: true }))).toEqual({ photosMenu: true, touch: true })
  })

  it('falls back to the download when a capability check fails or throws', () => {
    expect(detectSaveRoutes(file(), iphone({ canShare: vi.fn(() => false) }))).toEqual({ photosMenu: false, touch: true })
    expect(detectSaveRoutes(file(), iphone({ canShare: undefined }))).toEqual({ photosMenu: false, touch: true })
    expect(detectSaveRoutes(file(), iphone({ share: undefined }))).toEqual({ photosMenu: false, touch: true })
    expect(detectSaveRoutes(file(), iphone({ canShare: vi.fn(() => { throw new TypeError('no') }) }))).toEqual({ photosMenu: false, touch: true })
  })

  it('uses the download on Android, desktops and Macs without touch, even where sharing exists', () => {
    const android = platformOf({ userAgent: ANDROID_UA, platform: 'Linux armv8l', maxTouchPoints: 5, coarsePointer: true })
    expect(detectSaveRoutes(file(), android)).toEqual({ photosMenu: false, touch: true })
    expect(android.canShare).not.toHaveBeenCalled()
    expect(detectSaveRoutes(file(), platformOf({}))).toEqual({ photosMenu: false, touch: false })
    const mac = platformOf({ userAgent: IPAD_DESKTOP_UA, platform: 'MacIntel', maxTouchPoints: 0 })
    expect(isAppleTouchDevice(mac)).toBe(false)
    expect(detectSaveRoutes(file(), mac)).toEqual({ photosMenu: false, touch: false })
  })
})

describe('download', () => {
  it('clicks one temporary link with the URL and name, then removes it', () => {
    const container = document.createElement('div')
    document.body.append(container)
    const clicks: { href: string; download: string; connected: boolean }[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicks.push({ href: this.getAttribute('href') ?? '', download: this.download, connected: this.isConnected })
    })
    downloadPostcard('blob:preview-1', 'music-tree-postcard-2026-12-05.png', container)
    expect(clicks).toEqual([{ href: 'blob:preview-1', download: 'music-tree-postcard-2026-12-05.png', connected: true }])
    expect(container.querySelectorAll('a')).toHaveLength(0)
  })

  it('removes the link even when the click throws', () => {
    const container = document.createElement('div')
    document.body.append(container)
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => { throw new Error('blocked') })
    expect(() => downloadPostcard('blob:preview-1', 'a.png', container)).toThrow('blocked')
    expect(document.querySelectorAll('a')).toHaveLength(0)
  })
})

describe('system menu', () => {
  it('requests the menu synchronously with exactly the postcard file', async () => {
    const phone = iphone()
    const file = postcardFile(png(), 'music-tree-postcard-2026-12-05.png')
    const pending = openSystemSaveMenu(file, phone)
    // Called before the first await, inside the user's click.
    expect(phone.share).toHaveBeenCalledTimes(1)
    expect(await pending).toBe('closed')
    const [[data]] = vi.mocked(phone.share!).mock.calls
    expect(Object.keys(data)).toEqual(['files'])
    expect(data.files![0]).toBe(file)
    expect(await bytesOf(data.files![0])).toEqual(PNG_BYTES)
  })

  it('reports a dismissed menu as cancelled, not as saved', async () => {
    const phone = iphone({ share: vi.fn(() => Promise.reject(new DOMException('dismissed', 'AbortError'))) })
    expect(await openSystemSaveMenu(postcardFile(png(), 'a.png'), phone)).toBe('cancelled')
  })

  it('rejects on any other failure, including a missing menu', async () => {
    const file = postcardFile(png(), 'a.png')
    await expect(openSystemSaveMenu(file, iphone({ share: vi.fn(() => Promise.reject(new DOMException('no', 'NotAllowedError'))) }))).rejects.toBeInstanceOf(PostcardSaveError)
    await expect(openSystemSaveMenu(file, iphone({ share: vi.fn(() => { throw new TypeError('sync') }) }))).rejects.toBeInstanceOf(PostcardSaveError)
    await expect(openSystemSaveMenu(file, iphone({ share: undefined }))).rejects.toBeInstanceOf(PostcardSaveError)
  })
})
