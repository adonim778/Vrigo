import { create } from 'zustand'

export type ToastType = 'info' | 'success' | 'warning' | 'error'

export interface ToastItem {
  id: string
  type: ToastType
  title?: string
  message: string
  duration?: number
}

interface ToastState {
  toasts: ToastItem[]
  showToast: (params: { message: string; type?: ToastType; title?: string; duration?: number } | string) => string
  dismissToast: (id: string) => void
  clearAllToasts: () => void
}

export const useToastStore = create<ToastState>((set) => ({
  toasts: [],

  showToast: (params) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
    const toast: ToastItem =
      typeof params === 'string'
        ? { id, message: params, type: 'info', duration: 3200 }
        : {
            id,
            message: params.message,
            type: params.type || 'info',
            title: params.title,
            duration: params.duration ?? 3200
          }

    set((state) => ({
      toasts: [...state.toasts, toast]
    }))

    if (toast.duration && toast.duration > 0) {
      setTimeout(() => {
        set((state) => ({
          toasts: state.toasts.filter((t) => t.id !== id)
        }))
      }, toast.duration)
    }

    return id
  },

  dismissToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id)
    })),

  clearAllToasts: () => set({ toasts: [] })
}))

export const showToast = (params: { message: string; type?: ToastType; title?: string; duration?: number } | string) => {
  return useToastStore.getState().showToast(params)
}
