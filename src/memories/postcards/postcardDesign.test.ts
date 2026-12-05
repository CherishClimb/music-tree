// MT-E1.1: the temporary design model (pure, synthetic data only).
import { describe, expect, it } from 'vitest'
import {
  CARD_HEIGHT, CARD_WIDTH, clampPosition, DECORATION_KINDS, DECORATION_SIZE, DEFAULT_SLOTS, DEFAULT_TREATMENT, designReducer, displayMessage,
  INITIAL_DESIGN, isDesignChanged, limitMessage, MAX_DECORATIONS, MESSAGE_AREA, MESSAGE_FONT_SIZES, MESSAGE_MAX_LENGTH, MESSAGE_MAX_LINES,
  estimateCharWidth, TREATMENTS, wrapMessage, type PostcardDesign,
} from './postcardDesign'

const withDecorations = (count: number) => Array.from({ length: count }).reduce<PostcardDesign>((design, _item, index) =>
  designReducer(design, { type: 'add', kind: DECORATION_KINDS[index % DECORATION_KINDS.length] }), INITIAL_DESIGN)
const half = DECORATION_SIZE / 2

describe('design reducer', () => {
  it('starts unchanged with the default treatment, no decorations and no message', () => {
    expect(INITIAL_DESIGN).toEqual({ treatment: DEFAULT_TREATMENT, decorations: [], message: '', serial: 0 })
    expect(Object.isFrozen(INITIAL_DESIGN)).toBe(true)
    expect(isDesignChanged(INITIAL_DESIGN)).toBe(false)
  })

  it('selects each of the three treatments and ignores unknown ones', () => {
    expect(TREATMENTS).toEqual(['frost', 'night', 'cabin'])
    for (const treatment of TREATMENTS) expect(designReducer(INITIAL_DESIGN, { type: 'treatment', treatment }).treatment).toBe(treatment)
    expect(designReducer(INITIAL_DESIGN, { type: 'treatment', treatment: 'blossom' as never })).toBe(INITIAL_DESIGN)
    expect(isDesignChanged(designReducer(INITIAL_DESIGN, { type: 'treatment', treatment: 'night' }))).toBe(true)
  })

  it('adds decorations to distinct default slots on the frame, never more than the limit', () => {
    const full = withDecorations(MAX_DECORATIONS)
    expect(MAX_DECORATIONS).toBe(8)
    expect(full.decorations).toHaveLength(8)
    expect(new Set(full.decorations.map((item) => `${item.x},${item.y}`)).size).toBe(8)
    expect(new Set(full.decorations.map((item) => item.id)).size).toBe(8)
    expect(full.decorations.map(({ x, y }) => ({ x, y }))).toEqual(DEFAULT_SLOTS.map((slot) => clampPosition(slot.x, slot.y)))
    expect(designReducer(full, { type: 'add', kind: 'star' })).toBe(full)
    expect(designReducer(INITIAL_DESIGN, { type: 'add', kind: 'leaf' as never })).toBe(INITIAL_DESIGN)
    // Only stars, notes and ribbons: nothing that looks like an earned leaf or fruit.
    expect(DECORATION_KINDS).toEqual(['star', 'note', 'notes', 'ribbon'])
  })

  it('moves, nudges and keeps every sticker entirely on the card', () => {
    const design = withDecorations(1)
    const id = design.decorations[0].id
    expect(designReducer(design, { type: 'move', id, x: 500, y: 700 }).decorations[0]).toMatchObject({ x: 500, y: 700 })
    for (const [x, y] of [[-500, -500], [5000, 9000], [Number.NaN, Number.POSITIVE_INFINITY]]) {
      const moved = designReducer(design, { type: 'move', id, x, y }).decorations[0]
      expect(moved.x - half).toBeGreaterThanOrEqual(0)
      expect(moved.y - half).toBeGreaterThanOrEqual(0)
      expect(moved.x + half).toBeLessThanOrEqual(CARD_WIDTH)
      expect(moved.y + half).toBeLessThanOrEqual(CARD_HEIGHT)
    }
    const nudged = designReducer(design, { type: 'nudge', id, dx: 20, dy: -20 }).decorations[0]
    expect(nudged).toMatchObject({ x: design.decorations[0].x + 20, y: design.decorations[0].y - 20 })
    let edge = design
    for (let step = 0; step < 100; step += 1) edge = designReducer(edge, { type: 'nudge', id, dx: -60, dy: -60 })
    expect(edge.decorations[0]).toMatchObject({ x: half + 8, y: half + 8 })
    expect(designReducer(edge, { type: 'nudge', id, dx: -60, dy: -60 })).toBe(edge)
    expect(designReducer(design, { type: 'move', id: 'missing', x: 1, y: 1 })).toBe(design)
  })

  it('removes one decoration, frees its slot and never reuses an ID', () => {
    const design = withDecorations(3)
    const removed = designReducer(design, { type: 'remove', id: design.decorations[1].id })
    expect(removed.decorations.map((item) => item.id)).toEqual([design.decorations[0].id, design.decorations[2].id])
    const again = designReducer(removed, { type: 'add', kind: 'ribbon' })
    expect(again.decorations.at(-1)).toMatchObject({ x: design.decorations[1].x, y: design.decorations[1].y, kind: 'ribbon' })
    expect(again.decorations.at(-1)?.id).not.toBe(design.decorations[1].id)
    expect(designReducer(removed, { type: 'remove', id: 'missing' })).toBe(removed)
  })

  it('resets everything to the initial design', () => {
    let design = withDecorations(4)
    design = designReducer(design, { type: 'treatment', treatment: 'cabin' })
    design = designReducer(design, { type: 'message', message: 'Happy holidays' })
    expect(isDesignChanged(design)).toBe(true)
    expect(designReducer(design, { type: 'reset' })).toBe(INITIAL_DESIGN)
  })
})

describe('message', () => {
  it('keeps at most 80 code points without splitting emoji or CJK characters', () => {
    expect(MESSAGE_MAX_LENGTH).toBe(80)
    expect(Array.from(limitMessage('a'.repeat(200)))).toHaveLength(80)
    const emoji = '🎻'.repeat(100)
    expect(Array.from(limitMessage(emoji))).toHaveLength(80)
    expect(limitMessage(emoji)).toBe('🎻'.repeat(80))
    expect(limitMessage('音乐树'.repeat(40))).toBe('音乐树'.repeat(40).slice(0, 80))
    expect(designReducer(INITIAL_DESIGN, { type: 'message', message: 'x'.repeat(81) }).message).toHaveLength(80)
  })

  it('removes control and bidirectional override characters and collapses whitespace for display', () => {
    expect(limitMessage('a\nb\tc\u0000d‮e⁦f')).toBe('a b c d e f')
    expect(displayMessage('   Hello    winter\n\nfriends  ')).toBe('Hello winter friends')
    expect(displayMessage('   ')).toBe('')
  })

  it('keeps markup-like text as literal characters', () => {
    const text = '<b>hi</b> & <script>x</script>'
    expect(displayMessage(text)).toBe('<b>hi</b> & <script>x</script>'.slice(0, 80))
  })
})

describe('deterministic wrapping', () => {
  const fits = (raw: string) => {
    const { lines, fontSize } = wrapMessage(raw)
    expect(lines.length).toBeLessThanOrEqual(MESSAGE_MAX_LINES)
    for (const line of lines) expect(Array.from(line).reduce((sum, character) => sum + estimateCharWidth(character), 0) * fontSize).toBeLessThanOrEqual(MESSAGE_AREA.width)
    expect(lines.join(' ').replace(/\s+/g, '')).toBe(displayMessage(raw).replace(/\s+/g, ''))
    return { lines, fontSize }
  }

  it('shows nothing for an empty message', () => {
    expect(wrapMessage('').lines).toEqual([])
    expect(wrapMessage('  \n ').lines).toEqual([])
  })

  it('keeps a short message on one line at the largest size', () => {
    expect(fits('Merry practice!')).toEqual({ lines: ['Merry practice!'], fontSize: MESSAGE_FONT_SIZES[0] })
  })

  it('wraps long messages, the widest glyphs and unspaced CJK text within three lines', () => {
    const long = fits('Dear Grandma, my Music Tree grew a new leaf today and two friends came to visit us!')
    expect(long.lines.length).toBeGreaterThan(1)
    fits('W'.repeat(80))
    fits('M'.repeat(40) + ' ' + 'W'.repeat(39))
    fits('音'.repeat(80))
    fits('🎻'.repeat(80))
    expect(fits('W'.repeat(80)).fontSize).toBeLessThan(MESSAGE_FONT_SIZES[0])
  })

  it('is the same for the same input every time', () => {
    const text = 'Ein Gruß von meinem Musikbaum — mit vielen Noten und Sternen für dich'
    expect(wrapMessage(text)).toEqual(wrapMessage(text))
  })
})
