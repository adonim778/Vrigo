import React, { useMemo } from 'react'
import { languageInfo } from '../../../../shared/i18n/languages'
import { useTranslation } from '../../i18n/i18nStore'
import { dayKey, readAllLogs, streaks } from '../../utils/insights'
import type { RecentProject } from '../../types'

const CSS = `
.ht { display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(0, 1.4fr) minmax(0, 1fr); gap: 0; padding: 26px 0; border-bottom: 1px solid var(--border-subtle); }
.ht > section { padding: 0 28px; border-left: 1px solid var(--border-subtle); min-width: 0; }
.ht > section:first-child { padding-left: 0; border-left: 0; }
.ht h3 { margin: 0 0 14px; font: 600 12.5px var(--font-sans); color: var(--text-faint); }
.ht-ring { display: flex; align-items: center; gap: 18px; }
.ht-ring svg { transform: rotate(-90deg); flex-shrink: 0; }
.ht-ring circle { fill: none; stroke-width: 7; }
.ht-ring .t { stroke: var(--bg-surface-active); }
.ht-ring .v { stroke: var(--text-main); stroke-linecap: round; transition: stroke-dashoffset .9s cubic-bezier(.16,1,.3,1); }
.ht-big { font-family: var(--font-display); font-size: 30px; font-weight: 500; letter-spacing: -0.02em; line-height: 1.05; color: var(--text-main); }
.ht-sub { margin-top: 5px; font-size: 12.5px; color: var(--text-muted); }
.ht-heat { display: grid; grid-auto-flow: column; grid-template-rows: repeat(7, 12px); grid-auto-columns: 12px; gap: 4px; overflow: hidden; }
.ht-cell { width: 12px; height: 12px; border-radius: 3px; background: var(--bg-surface-active); }
.ht-cell[data-l="1"] { background: rgba(var(--accent-rgb), .28); }
.ht-cell[data-l="2"] { background: rgba(var(--accent-rgb), .5); }
.ht-cell[data-l="3"] { background: rgba(var(--accent-rgb), .75); }
.ht-cell[data-l="4"] { background: var(--accent); }
.ht-facts { display: flex; flex-direction: column; gap: 10px; }
.ht-facts div { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; font-size: 13px; color: var(--text-muted); }
.ht-facts b { font: 500 18px var(--font-display); color: var(--text-main); letter-spacing: -0.01em; }
@media (max-width: 900px) { .ht { grid-template-columns: 1fr; gap: 22px; } .ht > section { padding: 0; border-left: 0; } }
`

export const HomeToday: React.FC<{ books: RecentProject[] }> = ({ books }) => {
  const { t, language } = useTranslation()
  const goal = useMemo(() => {
    const n = parseInt(localStorage.getItem('vrigo_daily_goal') || '', 10)
    return Number.isFinite(n) && n > 0 ? n : 500
  }, [])
  const days = useMemo(() => readAllLogs(), [])
  const today = days[dayKey()] || 0
  const { current, best } = useMemo(() => streaks(days), [days])
  const pct = Math.min(1, today / goal)
  const R = 34
  const C = 2 * Math.PI * R

  const weeks = 12
  const end = new Date()
  const start = new Date(end)
  start.setDate(end.getDate() - ((end.getDay() + 6) % 7) - (weeks - 1) * 7)
  const cells = Array.from({ length: weeks * 7 }, (_, i) => {
    const d = new Date(start)
    d.setDate(start.getDate() + i)
    return { key: dayKey(d), v: days[dayKey(d)] || 0, future: d > end }
  })
  const level = (v: number) => (v <= 0 ? 0 : v < goal * 0.25 ? 1 : v < goal * 0.6 ? 2 : v < goal ? 3 : 4)

  const active = books.filter((b) => !b.isArchived)
  const totalWords = active.reduce((a, b) => a + (b.totalWordCount || 0), 0)
  let week = 0
  for (let i = 0; i < 7; i++) {
    const d = new Date()
    d.setDate(d.getDate() - i)
    week += days[dayKey(d)] || 0
  }
  const fmt = (n: number) => n.toLocaleString(languageInfo(language).locale)

  return (
    <div className="ht" aria-label={t('home.today', 'Bugün')}>
      <style>{CSS}</style>
      <section>
        <h3>{t('home.today', 'Bugün')}</h3>
        <div className="ht-ring">
          <svg width="82" height="82" viewBox="0 0 82 82" aria-hidden="true">
            <circle className="t" cx="41" cy="41" r={R} />
            <circle className="v" cx="41" cy="41" r={R} strokeDasharray={C} strokeDashoffset={C * (1 - pct)} />
          </svg>
          <div>
            <div className="ht-big">{fmt(today)}</div>
            <div className="ht-sub">{t('home.ofGoal', '{goal} kelime hedefinden', { goal: fmt(goal) })}</div>
            <div className="ht-sub">{t('home.streak', '{n} günlük seri', { n: current })}</div>
          </div>
        </div>
      </section>
      <section>
        <h3>{t('home.calendar', 'Son 12 hafta')}</h3>
        <div className="ht-heat" role="img" aria-label={t('home.calendar', 'Son 12 hafta')}>
          {cells.map((c) => (
            <div key={c.key} className="ht-cell" data-l={c.future ? 0 : level(c.v)} title={`${c.key}: ${c.v}`} style={c.future ? { opacity: 0 } : undefined} />
          ))}
        </div>
      </section>
      <section>
        <h3>{t('home.library', 'Kitaplığın')}</h3>
        <div className="ht-facts">
          <div><span>{t('home.books', 'Kitap')}</span><b>{fmt(active.length)}</b></div>
          <div><span>{t('home.words', 'Toplam kelime')}</span><b>{fmt(totalWords)}</b></div>
          <div><span>{t('home.week', 'Son 7 günde')}</span><b>{fmt(week)}</b></div>
          <div><span>{t('home.best', 'En uzun seri')}</span><b>{fmt(best)}</b></div>
        </div>
      </section>
    </div>
  )
}
