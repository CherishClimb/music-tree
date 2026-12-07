// MT-E1.1: the temporary design model (pure, synthetic data only).
import { describe, expect, it } from 'vitest'
import {
  CARD_HEIGHT, CARD_WIDTH, clampMessagePosition, clampPosition, DECORATION_KINDS, DECORATION_SIZE, DEFAULT_MESSAGE_POSITION, DEFAULT_SLOTS,
  designReducer, displayMessage, estimateCharWidth, FRAMES, INITIAL_DESIGN, isDesignChanged, isSnowy, limitMessage, MAX_DECORATIONS, MESSAGE_AREA,
  MESSAGE_EDGE_MARGIN, MESSAGE_FONT_SIZES, MESSAGE_LINE_HEIGHT, MESSAGE_MAX_LENGTH, MESSAGE_MAX_LINES, messageLayout, SCENE_COLLECTIONS, SCENE_PAINT, SCENES,
  SIGNATURE_BOX, SIGNATURE_LINES, signatureVisible, wrapMessage, type DesignAction, type PostcardDesign,
} from './postcardDesign'

const withDecorations = (count: number) => Array.from({ length: count }).reduce<PostcardDesign>((design, _item, index) =>
  designReducer(design, { type: 'add', kind: DECORATION_KINDS[index % DECORATION_KINDS.length] }), INITIAL_DESIGN)
const half = DECORATION_SIZE / 2

describe('design reducer', () => {
  it('starts unchanged with the winter scene, the leaf frame, no decorations and no message', () => {
    expect(INITIAL_DESIGN).toEqual({ scene: 'winter', frame: 'leaves', decorations: [], message: '', messagePosition: DEFAULT_MESSAGE_POSITION, signature: true, serial: 0 })
    expect(Object.isFrozen(INITIAL_DESIGN)).toBe(true)
    expect(Object.isFrozen(INITIAL_DESIGN.messagePosition)).toBe(true)
    // The message starts in the centre of the open paper below the ground.
    expect(DEFAULT_MESSAGE_POSITION).toEqual({ x: MESSAGE_AREA.x + MESSAGE_AREA.width / 2, y: MESSAGE_AREA.y + MESSAGE_AREA.height / 2 })
    expect(isDesignChanged(INITIAL_DESIGN)).toBe(false)
  })

  it('selects each of the twelve scenes and four frames and ignores unknown ones', () => {
    expect(SCENES).toEqual(['spring', 'summer', 'autumn', 'winter', 'night', 'christmas', 'ice', 'garden', 'lavender', 'enchanted', 'sunset', 'celestial'])
    expect(SCENE_COLLECTIONS.natural).toContain(INITIAL_DESIGN.scene)
    expect(FRAMES).toEqual(['leaves', 'line', 'blossoms', 'none'])
    for (const scene of SCENES) expect(designReducer(INITIAL_DESIGN, { type: 'scene', scene }).scene).toBe(scene)
    for (const frame of FRAMES) expect(designReducer(INITIAL_DESIGN, { type: 'frame', frame }).frame).toBe(frame)
    expect(designReducer(INITIAL_DESIGN, { type: 'scene', scene: 'frost' as never })).toBe(INITIAL_DESIGN)
    expect(designReducer(INITIAL_DESIGN, { type: 'frame', frame: 'gold' as never })).toBe(INITIAL_DESIGN)
    expect(isDesignChanged(designReducer(INITIAL_DESIGN, { type: 'scene', scene: 'night' }))).toBe(true)
    expect(isDesignChanged(designReducer(INITIAL_DESIGN, { type: 'frame', frame: 'none' }))).toBe(true)
    // The snowman belongs to the snowy scenes only.
    expect(SCENES.filter(isSnowy)).toEqual(['winter', 'night', 'christmas', 'ice', 'lavender', 'enchanted', 'sunset', 'celestial'])
  })

  it('adds decorations to distinct default slots around the tree, never more than the limit', () => {
    const full = withDecorations(MAX_DECORATIONS)
    expect(MAX_DECORATIONS).toBe(8)
    expect(full.decorations).toHaveLength(8)
    expect(new Set(full.decorations.map((item) => `${item.x},${item.y}`)).size).toBe(8)
    expect(new Set(full.decorations.map((item) => item.id)).size).toBe(8)
    expect(full.decorations.map(({ x, y }) => ({ x, y }))).toEqual(DEFAULT_SLOTS.map((slot) => clampPosition(slot.x, slot.y)))
    expect(designReducer(full, { type: 'add', kind: 'star' })).toBe(full)
    expect(designReducer(INITIAL_DESIGN, { type: 'add', kind: 'leaf' as never })).toBe(INITIAL_DESIGN)
    // The four original stickers plus the five approved ones; nothing that looks like an earned leaf or fruit.
    expect(DECORATION_KINDS).toEqual(['star', 'note', 'notes', 'ribbon', 'snowflake', 'heart', 'smiley', 'diamond', 'flower'])
    for (const kind of DECORATION_KINDS) expect(designReducer(INITIAL_DESIGN, { type: 'add', kind }).decorations[0].kind).toBe(kind)
    // Nine kinds, still at most eight on one card.
    const mixed = [...DECORATION_KINDS].reduce<PostcardDesign>((design, kind) => designReducer(design, { type: 'add', kind }), INITIAL_DESIGN)
    expect(mixed.decorations.map((item) => item.kind)).toEqual(DECORATION_KINDS.slice(0, MAX_DECORATIONS))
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
    design = designReducer(designReducer(design, { type: 'scene', scene: 'spring' }), { type: 'frame', frame: 'line' })
    design = designReducer(design, { type: 'message', message: 'Happy holidays' })
    design = designReducer(design, { type: 'messageMove', x: 300, y: 80 })
    expect(design.messagePosition).not.toEqual(DEFAULT_MESSAGE_POSITION)
    expect(isDesignChanged(design)).toBe(true)
    expect(designReducer(design, { type: 'reset' })).toBe(INITIAL_DESIGN)
  })
})

describe('message placement', () => {
  const apply = (...actions: DesignAction[]) => actions.reduce(designReducer, INITIAL_DESIGN)
  /** The whole wrapped block, by the same never-underestimating width estimate as the wrapping. */
  const insideCard = (design: PostcardDesign) => {
    const layout = messageLayout(design)
    expect(layout.x).toBe(design.messagePosition.x)
    expect(layout.y).toBe(design.messagePosition.y)
    const widest = Math.max(...layout.lines.map((line) => Array.from(line).reduce((sum, character) => sum + estimateCharWidth(character), 0) * layout.fontSize))
    expect(layout.box.width).toBeCloseTo(widest, 6)
    expect(layout.box.height).toBeCloseTo(layout.lines.length * layout.fontSize * MESSAGE_LINE_HEIGHT, 6)
    expect(layout.box.x).toBeGreaterThanOrEqual(MESSAGE_EDGE_MARGIN - 0.5)
    expect(layout.box.y).toBeGreaterThanOrEqual(MESSAGE_EDGE_MARGIN - 0.5)
    expect(layout.box.x + layout.box.width).toBeLessThanOrEqual(CARD_WIDTH - MESSAGE_EDGE_MARGIN + 0.5)
    expect(layout.box.y + layout.box.height).toBeLessThanOrEqual(CARD_HEIGHT - MESSAGE_EDGE_MARGIN + 0.5)
    return layout
  }

  it('draws an unmoved message exactly where the message area put it before', () => {
    for (const text of ['Hi', 'Dear Grandma, my Music Tree grew a new leaf today and two friends came to visit us!', '音'.repeat(80)]) {
      const layout = insideCard(apply({ type: 'message', message: text }))
      const wrapped = wrapMessage(text)
      const lineHeight = wrapped.fontSize * MESSAGE_LINE_HEIGHT
      expect(layout.x).toBe(CARD_WIDTH / 2)
      expect(layout.firstBaseline).toBeCloseTo(MESSAGE_AREA.y + (MESSAGE_AREA.height - wrapped.lines.length * lineHeight) / 2 + wrapped.fontSize * 0.95, 6)
    }
  })

  it('moves and nudges anywhere on the card, keeping the whole message inside', () => {
    const short = apply({ type: 'message', message: 'Hello!' })
    expect(designReducer(short, { type: 'messageMove', x: 300, y: 400 }).messagePosition).toEqual({ x: 300, y: 400 })
    for (const [x, y] of [[-500, -500], [5000, 9000], [0, CARD_HEIGHT], [Number.NaN, Number.NEGATIVE_INFINITY]]) insideCard(designReducer(short, { type: 'messageMove', x, y }))
    const nudged = designReducer(short, { type: 'messageNudge', dx: 20, dy: -60 })
    expect(nudged.messagePosition).toEqual({ x: DEFAULT_MESSAGE_POSITION.x + 20, y: DEFAULT_MESSAGE_POSITION.y - 60 })
    let edge = short
    for (let step = 0; step < 100; step += 1) edge = designReducer(edge, { type: 'messageNudge', dx: 60, dy: 60 })
    insideCard(edge)
    expect(designReducer(edge, { type: 'messageNudge', dx: 60, dy: 60 })).toBe(edge)
  })

  it('re-clamps after the text grows, wraps to more lines or switches to CJK', () => {
    let design = apply({ type: 'message', message: 'Hi' }, { type: 'messageMove', x: CARD_WIDTH, y: CARD_HEIGHT })
    insideCard(design)
    for (const text of ['Hi there, Grandma', 'W'.repeat(80), 'Dear Grandma, my Music Tree grew a new leaf today and two friends came to visit us!', '音乐树'.repeat(30), '🎻'.repeat(80)]) {
      design = designReducer(design, { type: 'message', message: text })
      const layout = insideCard(design)
      expect(layout.lines.length).toBeLessThanOrEqual(MESSAGE_MAX_LINES)
    }
    // Back to short text: the clamped position stays valid and near the corner.
    design = designReducer(design, { type: 'message', message: 'Hi' })
    insideCard(design)
    expect(design.messagePosition).toEqual(clampMessagePosition('Hi', design.messagePosition))
  })

  it('a message that is cleared starts again in the message area; moving needs a message', () => {
    const moved = apply({ type: 'message', message: 'Hello' }, { type: 'messageMove', x: 200, y: 300 })
    const cleared = designReducer(moved, { type: 'message', message: '   ' })
    expect(cleared.messagePosition).toEqual(DEFAULT_MESSAGE_POSITION)
    expect(designReducer(cleared, { type: 'messageMove', x: 10, y: 10 })).toBe(cleared)
    expect(designReducer(cleared, { type: 'messageNudge', dx: 20, dy: 0 })).toBe(cleared)
    expect(designReducer(cleared, { type: 'message', message: 'Again' }).messagePosition).toEqual(DEFAULT_MESSAGE_POSITION)
    expect(messageLayout(INITIAL_DESIGN).lines).toEqual([])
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

describe('Music Tree signature', () => {
  const apply = (...actions: DesignAction[]) => actions.reduce<PostcardDesign>(designReducer, INITIAL_DESIGN)
  const luminance = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
    .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0)
  const contrast = (a: string, b: string) => { const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y); return (high + 0.05) / (low + 0.05) }

  it('has the exact approved wording, can be switched off and comes back with Start over', () => {
    expect(SIGNATURE_LINES).toEqual(['Grown with love and music', 'music.curigrove.com'])
    const off = designReducer(INITIAL_DESIGN, { type: 'signature', show: false })
    expect(signatureVisible(INITIAL_DESIGN)).toBe(true)
    expect(signatureVisible(off)).toBe(false)
    expect(isDesignChanged(off)).toBe(true)
    expect(designReducer(off, { type: 'signature', show: false })).toBe(off)
    expect(designReducer(off, { type: 'reset' })).toBe(INITIAL_DESIGN)
  })

  it('is centred on the open paper, and both it and the message are readable in every scene', () => {
    expect(SIGNATURE_BOX.x + SIGNATURE_BOX.width / 2).toBe(CARD_WIDTH / 2)
    expect(SIGNATURE_BOX.y).toBeGreaterThanOrEqual(MESSAGE_AREA.y + MESSAGE_AREA.height)
    expect(SIGNATURE_BOX.y + SIGNATURE_BOX.height).toBeLessThanOrEqual(CARD_HEIGHT - MESSAGE_EDGE_MARGIN)
    for (const scene of SCENES) {
      expect(contrast(SCENE_PAINT[scene].signature, SCENE_PAINT[scene].paper)).toBeGreaterThanOrEqual(3)
      expect(contrast(SCENE_PAINT[scene].text, SCENE_PAINT[scene].paper)).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('never meets an unmoved message or sticker, and gives way to one placed on its spot without moving it', () => {
    const full: DesignAction[] = Array.from({ length: MAX_DECORATIONS }, () => ({ type: 'add', kind: 'star' }))
    for (const message of ['W'.repeat(MESSAGE_MAX_LENGTH), '\u6811'.repeat(MESSAGE_MAX_LENGTH), 'Dear Grandma, my Music Tree has so many leaves and six friends came to visit me!']) {
      expect(signatureVisible(apply(...full, { type: 'message', message }))).toBe(true)
    }
    const spot = { x: SIGNATURE_BOX.x + SIGNATURE_BOX.width / 2, y: SIGNATURE_BOX.y + SIGNATURE_BOX.height / 2 }
    const sticker = apply({ type: 'add', kind: 'heart' }, { type: 'move', id: 'decoration-1', ...spot })
    expect(signatureVisible(sticker)).toBe(false)
    expect(sticker.decorations[0]).toMatchObject(clampPosition(spot.x, spot.y))
    expect(signatureVisible(designReducer(sticker, { type: 'remove', id: 'decoration-1' }))).toBe(true)
    expect(signatureVisible(apply({ type: 'message', message: 'Love, Mia' }, { type: 'messageMove', ...spot }))).toBe(false)
  })
})
