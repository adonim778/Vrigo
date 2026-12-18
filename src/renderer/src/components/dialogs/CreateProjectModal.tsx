import React, { useEffect, useRef, useState } from 'react'
import { X, Lock, Loader2, BookOpen, Film, ArrowLeft } from 'lucide-react'
import { useProjectStore } from '../../store/projectStore'
import { useUiStore } from '../../store/uiStore'
import { useSettingsStore } from '../../store/settingsStore'
import { useTranslation, tt } from '../../i18n/i18nStore'
import { BookCover } from '../library/BookCover'
import { CoverPicker } from '../library/CoverPicker'
import { BookCover as IBookCover } from '../../types'
import { hashPassword } from '../../utils/security'
import { PROJECT_TEMPLATES, getTemplate } from '../../../../shared/projectTemplates'

interface CreateProjectModalProps {
  isOpen: boolean
  onClose: () => void
}

const DEFAULT_COVER: IBookCover = {
  color: 'noir',
  style: 'editorial',
  coverSymbolId: 'feather',
  hideCoverText: false,
  customCoverImage: null
}

export const NB_CSS = `
.nb-overlay { position: fixed; inset: 0; z-index: 200; display: flex; align-items: center; justify-content: center;
  background: rgba(8, 8, 8, .62); padding: 20px; animation: nbFade .16s ease-out; }
.nb-panel { width: min(980px, 100%); max-height: min(720px, 100%); display: flex; flex-direction: column;
  background: var(--bg-surface); border: 1px solid var(--border-strong); border-radius: 14px;
  box-shadow: 0 30px 80px -20px rgba(0,0,0,.65); overflow: hidden; animation: nbRise .22s cubic-bezier(.16,1,.3,1); }
.nb-head { display: flex; align-items: center; justify-content: space-between; padding: 18px 24px 0; }
.nb-head h2 { margin: 0; font: 500 22px var(--font-display); letter-spacing: -0.01em; color: var(--text-main); }
.nb-x { width: 32px; height: 32px; display: inline-flex; align-items: center; justify-content: center; border: 0; border-radius: 7px; background: transparent; color: var(--text-muted); cursor: pointer; }
.nb-x:hover { background: var(--bg-surface-hover); color: var(--text-main); }
.nb-body { display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: 40px; padding: 24px; overflow-y: auto; min-height: 0; }
.nb-form { display: flex; flex-direction: column; gap: 22px; min-width: 0; }
.nb-field label { display: block; font: 600 12.5px var(--font-sans); color: var(--text-muted); margin-bottom: 8px; }
.nb-input { width: 100%; box-sizing: border-box; height: 42px; padding: 0 12px; border-radius: 8px; border: 1px solid var(--border-strong);
  background: var(--bg-canvas); color: var(--text-main); font: 400 14px var(--font-sans); }
.nb-input:focus, .nb-area:focus { outline: none; border-color: var(--text-muted); box-shadow: var(--focus-ring); }
.nb-title { height: 56px; font: 500 28px var(--font-display); letter-spacing: -0.015em; }
.nb-area { width: 100%; box-sizing: border-box; min-height: 84px; padding: 10px 12px; resize: vertical; border-radius: 8px;
  border: 1px solid var(--border-strong); background: var(--bg-canvas); color: var(--text-main); font: 400 14px/1.5 var(--font-sans); }
.nb-lock { border-top: 1px solid var(--border-subtle); padding-top: 18px; }
.nb-lock-toggle { display: flex; align-items: center; gap: 10px; font: 500 13px var(--font-sans); color: var(--text-main); cursor: pointer; }
.nb-lock-hint { margin: 6px 0 0 26px; font: 400 12.5px/1.45 var(--font-sans); color: var(--text-faint); }
.nb-aside { display: flex; flex-direction: column; gap: 26px; min-width: 0; }
.nb-preview { display: flex; justify-content: center; padding: 28px 0; border-radius: 12px; background: var(--bg-canvas); border: 1px solid var(--border-subtle); }
.nb-foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 24px; border-top: 1px solid var(--border-subtle); }
.nb-btn { display: inline-flex; align-items: center; gap: 8px; height: 38px; padding: 0 18px; border-radius: 8px; font: 600 13px var(--font-sans); cursor: pointer;
  border: 1px solid var(--border-strong); background: transparent; color: var(--text-main); }
.nb-btn:hover { background: var(--bg-surface-hover); }
.nb-btn:focus-visible { outline: none; box-shadow: var(--focus-ring); }
.nb-btn--primary { background: var(--accent); color: var(--accent-contrast); border-color: transparent; }
.nb-btn--primary:hover { background: var(--accent-hover); }
.nb-btn[disabled] { opacity: .45; cursor: not-allowed; }
.nb-error { color: var(--severity-high); font: 500 13px var(--font-sans); }
.nb-templates { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 14px; padding: 24px; overflow-y: auto; min-height: 0; }
.nb-tpl { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; text-align: left; padding: 18px; min-height: 168px;
  border-radius: 12px; border: 1px solid var(--border-subtle); background: var(--bg-canvas); color: var(--text-main); cursor: pointer;
  transition: border-color .15s ease, background-color .15s ease, transform .15s ease; }
.nb-tpl:hover { border-color: var(--text-muted); background: var(--bg-surface-hover); transform: translateY(-2px); }
.nb-tpl:focus-visible { outline: none; box-shadow: var(--focus-ring); }
.nb-tpl-icon { width: 38px; height: 38px; display: inline-flex; align-items: center; justify-content: center; border-radius: 9px; background: var(--bg-surface-active); color: var(--text-main); }
.nb-tpl-name { font: 500 18px var(--font-display); letter-spacing: -0.01em; margin-top: 4px; }
.nb-tpl-desc { font: 400 13px/1.5 var(--font-sans); color: var(--text-muted); flex: 1; }
.nb-tpl-facts { font: 500 12px var(--font-sans); color: var(--text-faint); }
.nb-crumb { padding: 12px 24px 0; }
.nb-crumb-btn { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 10px 0 8px; border: 1px solid var(--border-subtle); border-radius: 999px; background: transparent; color: var(--text-muted); font: 500 12.5px var(--font-sans); cursor: pointer; }
.nb-crumb-btn:hover { color: var(--text-main); background: var(--bg-surface-hover); }
@keyframes nbFade { from { opacity: 0 } to { opacity: 1 } }
@keyframes nbRise { from { opacity: 0; transform: translateY(10px) scale(.985) } to { opacity: 1; transform: none } }
@media (max-width: 820px) {
  .nb-body { grid-template-columns: 1fr; gap: 28px; }
  .nb-aside { order: -1; }
}
@media (prefers-reduced-motion: reduce) { .nb-overlay, .nb-panel { animation: none; } }
`

export const CreateProjectModal: React.FC<CreateProjectModalProps> = ({ isOpen, onClose }) => {
  const { language } = useTranslation()
  const isTr = language === 'tr'
  const settings = useSettingsStore((s) => s.settings)
  const createProject = useProjectStore((s) => s.createProject)

  const [step, setStep] = useState<'template' | 'details'>('template')
  const [templateId, setTemplateId] = useState(PROJECT_TEMPLATES[0].id)
  const [title, setTitle] = useState('')
  const [author, setAuthor] = useState('')
  const [description, setDescription] = useState('')
  const [cover, setCover] = useState<IBookCover>(DEFAULT_COVER)
  const [lock, setLock] = useState(false)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const titleRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!isOpen) return
    setStep('template')
    setTemplateId(PROJECT_TEMPLATES[0].id)
    setTitle('')
    setDescription('')
    setCover(DEFAULT_COVER)
    setLock(false)
    setPassword('')
    setConfirm('')
    setError(null)
    setAuthor(settings?.authorName || '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen])

  useEffect(() => {
    if (!isOpen || step !== 'details') return
    const id = window.setTimeout(() => titleRef.current?.focus(), 30)
    return () => window.clearTimeout(id)
  }, [isOpen, step])

  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [isOpen, busy, onClose])

  if (!isOpen) return null

  const template = getTemplate(templateId)

  const pickTemplate = (id: string) => {
    const next = getTemplate(id)
    setTemplateId(id)
    // Screenplays default to the plain modern cover; novels keep the classic one.
    setCover(next.projectType === 'screenplay' ? { color: 'noir', style: 'modern', coverSymbolId: null, hideCoverText: false, customCoverImage: null } : DEFAULT_COVER)
    setStep('details')
  }

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (busy) return
    if (!title.trim()) {
      setError(tt("auto.748303e0"))
      titleRef.current?.focus()
      return
    }
    let passwordHash: string | null = null
    if (lock) {
      if (password.trim().length < 4) {
        setError(tt("auto.06c20778"))
        return
      }
      if (password !== confirm) {
        setError(tt("auto.2d09a4f5"))
        return
      }
      passwordHash = await hashPassword(password.trim())
    }

    setBusy(true)
    setError(null)
    const ok = await createProject({
      title: title.trim(),
      author: author.trim() || (tt("auto.a15fbc80")),
      description: description.trim(),
      cover: { ...cover, isLocked: lock, passwordHash },
      projectType: template.projectType,
      screenplayTemplate: template.screenplayTemplate,
      structure: template.structure[isTr ? 'tr' : 'en']
    })
    setBusy(false)
    if (!ok) {
      setError(tt("auto.0ef1e272"))
      return
    }
    const created = useProjectStore.getState().project
    if (created) {
      useUiStore.getState().setNewlyCreatedProjectForOpening({
        id: created.metadata.id,
        title: created.metadata.title,
        author: created.metadata.author,
        cover: created.metadata.cover
      })
    }
    onClose()
  }

  const previewCover: IBookCover = { ...cover, isLocked: lock }

  return (
    <div className="nb-overlay" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <style>{NB_CSS}</style>
      <form
        className="nb-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="nb-heading"
        onSubmit={submit}
        noValidate
      >
        <div className="nb-head">
          <h2 id="nb-heading">
            {step === 'template' ? (tt("auto.2e29135c")) : tt("auto.ee4a2873")}
          </h2>
          <button type="button" className="nb-x" onClick={onClose} aria-label={tt("auto.05a86eba")} disabled={busy}>
            <X size={18} />
          </button>
        </div>

        {step === 'template' ? (
          <div className="nb-templates" role="listbox" aria-label={tt("auto.6095af12")}>
            {PROJECT_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                role="option"
                aria-selected={tpl.id === templateId}
                className="nb-tpl"
                onClick={() => pickTemplate(tpl.id)}
              >
                <span className="nb-tpl-icon" aria-hidden="true">
                  {tpl.projectType === 'screenplay' ? <Film size={20} /> : <BookOpen size={20} />}
                </span>
                <span className="nb-tpl-name">{tpl.name.tr}</span>
                <span className="nb-tpl-desc">{tpl.description.tr}</span>
                <span className="nb-tpl-facts">{tpl.facts.tr}</span>
              </button>
            ))}
          </div>
        ) : (
          <>
            <div className="nb-crumb">
              <button type="button" className="nb-crumb-btn" onClick={() => setStep('template')}>
                <ArrowLeft size={14} />
                {template.name.tr}
              </button>
            </div>
          <div className="nb-body">
            <div className="nb-form">
              <div className="nb-field">
                <label htmlFor="nb-title">{tt("auto.5efb4da6")}</label>
                <input
                  id="nb-title"
                  ref={titleRef}
                  className="nb-input nb-title"
                  value={title}
                  maxLength={120}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={tt("auto.29dab5bc")}
                  autoComplete="off"
                />
              </div>
              <div className="nb-field">
                <label htmlFor="nb-author">{tt("auto.d4c949af")}</label>
                <input
                  id="nb-author"
                  className="nb-input"
                  value={author}
                  maxLength={80}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder={tt("auto.a84988b9")}
                  autoComplete="off"
                />
              </div>
              <div className="nb-field">
                <label htmlFor="nb-desc">{tt("auto.90350791")}</label>
                <textarea
                  id="nb-desc"
                  className="nb-area"
                  value={description}
                  maxLength={500}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={tt("auto.eb8c61eb")}
                />
              </div>

              <div className="nb-lock">
                <label className="nb-lock-toggle">
                  <input type="checkbox" checked={lock} onChange={(e) => setLock(e.target.checked)} />
                  <Lock size={14} />
                  {tt("auto.cb671c08")}
                </label>
                {lock ? (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 12 }}>
                    <input
                      className="nb-input"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={tt("auto.f1b16d79")}
                      aria-label={tt("auto.f1b16d79")}
                      autoComplete="new-password"
                    />
                    <input
                      className="nb-input"
                      type="password"
                      value={confirm}
                      onChange={(e) => setConfirm(e.target.value)}
                      placeholder={tt("auto.172cc8d0")}
                      aria-label={tt("auto.06cddfb7")}
                      autoComplete="new-password"
                    />
                    <p className="nb-lock-hint" style={{ gridColumn: '1 / -1', margin: 0 }}>
                      {tt("auto.3f37a064")} {tt('lockUi.notEncrypted')}
                    </p>
                  </div>
                ) : null}
              </div>
            </div>

            <div className="nb-aside">
              <div className="nb-preview" style={{ filter: 'drop-shadow(0 16px 24px rgba(0,0,0,.4))' }}>
                <BookCover
                  title={title.trim() || (tt("auto.8f896ac5"))}
                  author={author.trim()}
                  cover={previewCover}
                  width="176px"
                  height="264px"
                />
              </div>
              <CoverPicker value={cover} onChange={setCover} />
            </div>
          </div>


          </>
        )}

        {step === 'details' && (
          <div className="nb-foot">
            <div className="nb-error" role="alert" aria-live="polite">
              {error}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              {step === 'details' && (
                <button type="button" className="nb-btn" onClick={() => setStep('template')} disabled={busy}>
                  {tt("auto.09223f7d")}
                </button>
              )}
              <button type="button" className="nb-btn" onClick={onClose} disabled={busy}>
                {tt("auto.9dc74649")}
              </button>
              {step === 'details' && (
              <button type="submit" className="nb-btn nb-btn--primary" disabled={busy || !title.trim()}>
                {busy && <Loader2 size={15} className="spin" />}
                {tt("auto.da068467")}
              </button>
              )}
            </div>
          </div>
          )}
      </form>
    </div>
  )
}
