import React, { useRef, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import { BookCover as IBookCover } from '../../types'
import { LEATHER_PALETTES } from './BookCover'
import { tt } from '../../i18n/i18nStore'

/** Ten covers colours and one paper tone. Everything else the old picker offered was a variation of these. */
export const COVER_SWATCHES: Array<{ key: string; hex: string; tr: string; en: string }> = [
  { key: 'noir', hex: '', get tr() { return tt("auto.1f46021b") }, get en() { return tt("auto.1f46021b") } },
  { key: 'espresso', hex: '', get tr() { return tt("auto.624fd435") }, get en() { return tt("auto.624fd435") } },
  { key: 'oxblood', hex: '', get tr() { return tt("auto.c482a161") }, get en() { return tt("auto.c482a161") } },
  { key: 'plum', hex: '', get tr() { return tt("auto.20ba22d5") }, get en() { return tt("auto.20ba22d5") } },
  { key: 'navy', hex: '', get tr() { return tt("auto.918cb7a6") }, get en() { return tt("auto.918cb7a6") } },
  { key: 'slate', hex: '', get tr() { return tt("auto.0f12de56") }, get en() { return tt("auto.0f12de56") } },
  { key: 'forest', hex: '', get tr() { return tt("auto.0017c309") }, get en() { return tt("auto.0017c309") } },
  { key: 'sage', hex: '', get tr() { return tt("auto.21325997") }, get en() { return tt("auto.21325997") } },
  { key: 'ochre', hex: '', get tr() { return tt("auto.43067839") }, get en() { return tt("auto.43067839") } },
  { key: 'dustyrose', hex: '', get tr() { return tt("auto.887843d3") }, get en() { return tt("auto.887843d3") } },
  { key: '#e8e1d1', hex: '#e8e1d1', get tr() { return tt("auto.b1f18348") }, get en() { return tt("auto.b1f18348") } }
]

const LAYOUTS: Array<{ id: IBookCover['style']; tr: string; en: string }> = [
  { id: 'editorial', get tr() { return tt("auto.e85131e9") }, get en() { return tt("auto.e85131e9") } },
  { id: 'modern', get tr() { return tt("auto.10ab9a44") }, get en() { return tt("auto.10ab9a44") } }
]

const MAX_IMAGE_BYTES = 4 * 1024 * 1024

const CSS = `
.cp { display: flex; flex-direction: column; gap: 22px; }
.cp-label { font: 600 12.5px var(--font-sans); color: var(--text-muted); margin-bottom: 10px; display: block; }
.cp-row { display: flex; flex-wrap: wrap; gap: 8px; }
.cp-swatch { width: 28px; height: 28px; border-radius: 50%; border: 1px solid var(--border-strong); cursor: pointer; padding: 0; position: relative; transition: transform .12s ease; }
.cp-swatch:hover { transform: scale(1.08); }
.cp-swatch[aria-checked='true'] { box-shadow: 0 0 0 2px var(--bg-surface), 0 0 0 4px var(--text-main); }
.cp-swatch:focus-visible { outline: none; box-shadow: 0 0 0 2px var(--bg-surface), 0 0 0 4px var(--accent); }
.cp-seg { display: inline-flex; padding: 3px; gap: 2px; border-radius: 9px; background: var(--bg-canvas); border: 1px solid var(--border-subtle); }
.cp-seg button { height: 28px; padding: 0 14px; border: 0; border-radius: 6px; background: transparent; color: var(--text-muted); font: 500 13px var(--font-sans); cursor: pointer; }
.cp-seg button[aria-checked='true'] { background: var(--bg-surface-active); color: var(--text-main); }
.cp-seg button:focus-visible { outline: none; box-shadow: var(--focus-ring); }
.cp-link { display: inline-flex; align-items: center; gap: 8px; height: 34px; padding: 0 12px; border-radius: 8px; border: 1px dashed var(--border-strong); background: transparent; color: var(--text-muted); font: 500 13px var(--font-sans); cursor: pointer; }
.cp-link:hover { color: var(--text-main); background: var(--bg-surface-hover); }
.cp-check { display: flex; align-items: center; gap: 10px; font: 500 13px var(--font-sans); color: var(--text-main); cursor: pointer; }
`

interface CoverPickerProps {
  value: IBookCover
  onChange: (next: IBookCover) => void
}

export const CoverPicker: React.FC<CoverPickerProps> = ({ value, onChange }) => {
  const fileRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)

  const patch = (p: Partial<IBookCover>) => onChange({ ...value, ...p })
  const L = (o: { tr: string; en: string }) => (o.tr)

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError(tt("auto.e84e2e57"))
      return
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setError(tt("auto.ffd96869"))
      return
    }
    setError(null)
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') patch({ customCoverImage: reader.result })
    }
    reader.readAsDataURL(file)
  }

  const swatchColor = (s: (typeof COVER_SWATCHES)[number]) => (s.hex || LEATHER_PALETTES[s.key]?.base || '#222')
  const hasImage = Boolean(value.customCoverImage)

  return (
    <div className="cp">
      <style>{CSS}</style>

      <div>
        <span className="cp-label" id="cp-color">{tt("auto.58df8c33")}</span>
        <div className="cp-row" role="radiogroup" aria-labelledby="cp-color">
          {COVER_SWATCHES.map((s) => (
            <button
              key={s.key}
              type="button"
              role="radio"
              className="cp-swatch"
              aria-checked={value.color === s.key}
              aria-label={L(s)}
              title={L(s)}
              style={{ background: swatchColor(s) }}
              onClick={() => patch({ color: s.key, textColor: undefined })}
            />
          ))}
        </div>
      </div>

      <div>
        <span className="cp-label" id="cp-style">{tt("auto.22b508db")}</span>
        <div className="cp-seg" role="radiogroup" aria-labelledby="cp-style">
          {LAYOUTS.map((l) => (
            <button
              key={l.id}
              type="button"
              role="radio"
              aria-checked={(value.style === 'modern' ? 'modern' : 'editorial') === l.id}
              onClick={() => patch({ style: l.id })}
            >
              {L(l)}
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <label className="cp-check">
          <input
            type="checkbox"
            checked={!value.hideCoverText}
            onChange={(e) => patch({ hideCoverText: !e.target.checked })}
          />
          {tt("auto.38fdb49b")}
        </label>

        <div>
          {hasImage ? (
            <button type="button" className="cp-link" onClick={() => patch({ customCoverImage: null })}>
              <X size={15} />
              {tt("auto.ac595037")}
            </button>
          ) : (
            <button type="button" className="cp-link" onClick={() => fileRef.current?.click()}>
              <ImagePlus size={15} />
              {tt("auto.adcd130e")}
            </button>
          )}
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={onFile} />
          {error && (
            <div role="alert" style={{ marginTop: 8, fontSize: 12.5, color: 'var(--severity-high)' }}>
              {error}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
