import { useState, useEffect, useRef } from 'react'
import { AIWarning, Character } from '../types'
import { useSettingsStore } from '../store/settingsStore'
import { useProjectStore } from '../store/projectStore'
import { playNotificationSound } from '../utils/soundEffects'
import { detectCandidateCharacters, toTurkishLower } from '../../../shared/ai/CharacterDetector'

export function useAiWarnings(
  sceneId: string | undefined,
  sceneTitle: string | undefined,
  sceneBody: string | undefined,
  characters: Character[] = [],
  projectPath?: string
) {
  const settings = useSettingsStore((s) => s.settings)
  const [warnings, setWarnings] = useState<AIWarning[]>([])
  const dismissedIdsRef = useRef<Set<string>>(new Set())
  const lastScannedTextRef = useRef<string>('')
  const timerRef = useRef<NodeJS.Timeout | null>(null)

  const isEnabled = settings?.ai?.aiWarningsEnabled !== false && settings?.ai?.enabled !== false
  const isSoundEnabled = settings?.ai?.warningSound !== false

  // Load persistent warnings on project change
  useEffect(() => {
    if (!projectPath) return
    const api = (window as any).vrigoApi
    if (!api?.getWarnings) return

    let isMounted = true
    api.getWarnings(projectPath).then((res: any) => {
      if (isMounted && res.success && Array.isArray(res.data)) {
        const activeList: AIWarning[] = []
        for (const w of res.data) {
          if (w.dismissed || w.status === 'dismissed') {
            dismissedIdsRef.current.add(w.id)
          } else {
            activeList.push(w)
          }
        }
        setWarnings(activeList)
      }
    }).catch(() => {
      // Ignore initial load failure
    })

    return () => {
      isMounted = false
    }
  }, [projectPath])

  useEffect(() => {
    if (!isEnabled || !sceneBody || !sceneId) return

    // Debounce 1000ms after user pauses typing
    if (timerRef.current) {
      clearTimeout(timerRef.current)
    }

    timerRef.current = setTimeout(() => {
      if (sceneBody === lastScannedTextRef.current) return
      lastScannedTextRef.current = sceneBody

      // Build registered character name list
      const registeredNames: string[] = characters.flatMap((c) => [
        c.name.trim(),
        ...(c.aliases || []).map((a) => a.trim())
      ])

      // Custom name lists from user project
      const customLists = useProjectStore.getState().customNameLists || []
      const customNames = customLists.flatMap((l) => l.items || [])

      // Deterministic candidate detection strictly using Vrigo name database
      const detected = detectCandidateCharacters(sceneBody, registeredNames, customNames)

      if (detected.length > 0) {
        setWarnings((prev) => {
          let updated = [...prev]
          let hadNewWarning = false
          const now = new Date().toISOString()

          for (const cand of detected) {
            const normalizedName = toTurkishLower(cand.name)
            const warningId = `warn_${sceneId}_unregistered_character_${normalizedName}`

            if (dismissedIdsRef.current.has(warningId)) continue

            const existingIdx = updated.findIndex((w) => w.id === warningId)
            if (existingIdx >= 0) {
              updated[existingIdx] = {
                ...updated[existingIdx],
                evidence: cand.snippet,
                timestamp: now
              }
            } else {
              hadNewWarning = true
              const newWarning: AIWarning = {
                id: warningId,
                type: 'unregistered_character',
                title: `Yeni Karakter Tespiti: "${cand.name}"`,
                message: `Metinde "${cand.name}" isimli bir karakterden bahsedildi ancak Karakterler listesinde kayıt bulunamadı.`,
                sceneId,
                sceneTitle: sceneTitle || 'Sahne',
                entityName: cand.name,
                evidence: cand.snippet,
                timestamp: now,
                confidence: 'high',
                status: 'active'
              }
              updated.push(newWarning)
            }
          }

          if (hadNewWarning && isSoundEnabled) {
            playNotificationSound()
          }

          if (projectPath) {
            const api = (window as any).vrigoApi
            api?.saveWarnings?.(projectPath, updated).catch(() => {})
          }

          return updated
        })
      }
    }, 1000)

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current)
      }
    }
  }, [sceneBody, sceneId, sceneTitle, characters, projectPath, isEnabled, isSoundEnabled])

  const dismissWarning = (id: string) => {
    dismissedIdsRef.current.add(id)
    setWarnings((prev) => prev.filter((w) => w.id !== id))

    if (projectPath) {
      const api = (window as any).vrigoApi
      api?.dismissWarning?.(projectPath, id).catch(() => {})
    }
  }

  const dismissAllWarnings = () => {
    warnings.forEach((w) => dismissedIdsRef.current.add(w.id))
    setWarnings([])

    if (projectPath) {
      const api = (window as any).vrigoApi
      api?.saveWarnings?.(projectPath, []).catch(() => {})
    }
  }

  return {
    warnings,
    dismissWarning,
    dismissAllWarnings
  }
}
