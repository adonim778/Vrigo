import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import path from 'path'
import os from 'os'
import { ProjectService } from '../src/main/services/ProjectService'
import { AtomicFileService } from '../src/main/services/AtomicFileService'
import { SnapshotIndexItem, Snapshot, Scene } from '../src/main/types'

describe('Phase 3E — Snapshots & Version History System', () => {
  let tempDir: string

  beforeEach(async () => {
    tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'vrigo-snapshot-test-'))
  })

  afterEach(async () => {
    try {
      await fs.promises.rm(tempDir, { recursive: true, force: true })
    } catch {
      // ignore cleanup errors
    }
  })

  it('Requirement 1: Initializing a project sets up snapshots index and directory', async () => {
    const project = await ProjectService.createProject({
      title: 'Chronicles of Time',
      author: 'Virginia Woolf',
      parentDirectory: tempDir
    })

    const snapshotsDir = path.join(project.path, 'snapshots')
    const indexFile = path.join(snapshotsDir, 'index.json')

    expect(fs.existsSync(snapshotsDir)).toBe(true)
    expect(fs.existsSync(indexFile)).toBe(true)

    const indexItems = await AtomicFileService.readJson<SnapshotIndexItem[]>(indexFile)
    expect(indexItems).toEqual([])

    const list = await ProjectService.listSnapshots(project.path)
    expect(list).toEqual([])
  })

  it('Requirement 2: Manual snapshot creation saves immutable snapshot file and index record', async () => {
    const project = await ProjectService.createProject({
      title: 'To the Lighthouse',
      author: 'Virginia Woolf',
      parentDirectory: tempDir
    })

    const chapId = project.chapters[0].id
    const sc = project.scenes[chapId][0]

    // Update scene prose via updateScene
    const updatedScene: Scene = {
      ...sc,
      body: 'The window opened onto the blue sea.',
      content: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'The window opened onto the blue sea.' }] }]
      }
    }
    await ProjectService.updateScene(project.path, updatedScene)

    // Create snapshot
    const item = await ProjectService.createSnapshot(
      project.path,
      'End of Draft 1',
      'manual'
    )

    expect(item.id).toMatch(/^snap_[a-f0-9]+$/)
    expect(item.label).toBe('End of Draft 1')
    expect(item.trigger).toBe('manual')
    expect(item.chapterCount).toBe(1)
    expect(item.sceneCount).toBe(1)
    expect(item.wordCount).toBe(7)

    // Verify snapshot file exists
    const snapFilePath = path.join(project.path, 'snapshots', `${item.id}.json`)
    expect(fs.existsSync(snapFilePath)).toBe(true)

    const fullSnap = await ProjectService.getSnapshot(project.path, item.id)
    expect(fullSnap).not.toBeNull()
    expect(fullSnap!.id).toBe(item.id)
    expect(fullSnap!.chapters).toHaveLength(1)
    expect(fullSnap!.scenes[chapId][0].body).toBe('The window opened onto the blue sea.')
  })

  it('Requirement 3: Snapshots are immutable - later changes to project do NOT affect saved snapshots', async () => {
    const project = await ProjectService.createProject({
      title: 'Orlando',
      author: 'Virginia Woolf',
      parentDirectory: tempDir
    })

    const chapId = project.chapters[0].id
    const sc = project.scenes[chapId][0]

    const updatedSceneA: Scene = {
      ...sc,
      body: 'Initial scene prose version A.',
      content: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Initial scene prose version A.' }] }]
      }
    }
    await ProjectService.updateScene(project.path, updatedSceneA)

    const snapshotItem = await ProjectService.createSnapshot(project.path, 'Version A', 'manual')

    // Now modify the live manuscript: change prose and add a new scene
    const updatedSceneB: Scene = {
      ...sc,
      body: 'Altered prose version B completely rewritten.',
      content: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Altered prose version B completely rewritten.' }] }]
      }
    }
    await ProjectService.updateScene(project.path, updatedSceneB)
    await ProjectService.createScene(project.path, chapId, 'Scene 02')

    // Verify live project has changed
    const liveProject = await ProjectService.loadProject(project.path)
    expect(liveProject.scenes[chapId]).toHaveLength(2)
    expect(liveProject.scenes[chapId][0].body).toBe('Altered prose version B completely rewritten.')

    // Verify snapshot still contains the exact original state
    const retrievedSnap = await ProjectService.getSnapshot(project.path, snapshotItem.id)
    expect(retrievedSnap).not.toBeNull()
    expect(retrievedSnap!.scenes[chapId]).toHaveLength(1)
    expect(retrievedSnap!.scenes[chapId][0].body).toBe('Initial scene prose version A.')
  })

  it('Requirement 4: Deleting a scene automatically triggers a safety snapshot', async () => {
    const project = await ProjectService.createProject({
      title: 'Mrs Dalloway',
      author: 'Virginia Woolf',
      parentDirectory: tempDir
    })

    const chapId = project.chapters[0].id
    const sc2 = await ProjectService.createScene(project.path, chapId, 'Flower Shop')
    const updatedSc2: Scene = {
      ...sc2,
      body: 'Mrs Dalloway said she would buy the flowers herself.',
      content: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Mrs Dalloway said she would buy the flowers herself.' }] }]
      }
    }
    await ProjectService.updateScene(project.path, updatedSc2)

    // Delete scene 2
    await ProjectService.deleteScene(project.path, chapId, sc2.id)

    // Check snapshots
    const snapshots = await ProjectService.listSnapshots(project.path)
    expect(snapshots.length).toBeGreaterThanOrEqual(1)

    const deletionSnap = snapshots.find((s) => s.trigger === 'auto_deletion')
    expect(deletionSnap).toBeDefined()
    expect(deletionSnap!.label).toContain('Flower Shop')

    // Verify deleted scene is preserved inside the automatic snapshot
    const snapData = await ProjectService.getSnapshot(project.path, deletionSnap!.id)
    expect(snapData).not.toBeNull()
    const foundDeleted = snapData!.scenes[chapId].find((s) => s.id === sc2.id)
    expect(foundDeleted).toBeDefined()
    expect(foundDeleted!.body).toBe('Mrs Dalloway said she would buy the flowers herself.')
  })

  it('Requirement 5: Deleting a chapter automatically triggers a safety snapshot', async () => {
    const project = await ProjectService.createProject({
      title: 'The Waves',
      author: 'Virginia Woolf',
      parentDirectory: tempDir
    })

    const ch2 = await ProjectService.createChapter(project.path, 'Soliloquy')
    const ch2Scene = await ProjectService.createScene(project.path, ch2.id, 'Bernard')
    const updatedScene: Scene = {
      ...ch2Scene,
      body: 'The sun had not yet risen.',
      content: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'The sun had not yet risen.' }] }]
      }
    }
    await ProjectService.updateScene(project.path, updatedScene)

    // Delete chapter 2
    await ProjectService.deleteChapter(project.path, ch2.id)

    const snapshots = await ProjectService.listSnapshots(project.path)
    const chapDeletionSnap = snapshots.find((s) => s.trigger === 'auto_deletion' && s.label?.includes('Soliloquy'))
    expect(chapDeletionSnap).toBeDefined()

    // Verify snapshot holds the chapter and its scenes
    const snapData = await ProjectService.getSnapshot(project.path, chapDeletionSnap!.id)
    expect(snapData!.chapters.some((c) => c.id === ch2.id)).toBe(true)
    expect(snapData!.scenes[ch2.id][0].body).toBe('The sun had not yet risen.')
  })

  it('Requirement 6: Safe restore restores manuscript hierarchy and takes pre-restore safety snapshot', async () => {
    const project = await ProjectService.createProject({
      title: 'Between the Acts',
      author: 'Virginia Woolf',
      parentDirectory: tempDir
    })

    const chapId = project.chapters[0].id
    const sc = project.scenes[chapId][0]

    const originalScene: Scene = {
      ...sc,
      body: 'Original Act I prose before experimental changes.',
      content: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Original Act I prose before experimental changes.' }] }]
      }
    }
    await ProjectService.updateScene(project.path, originalScene)
    const originalSnap = await ProjectService.createSnapshot(project.path, 'Original Act I', 'manual')

    // Author makes extensive alterations
    const alteredScene: Scene = {
      ...sc,
      body: 'Experimental changes that went wrong.',
      content: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Experimental changes that went wrong.' }] }]
      }
    }
    await ProjectService.updateScene(project.path, alteredScene)
    await ProjectService.createScene(project.path, chapId, 'Unwanted experimental scene')

    // Author decides to restore original snapshot
    const restoredProject = await ProjectService.restoreSnapshot(project.path, originalSnap.id)

    // 1. Live project is back to original state
    expect(restoredProject.scenes[chapId]).toHaveLength(1)
    expect(restoredProject.scenes[chapId][0].body).toBe('Original Act I prose before experimental changes.')

    // 2. An automatic safety snapshot of the experimental state was preserved before restoring
    const snapshots = await ProjectService.listSnapshots(project.path)
    const safetySnap = snapshots.find((s) => s.trigger === 'auto_restore_safety')
    expect(safetySnap).toBeDefined()
    expect(safetySnap!.label).toContain('Original Act I')

    // 3. The experimental scene is preserved in the safety snapshot
    const safetyData = await ProjectService.getSnapshot(project.path, safetySnap!.id)
    expect(safetyData!.scenes[chapId]).toHaveLength(2)
  })

  it('Requirement 7: Deleting a snapshot removes its file and updates index cleanly', async () => {
    const project = await ProjectService.createProject({
      title: "A Room of One's Own",
      author: 'Virginia Woolf',
      parentDirectory: tempDir
    })

    const snap1 = await ProjectService.createSnapshot(project.path, 'Milestone 1', 'manual')
    const snap2 = await ProjectService.createSnapshot(project.path, 'Milestone 2', 'manual')

    let list = await ProjectService.listSnapshots(project.path)
    expect(list).toHaveLength(2)

    // Delete snap1
    const remaining = await ProjectService.deleteSnapshot(project.path, snap1.id)
    expect(remaining).toHaveLength(1)
    expect(remaining[0].id).toBe(snap2.id)

    list = await ProjectService.listSnapshots(project.path)
    expect(list).toHaveLength(1)
    expect(list[0].id).toBe(snap2.id)

    const snap1File = path.join(project.path, 'snapshots', `${snap1.id}.json`)
    expect(fs.existsSync(snap1File)).toBe(false)
  })

  it('Requirement 8: Project isolation - snapshots belong strictly to their parent project', async () => {
    const projectA = await ProjectService.createProject({
      title: 'Project Alpha',
      author: 'Author A',
      parentDirectory: tempDir
    })
    const projectB = await ProjectService.createProject({
      title: 'Project Beta',
      author: 'Author B',
      parentDirectory: tempDir
    })

    await ProjectService.createSnapshot(projectA.path, 'Alpha Snapshot 1', 'manual')
    await ProjectService.createSnapshot(projectA.path, 'Alpha Snapshot 2', 'manual')
    await ProjectService.createSnapshot(projectB.path, 'Beta Snapshot 1', 'manual')

    const listA = await ProjectService.listSnapshots(projectA.path)
    const listB = await ProjectService.listSnapshots(projectB.path)

    expect(listA).toHaveLength(2)
    expect(listB).toHaveLength(1)
    expect(listA.every((s) => s.projectId === projectA.metadata.id)).toBe(true)
    expect(listB.every((s) => s.projectId === projectB.metadata.id)).toBe(true)
  })

  it('Requirement 9: Backward compatibility - loading legacy projects without snapshots folder creates index gracefully', async () => {
    const project = await ProjectService.createProject({
      title: 'Legacy Manuscript',
      author: 'Historical Author',
      parentDirectory: tempDir
    })

    // Simulate legacy project by completely removing snapshots folder
    const snapshotsDir = path.join(project.path, 'snapshots')
    await fs.promises.rm(snapshotsDir, { recursive: true, force: true })
    expect(fs.existsSync(snapshotsDir)).toBe(false)

    // Load project
    const loaded = await ProjectService.loadProject(project.path)
    expect(loaded.snapshots).toEqual([])
    expect(fs.existsSync(path.join(snapshotsDir, 'index.json'))).toBe(true)

    // Creating snapshots works immediately
    const snap = await ProjectService.createSnapshot(project.path, 'Post Migration Milestone', 'manual')
    expect(snap.id).toMatch(/^snap_[a-f0-9]+$/)

    const list = await ProjectService.listSnapshots(project.path)
    expect(list).toHaveLength(1)
  })
})
