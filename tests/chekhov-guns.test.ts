import { describe, it, expect } from 'vitest'
import { ChekhovGunItem, ChekhovStatus, ChekhovType } from '../src/shared/story/chekhovTypes'

describe('Chekhovs Gun & Narrative Clue Tracker Suite', () => {
  it('Requirement 1: Validates structure of a planted Chekhov Gun / Clue item', () => {
    const item: ChekhovGunItem = {
      id: 'gun-1',
      name: 'Dedektifin Gümüş Köstekli Saati',
      type: 'object',
      status: 'planted',
      description: 'İlk bölümde şöminenin üstünde durduğu belirtilir, 11:42de durmuştur.',
      plantedSceneId: 'scene-intro',
      resolvedSceneId: null,
      notes: 'Cinayet anı ile saatin durma anı örtüşecek.',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }

    expect(item.id).toBe('gun-1')
    expect(item.status).toBe('planted')
    expect(item.type).toBe('object')
    expect(item.plantedSceneId).toBe('scene-intro')
    expect(item.resolvedSceneId).toBeNull()
  })

  it('Requirement 2: Progresses clue status through planted -> foreshadowed -> fired lifecycle', () => {
    let item: ChekhovGunItem = {
      id: 'clue-secret-2',
      name: 'Vasiyetnamenin Kayıp Maddesi',
      type: 'secret',
      status: 'planted',
      description: 'Avukatın kasasında gizlenen ek sayfa.',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }

    expect(item.status).toBe('planted')

    // Foreshadowing
    item = { ...item, status: 'foreshadowed', notes: 'Bölüm 4te kasanın zorlandığı görülür.' }
    expect(item.status).toBe('foreshadowed')

    // Payoff / Fired
    item = { ...item, status: 'fired', resolvedSceneId: 'scene-climax' }
    expect(item.status).toBe('fired')
    expect(item.resolvedSceneId).toBe('scene-climax')
  })

  it('Requirement 3: Filters unresolved/unfired guns to identify plot holes and loose ends', () => {
    const guns: ChekhovGunItem[] = [
      { id: '1', name: 'Zehirli Hançer', type: 'weapon', status: 'planted', description: '', createdAt: '', updatedAt: '' },
      { id: '2', name: 'Miras Mührü', type: 'object', status: 'fired', description: '', resolvedSceneId: 'sc-1', createdAt: '', updatedAt: '' },
      { id: '3', name: 'Kayıp Kardeş Dedikodusu', type: 'secret', status: 'foreshadowed', description: '', createdAt: '', updatedAt: '' }
    ]

    const unresolvedGuns = guns.filter((g) => g.status !== 'fired')
    expect(unresolvedGuns.length).toBe(2)
    expect(unresolvedGuns.map((g) => g.name)).toEqual(['Zehirli Hançer', 'Kayıp Kardeş Dedikodusu'])

    const resolvedGuns = guns.filter((g) => g.status === 'fired')
    expect(resolvedGuns.length).toBe(1)
    expect(resolvedGuns[0].name).toBe('Miras Mührü')
  })
})
