import React, { useEffect, useRef, useState } from 'react'
import { Check, Copy, RefreshCw } from 'lucide-react'
import { useI18nStore } from '../../../i18n/i18nStore'
import type { McpStatus } from '../../../../../shared/mcp/types'

const api = () => (window as any).vrigoApi?.mcp

interface Client {
  id: string
  name: string
  where: string
  code: (s: McpStatus) => string
}

function clients(tr: boolean): Client[] {
  return [
    {
      id: 'claude-code',
      name: 'Claude Code',
      where: tr ? 'Terminale yapıştır, Enter’a bas. Sonra yeni bir oturum aç.' : 'Paste into a terminal and press Enter. Then start a new session.',
      code: (s) => `claude mcp add --scope user --transport http vrigo ${s.url} --header "Authorization: Bearer ${s.token}"`
    },
    {
      id: 'claude-desktop',
      name: 'Claude Desktop',
      where: tr
        ? 'Claude’da Settings › Developer › Edit Config ile açılan dosyaya yapıştır (dosyada başka sunucu varsa sadece "vrigo" kısmını ekle). Claude’u tamamen kapatıp aç.'
        : 'Paste into the file opened by Settings › Developer › Edit Config in Claude (if it already lists servers, add only the "vrigo" entry). Quit and reopen Claude.',
      code: (s) =>
        JSON.stringify(
          { mcpServers: { vrigo: { command: s.command, args: [s.scriptPath], env: { ELECTRON_RUN_AS_NODE: '1' } } } },
          null,
          2
        )
    },
    {
      id: 'codex',
      name: 'Codex',
      where: tr ? '.codex klasöründeki config.toml dosyasının sonuna yapıştır.' : 'Paste at the end of config.toml in your .codex folder.',
      code: (s) =>
        [
          '[mcp_servers.vrigo]',
          `command = ${JSON.stringify(s.command)}`,
          `args = [${JSON.stringify(s.scriptPath)}]`,
          'env = { ELECTRON_RUN_AS_NODE = "1" }',
          'tool_timeout_sec = 180'
        ].join('\n')
    },
    {
      id: 'cursor',
      name: 'Cursor',
      where: tr ? 'Cursor Settings › MCP › Add new server ile açılan mcp.json dosyasına yapıştır.' : 'Paste into the mcp.json opened by Cursor Settings › MCP › Add new server.',
      code: (s) =>
        JSON.stringify({ mcpServers: { vrigo: { url: s.url, headers: { Authorization: `Bearer ${s.token}` } } } }, null, 2)
    }
  ]
}

const row: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '16px'
}
const muted: React.CSSProperties = { fontSize: '12px', lineHeight: 1.55, color: 'var(--text-muted)' }
const button: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '6px',
  height: '32px',
  padding: '0 12px',
  borderRadius: '9px',
  border: '1px solid var(--border-subtle)',
  background: 'var(--bg-canvas)',
  color: 'var(--text-main)',
  fontSize: '12.5px',
  fontWeight: 600,
  cursor: 'pointer',
  flexShrink: 0,
  transition: 'border-color 0.15s ease'
}

export const AiConnectionsSettingsTab: React.FC<{ embedded?: boolean }> = ({ embedded }) => {
  const tr = useI18nStore((s) => s.language) === 'tr'
  const [status, setStatus] = useState<McpStatus | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState<string | null>(null)
  const [confirmRenew, setConfirmRenew] = useState(false)
  const copyTimer = useRef<number | undefined>(undefined)

  useEffect(() => {
    api()
      ?.getStatus()
      .then((res: any) => res?.success && setStatus(res.data))
      .catch(() => {})
    return () => window.clearTimeout(copyTimer.current)
  }, [])

  const call = async (fn: () => Promise<any>) => {
    setBusy(true)
    setError(null)
    try {
      const res = await fn()
      if (res?.success) setStatus(res.data)
      else setError(res?.error || (tr ? 'İşlem yapılamadı.' : 'That did not work.'))
    } catch (err: any) {
      setError(err?.message || String(err))
    } finally {
      setBusy(false)
    }
  }

  const copy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(id)
      window.clearTimeout(copyTimer.current)
      copyTimer.current = window.setTimeout(() => setCopied(null), 1800)
    } catch {
      setError(tr ? 'Panoya kopyalanamadı.' : 'Could not copy to the clipboard.')
    }
  }

  if (!api()) return <p style={muted}>{tr ? 'Bu özellik masaüstü uygulamasında çalışır.' : 'This feature works in the desktop app.'}</p>
  if (!status) return null

  const portBusy = status.error?.startsWith('EADDRINUSE')
  const stateText = status.running
    ? tr ? `Açık, bu bilgisayarda ${status.port} portunda bekliyor.` : `On, listening on port ${status.port} of this computer.`
    : status.enabled
      ? portBusy
        ? tr ? `Başlatılamadı: ${status.port} portunu başka bir program kullanıyor.` : `Could not start: another program is using port ${status.port}.`
        : tr ? `Başlatılamadı: ${status.error || 'bilinmeyen hata'}` : `Could not start: ${status.error || 'unknown error'}`
      : tr ? 'Kapalı. Hiçbir program bağlanamaz.' : 'Off. No program can connect.'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '26px' }} data-testid="ai-connections-tab">
      {embedded ? (
        !status.running && <div style={muted} role="status">{stateText}</div>
      ) : (
      <div style={{ ...row, padding: '14px 16px', borderRadius: '12px', border: '1px solid var(--border-subtle)', background: 'var(--bg-canvas)' }}>
        <div>
          <label htmlFor="mcp-enabled" style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--text-main)' }}>
            {tr ? 'Yapay zekâların Vrigo’ya bağlanmasına izin ver' : 'Allow AI apps to connect to Vrigo'}
          </label>
          <div style={{ ...muted, marginTop: '3px' }} role="status">{stateText}</div>
        </div>
        <input
          id="mcp-enabled"
          data-testid="mcp-enabled-toggle"
          type="checkbox"
          checked={status.enabled}
          disabled={busy}
          onChange={(e) => call(() => api().setEnabled(e.target.checked))}
          style={{ width: '18px', height: '18px', flexShrink: 0, cursor: 'pointer' }}
        />
      </div>
      )}

      {error && <div role="alert" style={{ ...muted, color: 'var(--text-main)' }}>{error}</div>}

      {status.running && (
        <>
          <div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: '17px', fontWeight: 600, color: 'var(--text-main)', marginBottom: '4px' }}>
              {tr ? 'Bir yapay zekâ bağla' : 'Connect an AI app'}
            </div>
            {clients(tr).map((c) => {
              const code = c.code(status)
              return (
                <div key={c.id} style={{ padding: '14px 0', borderBottom: '1px solid var(--border-subtle)' }}>
                  <div style={row}>
                    <div>
                      <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-main)' }}>{c.name}</div>
                      <div style={{ ...muted, marginTop: '2px' }}>{c.where}</div>
                    </div>
                    <button type="button" style={button} data-testid={`mcp-copy-${c.id}`} onClick={() => copy(c.id, code)}>
                      {copied === c.id ? <Check size={14} /> : <Copy size={14} />}
                      {copied === c.id ? (tr ? 'Kopyalandı' : 'Copied') : tr ? 'Kopyala' : 'Copy'}
                    </button>
                  </div>
                  <details style={{ marginTop: '8px' }}>
                    <summary style={{ ...muted, cursor: 'pointer' }}>{tr ? 'Ne kopyalanacak?' : 'What gets copied?'}</summary>
                    <pre style={{ margin: '8px 0 0', padding: '10px 12px', borderRadius: '9px', background: 'var(--bg-canvas)', border: '1px solid var(--border-subtle)', fontSize: '11.5px', lineHeight: 1.5, whiteSpace: 'pre-wrap', wordBreak: 'break-all', color: 'var(--text-main)', userSelect: 'text' }}>
                      {code.split(status.token).join('••••••••')}
                    </pre>
                  </details>
                </div>
              )
            })}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-main)' }}>{tr ? 'Bilmen gerekenler' : 'Good to know'}</div>
            <div style={muted}>
              {tr
                ? 'Bağlanan yapay zekâ tüm kitaplarını okuyabilir, yazabilir, kapak çizebilir ve Vrigo ayarlarını değiştirebilir. Silme, eski sürüme dönme ve uygulama içi yapay zekânın servisini değiştirme işlemleri burada senden onay ister. Kilitli kitaplara ve API anahtarlarına erişemez. Vrigo kapalıyken bağlantı çalışmaz.'
                : 'A connected AI can read all your books, write, draw covers and change Vrigo settings. Deleting, restoring older versions and changing which service the built-in AI uses ask for your approval here. It cannot open locked books or see API keys. The connection only works while Vrigo is open.'}
            </div>
            <div style={muted}>
              {tr
                ? 'ChatGPT ve claude.ai’nin web sürümü bilgisayarındaki uygulamalara doğrudan bağlanamaz; onlar için henüz destek yok.'
                : 'ChatGPT and the web version of claude.ai cannot reach apps on your computer directly; they are not supported yet.'}
            </div>
          </div>

          <div style={row}>
            <div style={muted}>
              {tr
                ? 'Anahtarı yenilersen Claude Code ve Cursor’a yeniden kopyalaman gerekir.'
                : 'If you renew the key, Claude Code and Cursor need to be set up again.'}
            </div>
            <button
              type="button"
              style={button}
              disabled={busy}
              onBlur={() => setConfirmRenew(false)}
              onClick={() => {
                if (!confirmRenew) return setConfirmRenew(true)
                setConfirmRenew(false)
                void call(() => api().regenerateToken())
              }}
            >
              <RefreshCw size={14} />
              {confirmRenew ? (tr ? 'Emin misin?' : 'Are you sure?') : tr ? 'Anahtarı yenile' : 'Renew key'}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
