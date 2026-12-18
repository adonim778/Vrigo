import fs from 'fs'
import path from 'path'
import { PROJECT_MANIFEST, LEGACY_PROJECT_MANIFESTS } from '../../shared/legacy'
import { AtomicFileService } from './AtomicFileService'

const MANIFEST_NAMES = [PROJECT_MANIFEST, ...LEGACY_PROJECT_MANIFESTS]

/** The manifest of the book in `dir`, or null if the folder is not a book. */
export function findProjectManifest(dir: string): string | null {
  for (const name of MANIFEST_NAMES) {
    const candidate = path.join(dir, name)
    if (fs.existsSync(candidate)) return candidate
  }
  return null
}

/** Where to read and write the manifest of the book in `dir`. */
export function getProjectMetadataPath(dir: string): string {
  return findProjectManifest(dir) ?? path.join(dir, PROJECT_MANIFEST)
}

/** Keeps other manifest copies already on disk identical to the primary one. Never creates files. */
export async function syncManifestCopies(dir: string, primary: string, metadata: unknown): Promise<void> {
  for (const name of MANIFEST_NAMES) {
    const copy = path.join(dir, name)
    if (copy !== primary && (await AtomicFileService.exists(copy))) {
      await AtomicFileService.writeJsonAtomic(copy, metadata).catch(() => {})
    }
  }
}
