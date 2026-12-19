/**
 * "Make it yours": interface style, typefaces and layout switches at the top of Settings > Appearance,
 * plus the guide page that explains what can be changed and how.
 */

import React from 'react'
import { Compass, FolderPlus, GripVertical, LayoutDashboard, Move, MoveHorizontal, MoveVertical, Palette, PanelRightOpen, Sparkles, Type } from 'lucide-react'
import { useTranslation } from '../../i18n/i18nStore'
import { useSettingsStore } from '../../store/settingsStore'
import { useProjectStore } from '../../store/projectStore'
import { useUiStore } from '../../store/uiStore'
import { useTutorialStore } from '../../store/tutorialStore'
import { useLayoutStore, UI_STYLES, type LibraryLayout, type UiStyle } from '../../store/layoutStore'

const CSS = `
.pz { display: flex; flex-direction: column; gap: 28px; }
.pz-h { margin: 0 0 10px; font-size: 13px; font-weight: 600; color: var(--text-main); }
.pz-styles { display: grid; grid-template-columns: repeat(auto-fit, minmax(148px, 1fr)); gap: 10px; }
.pz-style { display: flex; flex-direction: column; gap: 8px; padding: 8px 8px 10px; border-radius: 12px; border: 1.5px solid var(--border-subtle); background: var(--bg-surface);
  color: var(--text-main); text-align: start; cursor: pointer; font-family: inherit; transition: border-color .15s ease, transform .2s ease; }
.pz-style:hover { transform: translateY(-2px); }
.pz-style[aria-checked='true'] { border-color: var(--text-main); }
.pz-style:focus-visible, .pz-seg button:focus-visible, .pz-btn:focus-visible { outline: none; box-shadow: var(--focus-ring); }
.pz-mock { display: flex; gap: 4px; height: 66px; padding: 5px; border-radius: 8px; background: var(--bg-canvas); }
.pz-mock i { display: block; background: var(--bg-surface-active); }
.pz-mock .l { width: 26%; }
.pz-mock .m { flex: 1; display: flex; flex-direction: column; gap: 5px; padding: 6px 5px; background: transparent; }
.pz-mock .m b { display: block; height: 4px; border-radius: 3px; background: var(--text-faint); opacity: .45; }
.pz-mock .r { width: 24%; }
.pz-mock[data-s='clean'] .l { border-radius: 6px; }
.pz-mock[data-s='minimal'] .l { width: 14%; opacity: .35; border-radius: 4px; }
.pz-mock[data-s='technical'] i { border-radius: 1px; background: transparent; box-shadow: inset 0 0 0 1px var(--text-faint); }
.pz-mock[data-s='technical'] .m { box-shadow: none; }
.pz-mock[data-s='playful'] .l, .pz-mock[data-s='playful'] .r { border-radius: 14px; background: var(--accent); opacity: .75; }
.pz-name { font-size: 13px; font-weight: 600; }
.pz-desc { font-size: 11.5px; line-height: 1.45; color: var(--text-muted); }
.pz-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; min-height: 42px; }
.pz-row label { font-size: 13px; color: var(--text-main); }
.pz-row select { min-width: 230px; height: 36px; padding: 0 10px; font-size: 13px; }
.pz-row input[type='checkbox'] { width: 18px; height: 18px; accent-color: var(--accent); cursor: pointer; }
.pz-seg { display: flex; gap: 2px; padding: 3px; border-radius: 10px; background: var(--bg-surface); }
.pz-seg button { height: 32px; padding: 0 12px; border: 0; border-radius: 8px; background: transparent; color: var(--text-muted); font: 500 12.5px var(--font-sans); cursor: pointer; }
.pz-seg button[aria-pressed='true'] { background: var(--bg-surface-active); color: var(--text-main); }
.pz-btns { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 10px; }
.pz-btn { display: inline-flex; align-items: center; gap: 8px; height: 36px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--border-strong); background: transparent; color: var(--text-main); font: 600 12.5px var(--font-sans); cursor: pointer; }
.pz-btn:hover { background: var(--bg-surface-hover); }
.pz-note { margin-top: 8px; font-size: 12px; color: var(--text-muted); }
.gd { display: flex; flex-direction: column; }
.gd-item { display: grid; grid-template-columns: 40px minmax(0, 1fr); gap: 16px; padding: 18px 0; border-top: 1px solid var(--border-subtle); }
.gd-item:first-child { border-top: 0; padding-top: 4px; }
.gd-icon { display: grid; place-items: center; width: 40px; height: 40px; border-radius: 12px; background: var(--bg-surface-active); color: var(--text-main); }
.gd-title { font-size: 14px; font-weight: 600; color: var(--text-main); }
.gd-body { margin-top: 4px; font-size: 13px; line-height: 1.6; color: var(--text-muted); max-width: 560px; }
.gd-item .pz-btn { margin-top: 10px; height: 32px; }
`

const BUNDLED_FONTS = ['Plus Jakarta Sans Variable', 'Space Grotesk Variable', 'Newsreader Variable', 'Fraunces Variable', 'JetBrains Mono Variable', 'Courier Prime', 'Unbounded Variable']
const nice = (font: string) => font.replace(/ Variable$/, '')

function FontOptions({ system }: { system: string[] }) {
  const { t } = useTranslation()
  return (
    <>
      <optgroup label={t('personalize.fontsVrigo')}>
        {BUNDLED_FONTS.map((f) => (
          <option key={f} value={f}>{nice(f)}</option>
        ))}
      </optgroup>
      {system.length > 0 && (
        <optgroup label={t('personalize.fontsSystem')}>
          {system.filter((f) => !BUNDLED_FONTS.includes(f)).map((f) => (
            <option key={f} value={f}>{f}</option>
          ))}
        </optgroup>
      )}
    </>
  )
}

/** Opens panel editing in the book that is open. */
function useArrangePanels() {
  const hasBook = useProjectStore((s) => Boolean(s.project))
  const arrange = () => {
    useSettingsStore.getState().closeSettings()
    useUiStore.getState().setSidebarCollapsed(false)
    useUiStore.getState().setFocusMode(false)
    useLayoutStore.getState().setEditing(true)
  }
  return { hasBook, arrange }
}

export const Personalize: React.FC<{ systemFonts: string[] }> = ({ systemFonts }) => {
  const { t } = useTranslation()
  const layout = useLayoutStore()
  const editorFont = useSettingsStore((s) => s.settings?.editorPreferences?.fontFamily || 'serif')
  const updateEditorPreferences = useSettingsStore((s) => s.updateEditorPreferences)
  const { hasBook, arrange } = useArrangePanels()
  const toolbarMode = useUiStore((s) => s.toolbarMode)
  const setToolbarMode = useUiStore((s) => s.setToolbarMode)
  const floating = toolbarMode === 'floating'

  const toggle = (id: string, label: string, checked: boolean, onChange: (on: boolean) => void) => (
    <div className="pz-row">
      <label htmlFor={`pz-${id}`}>{label}</label>
      <input id={`pz-${id}`} data-testid={`pz-${id}`} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </div>
  )

  const choice = <T extends string>(id: string, label: string, value: T, options: Array<[T, string]>, onChange: (next: T) => void) => (
    <div className="pz-row">
      <label>{label}</label>
      <div className="pz-seg" data-testid={`pz-${id}`}>
        {options.map(([key, text]) => (
          <button key={key} type="button" data-testid={`pz-${id}-${key}`} aria-pressed={value === key} onClick={() => onChange(key)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  )

  const known = (f: string) => !f || f === 'serif' || BUNDLED_FONTS.includes(f) || systemFonts.includes(f)

  return (
    <div className="pz" data-testid="personalize">
      <style>{CSS}</style>

      <div>
        <h3 className="pz-h" id="pz-style">{t('personalize.style')}</h3>
        <div className="pz-styles" role="radiogroup" aria-labelledby="pz-style">
          {UI_STYLES.map((id: UiStyle) => (
            <button key={id} type="button" role="radio" className="pz-style" data-testid={`ui-style-${id}`} aria-checked={layout.style === id} onClick={() => layout.setStyle(id)}>
              <span className="pz-mock" data-s={id} aria-hidden="true">
                <i className="l" />
                <i className="m"><b /><b style={{ width: '80%' }} /><b style={{ width: '60%' }} /></i>
                {(id === 'technical' || id === 'playful') && <i className="r" />}
              </span>
              <span className="pz-name">{t(`personalize.style.${id}`)}</span>
              <span className="pz-desc">{t(`personalize.style.${id}Desc`)}</span>
            </button>
          ))}
        </div>
      </div>

      <div>
        <h3 className="pz-h">{t('personalize.fonts')}</h3>
        <div className="pz-row">
          <label htmlFor="pz-ui-font">{t('personalize.uiFont')}</label>
          <select id="pz-ui-font" data-testid="ui-font" value={layout.uiFont} onChange={(e) => layout.setUiFont(e.target.value)}>
            <option value="">{t('personalize.fontTheme')}</option>
            {!known(layout.uiFont) && <option value={layout.uiFont}>{layout.uiFont}</option>}
            <FontOptions system={systemFonts} />
          </select>
        </div>
        <div className="pz-row">
          <label htmlFor="pz-editor-font">{t('personalize.editorFont')}</label>
          <select id="pz-editor-font" data-testid="editor-font" value={editorFont} onChange={(e) => void updateEditorPreferences({ fontFamily: e.target.value })}>
            <option value="serif">{t('personalize.fontTheme')}</option>
            {!known(editorFont) && <option value={editorFont}>{editorFont}</option>}
            <FontOptions system={systemFonts} />
          </select>
        </div>
      </div>

      <div>
        <h3 className="pz-h">{t('pageUi.title')}</h3>
        {choice('page', t('pageUi.surface'), layout.pageStyle, [['paper', t('pageUi.paper')], ['plain', t('pageUi.plain')]], layout.setPageStyle)}
        {toggle('novel', t('pageUi.novel'), layout.novelParagraphs, layout.setNovelParagraphs)}
      </div>

      <div>
        <h3 className="pz-h">{t('personalize.layout')}</h3>
        <div className="pz-row">
          <label htmlFor="pz-toolbar">{t('personalize.toolbar')}</label>
          <input id="pz-toolbar" type="checkbox" checked={layout.toolbarHeight > 0} onChange={(e) => layout.setToolbarHeight(e.target.checked ? 48 : 0)} />
        </div>
        {toggle('float', t('floatUi.float'), floating, (on) => setToolbarMode(on ? 'floating' : 'docked'))}
        {floating && (
          <>
            {choice('float-dir', t('floatUi.direction'), layout.float.vertical ? 'v' : 'h', [['h', t('floatUi.horizontalShort')], ['v', t('floatUi.verticalShort')]], (d) => layout.setFloat({ vertical: d === 'v' }))}
            {toggle('float-fade', t('floatUi.fade'), layout.float.fade, (fade) => layout.setFloat({ fade }))}
          </>
        )}
        <div className="pz-row">
          <label htmlFor="pz-status">{t('personalize.statusBar')}</label>
          <input id="pz-status" type="checkbox" data-testid="pz-status" checked={layout.statusBar} onChange={(e) => layout.setStatusBar(e.target.checked)} />
        </div>
        <div className="pz-row">
          <label>{t('personalize.home')}</label>
          <div className="pz-seg">
            {(['grid', 'compact', 'list'] as LibraryLayout[]).map((id) => (
              <button key={id} type="button" aria-pressed={layout.libraryLayout === id} onClick={() => layout.setLibraryLayout(id)}>
                {t(`libUi.view.${id}`)}
              </button>
            ))}
          </div>
        </div>
        <div className="pz-btns">
          {hasBook && (
            <button type="button" className="pz-btn" onClick={arrange}>
              <LayoutDashboard size={16} />
              {t('layoutUi.edit')}
            </button>
          )}
          <button type="button" className="pz-btn" onClick={() => layout.reset()}>{t('personalize.reset')}</button>
        </div>
        {!hasBook && <div className="pz-note">{t('personalize.arrangeHint')}</div>}
      </div>
    </div>
  )
}

export const Guide: React.FC<{ onOpenAppearance: () => void; onOpenAi: () => void }> = ({ onOpenAppearance, onOpenAi }) => {
  const { t } = useTranslation()
  const { hasBook, arrange } = useArrangePanels()
  const openTutorial = useTutorialStore((s) => s.openTutorial)
  const close = useSettingsStore((s) => s.closeSettings)

  const items: Array<{ id: string; icon: React.ReactNode; action?: { label: string; run: () => void } }> = [
    { id: 'themes', icon: <Palette size={19} />, action: { label: t('guide.openAppearance'), run: onOpenAppearance } },
    { id: 'style', icon: <Sparkles size={19} />, action: { label: t('guide.openAppearance'), run: onOpenAppearance } },
    { id: 'fonts', icon: <Type size={19} />, action: { label: t('guide.openAppearance'), run: onOpenAppearance } },
    { id: 'resize', icon: <MoveHorizontal size={19} /> },
    { id: 'toolbar', icon: <MoveVertical size={19} /> },
    { id: 'float', icon: <Move size={19} />, action: { label: t('guide.openAppearance'), run: onOpenAppearance } },
    { id: 'panels', icon: <GripVertical size={19} />, action: hasBook ? { label: t('layoutUi.edit'), run: arrange } : undefined },
    { id: 'right', icon: <PanelRightOpen size={19} />, action: hasBook ? { label: t('layoutUi.edit'), run: arrange } : undefined },
    { id: 'folders', icon: <FolderPlus size={19} /> },
    { id: 'ai', icon: <Sparkles size={19} />, action: { label: t('guide.openAi'), run: onOpenAi } },
    ...(hasBook ? [{ id: 'tour', icon: <Compass size={19} />, action: { label: t('guide.startTour'), run: () => { close(); openTutorial(0) } } }] : [])
  ]

  return (
    <div className="gd" data-testid="guide">
      <style>{CSS}</style>
      {items.map((item) => (
        <div key={item.id} className="gd-item">
          <span className="gd-icon" aria-hidden="true">{item.icon}</span>
          <div>
            <div className="gd-title">{t(`guide.${item.id}`)}</div>
            <div className="gd-body">{t(`guide.${item.id}Body`)}</div>
            {item.action && (
              <button type="button" className="pz-btn" onClick={item.action.run}>{item.action.label}</button>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}
