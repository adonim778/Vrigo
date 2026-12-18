import { create } from 'zustand'
import { AIChatMessage, AIActionProposal } from '../types'

interface AiChatState {
  messages: AIChatMessage[]
  isGenerating: boolean
  thinkingText: string
  currentSessionId: string | null
  activeProposal: AIActionProposal | null
  pendingPrompt: string | null

  setMessages: (updater: AIChatMessage[] | ((prev: AIChatMessage[]) => AIChatMessage[])) => void
  addMessage: (msg: AIChatMessage) => void
  updateMessage: (id: string, updater: Partial<AIChatMessage>) => void
  clearMessages: () => void
  newChat: () => void
  setIsGenerating: (isGenerating: boolean) => void
  setThinkingText: (text: string) => void
  setCurrentSessionId: (id: string | null) => void
  setActiveProposal: (proposal: AIActionProposal | null) => void
  setPendingPrompt: (prompt: string | null) => void
}

export const useAiChatStore = create<AiChatState>((set) => ({
  messages: [],
  isGenerating: false,
  thinkingText: '',
  currentSessionId: null,
  activeProposal: null,
  pendingPrompt: null,

  setMessages: (updater) =>
    set((state) => ({
      messages: typeof updater === 'function' ? updater(state.messages) : updater
    })),

  addMessage: (msg) =>
    set((state) => ({
      messages: [...state.messages, msg]
    })),

  updateMessage: (id, updater) =>
    set((state) => ({
      messages: state.messages.map((m) => (m.id === id ? { ...m, ...updater } : m))
    })),

  clearMessages: () =>
    set({
      messages: [],
      thinkingText: '',
      activeProposal: null
    }),

  newChat: () =>
    set({
      messages: [],
      thinkingText: '',
      activeProposal: null,
      currentSessionId: null,
      isGenerating: false
    }),

  setIsGenerating: (isGenerating) => set({ isGenerating }),
  setThinkingText: (thinkingText) => set({ thinkingText }),
  setCurrentSessionId: (currentSessionId) => set({ currentSessionId }),
  setActiveProposal: (activeProposal) => set({ activeProposal }),
  setPendingPrompt: (pendingPrompt) => set({ pendingPrompt })
}))
