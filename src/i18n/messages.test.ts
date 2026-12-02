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
    expect(copied).toEqual([])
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

  it.each(LOCALES)('%s keeps the D6 warning and the D8 explanation', (locale) => {
    expect(MESSAGES[locale].useAccountWarning.length).toBeGreaterThan(10)
    expect(MESSAGES[locale].storageUnavailable.length).toBeGreaterThan(10)
  })
})
