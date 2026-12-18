
export type FlushResult = {
  success: boolean
  hasUnsaved?: boolean
  error?: string
}

export type FlushHandler = () => Promise<FlushResult>

let activeFlushHandler: FlushHandler | null = null

export const registerSaveFlushHandler = (handler: FlushHandler): (() => void) => {
  activeFlushHandler = handler
  return () => {
    if (activeFlushHandler === handler) {
      activeFlushHandler = null
    }
  }
}

export const executeSaveFlush = async (): Promise<FlushResult> => {
  if (activeFlushHandler) {
    try {
      return await activeFlushHandler()
    } catch (err: any) {
      return { success: false, error: err?.message || String(err) }
    }
  }
  return { success: true, hasUnsaved: false }
}
