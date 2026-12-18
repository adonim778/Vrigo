import type { ProjectData, VrigoSettings } from '../../../shared/types'

async function unwrap<T>(request: Promise<{ success: boolean; data?: T; error?: string }>): Promise<T> {
  const result = await request
  if (!result.success) throw new Error(result.error || 'Request failed')
  return result.data as T
}

/** What the AI features need from the app. */
export const SettingsService = {
  getSettings: (): Promise<VrigoSettings> => unwrap(window.vrigoApi.getSettings())
}

export const ProjectService = {
  loadProject: (path: string): Promise<ProjectData> =>
    unwrap(window.vrigoApi.openProject(path)) as Promise<ProjectData>
}
