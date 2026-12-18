import { create } from 'zustand'

interface TutorialState {
  isOpen: boolean
  currentStep: number
  openTutorial: (step?: number) => void
  closeTutorial: () => void
  nextStep: (maxSteps?: number) => void
  prevStep: () => void
  setStep: (step: number) => void
}

export const useTutorialStore = create<TutorialState>((set) => ({
  isOpen: false,
  currentStep: 0,
  openTutorial: (step = 0) => set({ isOpen: true, currentStep: Math.max(0, step) }),
  closeTutorial: () => set({ isOpen: false }),
  nextStep: (maxSteps = 17) => set((s) => ({ currentStep: Math.min(s.currentStep + 1, maxSteps - 1) })),
  prevStep: () => set((s) => ({ currentStep: Math.max(s.currentStep - 1, 0) })),
  setStep: (step: number) => set({ currentStep: Math.max(0, step) })
}))
