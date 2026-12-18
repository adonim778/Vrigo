/** The eight interface languages. All of them carry the complete set of strings. */
export interface LanguageInfo {
  code: string
  /** Name in the language itself, shown in the picker. */
  native: string
  english: string
  rtl?: boolean
  /** BCP 47 tag for dates, numbers and speech. */
  locale: string
}

export const LANGUAGES = [
  { code: 'tr', native: 'Türkçe', english: 'Turkish', locale: 'tr-TR' },
  { code: 'en', native: 'English', english: 'English', locale: 'en-US' },
  { code: 'es', native: 'Español', english: 'Spanish', locale: 'es-ES' },
  { code: 'fr', native: 'Français', english: 'French', locale: 'fr-FR' },
  { code: 'de', native: 'Deutsch', english: 'German', locale: 'de-DE' },
  { code: 'pt', native: 'Português', english: 'Portuguese', locale: 'pt-BR' },
  { code: 'ru', native: 'Русский', english: 'Russian', locale: 'ru-RU' },
  { code: 'ar', native: 'العربية', english: 'Arabic', rtl: true, locale: 'ar-SA' },
] as const satisfies readonly LanguageInfo[]

export type LanguageCode = (typeof LANGUAGES)[number]['code']

export const LANGUAGE_CODES: readonly string[] = LANGUAGES.map((l) => l.code)

export function isSupportedLanguage(value: unknown): value is LanguageCode {
  return typeof value === 'string' && LANGUAGE_CODES.includes(value)
}

export function languageInfo(code: string): LanguageInfo {
  return (LANGUAGES.find((l) => l.code === code) as LanguageInfo | undefined) ?? (LANGUAGES[1] as LanguageInfo)
}
