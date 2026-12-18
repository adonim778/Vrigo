import React, { useEffect, useState } from 'react'
import { X, Lock, Unlock, Loader2 } from 'lucide-react'
import { tt } from '../../i18n/i18nStore'
import { BookCover } from '../library/BookCover'
import { CoverPicker } from '../library/CoverPicker'
import { BookCover as IBookCover, RecentProject } from '../../types'
import { hashPassword, verifyPassword } from '../../utils/security'
import { NB_CSS } from './CreateProjectModal'

interface ChangeCoverModalProps {
  isOpen: boolean
  onClose: () => void
  book: RecentProject | null
  onSave: (projectPath: string, cover: IBookCover, updatedMeta?: { title?: string; author?: string }) => Promise<void>
}

const FALLBACK: IBookCover = { color: 'noir', style: 'classic-gold', coverSymbolId: 'feather', customCoverImage: null }

export const ChangeCoverModal: React.FC<ChangeCoverModalProps> = ({ isOpen, onClose, book, onSave }) => {

  const [title, setTitle] = useState('')
  const [author, setAuthor] = useState('')
  const [cover, setCover] = useState<IBookCover>(FALLBACK)
  const [passwordHash, setPasswordHash] = useState<string | null>(null)
  const [locked, setLocked] = useState(false)
  const [currentPw, setCurrentPw] = useState('')
  const [newPw, setNewPw] = useState('')
  const [confirmPw, setConfirmPw] = useState('')
  const [message, setMessage] = useState<{ type: 'error' | 'ok'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!isOpen || !book) return
    setTitle(book.title)
    setAuthor(book.author)
    setCover(book.cover ? { ...book.cover, customCoverImage: book.cover.customCoverImage ?? book.customCoverImage ?? null } : FALLBACK)
    setPasswordHash(book.cover?.passwordHash ?? null)
    setLocked(Boolean(book.cover?.isLocked))
    setCurrentPw('')
    setNewPw('')
    setConfirmPw('')
    setMessage(null)
  }, [isOpen, book])

  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [isOpen, busy, onClose])

  if (!isOpen || !book) return null

  const say = (type: 'error' | 'ok', text: string) => setMessage({ type, text })

  const applyPassword = async () => {
    if (newPw.trim().length < 4) return say('error', tt("auto.06c20778"))
    if (newPw !== confirmPw) return say('error', tt("auto.2d09a4f5"))
    if (passwordHash && !(await verifyPassword(currentPw, passwordHash))) {
      return say('error', tt("auto.f68b541b"))
    }
    setPasswordHash(await hashPassword(newPw.trim()))
    setLocked(true)
    setNewPw('')
    setConfirmPw('')
    setCurrentPw('')
    say('ok', tt("auto.845a964d"))
  }

  const removeLock = async () => {
    if (passwordHash && !(await verifyPassword(currentPw, passwordHash))) {
      return say('error', tt("auto.9da54d64"))
    }
    setLocked(false)
    setPasswordHash(null)
    setCurrentPw('')
    say('ok', tt("auto.6cd255a4"))
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (!title.trim()) return say('error', tt("auto.8303e153"))
    setBusy(true)
    try {
      const next: IBookCover = { ...cover, isLocked: locked, passwordHash: locked ? passwordHash : null }
      const changed = title.trim() !== book.title || author.trim() !== book.author
      await onSave(book.path, next, changed ? { title: title.trim(), author: author.trim() } : undefined)
      onClose()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="nb-overlay" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <style>{NB_CSS}</style>
      <form className="nb-panel" role="dialog" aria-modal="true" aria-labelledby="cc-heading" onSubmit={save} noValidate>
        <div className="nb-head">
          <h2 id="cc-heading">{tt("auto.4fc2d98f")}</h2>
          <button type="button" className="nb-x" onClick={onClose} aria-label={tt("auto.05a86eba")} disabled={busy}>
            <X size={18} />
          </button>
        </div>

        <div className="nb-body">
          <div className="nb-form">
            <div className="nb-field">
              <label htmlFor="cc-title">{tt("auto.5efb4da6")}</label>
              <input id="cc-title" className="nb-input nb-title" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div className="nb-field">
              <label htmlFor="cc-author">{tt("auto.d4c949af")}</label>
              <input id="cc-author" className="nb-input" value={author} maxLength={80} onChange={(e) => setAuthor(e.target.value)} />
            </div>

            <div className="nb-lock">
              <div className="nb-lock-toggle" style={{ cursor: 'default' }}>
                {locked ? <Lock size={14} /> : <Unlock size={14} />}
                {locked ? (tt("auto.b9cba5c8")) : tt("auto.eb42c7cf")}
              </div>
              <p className="nb-lock-hint" style={{ margin: '8px 0 0' }}>{tt('lockUi.notEncrypted')}</p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 12 }}>
                {locked && (
                  <input
                    className="nb-input"
                    type="password"
                    value={currentPw}
                    onChange={(e) => setCurrentPw(e.target.value)}
                    placeholder={tt("auto.87402949")}
                    aria-label={tt("auto.87402949")}
                    autoComplete="off"
                    style={{ gridColumn: '1 / -1' }}
                  />
                )}
                <input
                  className="nb-input"
                  type="password"
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                  placeholder={locked ? (tt("auto.14e32f2c")) : tt("auto.f1b16d79")}
                  aria-label={tt("auto.14e32f2c")}
                  autoComplete="new-password"
                />
                <input
                  className="nb-input"
                  type="password"
                  value={confirmPw}
                  onChange={(e) => setConfirmPw(e.target.value)}
                  placeholder={tt("auto.f1817af7")}
                  aria-label={tt("auto.06cddfb7")}
                  autoComplete="new-password"
                />
                <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 8 }}>
                  <button type="button" className="nb-btn" onClick={applyPassword} disabled={!newPw}>
                    {locked ? (tt("auto.951e9207")) : tt("auto.56d871bb")}
                  </button>
                  {locked && (
                    <button type="button" className="nb-btn" onClick={removeLock}>
                      {tt("auto.2835cc8c")}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="nb-aside">
            <div className="nb-preview" style={{ filter: 'drop-shadow(0 16px 24px rgba(0,0,0,.4))' }}>
              <BookCover title={title.trim() || book.title} author={author.trim()} cover={{ ...cover, isLocked: locked }} width="176px" height="264px" />
            </div>
            <CoverPicker value={cover} onChange={setCover} />
          </div>
        </div>

        <div className="nb-foot">
          <div className={message?.type === 'error' ? 'nb-error' : undefined} role="status" aria-live="polite" style={message?.type === 'ok' ? { color: 'var(--text-muted)', font: '500 13px var(--font-sans)' } : undefined}>
            {message?.text}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="nb-btn" onClick={onClose} disabled={busy}>
              {tt("auto.9dc74649")}
            </button>
            <button type="submit" className="nb-btn nb-btn--primary" disabled={busy}>
              {busy && <Loader2 size={15} />}
              {tt("auto.b0ad98dc")}
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}

export default ChangeCoverModal
