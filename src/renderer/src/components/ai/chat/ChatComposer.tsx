import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowUp,
  Square,
  Cpu,
  Check,
  ChevronDown,
  Feather,
  ShieldCheck,
  Zap,
  RefreshCw,
  Settings as SettingsIcon,
  Brain,
  Wrench,
  Image as ImageIcon,
  Layers,
  PenLine,
  Users,
  ListTree,
  ScanSearch,
  Clock,
  Link2,
  SpellCheck,
  StickyNote,
  Navigation,
  Palette,
  FileText,
  Slash
} from 'lucide-react'
import type { AIModelInfo, AIWritingMode } from '../../../types'
import { formatContextWindow, type ModelCapabilities } from '../../../../../shared/ai/ModelCapabilities'
import { tt, bt } from '../../../i18n/i18nStore'

export type Autonomy = 'ask' | 'auto'

interface SlashCommand {
  id: string
  icon: React.ReactNode
  label: [string, string]
  prompt: [string, string]
}

const SLASH: SlashCommand[] = [
  { id: 'rewrite', icon: <PenLine size={14} />, label: bt("auto.cee95a38"), prompt: ['Seçili metni (yoksa bu sahneyi) daha edebi ve akıcı biçimde yeniden yaz.', 'Rewrite the selected text (or this scene) in a more literary, fluid style.'] },
  { id: 'continue', icon: <FileText size={14} />, label: bt("auto.4746ef3a"), prompt: ['Bu sahneyi üslubumu koruyarak devam ettir.', 'Continue this scene, keeping my voice.'] },
  { id: 'characters', icon: <Users size={14} />, label: bt("auto.874091c4"), prompt: ['Bu sahnedeki kayıtsız karakterleri tespit et ve kartlarını oluştur.', 'Detect unregistered characters in this scene and create their cards.'] },
  { id: 'relations', icon: <Link2 size={14} />, label: bt("auto.54e2751e"), prompt: ['Karakterler arasındaki ilişkileri sahnelerden çıkar ve ilişki ağına ekle.', 'Infer relationships between characters from the scenes and add them to the graph.'] },
  { id: 'outline', icon: <ListTree size={14} />, label: bt("auto.70e8244b"), prompt: ['Kitabın bölüm/sahne yapısını incele ve iyileştirme öner.', 'Review the chapter/scene structure of the book and suggest improvements.'] },
  { id: 'synopsis', icon: <Layers size={14} />, label: bt("auto.f662dcb5"), prompt: ['Özeti olmayan her sahne için kısa bir özet yaz ve sahne özetine kaydet.', 'Write a short synopsis for every scene lacking one and save it to the scene.'] },
  { id: 'continuity', icon: <ScanSearch size={14} />, label: bt("auto.484c846d"), prompt: ['Kitaptaki olası tutarsızlıkları (karakter, zaman, mekân) tara ve raporla.', 'Scan the book for possible inconsistencies (character, time, place) and report them.'] },
  { id: 'timeline', icon: <Clock size={14} />, label: bt("auto.bdbb780e"), prompt: ['Sahnelerden zaman çizelgesi olayları çıkar ve ekle.', 'Extract timeline events from the scenes and add them.'] },
  { id: 'proof', icon: <SpellCheck size={14} />, label: bt("auto.b7401af7"), prompt: ['Bu sahnedeki yazım ve noktalama hatalarını bul ve düzelt.', 'Find and fix spelling and punctuation errors in this scene.'] },
  { id: 'note', icon: <StickyNote size={14} />, label: bt("auto.2d6d2b1a"), prompt: ['Şu fikri notlara ekle: ', 'Add this idea to my notes: '] },
  { id: 'goto', icon: <Navigation size={14} />, label: bt("auto.1b0fadf8"), prompt: ['Şu sahneye git: ', 'Go to the scene: '] },
  { id: 'theme', icon: <Palette size={14} />, label: bt("auto.747a1fad"), prompt: ['Temayı değiştir: ', 'Change the theme to: '] }
]

interface ChatComposerProps {
  isTr: boolean
  value: string
  onChange: (v: string) => void
  onSend: () => void
  onStop: () => void
  isGenerating: boolean
  placeholder: string
  textareaRef: React.MutableRefObject<HTMLTextAreaElement | null>

  models: AIModelInfo[]
  currentModel: string
  providerLabel: string
  caps: ModelCapabilities
  onSelectModel: (name: string) => void
  onRefreshModels: () => void
  onOpenSettings: () => void

  writingMode: AIWritingMode
  onWritingMode: (m: AIWritingMode) => void

  allowAppControl: boolean
  onToggleAppControl: () => void
  allowDocumentEdit: boolean
  onToggleDocumentEdit: () => void
  autonomy: Autonomy
  onAutonomy: (a: Autonomy) => void
}

const TIER_LABEL: Record<ModelCapabilities['tier'], [string, string]> = {
  compact: bt("auto.9e9cf7c1"),
  standard: bt("auto.f9ad29c4"),
  full: bt("auto.a3966fcc")
}

export const ChatComposer: React.FC<ChatComposerProps> = (p) => {
  const { isTr } = p
  const [menu, setMenu] = useState<null | 'model' | 'mode' | 'slash'>(null)
  const [slashIndex, setSlashIndex] = useState(0)
  const dockRef = useRef<HTMLDivElement | null>(null)

  const slashQuery = p.value.startsWith('/') && !/\s/.test(p.value) ? p.value.slice(1).toLowerCase() : null
  const slashItems = useMemo(() => {
    if (slashQuery === null) return []
    return SLASH.filter((c) => !slashQuery || c.id.includes(slashQuery) || c.label[isTr ? 0 : 1].toLowerCase().includes(slashQuery))
  }, [slashQuery, isTr])
  const slashOpen = slashQuery !== null && slashItems.length > 0

  useEffect(() => setSlashIndex(0), [slashQuery])

  // Auto-grow the textarea (measured after layout so the first paint is already right).
  useLayoutEffect(() => {
    const el = p.textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`
  }, [p.value, p.textareaRef])

  useEffect(() => {
    if (!menu || menu === 'slash') return
    const onDown = (e: MouseEvent) => {
      if (dockRef.current && !dockRef.current.contains(e.target as Node)) setMenu(null)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(null)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [menu])

  const pickSlash = (c: SlashCommand) => {
    p.onChange(c.prompt[isTr ? 0 : 1])
    requestAnimationFrame(() => {
      const el = p.textareaRef.current
      if (el) {
        el.focus()
        el.setSelectionRange(el.value.length, el.value.length)
      }
    })
  }

  const canSend = p.value.trim().length > 0
  const modeLabel: Record<AIWritingMode, [string, string]> = {
    standard: bt("auto.b7c2b4de"),
    adult_fiction: bt("auto.9556e5b3"),
    custom_local: bt("auto.40896f22")
  }
  const modelShort = (p.currentModel || '—').replace(':latest', '')

  return (
    <div className="vc-dock" ref={dockRef}>
      {/* Slash palette */}
      {slashOpen && (
        <div className="vc-pop" role="listbox" aria-label={tt("auto.c7d3e812")}>
          <div className="vc-pop-title">{tt("auto.c9a5ef31")}</div>
          {slashItems.map((c, i) => (
            <button
              key={c.id}
              type="button"
              role="option"
              aria-selected={i === slashIndex}
              className="vc-item"
              data-active={i === slashIndex}
              onMouseEnter={() => setSlashIndex(i)}
              onClick={() => pickSlash(c)}
            >
              {c.icon}
              <span>
                {c.label[isTr ? 0 : 1]}
                <small>{c.prompt[isTr ? 0 : 1]}</small>
              </span>
              <span className="vc-badge">/{c.id}</span>
            </button>
          ))}
        </div>
      )}

      {/* Model & capabilities */}
      {menu === 'model' && (
        <div className="vc-pop" role="dialog" aria-label={tt("auto.7f8b1338")}>
          <div className="vc-pop-title">{p.providerLabel} · {tt("auto.97a247f8")}</div>
          {p.models.length > 0 ? (
            p.models.map((m) => (
              <button
                key={m.name}
                type="button"
                className="vc-item"
                onClick={() => { p.onSelectModel(m.name); setMenu(null) }}
              >
                <Cpu size={14} />
                <span>{m.name.replace(':latest', '')}{m.parameterSize ? <small>{m.parameterSize}</small> : null}</span>
                <span className="vc-badges">
                  {m.supportsThinking && <span className="vc-badge">{tt("auto.4ebddb20")}</span>}
                  {m.name === p.currentModel && <Check size={14} className="vc-item-check" />}
                </span>
              </button>
            ))
          ) : (
            <div className="vc-item" style={{ cursor: 'default' }}>
              <Cpu size={14} />
              <span>{modelShort}<small>{tt("auto.fed2ef24")}</small></span>
              <Check size={14} className="vc-item-check" />
            </div>
          )}

          <div className="vc-pop-sep" />
          <div className="vc-tier">
            <div className="vc-caps">
              <span className="vc-cap" data-on="true"><Cpu size={12} />{TIER_LABEL[p.caps.tier][isTr ? 0 : 1]}</span>
              <span className="vc-cap" data-on={p.caps.tools}><Wrench size={12} />{tt("auto.ad377bdb")} · {p.caps.maxActionsPerTurn}/{tt("auto.32bab239")}</span>
              <span className="vc-cap" data-on={p.caps.thinking}><Brain size={12} />{tt("auto.e8f30a30")}</span>
              <span className="vc-cap" data-on={p.caps.vision}><ImageIcon size={12} />{tt("auto.29ae3894")}</span>
              <span className="vc-cap" data-on="true"><Layers size={12} />{formatContextWindow(p.caps.contextWindow)} {tt("auto.2159c48e")}</span>
              <span className="vc-cap" data-on={p.caps.maxAgentSteps > 1}><Zap size={12} />{p.caps.maxAgentSteps} {tt("auto.37d1e60d")}</span>
            </div>
            <p>
              {p.caps.tier === 'full'
                ? tt("auto.ac3c2ea0")
                : p.caps.tier === 'standard'
                ? tt("auto.e9481836")
                : tt("auto.a13a6d34")}
            </p>
          </div>

          <div className="vc-pop-sep" />
          <div className="vc-pop-title">{tt("auto.3f4e1a6d")}</div>
          <div className="vc-item" style={{ cursor: 'default' }}>
            <Wrench size={14} />
            <span>{tt("auto.9f31f89b")}<small>{tt("auto.98d1cc31")}</small></span>
            <button type="button" role="switch" aria-checked={p.allowAppControl} aria-label={tt("auto.9f31f89b")} className="vc-switch" onClick={p.onToggleAppControl} />
          </div>
          <div className="vc-item" style={{ cursor: 'default' }}>
            <PenLine size={14} />
            <span>{tt("auto.329741f2")}<small>{tt("auto.71afc635")}</small></span>
            <button type="button" role="switch" aria-checked={p.allowDocumentEdit} aria-label={tt("auto.329741f2")} className="vc-switch" onClick={p.onToggleDocumentEdit} />
          </div>
          <div className="vc-item" style={{ cursor: 'default' }}>
            <Zap size={14} />
            <span>{tt("auto.2c206973")}<small>{tt("auto.9aa29287")}</small></span>
            <button type="button" role="switch" aria-checked={p.autonomy === 'auto'} aria-label={tt("auto.2c206973")} className="vc-switch" onClick={() => p.onAutonomy(p.autonomy === 'auto' ? 'ask' : 'auto')} />
          </div>

          <div className="vc-pop-sep" />
          <button type="button" className="vc-item" onClick={() => { p.onRefreshModels(); }}>
            <RefreshCw size={14} /><span>{tt("auto.4b5fd1f4")}</span><span />
          </button>
          <button type="button" className="vc-item" onClick={() => { setMenu(null); p.onOpenSettings() }}>
            <SettingsIcon size={14} /><span>{tt("auto.042c73d6")}</span><span />
          </button>
        </div>
      )}

      {/* Writing mode */}
      {menu === 'mode' && (
        <div className="vc-pop" role="listbox" aria-label={tt("auto.4fbaf32f")}>
          <div className="vc-pop-title">{tt("auto.4fbaf32f")}</div>
          {(Object.keys(modeLabel) as AIWritingMode[]).map((m) => (
            <button key={m} type="button" role="option" aria-selected={p.writingMode === m} className="vc-item" onClick={() => { p.onWritingMode(m); setMenu(null) }}>
              <Feather size={14} />
              <span>{modeLabel[m][isTr ? 0 : 1]}</span>
              {p.writingMode === m ? <Check size={14} className="vc-item-check" /> : <span />}
            </button>
          ))}
        </div>
      )}

      <div className="vc-composer">
        <textarea
          ref={p.textareaRef}
          className="vc-input"
          value={p.value}
          rows={2}
          disabled={p.isGenerating}
          placeholder={p.placeholder}
          aria-label={tt("auto.034fc48f")}
          onChange={(e) => p.onChange(e.target.value)}
          onKeyDown={(e) => {
            if (slashOpen) {
              if (e.key === 'ArrowDown') { e.preventDefault(); setSlashIndex((i) => (i + 1) % slashItems.length); return }
              if (e.key === 'ArrowUp') { e.preventDefault(); setSlashIndex((i) => (i - 1 + slashItems.length) % slashItems.length); return }
              if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pickSlash(slashItems[slashIndex]); return }
              if (e.key === 'Escape') { e.preventDefault(); p.onChange(''); return }
            }
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              if (canSend) p.onSend()
            }
          }}
        />

        <div className="vc-composer-bar">
          <div className="vc-composer-left">
            <button
              type="button"
              className="vc-chip-btn"
              aria-expanded={menu === 'model'}
              aria-haspopup="dialog"
              data-warn={!p.allowAppControl}
              onClick={() => setMenu(menu === 'model' ? null : 'model')}
              title={tt("auto.0a3d0a9b")}
            >
              <Cpu size={13} />
              <span>{modelShort}</span>
              <ChevronDown size={12} />
            </button>

            <button
              type="button"
              className="vc-chip-btn"
              aria-expanded={menu === 'mode'}
              aria-haspopup="listbox"
              onClick={() => setMenu(menu === 'mode' ? null : 'mode')}
              title={tt("auto.4fbaf32f")}
            >
              <Feather size={13} />
              <span>{modeLabel[p.writingMode][isTr ? 0 : 1]}</span>
            </button>

            <button
              type="button"
              className="vc-chip-btn"
              onClick={() => p.onAutonomy(p.autonomy === 'auto' ? 'ask' : 'auto')}
              title={p.autonomy === 'auto'
                ? tt("auto.141b6b0d")
                : tt("auto.36b14f9e")}
            >
              {p.autonomy === 'auto' ? <Zap size={13} /> : <ShieldCheck size={13} />}
              <span>{p.autonomy === 'auto' ? tt("auto.563a3880") : tt("auto.1c271718")}</span>
            </button>
          </div>

          {p.isGenerating ? (
            <button type="button" className="vc-send" data-stop="true" onClick={p.onStop} aria-label={tt("auto.5e016c85")} title={tt("auto.5e016c85")}>
              <Square size={12} fill="currentColor" />
            </button>
          ) : (
            <button type="button" className="vc-send" disabled={!canSend} onClick={p.onSend} aria-label={tt("auto.b4ef923b")} title={tt("auto.35a4771a")}>
              <ArrowUp size={16} />
            </button>
          )}
        </div>
      </div>

      <div className="vc-hint">
        <span><kbd>Enter</kbd> {tt("auto.5805e7bc")} · <kbd>Shift</kbd>+<kbd>Enter</kbd> {tt("auto.055132cd")}</span>
        <span><Slash size={10} style={{ verticalAlign: -1 }} /> {tt("auto.95b8fabe")}</span>
      </div>
    </div>
  )
}
