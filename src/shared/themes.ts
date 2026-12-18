/**
 * Single source of truth for the app's colour themes.
 * The CSS tokens live in renderer/src/styles/global.css ([data-theme='<id>']); this file owns the ids,
 * names, light/dark mode and the swatches shown in pickers. 'dark' (Espresso) is the signature theme and
 * is defined in :root.
 */

export interface ThemeDef {
  id: string
  mode: 'dark' | 'light'
  tr: string
  en: string
  descTr: string
  descEn: string
  /** [background, surface, accent] for preview swatches. */
  swatch: [string, string, string]
  /** Native window background used before the renderer paints. */
  windowBg: string
}

export const THEMES = [
  { id: 'dark', mode: 'dark', tr: 'Espresso', en: 'Espresso', descTr: 'İmza tema: sıcak espresso ve fildişi', descEn: 'The signature theme: warm espresso and ivory', swatch: ['#121211', '#181716', '#e9e3d6'], windowBg: '#121211' },
  { id: 'emerald', mode: 'dark', tr: 'Zümrüt', en: 'Emerald', descTr: 'Derin orman gecesi, nane yeşili vurgu', descEn: 'Deep forest night with a mint accent', swatch: ['#0a0f0d', '#0f1613', '#6ee7b7'], windowBg: '#0a0f0d' },
  { id: 'sapphire', mode: 'dark', tr: 'Safir', en: 'Sapphire', descTr: 'Gece mavisi, buz mavisi vurgu', descEn: 'Midnight blue with an icy accent', swatch: ['#080c16', '#0d1322', '#8ab4ff'], windowBg: '#080c16' },
  { id: 'burgundy', mode: 'dark', tr: 'Bordo', en: 'Burgundy', descTr: 'Kadife bordo, pudra gülü vurgu', descEn: 'Velvet burgundy with a dusty-rose accent', swatch: ['#12080b', '#1a0d11', '#f0a6b4'], windowBg: '#12080b' },
  { id: 'amethyst', mode: 'dark', tr: 'Ametist', en: 'Amethyst', descTr: 'Koyu mor, lavanta vurgu', descEn: 'Deep violet with a lavender accent', swatch: ['#0f0a15', '#161020', '#c6a5f5'], windowBg: '#0f0a15' },
  { id: 'copper', mode: 'dark', tr: 'Bakır', en: 'Copper', descTr: 'Grafit gri, sıcak bakır vurgu', descEn: 'Graphite grey with a warm copper accent', swatch: ['#0f0f10', '#161617', '#e0925f'], windowBg: '#0f0f10' },
  { id: 'moss', mode: 'dark', tr: 'Yosun', en: 'Moss', descTr: 'Yosun yeşili, zeytin vurgu', descEn: 'Mossy green with an olive accent', swatch: ['#0c110c', '#121a12', '#b5cf72'], windowBg: '#0c110c' },
  { id: 'ivory', mode: 'light', tr: 'Fildişi', en: 'Ivory', descTr: 'Krem kâğıt, mürekkep mavisi vurgu', descEn: 'Cream paper with an ink-blue accent', swatch: ['#f5f0e4', '#fbf8f0', '#1f3a5f'], windowBg: '#f5f0e4' },
  { id: 'porcelain', mode: 'light', tr: 'Porselen', en: 'Porcelain', descTr: 'Serin beyaz, petrol yeşili vurgu', descEn: 'Cool white with a teal accent', swatch: ['#f1f4f6', '#fafcfd', '#1f6f6b'], windowBg: '#f1f4f6' },
  { id: 'rose', mode: 'light', tr: 'Gül Kuvartz', en: 'Rose Quartz', descTr: 'Pudra pembesi, şarap vurgu', descEn: 'Powder pink with a wine accent', swatch: ['#f8eff0', '#fdf8f8', '#9b3d55'], windowBg: '#f8eff0' },
  { id: 'sage', mode: 'light', tr: 'Adaçayı', en: 'Sage', descTr: 'Adaçayı keteni, orman yeşili vurgu', descEn: 'Sage linen with a forest-green accent', swatch: ['#eef1e9', '#f7f9f3', '#3f6b4a'], windowBg: '#eef1e9' },
  { id: 'neon', mode: 'dark', tr: 'Neon Gece', en: 'Neon Night', descTr: 'Siberpunk ızgara, pembe ve camgöbeği ışıma', descEn: 'Cyberpunk grid with pink and cyan glow', swatch: ['#07060f', '#141026', '#ff4fb0'], windowBg: '#07060f' },
  { id: 'terminal', mode: 'dark', tr: 'Terminal', en: 'Terminal', descTr: 'Fosfor yeşili, tarama çizgileri, tek aralıklı yazı', descEn: 'Phosphor green, scanlines, monospaced type', swatch: ['#030a05', '#0b180e', '#39ff88'], windowBg: '#030a05' },
  { id: 'noir', mode: 'dark', tr: 'Noir', en: 'Noir', descTr: 'Saf siyah-beyaz, gazete tipi serif başlıklar', descEn: 'Pure black and white with editorial serif headings', swatch: ['#000000', '#111111', '#ffffff'], windowBg: '#000000' },
  { id: 'blueprint', mode: 'dark', tr: 'Mavi Baskı', en: 'Blueprint', descTr: 'Teknik çizim kâğıdı, ölçek ızgarası', descEn: 'Technical drawing paper with a scale grid', swatch: ['#0a2540', '#123759', '#7fd6ff'], windowBg: '#0a2540' },
  { id: 'dusk', mode: 'dark', tr: 'Alacakaranlık', en: 'Dusk', descTr: 'Mordan kızıla gün batımı, kehribar vurgu', descEn: 'Violet-to-ember sunset with an amber accent', swatch: ['#1a0f24', '#2d1a3a', '#ffa65c'], windowBg: '#1a0f24' },
  { id: 'kraft', mode: 'light', tr: 'Kraft', en: 'Kraft', descTr: 'Kraft kâğıdı, daktilo yazısı, kırmızı mühür', descEn: 'Kraft paper, typewriter type, red-stamp accent', swatch: ['#eadcc1', '#f3e9d3', '#8b2a1a'], windowBg: '#eadcc1' },
  { id: 'bauhaus', mode: 'light', tr: 'Bauhaus', en: 'Bauhaus', descTr: 'Kalın çizgiler, birincil renkler, geometrik başlıklar', descEn: 'Hard lines, primary colours, geometric headings', swatch: ['#f1ede2', '#ffffff', '#b81d0d'], windowBg: '#f1ede2' },
  { id: 'glacier', mode: 'light', tr: 'Buzul', en: 'Glacier', descTr: 'Buzul mavisi geçişler, buzlu cam kartlar', descEn: 'Glacier-blue gradient with frosted cards', swatch: ['#e6f0f7', '#ffffff', '#0b5fa5'], windowBg: '#e6f0f7' },
  { id: 'aero', mode: 'light', tr: 'Frutiger Aero', en: 'Frutiger Aero', descTr: 'Parlak gökyüzü mavisi, cam kartlar, yeşil çimen ışığı', descEn: 'Glossy sky blue, glass cards, a hint of green grass', swatch: ['#cfeaf8', '#f6fcff', '#075c99'], windowBg: '#cfeaf8' }
] as const satisfies readonly ThemeDef[]

export type ThemeId = (typeof THEMES)[number]['id']
export type ThemeSetting = ThemeId | 'system'

export const THEME_IDS: ThemeId[] = THEMES.map((t) => t.id)
export const DEFAULT_THEME: ThemeId = 'dark'

export const getTheme = (id: string): ThemeDef => (THEMES.find((t) => t.id === id) as ThemeDef | undefined) ?? (THEMES[0] as ThemeDef)
export const isLightTheme = (id: string): boolean => getTheme(id).mode === 'light'

/** Themes from earlier versions map onto their closest new equivalent. */
const LEGACY: Record<string, ThemeId> = {
  light: 'porcelain',
  parchment: 'ivory',
  black: 'dark',
  oled: 'dark',
  nordic: 'sapphire'
}

/** Accepts any stored value (including retired theme ids) and returns a valid setting. */
export function normalizeTheme(value: unknown): ThemeSetting {
  if (value === 'system') return 'system'
  if (typeof value === 'string') {
    if ((THEME_IDS as string[]).includes(value)) return value as ThemeId
    if (LEGACY[value]) return LEGACY[value]
  }
  return DEFAULT_THEME
}
