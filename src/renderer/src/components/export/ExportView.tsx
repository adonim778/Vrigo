import React, { useMemo, useState } from 'react'
import { useProjectStore } from '../../store/projectStore'
import { useTranslation } from '../../i18n/i18nStore'
import { ExportOptions } from '../../types'
import { BookCover } from '../library/BookCover'
import { CountUp } from '../common/CountUp'
import { Download, CheckCircle2, AlertCircle, FolderOpen, BookText, FileText, FileType2, Clapperboard, Loader2 } from 'lucide-react'

type Format = 'epub' | 'docx' | 'pdf' | 'fountain'

const CSS = `
.ex-root { flex:1; height:100%; display:flex; background:var(--bg-canvas); overflow:hidden; }
.ex-main { flex:1; min-width:0; overflow-y:auto; padding:44px 56px 72px; }
.ex-col { max-width:640px; margin:0 auto; animation: ex-in .45s cubic-bezier(.16,1,.3,1); }
.ex-h1 { font-family:var(--font-serif); font-size:30px; font-weight:600; letter-spacing:-0.015em; color:var(--text-main); margin:0; }
.ex-sub { margin:6px 0 0; font-size:13.5px; line-height:1.55; color:var(--text-muted); }
.ex-sec { margin-top:38px; }
.ex-sec-title { font-family:var(--font-serif); font-size:17px; font-weight:600; color:var(--text-main); margin:0 0 4px; }
.ex-sec-note { font-size:12.5px; color:var(--text-faint); margin:0 0 14px; }
.ex-formats { display:flex; flex-direction:column; border:1px solid var(--border-subtle); border-radius:10px; overflow:hidden; }
.ex-format { display:flex; align-items:center; gap:14px; padding:14px 16px; text-align:left; background:transparent; border:none; cursor:pointer;
  border-bottom:1px solid var(--border-subtle); color:var(--text-main); transition: background-color .2s ease; position:relative; }
.ex-format:last-child { border-bottom:none; }
.ex-format:hover { background:var(--bg-surface-hover); }
.ex-format[aria-checked="true"] { background:var(--bg-surface); }
.ex-format[aria-checked="true"]::before { content:''; position:absolute; left:0; top:8px; bottom:8px; width:3px; border-radius:2px; background:var(--accent); }
.ex-format-ico { width:34px; height:34px; border-radius:8px; display:flex; align-items:center; justify-content:center; background:var(--bg-surface-active); color:var(--text-muted); flex-shrink:0; transition: color .2s ease, background-color .2s ease; }
.ex-format[aria-checked="true"] .ex-format-ico { background:var(--accent); color:var(--accent-contrast); }
.ex-format b { display:block; font-size:14px; font-weight:600; }
.ex-format span.d { display:block; font-size:12.5px; color:var(--text-muted); margin-top:2px; line-height:1.45; }
.ex-radio { margin-left:auto; width:16px; height:16px; border-radius:50%; border:1.5px solid var(--border-strong); flex-shrink:0; transition: all .2s ease; }
.ex-format[aria-checked="true"] .ex-radio { border:5px solid var(--accent); }
.ex-seg { display:inline-flex; padding:3px; gap:2px; border:1px solid var(--border-subtle); border-radius:9px; }
.ex-seg button { height:28px; padding:0 14px; border:none; border-radius:6px; background:transparent; color:var(--text-muted); font:500 12.5px var(--font-sans); cursor:pointer; transition: background-color .2s ease, color .2s ease; }
.ex-seg button[aria-pressed="true"] { background:var(--bg-surface-active); color:var(--text-main); }
.ex-chlist { margin-top:12px; border:1px solid var(--border-subtle); border-radius:10px; overflow:hidden; max-height:260px; overflow-y:auto; animation: ex-in .3s ease; }
.ex-chrow { display:flex; align-items:center; gap:10px; padding:9px 14px; border-bottom:1px solid var(--border-subtle); cursor:pointer; font-size:13px; color:var(--text-main); transition: background-color .15s ease; }
.ex-chrow:last-child { border-bottom:none; }
.ex-chrow:hover { background:var(--bg-surface-hover); }
.ex-chrow small { margin-left:auto; color:var(--text-faint); font-size:11.5px; }
.ex-grid { display:grid; grid-template-columns:1fr 1fr; gap:18px 22px; }
.ex-field label { display:block; font-size:12px; color:var(--text-muted); margin-bottom:6px; }
.ex-select { width:100%; height:36px; padding:0 10px; border-radius:8px; border:1px solid var(--border-subtle); background:var(--bg-surface); color:var(--text-main); font:500 13px var(--font-sans); outline:none; transition: border-color .15s ease; }
.ex-select:hover { border-color:var(--border-strong); }
.ex-select:focus-visible { border-color:var(--accent); }
.ex-side { width:380px; flex-shrink:0; border-left:1px solid var(--border-subtle); background:var(--bg-surface); display:flex; flex-direction:column; padding:36px 32px 28px; overflow-y:auto; }
.ex-paper { background:#f7f1e3; color:#26211b; border-radius:3px; padding:30px 30px 34px; box-shadow: 0 24px 40px -22px rgba(0,0,0,.6), 0 2px 6px rgba(0,0,0,.25);
  transition: aspect-ratio .3s ease; font-family:var(--font-serif); width:100%; max-width:250px; margin:0 auto; overflow:hidden; }
.ex-paper.sans { font-family:var(--font-sans); }
.ex-paper h4 { font-size:15px; text-align:center; font-weight:600; margin:0 0 4px; }
.ex-paper .au { text-align:center; font-size:10px; color:#6a5f50; margin-bottom:16px; }
.ex-paper .ch { font-size:10.5px; font-weight:600; text-align:center; margin:12px 0 6px; letter-spacing:.04em; }
.ex-paper p { font-size:8.5px; margin:0; text-indent:1.4em; text-align:justify; }
.ex-btn { display:flex; align-items:center; justify-content:center; gap:9px; width:100%; height:44px; border:none; border-radius:10px; background:var(--accent); color:var(--accent-contrast);
  font:600 14px var(--font-sans); cursor:pointer; transition: transform .18s ease, opacity .2s ease, background-color .2s ease; }
.ex-btn:hover:not(:disabled) { background:var(--accent-hover); }
.ex-btn:active:not(:disabled) { transform: scale(.985); }
.ex-btn:disabled { opacity:.5; cursor:not-allowed; }
.ex-spin { animation: ex-spin 1s linear infinite; }
.ex-msg { margin-top:16px; padding:14px 16px; border-radius:10px; border:1px solid var(--border-subtle); background:var(--bg-canvas); animation: ex-in .35s cubic-bezier(.16,1,.3,1); font-size:12.5px; }
.ex-ghost { display:inline-flex; align-items:center; gap:6px; margin-top:10px; height:30px; padding:0 11px; border-radius:7px; border:1px solid var(--border-subtle); background:transparent; color:var(--text-main); font:500 12px var(--font-sans); cursor:pointer; transition: background-color .15s ease; }
.ex-ghost:hover { background:var(--bg-surface-hover); }
@keyframes ex-in { from { opacity:0; transform: translateY(8px); } to { opacity:1; transform:none; } }
@keyframes ex-spin { to { transform: rotate(360deg); } }
@media (max-width: 1080px) { .ex-side { display:none; } .ex-main { padding:32px 28px 56px; } }
`

export const ExportView: React.FC = () => {
  const { t, language } = useTranslation()
  const tr = language === 'tr'
  const project = useProjectStore((s) => s.project)
  const exportManuscript = useProjectStore((s) => s.exportManuscript)
  const selectSavePath = useProjectStore((s) => s.selectSavePath)

  const isScreenplay = project?.metadata.projectType === 'screenplay'
  const [format, setFormat] = useState<Format>(isScreenplay ? 'fountain' : 'pdf')
  const [includeAllChapters, setIncludeAllChapters] = useState(true)
  const [selectedChapterIds, setSelectedChapterIds] = useState<string[]>(() => project?.chapters.map((c) => c.id) || [])
  const [includeChapterTitles, setIncludeChapterTitles] = useState(true)
  const [fontFamily, setFontFamily] = useState<'serif' | 'sans'>('serif')
  const [lineSpacing, setLineSpacing] = useState(1.8)
  const [pageSize, setPageSize] = useState<'letter' | 'a4'>('a4')

  const [isExporting, setIsExporting] = useState(false)
  const [exportResult, setExportResult] = useState<{ outputPath: string; sizeBytes: number; format?: Format; words?: number } | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const wordsOf = (body?: string) => (body ? body.trim().split(/\s+/).filter(Boolean).length : 0)

  const totalWords = useMemo(
    () => Object.values(project?.scenes || {}).flat().reduce((acc, s) => acc + wordsOf(s.body), 0),
    [project?.scenes]
  )

  const sampleChapters = useMemo(() => {
    if (!project) return []
    const ids = includeAllChapters ? project.chapters.map((c) => c.id) : selectedChapterIds
    return project.chapters.filter((c) => ids.includes(c.id)).slice(0, 2)
  }, [project, includeAllChapters, selectedChapterIds])

  if (!project) return null

  const selectedWords = includeAllChapters
    ? totalWords
    : project.chapters.filter((c) => selectedChapterIds.includes(c.id)).reduce((a, c) => a + (project.scenes[c.id] || []).reduce((x, s) => x + wordsOf(s.body), 0), 0)
  const pageEstimate = Math.max(1, Math.ceil(selectedWords / 280))
  const cannotExport = isExporting || (!includeAllChapters && selectedChapterIds.length === 0)

  const toggleChapter = (id: string) =>
    setSelectedChapterIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))

  const handleExport = async () => {
    setErrorMessage(null)
    setExportResult(null)
    const ext = format
    const defaultName = `${project.metadata.title.replace(/[^a-zA-Z0-9_-]/g, '_')}.${ext}`
    const filterName =
      format === 'epub' ? 'EPUB E-Book' : format === 'docx' ? 'Microsoft Word Document' : format === 'fountain' ? 'Fountain Screenplay' : 'PDF Document (*.pdf)'
    const chosenPath = await selectSavePath({
      title: `Export Manuscript as ${format.toUpperCase()}`,
      defaultPath: defaultName,
      filters: [{ name: filterName, extensions: [ext] }]
    })
    if (!chosenPath) return

    setIsExporting(true)
    try {
      const options: ExportOptions = {
        format,
        outputPath: chosenPath,
        includeAllChapters,
        selectedChapterIds: includeAllChapters ? undefined : selectedChapterIds,
        includeChapterTitles,
        fontFamily,
        lineSpacing,
        pageSize
      }
      const res = await exportManuscript(options)
      if (res) setExportResult({ ...res, format, words: selectedWords })
      else setErrorMessage(tr ? 'Taslak derlenemedi. Hedef klasör izinlerini kontrol edin.' : 'Failed to compile manuscript. Please check destination permissions.')
    } catch (err: any) {
      setErrorMessage(err.message || (tr ? 'Dışa aktarma sırasında beklenmeyen bir hata oluştu.' : 'An unexpected error occurred during export.'))
    } finally {
      setIsExporting(false)
    }
  }

  const formats: Array<{ id: Format; icon: React.ReactNode; title: string; desc: string }> = [
    { id: 'pdf', icon: <FileType2 size={17} />, title: t('export.formatPdf', 'PDF / Baskıya Hazır Kitap'), desc: t('export.pdfDesc', 'Baskıya veya prova okumasına uygun sayfa düzeni.') },
    { id: 'epub', icon: <BookText size={17} />, title: t('export.formatEpub', 'EPUB 3 (E-Kitap)'), desc: t('export.epubDesc', 'Apple Books, Kindle ve Kobo için akışkan e-kitap paketi.') },
    { id: 'docx', icon: <FileText size={17} />, title: t('export.formatDocx', 'DOCX (Microsoft Word)'), desc: t('export.docxDesc', 'Temiz tipografi ve sayfa sonlarıyla başvuru taslağı.') }
  ]
  if (isScreenplay) {
    formats.push({ id: 'fountain', icon: <Clapperboard size={17} />, title: t('export.formatFountain', 'Fountain (Senaryo)'), desc: t('export.fountainDesc', 'Final Draft, Highland ve Fade In okuyabilir.') })
  }

  const sampleText = (body?: string) => (body ? body.replace(/\s+/g, ' ').slice(0, 260) : tr ? 'Taslak metni burada yer alır.' : 'Your manuscript text appears here.')

  return (
    <div className="ex-root">
      <style>{CSS}</style>

      <div className="ex-main">
        <div className="ex-col">
          <h1 className="ex-h1">{t('export.title', 'Kitabı Derle & Dışa Aktar')}</h1>
          <p className="ex-sub">
            {tr ? 'Biçimi seç, kapsamı belirle, sağdan sayfanın nasıl görüneceğine bak.' : 'Pick a format, set the scope, and preview the page on the right.'}
          </p>

          <section className="ex-sec">
            <h2 className="ex-sec-title">{tr ? 'Biçim' : 'Format'}</h2>
            <p className="ex-sec-note">{t('export.chooseFormat', 'Dışa Aktarma Formatını Seçin')}</p>
            <div className="ex-formats" role="radiogroup" aria-label={tr ? 'Biçim' : 'Format'}>
              {formats.map((f) => (
                <button key={f.id} type="button" role="radio" aria-checked={format === f.id} className="ex-format" onClick={() => setFormat(f.id)}>
                  <span className="ex-format-ico">{f.icon}</span>
                  <span>
                    <b>{f.title}</b>
                    <span className="d">{f.desc}</span>
                  </span>
                  <span className="ex-radio" />
                </button>
              ))}
            </div>
          </section>

          <section className="ex-sec">
            <h2 className="ex-sec-title">{t('export.manuscriptScope', 'Kapsam')}</h2>
            <p className="ex-sec-note">
              {project.chapters.length} {t('common.chapters', 'bölüm')} · {totalWords.toLocaleString()} {t('common.words', 'kelime')}
            </p>
            <div className="ex-seg" role="group">
              <button type="button" aria-pressed={includeAllChapters} onClick={() => setIncludeAllChapters(true)}>
                {t('export.allChapters', 'Tüm Bölümler')}
              </button>
              <button type="button" aria-pressed={!includeAllChapters} onClick={() => setIncludeAllChapters(false)}>
                {t('export.customSelection', 'Özel Seçim')}
              </button>
            </div>
            {!includeAllChapters && (
              <>
                <div style={{ display: 'flex', gap: 14, marginTop: 12, fontSize: 12 }}>
                  <button type="button" className="ex-link" style={{ color: 'var(--accent)', background: 'none', border: 'none', cursor: 'pointer' }} onClick={() => setSelectedChapterIds(project.chapters.map((c) => c.id))}>
                    {t('export.selectAll', 'Tümünü Seç')}
                  </button>
                  <button type="button" style={{ color: 'var(--text-muted)', background: 'none', border: 'none', cursor: 'pointer' }} onClick={() => setSelectedChapterIds([])}>
                    {t('export.deselectAll', 'Seçimi Temizle')}
                  </button>
                </div>
                <div className="ex-chlist">
                  {project.chapters.map((ch) => {
                    const sc = project.scenes[ch.id] || []
                    const w = sc.reduce((a, s) => a + wordsOf(s.body), 0)
                    return (
                      <label key={ch.id} className="ex-chrow">
                        <input type="checkbox" checked={selectedChapterIds.includes(ch.id)} onChange={() => toggleChapter(ch.id)} style={{ accentColor: 'var(--accent)' }} />
                        <span>{ch.title}</span>
                        <small>{sc.length} {t('common.scenes', 'sahne')} · {w.toLocaleString()}</small>
                      </label>
                    )
                  })}
                </div>
              </>
            )}
          </section>

          <section className="ex-sec">
            <h2 className="ex-sec-title">{t('export.typesettingOptions', 'Dizgi & Tipografi')}</h2>
            <p className="ex-sec-note">{tr ? 'Önizleme bu ayarlarla anında güncellenir.' : 'The preview updates as you change these.'}</p>
            <div className="ex-grid">
              {format === 'pdf' && (
                <div className="ex-field">
                  <label htmlFor="ex-page">{tr ? 'Sayfa boyutu' : 'Page size'}</label>
                  <select id="ex-page" className="ex-select" value={pageSize} onChange={(e) => setPageSize(e.target.value as 'letter' | 'a4')}>
                    <option value="a4">A4 ({tr ? 'Avrupa & Türkiye' : 'Europe'})</option>
                    <option value="letter">Letter ({tr ? 'ABD' : 'US'})</option>
                  </select>
                </div>
              )}
              <div className="ex-field">
                <label htmlFor="ex-ch">{t('export.chapterHeaders', 'Bölüm Başlıkları')}</label>
                <select id="ex-ch" className="ex-select" value={includeChapterTitles ? 'yes' : 'no'} onChange={(e) => setIncludeChapterTitles(e.target.value === 'yes')}>
                  <option value="yes">{tr ? 'Başlıkları ekle' : 'Include titles'}</option>
                  <option value="no">{tr ? 'Sadece metin' : 'Text only'}</option>
                </select>
              </div>
              <div className="ex-field">
                <label htmlFor="ex-font">{t('settings.fontFamily', 'Yazı Tipi')}</label>
                <select id="ex-font" className="ex-select" value={fontFamily} onChange={(e) => setFontFamily(e.target.value as 'serif' | 'sans')}>
                  <option value="serif">{tr ? 'Edebi serif' : 'Literary serif'}</option>
                  <option value="sans">{tr ? 'Modern sans' : 'Modern sans'}</option>
                </select>
              </div>
              <div className="ex-field">
                <label htmlFor="ex-lh">{t('settings.lineHeight', 'Satır Aralığı')}</label>
                <select id="ex-lh" className="ex-select" value={lineSpacing} onChange={(e) => setLineSpacing(parseFloat(e.target.value))}>
                  <option value="1.5">1.5 · {tr ? 'Standart' : 'Standard'}</option>
                  <option value="1.8">1.8 · {tr ? 'Edebi dizgi' : 'Literary'}</option>
                  <option value="2">2.0 · {tr ? 'Çift aralıklı' : 'Double'}</option>
                </select>
              </div>
            </div>
          </section>
        </div>
      </div>

      <aside className="ex-side" aria-label={tr ? 'Önizleme ve dışa aktar' : 'Preview and export'}>
        <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginBottom: 22 }}>
          <BookCover title={project.metadata.title} author={project.metadata.author} cover={project.metadata.cover} id={project.metadata.id} width={58} height={87} showText={false} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontFamily: 'var(--font-serif)', fontSize: 17, fontWeight: 600, color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {project.metadata.title}
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>
              <CountUp value={selectedWords} /> {t('common.words', 'kelime')} · ~<CountUp value={pageEstimate} /> {tr ? 'sayfa' : 'pages'}
            </div>
          </div>
        </div>

        <div
          className={`ex-paper ${fontFamily === 'sans' ? 'sans' : ''}`}
          style={{ aspectRatio: pageSize === 'a4' || format !== 'pdf' ? '210 / 297' : '8.5 / 11', lineHeight: lineSpacing * 0.86 }}
          aria-hidden="true"
        >
          <h4>{project.metadata.title}</h4>
          <div className="au">{project.metadata.author || (tr ? 'Anonim' : 'Anonymous')}</div>
          {sampleChapters.map((ch) => {
            const first = (project.scenes[ch.id] || [])[0]
            return (
              <div key={ch.id}>
                {includeChapterTitles && <div className="ch">{ch.title}</div>}
                <p>{sampleText(first?.body)}</p>
              </div>
            )
          })}
        </div>

        <div style={{ flex: 1, minHeight: 20 }} />

        <button type="button" className="ex-btn" onClick={handleExport} disabled={cannotExport}>
          {isExporting ? <Loader2 size={16} className="ex-spin" /> : <Download size={16} />}
          <span>{isExporting ? (tr ? 'Derleniyor…' : 'Compiling…') : `${t('export.exportAction', 'Dışa Aktar')} · ${format.toUpperCase()}`}</span>
        </button>

        {exportResult && (
          <div className="ex-msg" role="status">
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, color: '#10b981', fontWeight: 600 }}>
              <CheckCircle2 size={15} aria-hidden="true" />
              {t('export.success', 'Taslak Başarıyla Dışa Aktarıldı')}
            </div>
            <div title={exportResult.outputPath} style={{ marginTop: 6, color: 'var(--text-faint)', fontSize: 11.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {exportResult.outputPath}
            </div>
            <button type="button" className="ex-ghost" onClick={() => void window.vrigoApi?.showItemInFolder?.(exportResult.outputPath)}>
              <FolderOpen size={13} aria-hidden="true" />
              {t('export.revealInFolder')}
            </button>
          </div>
        )}
        {errorMessage && (
          <div className="ex-msg" role="alert" style={{ borderColor: 'rgba(239,68,68,.35)', background: 'rgba(239,68,68,.08)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, color: '#ef4444', fontWeight: 600 }}>
              <AlertCircle size={15} aria-hidden="true" />
              {t('export.failed', 'Dışa Aktarma Başarısız')}
            </div>
            <div style={{ marginTop: 4, color: 'var(--text-main)' }}>{errorMessage}</div>
          </div>
        )}
      </aside>
    </div>
  )
}
