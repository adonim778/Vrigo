import { Fragment, type ReactNode } from 'react'
import { tt } from './i18nStore'

/** Translate a sentence whose {name} placeholders should render as bold values. */
export function richT(key: string, values: Record<string, ReactNode>): ReactNode {
  return tt(key)
    .split(/(\{\w+\})/)
    .map((part, i) => {
      const m = /^\{(\w+)\}$/.exec(part)
      return m && m[1] in values ? <b key={i}>{values[m[1]]}</b> : <Fragment key={i}>{part}</Fragment>
    })
}
