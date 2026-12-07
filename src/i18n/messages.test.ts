import { describe, expect, it } from 'vitest'
import { LANG_ATTRIBUTE, LOCALE_NAMES, LOCALES, MESSAGES } from './messages'

describe('M1.2 message dictionary completeness (V29)', () => {
  const englishKeys = Object.keys(MESSAGES.en).sort()

  it('covers exactly DE, EN and ZH', () => {
    expect([...LOCALES].sort()).toEqual(['de', 'en', 'zh'])
    expect(Object.keys(MESSAGES).sort()).toEqual(['de', 'en', 'zh'])
    for (const locale of LOCALES) {
      expect(LOCALE_NAMES[locale]).toBeTruthy()
      expect(LANG_ATTRIBUTE[locale]).toBeTruthy()
    }
  })

  it.each(LOCALES)('%s defines every key with non-empty text', (locale) => {
    expect(Object.keys(MESSAGES[locale]).sort()).toEqual(englishKeys)
    for (const key of englishKeys) expect(MESSAGES[locale][key as keyof typeof MESSAGES.en].trim()).not.toBe('')
  })

  it.each(['de', 'zh'] as const)('%s is translated rather than copied from English', (locale) => {
    const copied = englishKeys.filter((key) => MESSAGES[locale][key as keyof typeof MESSAGES.en] === MESSAGES.en[key as keyof typeof MESSAGES.en])
    // The German words for these two are spelled the same.
    expect(copied).toEqual(locale === 'de' ? ['postcardSceneWinter', 'postcardTabText'] : [])
  })

  it.each(LOCALES)('I1 (account entry): %s has the two account-entry keys; the sign-in warning stays distinct', (locale) => {
    const t = MESSAGES[locale]
    expect(t.welcomeCreateAccount.trim()).not.toBe('')
    expect(t.createAccountDiscardConfirm.length).toBeGreaterThan(40)
    expect(t.createAccountDiscardConfirm).not.toBe(t.signInDiscardConfirm)
  })

  it('I1: the English texts are the planned wording, and signInDiscardConfirm is unchanged', () => {
    expect(MESSAGES.en.welcomeCreateAccount).toBe('Create an account')
    expect(MESSAGES.en.createAccountDiscardConfirm).toBe('This tab has changes that are not saved on this browser. Creating an account now closes the guest tree and discards them; they are not moved to the new account. Your last saved guest progress stays on this browser. Choose Cancel to keep them and export them first.')
    expect(MESSAGES.en.signInDiscardConfirm).toBe('This tab has changes that are not saved on this browser. Signing in now closes the guest tree and discards them; they are not moved to the account. Your last saved guest progress stays on this browser. Choose Cancel to keep them and export them first.')
  })

  it('Welcome Page Refinement: the English heading, tagline and sync note are the PO-approved wording; the description and Discover are gone', () => {
    expect(MESSAGES.en.welcomeTitle).toBe('A Music Tree, waiting just for you')
    // PO-approved translations of the heading.
    expect(MESSAGES.de.welcomeTitle).toBe('Ein Musikbaum wartet nur auf dich')
    expect(MESSAGES.zh.welcomeTitle).toBe('一棵属于你的音乐树，正等着你。')
    expect(MESSAGES.en.welcomeTagline).toBe('Let your music make it bloom.')
    expect(MESSAGES.en.accountSyncNote).toBe('Create an account to keep your account tree synced across devices. Guest progress is not transferred automatically.')
    expect(MESSAGES.en.localOnlyBody).toBe('A guest tree is kept only in this browser on this device. Clearing browser data removes it. Nothing is sent to an account.')
    for (const locale of LOCALES) {
      expect('discoverMagic' in MESSAGES[locale]).toBe(false)
      expect('welcomeLead' in MESSAGES[locale]).toBe(false)
    }
  })

  it('Growth Story UI Correction: the opener is the PO wording and the day indicator is the day only', () => {
    expect(MESSAGES.en.growthStoryOpen).toBe('Watch the Magic Unfold')
    expect(MESSAGES.de.growthStoryOpen).toBe('Erlebe, wie sich der Zauber entfaltet')
    expect(MESSAGES.zh.growthStoryOpen).toBe('见证魔法绽放')
    expect(MESSAGES.en.growthStoryDay).toBe('Day {day}')
    expect(MESSAGES.de.growthStoryDay).toBe('Tag {day}')
    expect(MESSAGES.zh.growthStoryDay).toBe('第 {day} 天')
    for (const locale of LOCALES) expect('growthStoryPretend' in MESSAGES[locale]).toBe(false)
    // The demo explanation at the story's entry (Scene 1) is retained.
    expect(MESSAGES.en.growthStory1Sub).toBe('About six months of pretend practice in 15 seconds.')
  })

  it.each(LOCALES)('%s: every interpolation token matches English, and no text still promises a one-minute story', (locale) => {
    const tokens = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort()
    for (const key of englishKeys) {
      const k = key as keyof typeof MESSAGES.en
      expect(tokens(MESSAGES[locale][k]), key).toEqual(tokens(MESSAGES.en[k]))
    }
    expect(Object.values(MESSAGES[locale]).join(' ')).not.toMatch(/one minute|einer Minute|一分钟/)
    expect(MESSAGES[locale].growthStory1Sub).toMatch(/15/)
  })

  it.each(LOCALES)('%s keeps the D6 warning and the D8 explanation', (locale) => {
    expect(MESSAGES[locale].useAccountWarning.length).toBeGreaterThan(10)
    expect(MESSAGES[locale].storageUnavailable.length).toBeGreaterThan(10)
  })
})
