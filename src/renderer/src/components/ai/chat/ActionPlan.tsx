import React, { useState } from 'react'
import { Check, ChevronDown, ChevronRight, Circle, Loader2, Play, X, AlertCircle, Eye } from 'lucide-react'
import type { AIAppActionItem } from '../../../types'
import { tt } from '../../../i18n/i18nStore'

interface ActionPlanProps {
  actions: AIAppActionItem[]
  isTr: boolean
  busy: boolean
  onRunAll: () => void
  onRunOne: (id: string) => void
  onRejectAll: () => void
  onRejectOne: (id: string) => void
}

const RISK_LABEL = {
  read: { get tr() { return tt("auto.b33120cc") }, get en() { return tt("auto.b33120cc") } },
  write: { get tr() { return tt("auto.7df7aba2") }, get en() { return tt("auto.7df7aba2") } },
  destructive: { get tr() { return tt("auto.f714bce5") }, get en() { return tt("auto.f714bce5") } }
} as const

const StatusIcon: React.FC<{ status: AIAppActionItem['status']; risk: AIAppActionItem['risk'] }> = ({ status, risk }) => {
  if (status === 'running') return <Loader2 size={14} />
  if (status === 'done') return <Check size={14} />
  if (status === 'failed') return <AlertCircle size={14} />
  if (status === 'rejected') return <X size={14} />
  return risk === 'read' ? <Eye size={14} /> : <Circle size={13} />
}

export const ActionPlan: React.FC<ActionPlanProps> = ({ actions, isTr, busy, onRunAll, onRunOne, onRejectAll, onRejectOne }) => {
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const pending = actions.filter((a) => a.status === 'pending')
  const done = actions.filter((a) => a.status === 'done').length

  return (
    <div className="vc-plan" role="group" aria-label={tt("auto.69b7d927")}>
      <div className="vc-plan-head">
        <span>
          <b>{tt("auto.69b7d927")}</b> · {done}/{actions.length}
        </span>
        {pending.length > 0 && (
          <div className="vc-plan-head-actions">
            <button type="button" className="vc-btn" data-variant="ghost" onClick={onRejectAll} disabled={busy}>
              {tt("auto.e6e643bc")}
            </button>
            <button type="button" className="vc-btn" data-variant="primary" onClick={onRunAll} disabled={busy}>
              <Play size={11} fill="currentColor" />
              {pending.length > 1 ? (tt("auto.818163b8", undefined, { p0: pending.length })) : tt("auto.497b99ad")}
            </button>
          </div>
        )}
      </div>

      {actions.map((a) => {
        const expanded = Boolean(open[a.id])
        const hasParams = Object.keys(a.parameters || {}).length > 0
        return (
          <div key={a.id} className="vc-action" data-status={a.status}>
            <button
              type="button"
              className="vc-action-row"
              onClick={() => setOpen((p) => ({ ...p, [a.id]: !p[a.id] }))}
              aria-expanded={expanded}
            >
              <span className="vc-action-icon"><StatusIcon status={a.status} risk={a.risk} /></span>
              <span>
                <span className="vc-action-desc">{a.description}</span>
                {a.result && <div className="vc-action-result">{a.result}</div>}
              </span>
              <span className="vc-action-tags">
                <span className="vc-risk" data-risk={a.risk}>{RISK_LABEL[a.risk][isTr ? 'tr' : 'en']}</span>
                {hasParams && (expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />)}
              </span>
            </button>

            {expanded && hasParams && (
              <pre className="vc-action-params">{`${a.name}\n${JSON.stringify(a.parameters, null, 2)}`}</pre>
            )}

            {a.status === 'pending' && actions.length > 1 && expanded && (
              <div className="vc-card-actions" style={{ padding: '0 12px 10px 40px' }}>
                <button type="button" className="vc-btn" data-variant="primary" onClick={() => onRunOne(a.id)} disabled={busy}>
                  {tt("auto.ee21f64f")}
                </button>
                <button type="button" className="vc-btn" data-variant="ghost" onClick={() => onRejectOne(a.id)} disabled={busy}>
                  {tt("auto.04330862")}
                </button>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
