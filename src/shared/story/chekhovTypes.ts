export type ChekhovStatus = 'planted' | 'foreshadowed' | 'fired'
export type ChekhovType = 'object' | 'secret' | 'weapon' | 'prophecy' | 'promise'

export interface ChekhovGunItem {
  id: string
  name: string
  type: ChekhovType
  status: ChekhovStatus
  description: string
  plantedSceneId?: string | null
  resolvedSceneId?: string | null
  notes?: string
  createdAt: string
  updatedAt: string
}
