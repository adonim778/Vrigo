import React from 'react'
import { Lock } from 'lucide-react'
import { BookCover as IBookCover } from '../../types'
import { sanitizeSvgSymbol } from '../../../../shared/svg/sanitizeSvg'
import { tt } from '../../i18n/i18nStore'

export interface BookCoverProps {
  title: string
  author?: string
  cover?: IBookCover
  id?: string
  width?: number | string
  height?: number | string
  className?: string
  onClick?: () => void
  onMouseEnter?: (e: React.MouseEvent<HTMLDivElement>) => void
  onMouseLeave?: (e: React.MouseEvent<HTMLDivElement>) => void
  children?: React.ReactNode
  /** Başlık ve yazar adını kapak yüzünde göster (küçük boyutlarda otomatik gizlenir). Varsayılan: true */
  showText?: boolean
}

export type ColorFamily =
  | 'red'
  | 'pink'
  | 'orange'
  | 'yellow'
  | 'brown'
  | 'purple'
  | 'blue'
  | 'green'
  | 'neutral'

export type ToneCategory = 'dark' | 'light' | 'warm' | 'cool' | 'vintage'

export interface LeatherPaletteItem {
  nameTr: string
  nameEn: string
  family: ColorFamily
  base: string
  light: string
  edge: string
  defaultText: string
}

export type MedallionType =
  | 'florentine-rosette'
  | 'artdeco-starburst'
  | 'baroque-cartouche'
  | 'gothic-seal'
  | 'botanical-wreath'
  | 'sanctuary-arch'

export interface CoverArchetype {
  id: 'florentine' | 'art-deco' | 'baroque' | 'gothic' | 'art-nouveau' | 'sanctuary'
  nameTr: string
  nameEn: string
  colorKey: string
  styleId: IBookCover['style']
  symbolId: string
  medallionType: MedallionType
}

// ── 6 ASİL EDEBİ ARŞETİP (Sade, Modern, Rafine) ──
export const COVER_ARCHETYPES: CoverArchetype[] = [
  {
    id: 'art-deco',
    get nameTr() { return tt("auto.0e12b5a8") }, get nameEn() { return tt("auto.0e12b5a8") },
    colorKey: 'sapphire',
    styleId: 'editorial',
    symbolId: 'star',
    medallionType: 'artdeco-starburst'
  },
  {
    id: 'florentine',
    get nameTr() { return tt("auto.7151292f") }, get nameEn() { return tt("auto.7151292f") },
    colorKey: 'burgundy',
    styleId: 'classic-gold',
    symbolId: 'feather',
    medallionType: 'florentine-rosette'
  },
  {
    id: 'art-nouveau',
    get nameTr() { return tt("auto.e57f2d93") }, get nameEn() { return tt("auto.e57f2d93") },
    colorKey: 'emerald',
    styleId: 'art-nouveau',
    symbolId: 'leaf',
    medallionType: 'botanical-wreath'
  },
  {
    id: 'sanctuary',
    get nameTr() { return tt("auto.b0c65423") }, get nameEn() { return tt("auto.b0c65423") },
    colorKey: 'cognac',
    styleId: 'heritage',
    symbolId: 'key',
    medallionType: 'sanctuary-arch'
  },
  {
    id: 'gothic',
    get nameTr() { return tt("auto.78e5f353") }, get nameEn() { return tt("auto.78e5f353") },
    colorKey: 'charcoal',
    styleId: 'dark-academia',
    symbolId: 'sword',
    medallionType: 'gothic-seal'
  },
  {
    id: 'baroque',
    get nameTr() { return tt("auto.93af9ef1") }, get nameEn() { return tt("auto.93af9ef1") },
    colorKey: 'plum',
    styleId: 'fine-leather',
    symbolId: 'crescent',
    medallionType: 'baroque-cartouche'
  }
]

const SHOW_COVER_SYMBOLS = false

export function getBookCoverArchetype(seed: string = ''): CoverArchetype {
  let hash = 0
  const cleanSeed = (seed || 'kitap').trim().toLowerCase()
  for (let i = 0; i < cleanSeed.length; i++) {
    hash = ((hash << 5) - hash + cleanSeed.charCodeAt(i)) | 0
  }
  const index = Math.abs(hash) % COVER_ARCHETYPES.length
  return COVER_ARCHETYPES[index]
}

export function getMedallionTypeForStyle(styleId: IBookCover['style']): MedallionType {
  switch (styleId) {
    case 'art-deco':
    case 'modern':
    case 'editorial':
      return 'artdeco-starburst'
    case 'gilded-ornament':
    case 'ornamental':
    case 'gilded':
    case 'collectors-edition':
      return 'baroque-cartouche'
    case 'dark-academia':
    case 'antique':
    case 'debossed':
      return 'gothic-seal'
    case 'art-nouveau':
    case 'clothbound':
      return 'botanical-wreath'
    case 'heritage':
    case 'library-edition':
    case 'vintage':
    case 'embossed-leather':
    case 'minimal-leather':
    case 'journal':
      return 'sanctuary-arch'
    case 'classic-gold':
    case 'fine-leather':
    case 'manuscript':
    default:
      return 'florentine-rosette'
  }
}

export const COLOR_TONE_CATEGORIES: Array<{
  id: ToneCategory
  nameTr: string
  nameEn: string
  keys: string[]
}> = [
  {
    id: 'dark',
    get nameTr() { return tt("auto.ea168743") }, get nameEn() { return tt("auto.ea168743") },
    keys: ['noir', 'charcoal', 'espresso', 'dark-roast', 'onyx', 'midnight', 'navy', 'cacao', 'burgundy']
  },
  {
    id: 'light',
    get nameTr() { return tt("auto.1e8d9a24") }, get nameEn() { return tt("auto.1e8d9a24") },
    keys: ['vintageblush', 'dustyrose', 'ash', 'slate', 'honey', 'oldgold']
  },
  {
    id: 'warm',
    get nameTr() { return tt("auto.d9000f56") }, get nameEn() { return tt("auto.d9000f56") },
    keys: ['cognac', 'tuscan', 'saddle', 'copper', 'amber', 'burntorange', 'carmine', 'crimson', 'ruby', 'mahogany']
  },
  {
    id: 'cool',
    get nameTr() { return tt("auto.36dc1bfd") }, get nameEn() { return tt("auto.36dc1bfd") },
    keys: ['sapphire', 'prussian', 'petrol', 'midnight', 'navy', 'mauve', 'claret']
  },
  {
    id: 'vintage',
    get nameTr() { return tt("auto.5f8a21c7") }, get nameEn() { return tt("auto.5f8a21c7") },
    keys: ['tuscan', 'vintageblush', 'ochre', 'mustard', 'oldgold', 'oxblood', 'maroon', 'iron', 'graphite']
  }
]

export const COLOR_FAMILIES: Array<{ id: ColorFamily; nameTr: string; nameEn: string }> = [
  { id: 'brown', get nameTr() { return tt("auto.fffb982f") }, get nameEn() { return tt("auto.fffb982f") } },
  { id: 'red', get nameTr() { return tt("auto.e5b1be1d") }, get nameEn() { return tt("auto.e5b1be1d") } },
  { id: 'blue', get nameTr() { return tt("auto.2066e512") }, get nameEn() { return tt("auto.2066e512") } },
  { id: 'green', get nameTr() { return tt("auto.a7e21261") }, get nameEn() { return tt("auto.a7e21261") } },
  { id: 'purple', get nameTr() { return tt("auto.10dc37fb") }, get nameEn() { return tt("auto.10dc37fb") } },
  { id: 'orange', get nameTr() { return tt("auto.9d36b989") }, get nameEn() { return tt("auto.9d36b989") } },
  { id: 'yellow', get nameTr() { return tt("auto.8bb05834") }, get nameEn() { return tt("auto.8bb05834") } },
  { id: 'pink', get nameTr() { return tt("auto.3e27898a") }, get nameEn() { return tt("auto.3e27898a") } },
  { id: 'neutral', get nameTr() { return tt("auto.b0dcf430") }, get nameEn() { return tt("auto.b0dcf430") } }
]

export const LEATHER_PALETTES: Record<string, LeatherPaletteItem> = {
  // ── 1. KAHVERENGİ & DERİ (Brown & Leather) ──
  espresso: {
    get nameTr() { return tt("auto.006a055a") }, get nameEn() { return tt("auto.006a055a") },
    family: 'brown',
    base: '#1b1210',
    light: '#2a1c19',
    edge: '#0f0a09',
    defaultText: '#e5c158'
  },
  'dark-roast': {
    get nameTr() { return tt("auto.f99640b2") }, get nameEn() { return tt("auto.f99640b2") },
    family: 'brown',
    base: '#221713',
    light: '#33231c',
    edge: '#140d0b',
    defaultText: '#e5c158'
  },
  cognac: {
    get nameTr() { return tt("auto.b0c65423") }, get nameEn() { return tt("auto.b0c65423") },
    family: 'brown',
    base: '#361c10',
    light: '#4d2817',
    edge: '#201009',
    defaultText: '#f5ede0'
  },
  tuscan: {
    get nameTr() { return tt("auto.bd5d7d8d") }, get nameEn() { return tt("auto.bd5d7d8d") },
    family: 'brown',
    base: '#2d1c15',
    light: '#40281e',
    edge: '#190f0c',
    defaultText: '#e5c158'
  },
  saddle: {
    get nameTr() { return tt("auto.8815d1e0") }, get nameEn() { return tt("auto.8815d1e0") },
    family: 'brown',
    base: '#442a18',
    light: '#5c3821',
    edge: '#27170d',
    defaultText: '#f5ede0'
  },
  mahogany: {
    get nameTr() { return tt("auto.16c81049") }, get nameEn() { return tt("auto.16c81049") },
    family: 'brown',
    base: '#311411',
    light: '#451c18',
    edge: '#1c0a08',
    defaultText: '#e5c158'
  },
  cacao: {
    get nameTr() { return tt("auto.fcad02e1") }, get nameEn() { return tt("auto.fcad02e1") },
    family: 'brown',
    base: '#281915',
    light: '#3a241e',
    edge: '#160d0b',
    defaultText: '#f5ede0'
  },

  // ── 2. KIRMIZI & ŞARAP (Red & Wine) ──
  burgundy: {
    get nameTr() { return tt("auto.5c633bac") }, get nameEn() { return tt("auto.5c633bac") },
    family: 'red',
    base: '#2b1016',
    light: '#3e1720',
    edge: '#17080c',
    defaultText: '#f5ede0'
  },
  crimson: {
    get nameTr() { return tt("auto.984cf105") }, get nameEn() { return tt("auto.984cf105") },
    family: 'red',
    base: '#361114',
    light: '#4d181c',
    edge: '#1f080a',
    defaultText: '#e5c158'
  },
  maroon: {
    get nameTr() { return tt("auto.c9771b0c") }, get nameEn() { return tt("auto.c9771b0c") },
    family: 'red',
    base: '#3d1219',
    light: '#541923',
    edge: '#230a0e',
    defaultText: '#f5ede0'
  },
  ruby: {
    get nameTr() { return tt("auto.2063a24e") }, get nameEn() { return tt("auto.2063a24e") },
    family: 'red',
    base: '#44121d',
    light: '#5f1929',
    edge: '#260810',
    defaultText: '#e5c158'
  },
  oxblood: {
    get nameTr() { return tt("auto.3f7dcbe3") }, get nameEn() { return tt("auto.3f7dcbe3") },
    family: 'red',
    base: '#290c10',
    light: '#3b1217',
    edge: '#160508',
    defaultText: '#e5c158'
  },
  carmine: {
    get nameTr() { return tt("auto.d8b1c223") }, get nameEn() { return tt("auto.d8b1c223") },
    family: 'red',
    base: '#49141c',
    light: '#651c27',
    edge: '#2a0a10',
    defaultText: '#f5ede0'
  },

  // ── 3. MAVİ & GECE (Blue & Midnight) ──
  midnight: {
    get nameTr() { return tt("auto.0b7396dd") }, get nameEn() { return tt("auto.0b7396dd") },
    family: 'blue',
    base: '#101a30',
    light: '#182747',
    edge: '#090f1d',
    defaultText: '#f2eedf'
  },
  navy: {
    get nameTr() { return tt("auto.85253d6e") }, get nameEn() { return tt("auto.85253d6e") },
    family: 'blue',
    base: '#11223e',
    light: '#1b345e',
    edge: '#0a1426',
    defaultText: '#f2eedf'
  },
  sapphire: {
    get nameTr() { return tt("auto.b2140e5d") }, get nameEn() { return tt("auto.b2140e5d") },
    family: 'blue',
    base: '#0e2946',
    light: '#163e69',
    edge: '#081a2e',
    defaultText: '#f2eedf'
  },
  prussian: {
    get nameTr() { return tt("auto.73177b24") }, get nameEn() { return tt("auto.73177b24") },
    family: 'blue',
    base: '#0b1721',
    light: '#122534',
    edge: '#060d13',
    defaultText: '#e5c158'
  },
  slate: {
    get nameTr() { return tt("auto.111e5049") }, get nameEn() { return tt("auto.111e5049") },
    family: 'blue',
    base: '#18222c',
    light: '#233240',
    edge: '#0e141b',
    defaultText: '#f5ede0'
  },
  petrol: {
    get nameTr() { return tt("auto.dbb2f9b3") }, get nameEn() { return tt("auto.dbb2f9b3") },
    family: 'blue',
    base: '#0b1d23',
    light: '#122f38',
    edge: '#061115',
    defaultText: '#f2eedf'
  },

  // ── 4. YEŞİL & ORMAN (Green & Forest) ──
  forest: {
    get nameTr() { return tt("auto.9d1a3a8f") }, get nameEn() { return tt("auto.9d1a3a8f") },
    family: 'green',
    base: '#111e16',
    light: '#192e22',
    edge: '#09110c',
    defaultText: '#e5c158'
  },
  emerald: {
    get nameTr() { return tt("auto.d98c9975") }, get nameEn() { return tt("auto.d98c9975") },
    family: 'green',
    base: '#0c261b',
    light: '#133828',
    edge: '#061710',
    defaultText: '#e5c158'
  },
  pine: {
    get nameTr() { return tt("auto.e68341b2") }, get nameEn() { return tt("auto.e68341b2") },
    family: 'green',
    base: '#0e1d16',
    light: '#162e22',
    edge: '#07110c',
    defaultText: '#f5ede0'
  },
  olive: {
    get nameTr() { return tt("auto.a4a61cc8") }, get nameEn() { return tt("auto.a4a61cc8") },
    family: 'green',
    base: '#1f2415',
    light: '#2e3520',
    edge: '#11140b',
    defaultText: '#f5ede0'
  },
  moss: {
    get nameTr() { return tt("auto.a9b24fca") }, get nameEn() { return tt("auto.a9b24fca") },
    family: 'green',
    base: '#162217',
    light: '#223423',
    edge: '#0c130d',
    defaultText: '#e5c158'
  },
  sage: {
    get nameTr() { return tt("auto.5e6d26e9") }, get nameEn() { return tt("auto.5e6d26e9") },
    family: 'green',
    base: '#19241d',
    light: '#25362b',
    edge: '#0e1510',
    defaultText: '#f5ede0'
  },

  // ── 5. MOR & ERGUVAN (Purple & Violet) ──
  plum: {
    get nameTr() { return tt("auto.87fa1cbc") }, get nameEn() { return tt("auto.87fa1cbc") },
    family: 'purple',
    base: '#30132f',
    light: '#471c45',
    edge: '#1c0a1b',
    defaultText: '#f5ede0'
  },
  'royal-purple': {
    get nameTr() { return tt("auto.e21614af") }, get nameEn() { return tt("auto.e21614af") },
    family: 'purple',
    base: '#281136',
    light: '#3d1a52',
    edge: '#170920',
    defaultText: '#e5c158'
  },
  eggplant: {
    get nameTr() { return tt("auto.3307807b") }, get nameEn() { return tt("auto.3307807b") },
    family: 'purple',
    base: '#261225',
    light: '#3b1b39',
    edge: '#140813',
    defaultText: '#f5ede0'
  },
  amethyst: {
    get nameTr() { return tt("auto.9fe791b5") }, get nameEn() { return tt("auto.9fe791b5") },
    family: 'purple',
    base: '#2d153d',
    light: '#421f59',
    edge: '#1a0b23',
    defaultText: '#e5c158'
  },
  mulberry: {
    get nameTr() { return tt("auto.56f1c34b") }, get nameEn() { return tt("auto.56f1c34b") },
    family: 'purple',
    base: '#38142e',
    light: '#501c42',
    edge: '#200a1a',
    defaultText: '#f5ede0'
  },

  // ── 6. TURUNCU & BAKIR (Copper & Rust) ──
  rust: {
    get nameTr() { return tt("auto.b86f367f") }, get nameEn() { return tt("auto.b86f367f") },
    family: 'orange',
    base: '#3e1e11',
    light: '#562a18',
    edge: '#241008',
    defaultText: '#f5ede0'
  },
  terracotta: {
    get nameTr() { return tt("auto.a822702a") }, get nameEn() { return tt("auto.a822702a") },
    family: 'orange',
    base: '#452316',
    light: '#5e311f',
    edge: '#29140c',
    defaultText: '#f5ede0'
  },
  copper: {
    get nameTr() { return tt("auto.058129ac") }, get nameEn() { return tt("auto.058129ac") },
    family: 'orange',
    base: '#3f1f11',
    light: '#572b18',
    edge: '#251109',
    defaultText: '#e5c158'
  },
  amber: {
    get nameTr() { return tt("auto.1e168467") }, get nameEn() { return tt("auto.1e168467") },
    family: 'orange',
    base: '#442612',
    light: '#5d3519',
    edge: '#281609',
    defaultText: '#f5ede0'
  },
  burntorange: {
    get nameTr() { return tt("auto.39d5feed") }, get nameEn() { return tt("auto.39d5feed") },
    family: 'orange',
    base: '#3b1b11',
    light: '#522718',
    edge: '#230f09',
    defaultText: '#f5ede0'
  },

  // ── 7. SARI & HARDAL (Ochre & Mustard) ──
  ochre: {
    get nameTr() { return tt("auto.a1d8bb08") }, get nameEn() { return tt("auto.a1d8bb08") },
    family: 'yellow',
    base: '#3c2e15',
    light: '#53401d',
    edge: '#241b0b',
    defaultText: '#f5ede0'
  },
  mustard: {
    get nameTr() { return tt("auto.6567a6b4") }, get nameEn() { return tt("auto.6567a6b4") },
    family: 'yellow',
    base: '#352910',
    light: '#4b3b17',
    edge: '#1f1808',
    defaultText: '#f5ede0'
  },
  oldgold: {
    get nameTr() { return tt("auto.3e338fe4") }, get nameEn() { return tt("auto.3e338fe4") },
    family: 'yellow',
    base: '#372b15',
    light: '#4d3d1e',
    edge: '#20190b',
    defaultText: '#f5ede0'
  },
  honey: {
    get nameTr() { return tt("auto.b09dfaa1") }, get nameEn() { return tt("auto.b09dfaa1") },
    family: 'yellow',
    base: '#392a13',
    light: '#503b1b',
    edge: '#21180a',
    defaultText: '#f5ede0'
  },

  // ── 8. PEMBE & GÜL (Rose & Blush) ──
  dustyrose: {
    get nameTr() { return tt("auto.4dd8180a") }, get nameEn() { return tt("auto.4dd8180a") },
    family: 'pink',
    base: '#361c22',
    light: '#4c2830',
    edge: '#201014',
    defaultText: '#f5ede0'
  },
  vintageblush: {
    get nameTr() { return tt("auto.15c42ad7") }, get nameEn() { return tt("auto.15c42ad7") },
    family: 'pink',
    base: '#3b1e25',
    light: '#522a34',
    edge: '#231116',
    defaultText: '#e5c158'
  },
  mauve: {
    get nameTr() { return tt("auto.1e8e5730") }, get nameEn() { return tt("auto.1e8e5730") },
    family: 'pink',
    base: '#2f1823',
    light: '#432332',
    edge: '#1c0d14',
    defaultText: '#f5ede0'
  },
  claret: {
    get nameTr() { return tt("auto.e3a6c463") }, get nameEn() { return tt("auto.e3a6c463") },
    family: 'pink',
    base: '#38151f',
    light: '#4f1e2c',
    edge: '#210b12',
    defaultText: '#e5c158'
  },

  // ── 9. SİYAH & NÖTR (Black & Neutral) ──
  noir: {
    get nameTr() { return tt("auto.93b51120") }, get nameEn() { return tt("auto.93b51120") },
    family: 'neutral',
    base: '#111112',
    light: '#1d1d1f',
    edge: '#080809',
    defaultText: '#e2e4e8'
  },
  charcoal: {
    get nameTr() { return tt("auto.c4095da5") }, get nameEn() { return tt("auto.c4095da5") },
    family: 'neutral',
    base: '#171719',
    light: '#252528',
    edge: '#0c0c0e',
    defaultText: '#e2e4e8'
  },
  graphite: {
    get nameTr() { return tt("auto.e966fb0d") }, get nameEn() { return tt("auto.e966fb0d") },
    family: 'neutral',
    base: '#1c1d1f',
    light: '#2b2c30',
    edge: '#101112',
    defaultText: '#f5ede0'
  },
  onyx: {
    get nameTr() { return tt("auto.23e20d1b") }, get nameEn() { return tt("auto.23e20d1b") },
    family: 'neutral',
    base: '#0c0c0d',
    light: '#18181a',
    edge: '#050506',
    defaultText: '#e2e4e8'
  },
  ash: {
    get nameTr() { return tt("auto.a71cf136") }, get nameEn() { return tt("auto.a71cf136") },
    family: 'neutral',
    base: '#222224',
    light: '#323235',
    edge: '#141415',
    defaultText: '#f5ede0'
  },
  iron: {
    get nameTr() { return tt("auto.ce8f86fd") }, get nameEn() { return tt("auto.ce8f86fd") },
    family: 'neutral',
    base: '#151517',
    light: '#232427',
    edge: '#0c0c0d',
    defaultText: '#e2e4e8'
  }
}

export const COVER_STYLES: Array<{
  id: IBookCover['style']
  nameTr: string
  nameEn: string
  descriptionTr: string
  descriptionEn: string
}> = [
  {
    id: 'classic-gold',
    get nameTr() { return tt("auto.b87ca549") }, get nameEn() { return tt("auto.b87ca549") },
    get descriptionTr() { return tt("auto.8314ca4a") }, get descriptionEn() { return tt("auto.8314ca4a") }
  },
  {
    id: 'art-deco',
    get nameTr() { return tt("auto.a604b817") }, get nameEn() { return tt("auto.a604b817") },
    get descriptionTr() { return tt("auto.e5a85cdc") }, get descriptionEn() { return tt("auto.e5a85cdc") }
  },
  {
    id: 'gilded-ornament',
    get nameTr() { return tt("auto.aac6e986") }, get nameEn() { return tt("auto.aac6e986") },
    get descriptionTr() { return tt("auto.e09123e0") }, get descriptionEn() { return tt("auto.e09123e0") }
  },
  {
    id: 'dark-academia',
    get nameTr() { return tt("auto.4425826a") }, get nameEn() { return tt("auto.4425826a") },
    get descriptionTr() { return tt("auto.e4b8df74") }, get descriptionEn() { return tt("auto.e4b8df74") }
  },
  {
    id: 'art-nouveau',
    get nameTr() { return tt("auto.875c87ff") }, get nameEn() { return tt("auto.875c87ff") },
    get descriptionTr() { return tt("auto.bf6fe854") }, get descriptionEn() { return tt("auto.bf6fe854") }
  },
  {
    id: 'heritage',
    get nameTr() { return tt("auto.e7edc365") }, get nameEn() { return tt("auto.e7edc365") },
    get descriptionTr() { return tt("auto.585d0a23") }, get descriptionEn() { return tt("auto.585d0a23") }
  },
  {
    id: 'fine-leather',
    get nameTr() { return tt("auto.2b8ff4a2") }, get nameEn() { return tt("auto.2b8ff4a2") },
    get descriptionTr() { return tt("auto.479980dd") }, get descriptionEn() { return tt("auto.479980dd") }
  },
  {
    id: 'vintage',
    get nameTr() { return tt("auto.1bad4e17") }, get nameEn() { return tt("auto.1bad4e17") },
    get descriptionTr() { return tt("auto.6a4011d0") }, get descriptionEn() { return tt("auto.6a4011d0") }
  },
  {
    id: 'antique',
    get nameTr() { return tt("auto.d0d8de36") }, get nameEn() { return tt("auto.d0d8de36") },
    get descriptionTr() { return tt("auto.2ddb04d8") }, get descriptionEn() { return tt("auto.2ddb04d8") }
  },
  {
    id: 'modern',
    get nameTr() { return tt("auto.6ea82b69") }, get nameEn() { return tt("auto.6ea82b69") },
    get descriptionTr() { return tt("auto.05ed9c98") }, get descriptionEn() { return tt("auto.05ed9c98") }
  },
  {
    id: 'editorial',
    get nameTr() { return tt("auto.5e24c9d2") }, get nameEn() { return tt("auto.5e24c9d2") },
    get descriptionTr() { return tt("auto.b34899f9") }, get descriptionEn() { return tt("auto.b34899f9") }
  },
  {
    id: 'ornamental',
    get nameTr() { return tt("auto.36acebef") }, get nameEn() { return tt("auto.36acebef") },
    get descriptionTr() { return tt("auto.ffb4581f") }, get descriptionEn() { return tt("auto.ffb4581f") }
  },
  {
    id: 'gilded',
    get nameTr() { return tt("auto.9d893d15") }, get nameEn() { return tt("auto.9d893d15") },
    get descriptionTr() { return tt("auto.49106015") }, get descriptionEn() { return tt("auto.49106015") }
  },
  {
    id: 'debossed',
    get nameTr() { return tt("auto.f795801d") }, get nameEn() { return tt("auto.f795801d") },
    get descriptionTr() { return tt("auto.405c1b3c") }, get descriptionEn() { return tt("auto.405c1b3c") }
  },
  {
    id: 'clothbound',
    get nameTr() { return tt("auto.30b906f3") }, get nameEn() { return tt("auto.30b906f3") },
    get descriptionTr() { return tt("auto.6c34e920") }, get descriptionEn() { return tt("auto.6c34e920") }
  },
  {
    id: 'library-edition',
    get nameTr() { return tt("auto.7824bb18") }, get nameEn() { return tt("auto.7824bb18") },
    get descriptionTr() { return tt("auto.8cec1c01") }, get descriptionEn() { return tt("auto.8cec1c01") }
  },
  {
    id: 'embossed-leather',
    get nameTr() { return tt("auto.93f58ce0") }, get nameEn() { return tt("auto.93f58ce0") },
    get descriptionTr() { return tt("auto.a6fadde3") }, get descriptionEn() { return tt("auto.a6fadde3") }
  },
  {
    id: 'minimal-leather',
    get nameTr() { return tt("auto.106369c7") }, get nameEn() { return tt("auto.106369c7") },
    get descriptionTr() { return tt("auto.d72a869f") }, get descriptionEn() { return tt("auto.d72a869f") }
  },
  {
    id: 'manuscript',
    get nameTr() { return tt("auto.7547ad30") }, get nameEn() { return tt("auto.7547ad30") },
    get descriptionTr() { return tt("auto.e96ce9c1") }, get descriptionEn() { return tt("auto.e96ce9c1") }
  },
  {
    id: 'collectors-edition',
    get nameTr() { return tt("auto.de2267ca") }, get nameEn() { return tt("auto.de2267ca") },
    get descriptionTr() { return tt("auto.b19c5201") }, get descriptionEn() { return tt("auto.b19c5201") }
  },
  {
    id: 'journal',
    get nameTr() { return tt("auto.19d64220") }, get nameEn() { return tt("auto.19d64220") },
    get descriptionTr() { return tt("auto.22de8cf8") }, get descriptionEn() { return tt("auto.22de8cf8") }
  }
]

export const SYMBOL_COLOR_PRESETS = [
  { id: 'gold', hex: '#e5c158', get nameTr() { return tt("auto.78685514") }, get nameEn() { return tt("auto.78685514") }, glow: 'rgba(229, 193, 88, 0.45)' },
  { id: 'silver', hex: '#d1d5db', get nameTr() { return tt("auto.fef36c90") }, get nameEn() { return tt("auto.fef36c90") }, glow: 'rgba(209, 213, 219, 0.45)' },
  { id: 'cream', hex: '#f5ede0', get nameTr() { return tt("auto.0fe99ae9") }, get nameEn() { return tt("auto.0fe99ae9") }, glow: 'rgba(245, 237, 224, 0.35)' },
  { id: 'copper', hex: '#c87d55', get nameTr() { return tt("auto.4ddc7baf") }, get nameEn() { return tt("auto.4ddc7baf") }, glow: 'rgba(200, 125, 85, 0.45)' },
  { id: 'charcoal', hex: '#2d2938', get nameTr() { return tt("auto.66b53f84") }, get nameEn() { return tt("auto.66b53f84") }, glow: 'rgba(45, 41, 56, 0.55)' }
] as const

export function resolveSymbolColor(symbolColor?: string, fallback: string = '#e5c158'): string {
  if (!symbolColor) return fallback
  const found = SYMBOL_COLOR_PRESETS.find(
    (p) => p.id === symbolColor.toLowerCase() || p.hex.toLowerCase() === symbolColor.toLowerCase()
  )
  if (found) return found.hex
  return symbolColor
}

export function resolveSymbolGlow(symbolColor?: string): string {
  if (!symbolColor) return 'rgba(229, 193, 88, 0.35)'
  const found = SYMBOL_COLOR_PRESETS.find(
    (p) => p.id === symbolColor.toLowerCase() || p.hex.toLowerCase() === symbolColor.toLowerCase()
  )
  if (found) return found.glow
  return 'rgba(229, 193, 88, 0.35)'
}

export const COVER_SYMBOL_MAP: Record<string, string> = {
  feather: '🪶',
  star: '✦',
  tree: '🌳',
  crescent: '☽',
  moon: '🌙',
  leaf: '🍃',
  lantern: '🏮',
  quill: '✍',
  crown: '👑',
  key: '🗝',
  compass: '🧭',
  sword: '⚔',
  rose: '🌹',
  book: '📖',
  shield: '🛡',
  dragon: '🐉',
  phoenix: '🦅',
  hourglass: '⏳',
  lotus: '🪷',
  castle: '🏰',
  skull: '💀',
  raven: '🐦‍⬛',
  wolf: '🐺',
  flame: '🔥',
  eye: '👁',
  diamond: '◆',
  anchor: '⚓',
  heart: '♥',
  infinity: '∞',
  omega: 'Ω',
  scroll: '📜',
  house: '🏛'
}

// ── VECTOR GOLD FOIL SYMBOLS (Precision Modern Vector Icons) ──
export const GOLD_FOIL_SYMBOLS: Record<string, React.ReactNode> = {
  feather: (
    <svg width="100%" height="100%" viewBox="0 0 32 32" fill="none">
      <path d="M 8 26 C 13 22, 18 15, 25 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path
        d="M 25 5 C 27 10, 24 16, 17 21 C 12 24, 9 25, 8 26 C 9 23, 14 19, 16 16 C 18 12, 21 8, 25 5 Z"
        fill="currentColor"
        fillOpacity="0.3"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d="M 22 10 C 19 14, 16 17, 12 19 M 19 14 C 16 17, 14 20, 11 22" stroke="currentColor" strokeWidth="0.9" strokeLinecap="round" />
    </svg>
  ),
  star: (
    <svg width="100%" height="100%" viewBox="0 0 32 32" fill="none">
      <polygon points="16,3 18.5,13.5 29,16 18.5,18.5 16,29 13.5,18.5 3,16 13.5,13.5" fill="currentColor" fillOpacity="0.25" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      <polygon points="16,7 17.5,14.5 25,16 17.5,17.5 16,25 14.5,17.5 7,16 14.5,14.5" fill="currentColor" />
      <circle cx="16" cy="16" r="1.5" fill="#fff" fillOpacity="0.7" />
    </svg>
  ),
  tree: (
    <svg width="100%" height="100%" viewBox="0 0 32 32" fill="none">
      <path d="M 16 27 L 16 16 M 16 27 C 13 28, 10 29, 8 30 M 16 27 C 19 28, 22 29, 24 30" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M 16 16 C 13 13, 11 11, 10 7 M 16 16 C 19 13, 21 11, 22 7 M 16 14 L 16 6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      <circle cx="16" cy="6" r="2.2" fill="currentColor" fillOpacity="0.85" />
      <circle cx="10" cy="7" r="2" fill="currentColor" fillOpacity="0.85" />
      <circle cx="22" cy="7" r="2" fill="currentColor" fillOpacity="0.85" />
      <circle cx="7" cy="12" r="1.8" fill="currentColor" fillOpacity="0.75" />
      <circle cx="25" cy="12" r="1.8" fill="currentColor" fillOpacity="0.75" />
      <circle cx="12" cy="11" r="1.8" fill="currentColor" fillOpacity="0.75" />
      <circle cx="20" cy="11" r="1.8" fill="currentColor" fillOpacity="0.75" />
    </svg>
  ),
  crescent: (
    <svg width="100%" height="100%" viewBox="0 0 32 32" fill="none">
      <path
        d="M 19 4 C 11 4, 5 10, 5 18 C 5 24, 9 28, 15 29 C 10 26, 8 18, 12 12 C 14 9, 16 6, 19 4 Z"
        fill="currentColor"
        fillOpacity="0.35"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <polygon points="23,10 24.2,13 27,14.2 24.2,15.4 23,18.4 21.8,15.4 19,14.2 21.8,13" fill="currentColor" />
    </svg>
  ),
  moon: (
    <svg width="100%" height="100%" viewBox="0 0 32 32" fill="none">
      <path
        d="M 19 4 C 11 4, 5 10, 5 18 C 5 24, 9 28, 15 29 C 10 26, 8 18, 12 12 C 14 9, 16 6, 19 4 Z"
        fill="currentColor"
        fillOpacity="0.4"
        stroke="currentColor"
        strokeWidth="1.2"
      />
      <circle cx="23" cy="12" r="1.6" fill="currentColor" />
    </svg>
  ),
  leaf: (
    <svg width="100%" height="100%" viewBox="0 0 32 32" fill="none">
      <path d="M 7 25 C 12 23, 17 18, 25 7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M 25 7 C 26 12, 22 16, 18 16 C 18 11, 22 7, 25 7 Z" fill="currentColor" fillOpacity="0.3" stroke="currentColor" strokeWidth="1.1" />
      <path d="M 17 17 C 12 15, 9 18, 8 21 C 12 21, 16 19, 17 17 Z" fill="currentColor" fillOpacity="0.3" stroke="currentColor" strokeWidth="1.1" />
    </svg>
  ),
  lantern: (
    <svg width="100%" height="100%" viewBox="0 0 32 32" fill="none">
      <circle cx="16" cy="5" r="2.5" stroke="currentColor" strokeWidth="1.3" />
      <polygon points="12,9 20,9 21,12 11,12" fill="currentColor" />
      <path d="M 12 12 L 13 23 L 19 23 L 20 12 Z" stroke="currentColor" strokeWidth="1.3" fill="currentColor" fillOpacity="0.25" />
      <line x1="16" y1="12" x2="16" y2="23" stroke="currentColor" strokeWidth="1" />
      <polygon points="11,23 21,23 19,26 13,26" fill="currentColor" />
      <circle cx="16" cy="17.5" r="1.8" fill="currentColor" />
    </svg>
  ),
  quill: (
    <svg width="100%" height="100%" viewBox="0 0 32 32" fill="none">
      <path d="M 25 4 C 17 8, 12 16, 8 24 L 6 28 L 10 26 C 14 22, 20 17, 25 4 Z" fill="currentColor" fillOpacity="0.3" stroke="currentColor" strokeWidth="1.3" />
      <line x1="25" y1="4" x2="7" y2="25" stroke="currentColor" strokeWidth="1.3" />
      <circle cx="7" cy="29" r="1.2" fill="currentColor" />
    </svg>
  ),
  crown: (
    <svg width="100%" height="100%" viewBox="0 0 32 32" fill="none">
      <path d="M 6 22 L 8 11 L 13 17 L 16 7 L 19 17 L 24 11 L 26 22 Z" fill="currentColor" fillOpacity="0.3" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      <rect x="5" y="22" width="22" height="3" rx="1" fill="currentColor" />
      <circle cx="8" cy="10" r="1.3" fill="currentColor" />
      <circle cx="16" cy="6" r="1.5" fill="currentColor" />
      <circle cx="24" cy="10" r="1.3" fill="currentColor" />
    </svg>
  ),
  key: (
    <svg width="100%" height="100%" viewBox="0 0 32 32" fill="none">
      <circle cx="11" cy="20" r="5" stroke="currentColor" strokeWidth="1.5" fill="currentColor" fillOpacity="0.25" />
      <circle cx="11" cy="20" r="2" fill="currentColor" />
      <path d="M 14.5 16.5 L 26 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <line x1="22" y1="9" x2="25" y2="12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <line x1="19" y1="12" x2="21" y2="14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  ),
  compass: (
    <svg width="100%" height="100%" viewBox="0 0 32 32" fill="none">
      <circle cx="16" cy="16" r="12" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="16" cy="16" r="9.5" stroke="currentColor" strokeWidth="0.7" strokeDasharray="1.5 1.5" />
      <polygon points="16,6 18.5,16 16,14.5" fill="currentColor" />
      <polygon points="16,6 13.5,16 16,14.5" fill="currentColor" fillOpacity="0.4" />
      <polygon points="16,26 18.5,16 16,17.5" fill="currentColor" fillOpacity="0.4" />
      <polygon points="16,26 13.5,16 16,17.5" fill="currentColor" />
      <circle cx="16" cy="16" r="1.5" fill="currentColor" />
    </svg>
  ),
  sword: (
    <svg width="100%" height="100%" viewBox="0 0 32 32" fill="none">
      <line x1="16" y1="4" x2="16" y2="23" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <line x1="10" y1="20" x2="22" y2="20" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <line x1="16" y1="20" x2="16" y2="28" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="16" cy="28" r="1.6" fill="currentColor" />
      <polygon points="16,3 14,7 18,7" fill="currentColor" />
    </svg>
  ),
  rose: (
    <svg width="100%" height="100%" viewBox="0 0 32 32" fill="none">
      <circle cx="16" cy="12" r="4.5" fill="currentColor" fillOpacity="0.35" stroke="currentColor" strokeWidth="1.2" />
      <circle cx="16" cy="12" r="2.2" fill="currentColor" />
      <path d="M 16 16.5 L 16 27" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M 16 20 C 19 19, 21 17, 21 17 C 21 17, 19 22, 16 22 Z" fill="currentColor" />
      <path d="M 16 23 C 13 22, 11 20, 11 20 C 11 20, 13 25, 16 25 Z" fill="currentColor" />
    </svg>
  ),
  book: (
    <svg width="100%" height="100%" viewBox="0 0 32 32" fill="none">
      <path d="M 5 24 C 9 22, 13 23, 16 25 C 19 23, 23 22, 27 24 L 27 8 C 23 6, 19 7, 16 9 C 13 7, 9 6, 5 8 Z" fill="currentColor" fillOpacity="0.25" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <line x1="16" y1="9" x2="16" y2="25" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  ),
  shield: (
    <svg width="100%" height="100%" viewBox="0 0 32 32" fill="none">
      <path d="M 16 4 L 26 7 C 26 17, 21 24, 16 28 C 11 24, 6 17, 6 7 Z" fill="currentColor" fillOpacity="0.25" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <polyline points="11,14 16,18 21,14" stroke="currentColor" strokeWidth="1.2" fill="none" />
    </svg>
  ),
  dragon: (
    <svg width="100%" height="100%" viewBox="0 0 32 32" fill="none">
      <path d="M 8 24 C 11 19, 14 20, 17 16 C 19 13, 18 10, 21 8 C 24 6, 26 7, 27 4 C 24 4, 22 7, 20 7 C 18 7, 15 4, 12 7 C 9 10, 11 15, 7 18 Z" fill="currentColor" fillOpacity="0.35" stroke="currentColor" strokeWidth="1.2" />
      <path d="M 17 16 C 21 16, 24 19, 25 23" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  ),
  phoenix: (
    <svg width="100%" height="100%" viewBox="0 0 32 32" fill="none">
      <path d="M 16 6 C 17 4, 19 3, 20 5 C 19 7, 18 9, 16 12 C 14 9, 13 7, 12 5 C 13 3, 15 4, 16 6 Z" fill="currentColor" />
      <path d="M 16 12 C 10 9, 5 13, 3 19 C 7 17, 11 18, 16 23 C 21 18, 25 17, 29 19 C 27 13, 22 9, 16 12 Z" fill="currentColor" fillOpacity="0.3" stroke="currentColor" strokeWidth="1.3" />
      <path d="M 16 23 L 14 28 M 16 23 L 16 29 M 16 23 L 18 28" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  ),
  hourglass: (
    <svg width="100%" height="100%" viewBox="0 0 32 32" fill="none">
      <line x1="9" y1="5" x2="23" y2="5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <line x1="9" y1="27" x2="23" y2="27" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M 11 5 C 11 12, 15 15, 16 16 C 17 15, 21 12, 21 5 M 11 27 C 11 20, 15 17, 16 16 C 17 17, 21 20, 21 27" stroke="currentColor" strokeWidth="1.3" />
      <polygon points="13,25 19,25 16,20" fill="currentColor" />
    </svg>
  ),
  lotus: (
    <svg width="100%" height="100%" viewBox="0 0 32 32" fill="none">
      <path d="M 16 7 C 20 12, 19 18, 16 23 C 13 18, 12 12, 16 7 Z" fill="currentColor" fillOpacity="0.35" stroke="currentColor" strokeWidth="1.2" />
      <path d="M 16 23 C 10 22, 7 17, 8 12 C 11 15, 14 19, 16 23 Z" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.2" />
      <path d="M 16 23 C 22 22, 25 17, 24 12 C 21 15, 18 19, 16 23 Z" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.2" />
      <path d="M 7 23 C 12 25, 20 25, 25 23" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  ),
  castle: (
    <svg width="100%" height="100%" viewBox="0 0 32 32" fill="none">
      <path d="M 7 25 L 7 11 L 10 11 L 10 14 L 13 14 L 13 9 L 16 9 L 16 12 L 19 12 L 19 9 L 22 9 L 22 14 L 25 14 L 25 11 L 28 11 L 28 25 Z" fill="currentColor" fillOpacity="0.25" stroke="currentColor" strokeWidth="1.4" />
      <path d="M 14 25 L 14 19 C 14 17.5, 18 17.5, 18 19 L 18 25 Z" fill="currentColor" />
    </svg>
  ),
  skull: (
    <svg width="100%" height="100%" viewBox="0 0 32 32" fill="none">
      <path d="M 8 15 C 8 9, 12 5, 16 5 C 20 5, 24 9, 24 15 C 24 19, 21 20, 21 23 L 11 23 C 11 20, 8 19, 8 15 Z" fill="currentColor" fillOpacity="0.25" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="12.5" cy="14" r="2.2" fill="currentColor" />
      <circle cx="19.5" cy="14" r="2.2" fill="currentColor" />
      <line x1="14" y1="23" x2="14" y2="26" stroke="currentColor" strokeWidth="1.4" />
      <line x1="16" y1="23" x2="16" y2="26" stroke="currentColor" strokeWidth="1.4" />
      <line x1="18" y1="23" x2="18" y2="26" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  ),
  raven: (
    <svg width="100%" height="100%" viewBox="0 0 32 32" fill="none">
      <path d="M 25 9 C 20 8, 18 11, 16 13 C 13 16, 10 19, 6 21 C 10 22, 15 21, 18 17 C 19 21, 20 24, 21 27 C 22 23, 22 19, 23 16 C 25 13, 27 10, 25 9 Z" fill="currentColor" stroke="currentColor" strokeWidth="1.1" />
      <polygon points="25,9 29,10 26,11" fill="currentColor" />
    </svg>
  ),
  wolf: (
    <svg width="100%" height="100%" viewBox="0 0 32 32" fill="none">
      <polygon points="16,5 20,10 24,7 23,15 19,20 16,26 13,20 9,15 8,7 12,10" fill="currentColor" fillOpacity="0.3" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      <polygon points="12,14 14,16 11,17" fill="currentColor" />
      <polygon points="20,14 18,16 21,17" fill="currentColor" />
    </svg>
  ),
  flame: (
    <svg width="100%" height="100%" viewBox="0 0 32 32" fill="none">
      <path d="M 16 4 C 16 9, 23 13, 23 20 C 23 24, 20 27, 16 27 C 12 27, 9 24, 9 20 C 9 14, 13 11, 13 7 C 13 12, 16 14, 16 14 C 16 14, 15 10, 16 4 Z" fill="currentColor" stroke="currentColor" strokeWidth="1.1" />
      <path d="M 16 17 C 18 19, 19 21, 19 22.5 C 19 24, 18 25, 16 25 C 14 25, 13 24, 13 22.5 C 13 21, 15 19, 16 17 Z" fill="#fff" fillOpacity="0.8" />
    </svg>
  ),
  eye: (
    <svg width="100%" height="100%" viewBox="0 0 32 32" fill="none">
      <path d="M 5 16 C 9 10, 23 10, 27 16 C 23 22, 9 22, 5 16 Z" stroke="currentColor" strokeWidth="1.4" fill="currentColor" fillOpacity="0.15" />
      <circle cx="16" cy="16" r="3.8" stroke="currentColor" strokeWidth="1.2" fill="currentColor" fillOpacity="0.35" />
      <circle cx="16" cy="16" r="1.6" fill="currentColor" />
    </svg>
  ),
  diamond: (
    <svg width="100%" height="100%" viewBox="0 0 32 32" fill="none">
      <polygon points="16,5 27,16 16,27 5,16" fill="currentColor" fillOpacity="0.25" stroke="currentColor" strokeWidth="1.4" />
      <polygon points="16,10 22,16 16,22 10,16" stroke="currentColor" strokeWidth="1" fill="currentColor" fillOpacity="0.4" />
    </svg>
  ),
  anchor: (
    <svg width="100%" height="100%" viewBox="0 0 32 32" fill="none">
      <circle cx="16" cy="7" r="2.6" stroke="currentColor" strokeWidth="1.4" />
      <line x1="16" y1="10" x2="16" y2="25" stroke="currentColor" strokeWidth="1.7" />
      <line x1="11" y1="13" x2="21" y2="13" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M 7 18 C 8 24, 13 26, 16 26 C 19 26, 24 24, 25 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  ),
  heart: (
    <svg width="100%" height="100%" viewBox="0 0 32 32" fill="none">
      <path d="M 16 26 C 16 26, 5 18, 5 12 C 5 8, 8 5, 12 5 C 14.5 5, 15.5 6.5, 16 7.5 C 16.5 6.5, 17.5 5, 20 5 C 24 5, 27 8, 27 12 C 27 18, 16 26, 16 26 Z" fill="currentColor" fillOpacity="0.35" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  ),
  infinity: (
    <svg width="100%" height="100%" viewBox="0 0 32 32" fill="none">
      <path d="M 11 16 C 6 11, 4 21, 11 21 C 16 21, 16 11, 21 11 C 28 11, 26 21, 21 21 C 16 21, 16 11, 11 11" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  ),
  omega: (
    <svg width="100%" height="100%" viewBox="0 0 32 32" fill="none">
      <path d="M 6 25 L 11 25 C 11 20, 9 9, 16 9 C 23 9, 21 20, 21 25 L 26 25" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  scroll: (
    <svg width="100%" height="100%" viewBox="0 0 32 32" fill="none">
      <path d="M 7 9 C 7 6.5, 10.5 6.5, 10.5 9 L 10.5 23 C 10.5 25.5, 7 25.5, 7 23 Z" fill="currentColor" stroke="currentColor" strokeWidth="1.2" />
      <path d="M 10.5 8 L 23 8 C 25 8, 26 9.5, 26 11.5 L 26 21.5 C 26 24, 23 24, 21.5 24 L 10.5 24" stroke="currentColor" strokeWidth="1.2" fill="currentColor" fillOpacity="0.2" />
      <line x1="13" y1="12" x2="21" y2="12" stroke="currentColor" strokeWidth="1" strokeLinecap="round" />
      <line x1="13" y1="16" x2="20" y2="16" stroke="currentColor" strokeWidth="1" strokeLinecap="round" />
    </svg>
  ),
  house: (
    <svg width="100%" height="100%" viewBox="0 0 32 32" fill="none">
      <polygon points="16,5 5,14 8,14 8,26 24,26 24,14 27,14" fill="currentColor" fillOpacity="0.25" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M 13 26 L 13 18 C 13 16.5, 19 16.5, 19 18 L 19 26" stroke="currentColor" strokeWidth="1.2" />
      <circle cx="16" cy="12" r="1.5" fill="currentColor" />
    </svg>
  )
}

export const COVER_SYMBOL_LIST = Object.entries(COVER_SYMBOL_MAP).map(([id, char]) => ({ id, char }))

// ── Cover renderer ──
// Flat, typographic covers that share the app's visual language: one solid colour,
// the app serif, a hairline spine shadow. Three layouts replace the old 21 leather styles.

export type CoverLayout = 'classic' | 'minimal' | 'modern'

/**
 * Covers are deliberately plain: a flat colour, the title and the author. The only choice is where the
 * text sits; the older ornamental style names all resolve to the same quiet layout.
 */
export function getCoverLayout(styleId?: IBookCover['style']): CoverLayout {
  return styleId === 'modern' ? 'modern' : 'minimal'
}

/** Ivory on dark covers, ink on light covers. */
function readableOn(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return '#efe9dc'
  const n = parseInt(m[1], 16)
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255
  return lum > 0.62 ? '#1c1b19' : '#efe9dc'
}

const LEGACY_GOLDS = new Set(['#e5c158', '#d4af37', '#f5ede0'])

function prepareCustomSvg(rawSvg: string): string | null {
  const cleaned = sanitizeSvgSymbol(rawSvg)
  if (!cleaned) return null
  return cleaned.replace(/<svg\b([^>]*)>/i, (_m, attrs) => {
    let a = attrs.replace(/\bwidth=["'][^"']*["']/gi, '').replace(/\bheight=["'][^"']*["']/gi, '').trim()
    if (!a.includes('viewBox')) a += ' viewBox="0 0 24 24"'
    return `<svg ${a} width="100%" height="100%">`
  })
}

export const BookCover: React.FC<BookCoverProps> = React.memo(({
  title,
  author,
  cover,
  id,
  width = '120px',
  height = '180px',
  className = '',
  onClick,
  onMouseEnter,
  onMouseLeave,
  children,
  showText = true
}) => {
  // Books without an explicit design get a stable colour/symbol derived from their title.
  const isDefaultOrEmpty =
    !cover ||
    (!cover.customCoverImage &&
      (!cover.color || cover.color === 'espresso') &&
      (!cover.style || cover.style === 'classic-gold') &&
      !cover.coverSymbolId)
  const archetype = getBookCoverArchetype((id || '') + (title || '') + (author || ''))

  const colorKey = isDefaultOrEmpty ? archetype.colorKey : cover?.color || 'espresso'
  const base = colorKey.startsWith('#')
    ? colorKey
    : (LEATHER_PALETTES[colorKey] || LEATHER_PALETTES['espresso']).base
  const layout = getCoverLayout(isDefaultOrEmpty ? archetype.styleId : cover?.style)
  const symbolId = isDefaultOrEmpty ? archetype.symbolId : cover?.coverSymbolId || null

  const requested = cover?.textColor
  const ink = requested && !LEGACY_GOLDS.has(requested.toLowerCase()) ? requested : readableOn(base)
  const symbolInk =
    cover?.symbolColor && !LEGACY_GOLDS.has(cover.symbolColor.toLowerCase())
      ? resolveSymbolColor(cover.symbolColor, ink)
      : ink

  const numHeight = typeof height === 'number' ? height : parseInt(String(height), 10) || 180
  const isTiny = numHeight < 80
  const isCompact = numHeight < 150
  const hasImage = Boolean(cover?.customCoverImage)
  const showTypography = showText && !cover?.hideCoverText && !isCompact && Boolean(title)
  const spine = isTiny ? 0 : Math.round(numHeight * 0.05)

  const titleLen = (title || '').length
  const longest = (title || '').split(/\s+/).reduce((m, w) => Math.max(m, w.length), 0)
  const scale = Math.min(titleLen > 34 ? 0.72 : titleLen > 22 ? 0.86 : 1, longest > 11 ? 0.74 : longest > 8 ? 0.84 : 1)
  const titleSize = Math.max(11, Math.round(numHeight * (layout === 'minimal' ? 0.085 : 0.072) * scale))
  const authorSize = Math.max(8, Math.round(numHeight * 0.04))

  // Covers carry no emblem: the symbol feature was retired, so nothing is drawn even for books that stored one.
  let symbolNode: React.ReactNode = null
  if (SHOW_COVER_SYMBOLS && !hasImage) {
    if (cover?.customSvgSymbol && cover.customSvgSymbol.trim()) {
      const svg = prepareCustomSvg(cover.customSvgSymbol)
      symbolNode = svg ? (
        <div style={{ width: '100%', height: '100%' }} dangerouslySetInnerHTML={{ __html: svg }} />
      ) : null
    } else if (symbolId) {
      symbolNode = GOLD_FOIL_SYMBOLS[symbolId] || null
    }
  }

  const symbolBox = (sizePct: number, style: React.CSSProperties): React.ReactNode =>
    symbolNode ? (
      <div
        style={{
          position: 'absolute',
          width: `${Math.round(numHeight * sizePct)}px`,
          height: `${Math.round(numHeight * sizePct)}px`,
          color: symbolInk,
          pointerEvents: 'none',
          ...style
        }}
      >
        {symbolNode}
      </div>
    ) : null

  const textBlock = (style: React.CSSProperties, align: 'center' | 'left'): React.ReactNode =>
    showTypography ? (
      <div style={{ position: 'absolute', pointerEvents: 'none', textAlign: align, ...style }}>
        <span
          style={{
            display: '-webkit-box',
            WebkitLineClamp: 4,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
            fontFamily: layout === 'modern' ? 'var(--font-sans)' : 'var(--font-serif)',
            fontWeight: layout === 'modern' ? 700 : 500,
            fontSize: `${titleSize}px`,
            lineHeight: 1.14,
            letterSpacing: layout === 'modern' ? '-0.01em' : '0',
            color: ink,
            textWrap: 'balance' as React.CSSProperties['textWrap']
          }}
        >
          {title}
        </span>
        {author && (
          <span
            style={{
              display: 'block',
              marginTop: `${Math.round(numHeight * 0.025)}px`,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              fontFamily: layout === 'classic' ? 'var(--font-serif)' : 'var(--font-sans)',
              fontStyle: layout === 'classic' ? 'italic' : 'normal',
              fontSize: `${authorSize}px`,
              color: ink,
              opacity: 0.72
            }}
          >
            {author}
          </span>
        )}
      </div>
    ) : null

  const left = `${spine + Math.round(numHeight * 0.06)}px`
  const right = `${Math.round(numHeight * 0.06)}px`

  return (
    <div
      className={className}
      title={author ? `${title} - ${author}` : title}
      aria-label={author ? `${title} - ${author}` : title}
      onClick={onClick}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      style={{
        width,
        height,
        position: 'relative',
        overflow: 'hidden',
        borderRadius: isTiny ? '2px' : '2px 4px 4px 2px',
        backgroundColor: base,
        boxShadow: '0 1px 2px rgba(0,0,0,.35), inset 0 0 0 1px rgba(255,255,255,.05)',
        cursor: onClick ? 'pointer' : 'default',
        boxSizing: 'border-box',
        userSelect: 'none'
      }}
    >
      {hasImage && (
        <>
          <div
            style={{ position: 'absolute', inset: 0, backgroundImage: `url(${cover?.customCoverImage})`, backgroundSize: 'cover', backgroundPosition: 'center' }}
          />
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(0,0,0,0) 55%, rgba(0,0,0,.45) 100%)', pointerEvents: 'none' }} />
        </>
      )}

      {/* Spine: one soft shadow and one hairline, nothing else */}
      {!isTiny && (
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            bottom: 0,
            width: `${spine}px`,
            background: 'linear-gradient(90deg, rgba(0,0,0,.28), rgba(0,0,0,.04))',
            borderRight: '1px solid rgba(255,255,255,.07)',
            pointerEvents: 'none'
          }}
        />
      )}

      {!hasImage && layout === 'classic' && (
        <>
          {!isCompact && (
            <div
              style={{
                position: 'absolute',
                top: `${Math.round(numHeight * 0.045)}px`,
                bottom: `${Math.round(numHeight * 0.045)}px`,
                left: `${spine + Math.round(numHeight * 0.045)}px`,
                right: `${Math.round(numHeight * 0.045)}px`,
                border: `1px solid ${ink}`,
                opacity: 0.28,
                pointerEvents: 'none'
              }}
            />
          )}
          {symbolBox(isCompact ? 0.26 : 0.13, {
            left: '50%',
            top: isCompact ? '50%' : '14%',
            transform: isCompact ? 'translate(-50%,-50%)' : 'translateX(-50%)'
          })}
          {textBlock({ left, right, top: '36%' }, 'center')}
        </>
      )}

      {!hasImage && layout === 'minimal' && (
        <>
          {symbolBox(isCompact ? 0.26 : 0.09, isCompact ? { left: '50%', top: '50%', transform: 'translate(-50%,-50%)' } : { left, top: '9%' })}
          {textBlock({ left, right, bottom: '9%' }, 'left')}
        </>
      )}

      {!hasImage && layout === 'modern' && (
        <>
          {symbolBox(isCompact ? 0.3 : 0.62, {
            right: isCompact ? undefined : '-12%',
            bottom: isCompact ? undefined : '-8%',
            left: isCompact ? '50%' : undefined,
            top: isCompact ? '50%' : undefined,
            transform: isCompact ? 'translate(-50%,-50%)' : undefined,
            opacity: isCompact ? 1 : 0.16
          })}
          {textBlock({ left, right, top: '9%' }, 'left')}
        </>
      )}

      {hasImage && showText && !cover?.hideCoverText && !isCompact && textBlock({ left, right, bottom: '8%' }, 'left')}

      {cover?.isLocked && (
        <div
          style={{
            position: 'absolute',
            top: '6px',
            right: '6px',
            zIndex: 5,
            padding: '4px',
            borderRadius: '50%',
            backgroundColor: 'rgba(0,0,0,.75)',
            color: '#efe9dc',
            display: 'flex'
          }}
          title="Kilitli Kitap"
        >
          <Lock size={11} />
        </div>
      )}

      {children && (
        <div style={{ position: 'absolute', top: '6px', right: '6px', zIndex: 10, display: 'flex', gap: '6px' }}>{children}</div>
      )}
    </div>
  )
})

export default BookCover
