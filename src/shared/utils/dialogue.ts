/**
 * Normalizes and formats any string into Vrigo dialogue format:
 * - Başına `-"` ekler
 * - Sonuna `"` ekler
 * - Çift tırnak, tire ve gereksiz tırnakları normalize eder
 * - Sondaki noktalama işaretlerini korur
 */
export function formatDialogueString(text: string): string {
  if (!text) return '""'

  let s = text.trim()
  if (!s) return '""'

  // Remove existing dialogue prefix like -", —", –", etc.
  s = s.replace(/^[-—–]\s*["“„«»'‘’]/, '')

  // Remove leading dash and quotation marks
  s = s.replace(/^[-—–"“”„'«»‹›‘’]+/, '').trim()

  // Remove trailing quotation marks
  s = s.replace(/["“”„'«»‹›‘’]+$/, '').trim()

  return `-"${s}"`
}
