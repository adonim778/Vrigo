import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { useTranslation, tt, bt } from '../../i18n/i18nStore'
import {
  Sparkles,
  X,
  Check,
  Settings as SettingsIcon,
  Brain,
  ChevronDown,
  ChevronRight,
  AlertCircle,
  BookOpen,
  Layers,
  Copy,
  SquarePen,
  RotateCcw,
  User,
  MapPin,
  AlertTriangle,
  CheckCircle2,
  Maximize2,
  Minimize2,
  Wand2,
  ArrowRight,
  PenLine,
  Users,
  ListTree,
  ScanSearch,
  Clock,
  Palette,
  Library,
  BookPlus,
  FolderOpen,
  Cpu,
  Wrench,
  Zap
} from 'lucide-react'
import { useSettingsStore } from '../../store/settingsStore'
import { useProjectStore } from '../../store/projectStore'
import { useUiStore } from '../../store/uiStore'
import { useAiChatStore } from '../../store/aiChatStore'
import { showToast } from '../../store/toastStore'
import {
  AIChatMessage,
  AIStreamChunk,
  AIActionProposal,
  AIEntityProposal,
  AIAppActionItem,
  AIModelInfo,
  AIProviderType,
  Character,
  Location,
  migratePlainTextToDoc
} from '../../types'
import { BookContextService } from '../../../../shared/ai/BookContextEngine'
import { ProposalNormalizer } from '../../../../shared/ai/ProposalNormalizer'
import { EntityNormalizer } from '../../../../shared/ai/EntityNormalizer'
import { parseAppActionBlocks } from '../../../../shared/ai/AIAppControl'
import { resolveModelCapabilities, formatContextWindow } from '../../../../shared/ai/ModelCapabilities'
import { executeAppAction, buildAppStateSummary } from './appActionExecutor'
import { ChatProse } from './chat/ChatProse'
import { ActionPlan } from './chat/ActionPlan'
import { ChatComposer, Autonomy } from './chat/ChatComposer'
import './chat/aiChat.css'

const ENTITY_FIELD_LABELS: Record<string, [string, string]> = {
  role: bt("auto.038010e6"),
  age: bt("auto.6ad63872"),
  occupation: bt("auto.29573723"),
  appearance: bt("auto.14345c47"),
  personality: bt("auto.0eaa476f"),
  background: bt("auto.c05c5be1"),
  goals: bt("auto.f79d757d"),
  fears: bt("auto.e4714d72"),
  characterArc: bt("auto.4e815817"),
  notes: bt("auto.e3ce014c"),
  type: bt("auto.4f430881"),
  atmosphere: bt("auto.ee0ff714"),
  importantObjects: bt("auto.37386881"),
  residents: bt("auto.6b25c30d")
}

const PROVIDER_LABEL: Record<AIProviderType, string> = {
  gemini: 'Google Gemini',
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  openrouter: 'OpenRouter',
  ollama: 'Ollama',
  custom: 'Custom'
}

const AUTONOMY_KEY = 'vrigo.ai.autonomy'
const readAutonomy = (): Autonomy => {
  try {
    return localStorage.getItem(AUTONOMY_KEY) === 'auto' ? 'auto' : 'ask'
  } catch {
    return 'ask'
  }
}

const docProposalOnly = (p?: AIActionProposal): AIActionProposal | undefined =>
  p && p.type === 'document_edit' ? p : undefined

const visibleText = (content: string): string =>
  EntityNormalizer.stripEntityBlocks(ProposalNormalizer.stripActionBlocks(content))

interface AiChatPanelProps {
  isOpen: boolean
  onClose: () => void
}

export const AiChatPanel: React.FC<AiChatPanelProps> = ({ isOpen, onClose }) => {
  const { language } = useTranslation()
  const isTr = language === 'tr'
  const lang: 'tr' | 'en' = isTr ? 'tr' : 'en'
  const L = useCallback((trText: string, enText: string): string => (isTr ? trText : enText), [isTr])

  const { settings, openSettings, updateAi } = useSettingsStore()
  const { project, activeChapterId, activeSceneId, updateScene, saveCharacter, saveLocation } = useProjectStore()

  const messages = useAiChatStore((s) => s.messages)
  const setMessages = useAiChatStore((s) => s.setMessages)
  const isGenerating = useAiChatStore((s) => s.isGenerating)
  const setIsGenerating = useAiChatStore((s) => s.setIsGenerating)
  const thinkingText = useAiChatStore((s) => s.thinkingText)
  const setThinkingText = useAiChatStore((s) => s.setThinkingText)
  const currentSessionId = useAiChatStore((s) => s.currentSessionId)
  const setCurrentSessionId = useAiChatStore((s) => s.setCurrentSessionId)
  const newChat = useAiChatStore((s) => s.newChat)
  const pendingPrompt = useAiChatStore((s) => s.pendingPrompt)
  const setPendingPrompt = useAiChatStore((s) => s.setPendingPrompt)

  const [inputText, setInputText] = useState('')
  const [models, setModels] = useState<AIModelInfo[]>([])
  const [isConnected, setIsConnected] = useState<boolean | null>(null)
  const [selectedText, setSelectedText] = useState('')
  const [showDiffId, setShowDiffId] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [expandedThinkingIds, setExpandedThinkingIds] = useState<Record<string, boolean>>({})
  const [expandedSourcesIds, setExpandedSourcesIds] = useState<Record<string, boolean>>({})
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [autonomy, setAutonomy] = useState<Autonomy>(readAutonomy)
  const [actionsBusy, setActionsBusy] = useState(false)

  const isAiPanelWide = useUiStore((s) => s.isAiPanelWide)
  const toggleAiPanelWide = useUiStore((s) => s.toggleAiPanelWide)

  const panelRef = useRef<HTMLDivElement | null>(null)
  const threadRef = useRef<HTMLDivElement | null>(null)
  const stickRef = useRef(true)
  const activeSessionIdRef = useRef<string | null>(null)
  const lastSessionIdRef = useRef<string | null>(null)
  const streamTextRef = useRef('')
  const streamThinkingRef = useRef('')
  const isAbortedRef = useRef(false)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const agentStepRef = useRef(0)
  const actionDataRef = useRef<Record<string, string>>({})

  // ── Derived model profile ────────────────────────────────────────────────
  const ai = settings?.ai
  const currentModel = ai?.model || ''
  const permissions = ai?.permissions
  const allowAppControl = permissions?.allowAppControl ?? true
  const allowDocumentEdit = permissions?.allowDocumentEdit ?? true
  const caps = useMemo(() => {
    const info = models.find((m) => m.name === currentModel)
    return resolveModelCapabilities(ai?.provider, currentModel, info)
  }, [ai?.provider, currentModel, models])
  const appControlActive = allowAppControl && caps.tools
  const providerLabel = PROVIDER_LABEL[ai?.provider || 'ollama'] || 'AI'

  // Keep the latest values reachable from async flows without re-creating them.
  const live = useRef({ appControlActive, caps, autonomy, lang })
  live.current = { appControlActive, caps, autonomy, lang }

  // ── Scroll handling ──────────────────────────────────────────────────────
  useEffect(() => {
    if (stickRef.current) {
      threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight, behavior: 'smooth' })
    }
  }, [messages, thinkingText, isGenerating])

  const onThreadScroll = () => {
    const el = threadRef.current
    if (!el) return
    stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
  }

  // Selection captured from the editor only (not from text selected inside this panel).
  useEffect(() => {
    const handleSelectionChange = () => {
      const sel = window.getSelection()
      if (sel?.anchorNode && panelRef.current?.contains(sel.anchorNode)) return
      setSelectedText((sel?.toString() || '').trim())
    }
    document.addEventListener('selectionchange', handleSelectionChange)
    return () => document.removeEventListener('selectionchange', handleSelectionChange)
  }, [])

  useEffect(() => {
    try {
      localStorage.setItem(AUTONOMY_KEY, autonomy)
    } catch {
      /* ignore */
    }
  }, [autonomy])

  // ── Models / connection ──────────────────────────────────────────────────
  const refreshStatusAndModels = useCallback(async () => {
    try {
      const api = (window as any).vrigoApi
      if (!api?.listAiModels) return
      const res = await api.listAiModels()
      if (res.success && Array.isArray(res.data) && res.data.length > 0) {
        setModels(res.data)
        setIsConnected(true)
        const cfg = useSettingsStore.getState().settings?.ai
        if (cfg?.provider === 'ollama' && (!cfg.model || !res.data.some((m: AIModelInfo) => m.name === cfg.model))) {
          const preferred =
            res.data.find((m: AIModelInfo) => m.name.includes('qwen3.5:9b')) ||
            res.data.find((m: AIModelInfo) => m.name.includes('gemma4:12b')) ||
            res.data[0]
          updateAi({ model: preferred.name })
        }
      } else {
        setModels([])
        const statusRes = await api.getAiStatus?.()
        setIsConnected(Boolean(statusRes?.success && statusRes.data?.configured))
      }
    } catch {
      setIsConnected(false)
    }
  }, [updateAi])

  useEffect(() => {
    if (isOpen) void refreshStatusAndModels()
  }, [isOpen, ai?.provider, refreshStatusAndModels])

  // ── Streaming events ─────────────────────────────────────────────────────
  useEffect(() => {
    const api = (window as any).vrigoApi
    if (!api?.onAiStreamChunk) return

    const unsubscribe = api.onAiStreamChunk((chunk: AIStreamChunk) => {
      if (chunk.sessionId !== activeSessionIdRef.current && chunk.sessionId !== lastSessionIdRef.current) return

      if (chunk.thinking) {
        streamThinkingRef.current += chunk.thinking
        setThinkingText(streamThinkingRef.current)
      }

      if (chunk.content) {
        streamTextRef.current += chunk.content
        const assistantText = streamTextRef.current

        setMessages((prev) => {
          const last = prev[prev.length - 1]
          if (last && last.role === 'assistant' && last.id === chunk.sessionId) {
            return [
              ...prev.slice(0, -1),
              {
                ...last,
                content: assistantText,
                thinking: streamThinkingRef.current || undefined,
                contextSources: chunk.contextSources || last.contextSources,
                proposal: docProposalOnly(chunk.proposal) || last.proposal,
                entityProposals: chunk.entityProposals || last.entityProposals
              }
            ]
          }
          return [
            ...prev,
            {
              id: chunk.sessionId,
              role: 'assistant',
              content: assistantText,
              thinking: streamThinkingRef.current || undefined,
              contextSources: chunk.contextSources,
              timestamp: new Date().toISOString(),
              proposal: docProposalOnly(chunk.proposal),
              entityProposals: chunk.entityProposals
            }
          ]
        })
      }

      if (chunk.proposal || chunk.entityProposals) {
        setMessages((prev) => {
          const last = prev[prev.length - 1]
          if (last && last.id === chunk.sessionId) {
            return [
              ...prev.slice(0, -1),
              {
                ...last,
                proposal: docProposalOnly(chunk.proposal) || last.proposal,
                entityProposals: chunk.entityProposals || last.entityProposals
              }
            ]
          }
          return prev
        })
      }
    })

    return () => unsubscribe()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ── Message helpers ──────────────────────────────────────────────────────
  const patchMessage = useCallback(
    (id: string, fn: (m: AIChatMessage) => AIChatMessage) => {
      setMessages((prev) => prev.map((m) => (m.id === id ? fn(m) : m)))
    },
    [setMessages]
  )

  const patchAction = useCallback(
    (msgId: string, actionId: string, patch: Partial<AIAppActionItem>) => {
      patchMessage(msgId, (m) => ({
        ...m,
        actions: m.actions?.map((a) => (a.id === actionId ? { ...a, ...patch } : a))
      }))
    },
    [patchMessage]
  )

  const finishGeneration = () => {
    setIsGenerating(false)
    activeSessionIdRef.current = null
    setCurrentSessionId(null)
  }

  // ── One streamed assistant turn ──────────────────────────────────────────
  const streamOneTurn = async (
    nextMessages: AIChatMessage[],
    retryText: string
  ): Promise<{ ok: boolean; sessionId: string; content: string }> => {
    const sessionId = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
    activeSessionIdRef.current = sessionId
    lastSessionIdRef.current = sessionId
    setCurrentSessionId(sessionId)
    streamTextRef.current = ''
    streamThinkingRef.current = ''
    setThinkingText('')
    setIsGenerating(true)

    const ps = useProjectStore.getState()
    let documentContext: any = undefined
    if (ps.project) {
      documentContext = BookContextService.buildContext({
        project: ps.project,
        activeChapterId: ps.activeChapterId,
        activeSceneId: ps.activeSceneId,
        selectedText: selectedText || undefined,
        userPrompt: retryText
      })
    }
    if (live.current.appControlActive) {
      documentContext = { ...(documentContext || {}), appStateSummary: buildAppStateSummary(lang) }
    }

    try {
      const api = (window as any).vrigoApi
      if (!api?.streamChat) throw new Error('AI streamChat API unavailable.')

      const res = await api.streamChat({ sessionId, messages: nextMessages, documentContext })

      if (isAbortedRef.current) {
        finishGeneration()
        return { ok: false, sessionId, content: '' }
      }

      if (!res.success) {
        setErrorMessage(res.error || tt("auto.f61b2735"))
        setLastFailedPrompt(retryText || null)
        if (streamTextRef.current) {
          patchMessage(sessionId, (m) => ({ ...m, isPartial: true }))
        }
        finishGeneration()
        return { ok: false, sessionId, content: streamTextRef.current }
      }

      const finalText: string = res.data?.text || streamTextRef.current || ''
      setMessages((prev) => {
        const last = prev[prev.length - 1]
        if (last && last.id === sessionId) {
          return [
            ...prev.slice(0, -1),
            {
              ...last,
              content: finalText || last.content,
              thinking: res.data?.thinking || last.thinking,
              contextSources: documentContext?.contextSources || last.contextSources,
              proposal: docProposalOnly(res.data?.proposal) || last.proposal,
              entityProposals: res.data?.entityProposals || last.entityProposals
            }
          ]
        }
        return [
          ...prev,
          {
            id: sessionId,
            role: 'assistant',
            content: finalText,
            thinking: res.data?.thinking,
            contextSources: documentContext?.contextSources,
            timestamp: new Date().toISOString(),
            proposal: docProposalOnly(res.data?.proposal),
            entityProposals: res.data?.entityProposals
          }
        ]
      })
      finishGeneration()
      return { ok: true, sessionId, content: finalText }
    } catch (err: any) {
      if (isAbortedRef.current) {
        finishGeneration()
        return { ok: false, sessionId, content: '' }
      }
      setErrorMessage(err?.message || tt("auto.df964040"))
      setLastFailedPrompt(retryText || null)
      if (streamTextRef.current) patchMessage(sessionId, (m) => ({ ...m, isPartial: true }))
      finishGeneration()
      return { ok: false, sessionId, content: streamTextRef.current }
    }
  }

  // ── Tool execution (agent loop) ──────────────────────────────────────────
  const findMessage = (id: string): AIChatMessage | undefined =>
    useAiChatStore.getState().messages.find((m) => m.id === id)

  const runItems = async (msgId: string, ids: string[]): Promise<void> => {
    setActionsBusy(true)
    try {
      for (const id of ids) {
        if (isAbortedRef.current) break
        const item = findMessage(msgId)?.actions?.find((a) => a.id === id)
        if (!item || item.status !== 'pending') continue
        patchAction(msgId, id, { status: 'running' })
        const out = await executeAppAction(item.name, item.parameters, live.current.lang)
        if (out.data) actionDataRef.current[id] = out.data
        patchAction(msgId, id, { status: out.ok ? 'done' : 'failed', result: out.message })
        if (!out.ok) {
          showToast({ type: 'error', message: out.message })
          break // later steps may depend on this one
        }
      }
    } finally {
      setActionsBusy(false)
    }
  }

  const maybeContinue = async (msgId: string): Promise<void> => {
    if (isAbortedRef.current) return
    const acts = findMessage(msgId)?.actions || []
    if (!acts.length) return
    if (acts.some((a) => a.status === 'pending' || a.status === 'running')) return
    if (agentStepRef.current >= live.current.caps.maxAgentSteps) return
    const needsModel =
      acts.some((a) => a.risk === 'read' && a.status === 'done') || acts.some((a) => a.status === 'failed')
    if (!needsModel) return

    agentStepRef.current += 1
    const cap = live.current.caps.tier === 'compact' ? 3500 : live.current.caps.tier === 'standard' ? 7000 : 14000
    const header = tt("auto.38e09694")
    const body = acts
      .map((a, i) => {
        const data = actionDataRef.current[a.id]
        const status = a.status === 'done' ? 'ok' : a.status === 'rejected' ? (tt("auto.a77f3602")) : a.status
        return `${i + 1}. ${a.name} → ${status}${a.result ? `: ${a.result}` : ''}${data ? `\n${data.length > cap ? `${data.slice(0, cap)}\n…[truncated]` : data}` : ''}`
      })
      .join('\n\n')
    const footer = tt("auto.960913db")

    const feedback: AIChatMessage = {
      id: `msg_tool_${Date.now()}`,
      role: 'user',
      hidden: true,
      content: `${header}\n${body}\n\n${footer}`,
      timestamp: new Date().toISOString()
    }
    const base = [...useAiChatStore.getState().messages, feedback]
    setMessages(base)
    const turn = await streamOneTurn(base, '')
    if (turn.ok) await handleAssistantActions(turn.sessionId, turn.content)
  }

  const handleAssistantActions = async (msgId: string, content: string): Promise<void> => {
    const { appControlActive: active, caps: c, autonomy: mode } = live.current
    if (!active || isAbortedRef.current) return
    const parsed = parseAppActionBlocks(content, c.maxActionsPerTurn)
    if (!parsed.length) return

    const items: AIAppActionItem[] = parsed.map((p, i) => ({
      id: `${msgId}_a${i}`,
      name: p.actionName,
      category: p.category,
      risk: p.risk,
      description: p.description,
      parameters: p.parameters,
      status: 'pending'
    }))
    patchMessage(msgId, (m) => ({ ...m, actions: items }))

    const autoIds = items
      .filter((i) => i.risk === 'read' || (mode === 'auto' && i.risk === 'write'))
      .map((i) => i.id)
    if (autoIds.length) await runItems(msgId, autoIds)
    await maybeContinue(msgId)
  }

  const handleRunActions = async (msgId: string, ids?: string[]) => {
    if (actionsBusy || isGenerating) return
    const pending = (findMessage(msgId)?.actions || []).filter((a) => a.status === 'pending').map((a) => a.id)
    isAbortedRef.current = false
    await runItems(msgId, ids ?? pending)
    await maybeContinue(msgId)
  }

  const handleRejectActions = async (msgId: string, ids?: string[]) => {
    const target = new Set(ids ?? (findMessage(msgId)?.actions || []).filter((a) => a.status === 'pending').map((a) => a.id))
    patchMessage(msgId, (m) => ({
      ...m,
      actions: m.actions?.map((a) => (target.has(a.id) && a.status === 'pending' ? { ...a, status: 'rejected' } : a))
    }))
    isAbortedRef.current = false
    await maybeContinue(msgId)
  }

  // ── Sending ──────────────────────────────────────────────────────────────
  const handleSendMessage = async (customPrompt?: string, customBaseMessages?: AIChatMessage[]) => {
    const textToSend = (customPrompt !== undefined ? customPrompt : inputText).trim()
    if (!textToSend || isGenerating) return

    if (customPrompt === undefined) {
      setInputText('')
      if (textareaRef.current) textareaRef.current.style.height = 'auto'
    }
    setErrorMessage(null)
    setLastFailedPrompt(null)
    isAbortedRef.current = false
    agentStepRef.current = 0
    stickRef.current = true

    const userMessage: AIChatMessage = {
      id: `msg_user_${Date.now()}`,
      role: 'user',
      content: textToSend,
      timestamp: new Date().toISOString()
    }
    const nextMessages = [...(customBaseMessages || useAiChatStore.getState().messages), userMessage]
    setMessages(nextMessages)

    const turn = await streamOneTurn(nextMessages, textToSend)
    if (turn.ok) await handleAssistantActions(turn.sessionId, turn.content)
  }

  useEffect(() => {
    if (isOpen && pendingPrompt && !isGenerating) {
      const prompt = pendingPrompt
      setPendingPrompt(null)
      void handleSendMessage(prompt)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, pendingPrompt, isGenerating])

  const handleStop = async () => {
    isAbortedRef.current = true
    const sessId = useAiChatStore.getState().currentSessionId || activeSessionIdRef.current
    if (sessId) {
      try {
        await (window as any).vrigoApi?.abortAiStream?.(sessId)
      } catch {
        /* ignore */
      }
    }
    if (streamTextRef.current) {
      setMessages((prev) => {
        const last = prev[prev.length - 1]
        return last && last.role === 'assistant' ? [...prev.slice(0, -1), { ...last, isPartial: true }] : prev
      })
    }
    finishGeneration()
    setActionsBusy(false)
    showToast({ type: 'info', message: tt("auto.21903658") })
  }

  const handleCopyMessage = async (msgId: string, text: string) => {
    const clean = visibleText(text).trim()
    try {
      await navigator.clipboard.writeText(clean)
      setCopiedId(msgId)
      showToast({ type: 'success', message: tt("auto.c41f8397") })
      setTimeout(() => setCopiedId(null), 2000)
    } catch {
      /* clipboard unavailable */
    }
  }

  const handleRegenerateFromMessage = (assistantMsgId: string) => {
    const all = useAiChatStore.getState().messages
    const msgIdx = all.findIndex((m) => m.id === assistantMsgId)
    if (msgIdx === -1) return
    let userIdx = -1
    for (let i = msgIdx - 1; i >= 0; i--) {
      if (all[i].role === 'user' && !all[i].hidden) { userIdx = i; break }
    }
    if (userIdx === -1) return
    const base = all.slice(0, userIdx)
    setMessages(base)
    void handleSendMessage(all[userIdx].content, base)
  }

  const activeChapter = project && activeChapterId ? project.chapters.find((c) => c.id === activeChapterId) : null
  const activeScene =
    project && activeChapterId && activeSceneId ? project.scenes[activeChapterId]?.find((s) => s.id === activeSceneId) : null

  const handleCreateProposalForMessage = (msgId: string, content: string) => {
    const clean = visibleText(content).trim()
    if (!clean) return
    const proposal: AIActionProposal = {
      id: `prop_${Date.now()}`,
      type: 'document_edit',
      actionName: selectedText ? 'replace_text' : 'append_text',
      description: selectedText
        ? tt("auto.4091ac20")
        : tt("auto.a092e6fd"),
      parameters: {},
      targetMode: selectedText ? 'replace' : 'append',
      diff: { original: selectedText || (activeScene?.title ? `[${activeScene.title}]` : ''), suggested: clean },
      status: 'pending'
    }
    patchMessage(msgId, (m) => ({ ...m, proposal }))
  }

  // ── Document-edit proposals (replace / append in the manuscript) ─────────
  const handleProposalAction = async (msgId: string, proposal: AIActionProposal, actionType: 'replace' | 'append' | 'reject') => {
    if (actionType === 'reject') {
      patchMessage(msgId, (m) => (m.proposal ? { ...m, proposal: { ...m.proposal, status: 'rejected' } } : m))
      showToast({ type: 'info', message: tt("auto.fb655b4e") })
      return
    }

    let executionMsg = ''
    const editor = (window as any).__activeNovelEditor
    const textToInsert = proposal.diff?.suggested || ''

    if (editor && !editor.isDestroyed) {
      if (actionType === 'replace') {
        const original = proposal.diff?.original?.trim()
        let targetRange: { from: number; to: number } | null = null

        if (!editor.state.selection.empty) {
          targetRange = { from: editor.state.selection.from, to: editor.state.selection.to }
        } else if (original) {
          editor.state.doc.descendants((node: any, pos: number) => {
            if (targetRange) return false
            if (node.isText && node.text) {
              const idx = node.text.indexOf(original)
              if (idx !== -1) {
                targetRange = { from: pos + idx, to: pos + idx + original.length }
                return false
              }
            }
            return true
          })

          if (!targetRange && original.length > 30) {
            const prefix = original.slice(0, 30).trim()
            editor.state.doc.descendants((node: any, pos: number) => {
              if (targetRange) return false
              if (node.isText && node.text) {
                const idx = node.text.indexOf(prefix)
                if (idx !== -1) {
                  targetRange = { from: pos + idx, to: Math.min(pos + idx + original.length, editor.state.doc.content.size) }
                  return false
                }
              }
              return true
            })
          }
        }

        if (targetRange) editor.chain().focus().insertContentAt(targetRange, textToInsert).run()
        else editor.chain().focus().insertContent(textToInsert).run()
        executionMsg = tt("auto.de36a433")
      } else {
        const endPos = editor.state.doc.content.size
        editor.chain().focus().insertContentAt(endPos, `\n\n${textToInsert}`).run()
        executionMsg = tt("auto.03259cc0")
      }
    } else if (project && activeChapterId && activeSceneId) {
      const currentScene = project.scenes[activeChapterId]?.find((s) => s.id === activeSceneId)
      if (currentScene) {
        let body = currentScene.body
        if (actionType === 'replace') {
          body =
            proposal.diff?.original && body.includes(proposal.diff.original)
              ? body.replace(proposal.diff.original, textToInsert)
              : body
              ? `${body}\n\n${textToInsert}`
              : textToInsert
          executionMsg = tt("auto.01f693b9")
        } else {
          body = `${body}\n\n${textToInsert}`
          executionMsg = tt("auto.96b8c514")
        }
        await updateScene({ ...currentScene, body, content: migratePlainTextToDoc(body) })
      }
    }

    if (executionMsg) showToast({ type: 'success', message: executionMsg })
    patchMessage(msgId, (m) =>
      m.proposal
        ? { ...m, proposal: { ...m.proposal, status: 'accepted', executionResult: executionMsg || tt("auto.a622fd30") } }
        : m
    )
  }

  // ── Entity cards ─────────────────────────────────────────────────────────
  const handleEntityProposalAction = async (msgId: string, proposal: AIEntityProposal, actionType: 'accept' | 'reject') => {
    if (!project) return

    if (actionType === 'accept') {
      try {
        if (proposal.entityType === 'character') {
          const existing = project.characters?.find(
            (c) => (proposal.entityId && c.id === proposal.entityId) || c.name.trim().toLowerCase() === proposal.name.trim().toLowerCase()
          )
          if (existing) {
            const updated: Character = { ...existing, ...proposal.fields, updatedAt: new Date().toISOString() }
            await saveCharacter(updated)
            showToast({ type: 'success', message: L(`Karakter güncellendi: ${updated.name}`, `Character updated: ${updated.name}`) })
          } else {
            const created: Character = {
              id: `char_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
              projectId: project.metadata?.id || '',
              name: proposal.name,
              aliases: Array.isArray(proposal.fields?.aliases) ? proposal.fields.aliases : [],
              description: proposal.description || proposal.fields?.description || '',
              tags: Array.isArray(proposal.fields?.tags) ? proposal.fields.tags : [],
              ...proposal.fields,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString()
            }
            await saveCharacter(created)
            showToast({ type: 'success', message: L(`Karakter kaydedildi: ${created.name}`, `Character saved: ${created.name}`) })
          }
        } else if (proposal.entityType === 'location') {
          const existing = project.locations?.find(
            (l) => (proposal.entityId && l.id === proposal.entityId) || l.name.trim().toLowerCase() === proposal.name.trim().toLowerCase()
          )
          if (existing) {
            const updated: Location = { ...existing, ...proposal.fields, updatedAt: new Date().toISOString() }
            await saveLocation(updated)
            showToast({ type: 'success', message: L(`Mekân güncellendi: ${updated.name}`, `Location updated: ${updated.name}`) })
          } else {
            const created: Location = {
              id: `loc_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
              projectId: project.metadata?.id || '',
              name: proposal.name,
              description: proposal.description || proposal.fields?.description || '',
              tags: Array.isArray(proposal.fields?.tags) ? proposal.fields.tags : [],
              ...proposal.fields,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString()
            }
            await saveLocation(created)
            showToast({ type: 'success', message: L(`Mekân kaydedildi: ${created.name}`, `Location saved: ${created.name}`) })
          }
        }
      } catch (err) {
        console.error('Failed to save entity proposal:', err)
        showToast({ type: 'error', message: tt("auto.70fcc77c") })
        return
      }
    } else {
      showToast({ type: 'info', message: tt("auto.a2edb46b") })
    }

    const finalStatus: 'accepted' | 'rejected' = actionType === 'reject' ? 'rejected' : 'accepted'
    patchMessage(msgId, (m) =>
      m.entityProposals
        ? { ...m, entityProposals: m.entityProposals.map((p) => (p.id === proposal.id ? { ...p, status: finalStatus } : p)) }
        : m
    )
  }

  if (!isOpen) return null

  const panelWidth = isAiPanelWide ? 'min(640px, 96vw)' : 'min(448px, 94vw)'
  const visibleMessages = messages
  const lastMsg = messages[messages.length - 1]
  const streamingMsgId = isGenerating && lastMsg?.role === 'assistant' && lastMsg.id === currentSessionId ? lastMsg.id : null
  const showLive = isGenerating && !(streamingMsgId && lastMsg?.content)

  const suggestions: Array<{ icon: React.ReactNode; label: string; hint: string }> = project
    ? [
        { icon: <PenLine size={16} />, label: tt("auto.e268ab82"), hint: tt("auto.5f0c0465") },
        { icon: <Users size={16} />, label: tt("auto.4418599f"), hint: tt("auto.246308be") },
        { icon: <ListTree size={16} />, label: tt("auto.b85ab98b"), hint: tt("auto.8bf8bba8") },
        { icon: <ScanSearch size={16} />, label: tt("auto.e671caf1"), hint: tt("auto.449b42df") },
        { icon: <Clock size={16} />, label: tt("auto.f01793f8"), hint: tt("auto.7802b7d7") },
        { icon: <Palette size={16} />, label: tt("auto.cd3a329f"), hint: tt("auto.054c9964") }
      ]
    : [
        { icon: <BookPlus size={16} />, label: tt("auto.3f853465"), hint: tt("auto.cf504770") },
        { icon: <Library size={16} />, label: tt("auto.6a4efc6e"), hint: tt("auto.9264e345") },
        { icon: <FolderOpen size={16} />, label: tt("auto.b11c4969"), hint: tt("auto.4fcb9bf1") },
        { icon: <Palette size={16} />, label: tt("auto.471b1003"), hint: tt("auto.68bec1fe") }
      ]

  const capLine = [
    caps.tier === 'full' ? tt("auto.a3966fcc") : caps.tier === 'standard' ? tt("auto.f9ad29c4") : tt("auto.9e9cf7c1"),
    appControlActive ? `${caps.maxActionsPerTurn} ${tt("auto.d5f3b2c1")}` : tt("auto.ad4a80d4"),
    caps.thinking ? tt("auto.7672583a") : null,
    `${formatContextWindow(caps.contextWindow)} ${tt("auto.2159c48e")}`
  ].filter(Boolean).join(' · ')

  return (
    <aside
      ref={panelRef}
      className="vc-panel"
      style={{ top: 0, width: panelWidth }}
      aria-label={tt("auto.cc6b04c7")}
    >
      {/* Header */}
      <header className="vc-header">
        <div className="vc-brand">
          <span className="vc-mark" aria-hidden="true"><Sparkles size={14} /></span>
          <div style={{ minWidth: 0 }}>
            <div className="vc-title">{tt("auto.4272242e")}</div>
            <div className="vc-sub">
              <span className="vc-dot" data-state={isConnected === null ? 'idle' : isConnected ? 'on' : 'off'} />
              <span>{isConnected === false ? tt("auto.d1039538") : `${providerLabel} · ${(currentModel || '—').replace(':latest', '')}`}</span>
            </div>
          </div>
        </div>

        <div className="vc-header-actions">
          <button
            type="button"
            className="vc-iconbtn"
            onClick={() => {
              newChat()
              setErrorMessage(null)
              actionDataRef.current = {}
              showToast({ type: 'info', message: tt("auto.8b4be09c") })
            }}
            disabled={messages.length === 0 && !isGenerating}
            title={tt("auto.7604d4af")}
            aria-label={tt("auto.7604d4af")}
          >
            <SquarePen size={16} />
          </button>
          <button
            type="button"
            className="vc-iconbtn"
            onClick={toggleAiPanelWide}
            aria-pressed={isAiPanelWide}
            title={isAiPanelWide ? tt("auto.c8fc405a") : tt("auto.a3fa7877")}
            aria-label={isAiPanelWide ? tt("auto.c8fc405a") : tt("auto.a3fa7877")}
          >
            {isAiPanelWide ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </button>
          <button type="button" className="vc-iconbtn" onClick={() => openSettings('ai')} title={tt("auto.042c73d6")} aria-label={tt("auto.042c73d6")}>
            <SettingsIcon size={15} />
          </button>
          <button type="button" className="vc-iconbtn" onClick={onClose} title={tt("auto.05a86eba")} aria-label={tt("auto.05a86eba")}>
            <X size={17} />
          </button>
        </div>
      </header>

      {/* Context line */}
      <div className="vc-context">
        <div className="vc-crumbs">
          <BookOpen size={13} />
          {project ? (
            <>
              <span className="vc-crumb" data-strong={!activeChapter}>{project.metadata?.title}</span>
              {activeChapter && (<><span className="vc-crumb-sep">/</span><span className="vc-crumb" data-strong={!activeScene}>{activeChapter.title}</span></>)}
              {activeScene && (<><span className="vc-crumb-sep">/</span><span className="vc-crumb" data-strong="true">{activeScene.title}</span></>)}
            </>
          ) : (
            <span className="vc-crumb">{tt("auto.adcdbdef")}</span>
          )}
        </div>
        {selectedText && (
          <span className="vc-selchip">
            {selectedText.split(/\s+/).filter(Boolean).length} {tt("auto.68304903")}
            <button type="button" onClick={() => setSelectedText('')} aria-label={tt("auto.ac77453a")}>
              <X size={11} />
            </button>
          </span>
        )}
      </div>

      {errorMessage && (
        <div className="vc-error" role="alert">
          <span><AlertCircle size={15} style={{ flexShrink: 0 }} />{errorMessage}</span>
          <button
            type="button"
            onClick={() => {
              const failed = lastFailedPrompt
              setErrorMessage(null)
              if (failed) void handleSendMessage(failed)
              else void refreshStatusAndModels()
            }}
          >
            {tt("auto.c83ff4ec")}
          </button>
        </div>
      )}

      {/* Thread */}
      <div className="vc-thread" ref={threadRef} onScroll={onThreadScroll} role="log" aria-live="polite" aria-label={tt("auto.089d4ace")}>
        {messages.length === 0 && (
          <div className="vc-empty">
            <div>
              <h2>{tt("auto.50186e70")}</h2>
              <p>
                {project
                  ? tt("auto.bd795d94")
                  : tt("auto.f71e2de2")}
              </p>
            </div>

            <div className="vc-suggest">
              {suggestions.map((s) => (
                <button key={s.label} type="button" onClick={() => void handleSendMessage(s.label)}>
                  {s.icon}
                  <span>{s.label}<small>{s.hint}</small></span>
                  <ArrowRight size={14} />
                </button>
              ))}
            </div>

            <div className="vc-caps" aria-label={tt("auto.11496227")}>
              <span className="vc-cap" data-on="true"><Cpu size={12} />{capLine}</span>
              {!allowAppControl && <span className="vc-cap" data-on="false"><Wrench size={12} />{tt("auto.e8b4426f")}</span>}
              {autonomy === 'auto' && <span className="vc-cap" data-on="true"><Zap size={12} />{tt("auto.563a3880")}</span>}
            </div>
          </div>
        )}

        {visibleMessages.map((msg) => {
          if (msg.hidden) {
            return (
              <div key={msg.id} className="vc-strip">
                <span><Wrench size={12} />{tt("auto.1d50d135")}</span>
              </div>
            )
          }

          const isUser = msg.role === 'user'
          const text = isUser ? msg.content : visibleText(msg.content)
          const isStreaming = streamingMsgId === msg.id

          return (
            <article key={msg.id} className="vc-msg" data-role={isUser ? 'user' : 'assistant'}>
              {isUser ? (
                <div className="vc-user-bubble">{msg.content}</div>
              ) : (
                <>
                  <div className="vc-ai-head">
                    <span className="vc-ai-name">Vrigo</span>
                    <time dateTime={msg.timestamp}>{new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>
                    {msg.isPartial && <span className="vc-partial">{tt("auto.7fce8e3c")}</span>}
                  </div>

                  {msg.thinking && (
                    <div className="vc-think">
                      <button
                        type="button"
                        className="vc-think-toggle"
                        aria-expanded={Boolean(expandedThinkingIds[msg.id])}
                        onClick={() => setExpandedThinkingIds((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))}
                      >
                        <Brain size={13} />
                        {tt("auto.88f6edfd")} · {msg.thinking.split(/\s+/).filter(Boolean).length} {tt("auto.e58a67ff")}
                        {expandedThinkingIds[msg.id] ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                      </button>
                      {expandedThinkingIds[msg.id] && <div className="vc-think-body">{msg.thinking}</div>}
                    </div>
                  )}

                  {text && <ChatProse text={text} streaming={isStreaming} />}

                  {/* Document-edit proposal */}
                  {msg.proposal && (
                    <div className="vc-card">
                      <div className="vc-card-head">
                        <span><Wand2 size={14} />{msg.proposal.description}</span>
                        {msg.proposal.diff && (
                          <button type="button" className="vc-tool" onClick={() => setShowDiffId(showDiffId === msg.id ? null : msg.id)}>
                            {showDiffId === msg.id ? tt("auto.13653808") : tt("auto.4b8ecada")}
                            {showDiffId === msg.id ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                          </button>
                        )}
                      </div>

                      {showDiffId === msg.id && msg.proposal.diff && (
                        <div className="vc-card-body">
                          <div className="vc-diff">
                            {msg.proposal.diff.original && <div className="vc-diff-del">{msg.proposal.diff.original}</div>}
                            <div className="vc-diff-add">{msg.proposal.diff.suggested}</div>
                          </div>
                        </div>
                      )}

                      {msg.proposal.status === 'pending' ? (
                        <div className="vc-card-body">
                          <div className="vc-card-actions">
                            <button type="button" className="vc-btn" data-variant="primary" onClick={() => void handleProposalAction(msg.id, msg.proposal!, 'replace')}>
                              <Check size={12} />{tt("auto.5ea4f840")}
                            </button>
                            <button type="button" className="vc-btn" onClick={() => void handleProposalAction(msg.id, msg.proposal!, 'append')}>
                              {tt("auto.90ae6681")}
                            </button>
                            <button type="button" className="vc-btn" data-variant="ghost" onClick={() => void handleProposalAction(msg.id, msg.proposal!, 'reject')}>
                              {tt("auto.e6e643bc")}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="vc-card-done" data-ok={msg.proposal.status === 'accepted'}>
                          {msg.proposal.status === 'accepted' ? <CheckCircle2 size={13} /> : <X size={13} />}
                          <span>
                            {msg.proposal.status === 'accepted'
                              ? typeof msg.proposal.executionResult === 'object' && msg.proposal.executionResult
                                ? msg.proposal.executionResult.message
                                : msg.proposal.executionResult || tt("auto.a622fd30")
                              : tt("auto.1863f7e0")}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* App actions (tool calls) */}
                  {msg.actions && msg.actions.length > 0 && (
                    <ActionPlan
                      actions={msg.actions}
                      isTr={isTr}
                      busy={actionsBusy || isGenerating}
                      onRunAll={() => void handleRunActions(msg.id)}
                      onRunOne={(id) => void handleRunActions(msg.id, [id])}
                      onRejectAll={() => void handleRejectActions(msg.id)}
                      onRejectOne={(id) => void handleRejectActions(msg.id, [id])}
                    />
                  )}

                  {/* Entity cards */}
                  {msg.entityProposals && msg.entityProposals.length > 0 &&
                    msg.entityProposals.map((ent) => {
                      const isChar = ent.entityType === 'character'
                      const isCreate = ent.operation === 'create' || !ent.entityId
                      const kind = isCreate
                        ? isChar ? tt("auto.0a351bde") : tt("auto.89280924")
                        : isChar ? tt("auto.6a59c660") : tt("auto.5230298f")
                      const fieldEntries = Object.entries(ent.fields || {}).filter(([, v]) => v !== null && v !== undefined && v !== '')

                      return (
                        <div key={ent.id} className="vc-card">
                          <div className="vc-card-head">
                            <span>
                              {isChar ? <User size={14} /> : <MapPin size={14} />}
                              {ent.name}
                              <span className="vc-kind">{kind}</span>
                            </span>
                            {ent.status !== 'pending' && (
                              <span style={{ color: ent.status === 'accepted' ? 'var(--severity-low)' : 'var(--text-faint)', fontWeight: 500, fontSize: 11.5 }}>
                                {ent.status === 'accepted' ? <CheckCircle2 size={13} /> : <X size={13} />}
                                {ent.status === 'accepted' ? tt("auto.eebd59e3") : tt("auto.45078acf")}
                              </span>
                            )}
                          </div>
                          <div className="vc-card-body">
                            {ent.description && (
                              <p style={{ margin: '0 0 10px', fontSize: 12.5, color: 'var(--text-muted)', fontStyle: 'italic', fontFamily: 'var(--font-serif)' }}>{ent.description}</p>
                            )}
                            {ent.conflicts && ent.conflicts.length > 0 && (
                              <div className="vc-warn">
                                <AlertTriangle size={13} style={{ flexShrink: 0 }} />
                                <span>{tt("auto.1a7798dd")}: {ent.conflicts.map((c) => c.field).join(', ')} {tt("auto.8b181285")}</span>
                              </div>
                            )}
                            {fieldEntries.length > 0 && (
                              <dl className="vc-entity-fields">
                                {fieldEntries.map(([key, val]) => (
                                  <div key={key}>
                                    <dt>{ENTITY_FIELD_LABELS[key]?.[isTr ? 0 : 1] || key}</dt>
                                    <dd>{Array.isArray(val) ? val.join(', ') : String(val)}</dd>
                                  </div>
                                ))}
                              </dl>
                            )}
                            {ent.status === 'pending' && (
                              <div className="vc-card-actions">
                                <button type="button" className="vc-btn" data-variant="primary" onClick={() => void handleEntityProposalAction(msg.id, ent, 'accept')}>
                                  <Check size={12} />{isCreate ? tt("auto.d2aca8c5") : tt("auto.0e4ff6e1")}
                                </button>
                                <button type="button" className="vc-btn" data-variant="ghost" onClick={() => void handleEntityProposalAction(msg.id, ent, 'reject')}>
                                  {tt("auto.e6e643bc")}
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      )
                    })}

                  {/* Context sources */}
                  {msg.contextSources && msg.contextSources.length > 0 && (
                    <div className="vc-sources">
                      <button
                        type="button"
                        className="vc-think-toggle"
                        aria-expanded={Boolean(expandedSourcesIds[msg.id])}
                        onClick={() => setExpandedSourcesIds((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))}
                      >
                        <Layers size={13} />
                        {tt("auto.14426049")} · {msg.contextSources.length}
                        {expandedSourcesIds[msg.id] ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                      </button>
                      {expandedSourcesIds[msg.id] && (
                        <div className="vc-sources-chips">
                          {msg.contextSources.map((src, i) => (
                            <span key={i} className="vc-source" title={src.detail || src.title}>
                              {src.title}
                              {src.detail && <span style={{ color: 'var(--text-faint)' }}>· {src.detail}</span>}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {!isStreaming && (
                    <div className="vc-tools">
                      <button type="button" className="vc-tool" data-active={copiedId === msg.id} onClick={() => void handleCopyMessage(msg.id, msg.content)}>
                        {copiedId === msg.id ? <Check size={12} /> : <Copy size={12} />}
                        {copiedId === msg.id ? tt("auto.7bfde46c") : tt("auto.15bb6a76")}
                      </button>
                      <button type="button" className="vc-tool" disabled={isGenerating} onClick={() => handleRegenerateFromMessage(msg.id)}>
                        <RotateCcw size={12} />{tt("auto.c1887cca")}
                      </button>
                      {!msg.proposal && !msg.actions?.length && allowDocumentEdit && text && (
                        <button type="button" className="vc-tool" onClick={() => handleCreateProposalForMessage(msg.id, msg.content)}>
                          <Wand2 size={12} />{tt("auto.ad7802e1")}
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}
            </article>
          )
        })}

        {showLive && (
          <div className="vc-live">
            <div className="vc-live-row">
              <span className="vc-typing" aria-hidden="true"><i /><i /><i /></span>
              <span>
                {actionsBusy
                  ? tt("auto.b7ea5d85")
                  : thinkingText
                  ? tt("auto.4db09d45")
                  : agentStepRef.current > 0
                  ? tt("auto.8bcee08c")
                  : tt("auto.0407959a")}
              </span>
            </div>
            {thinkingText && <div className="vc-think-body">{thinkingText}</div>}
          </div>
        )}

      </div>

      <ChatComposer
        isTr={isTr}
        value={inputText}
        onChange={setInputText}
        onSend={() => void handleSendMessage()}
        onStop={() => void handleStop()}
        isGenerating={isGenerating}
        textareaRef={textareaRef}
        placeholder={
          selectedText
            ? tt("auto.adb04797")
            : project
            ? tt("auto.fd7851e7")
            : tt("auto.87a4d355")
        }
        models={models}
        currentModel={currentModel}
        providerLabel={providerLabel}
        caps={caps}
        onSelectModel={(name) => {
          void updateAi({ model: name })
          showToast({ type: 'info', message: L(`Model değiştirildi: ${name}`, `Model changed: ${name}`) })
        }}
        onRefreshModels={() => void refreshStatusAndModels()}
        onOpenSettings={() => openSettings('ai')}
        writingMode={ai?.writingMode || 'standard'}
        onWritingMode={(m) => void updateAi({ writingMode: m })}
        allowAppControl={allowAppControl}
        onToggleAppControl={() =>
          void updateAi({ permissions: { allowDocumentEdit, allowAppControl: !allowAppControl } })
        }
        allowDocumentEdit={allowDocumentEdit}
        onToggleDocumentEdit={() =>
          void updateAi({ permissions: { allowDocumentEdit: !allowDocumentEdit, allowAppControl } })
        }
        autonomy={autonomy}
        onAutonomy={setAutonomy}
      />
    </aside>
  )
}
