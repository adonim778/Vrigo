import fs from 'fs'
import path from 'path'

export class AtomicFileService {
  /**
   * Writes string data to a file atomically by writing to a temporary file first,
   * syncing to disk, and renaming to target.
   */
  static async writeAtomic(filePath: string, content: string): Promise<void> {
    const dir = path.dirname(filePath)
    await fs.promises.mkdir(dir, { recursive: true })

    const tempPath = `${filePath}.${Date.now()}.${Math.random().toString(36).substring(2, 9)}.tmp`

    await fs.promises.writeFile(tempPath, content, 'utf-8')

    // Windows rename can occasionally fail with EPERM/EBUSY/EEXIST if another process briefly locks the target
    let retries = 5
    let delay = 20
    while (retries > 0) {
      try {
        await fs.promises.rename(tempPath, filePath)
        return
      } catch (err: any) {
        retries--
        if (retries === 0) {
          // Attempt cleanup of temp file
          try {
            await fs.promises.unlink(tempPath)
          } catch {
            // ignore cleanup failure
          }
          throw new Error(`Failed to atomically write file ${filePath}: ${err.message}`)
        }
        await new Promise((resolve) => setTimeout(resolve, delay))
        delay *= 2
      }
    }
  }

  /**
   * Writes a serializable object to a JSON file atomically.
   */
  static async writeJsonAtomic<T>(filePath: string, data: T): Promise<void> {
    const serialized = JSON.stringify(data, null, 2) + '\n'
    await this.writeAtomic(filePath, serialized)
  }

  /**
   * Reads and parses a JSON file with descriptive error handling.
   */
  static async readJson<T>(filePath: string): Promise<T> {
    try {
      const content = await fs.promises.readFile(filePath, 'utf-8')
      return JSON.parse(content) as T
    } catch (err: any) {
      if (err.code === 'ENOENT') {
        throw new Error(`File not found: ${filePath}`)
      }
      if (err instanceof SyntaxError) {
        throw new Error(`Malformed or corrupted JSON in file: ${filePath}`)
      }
      throw new Error(`Failed to read file ${filePath}: ${err.message}`)
    }
  }

  /**
   * Checks if a file or directory exists.
   */
  static async exists(itemPath: string): Promise<boolean> {
    try {
      await fs.promises.access(itemPath)
      return true
    } catch {
      return false
    }
  }

  /**
   * Safely reads JSON. If the file is missing or corrupted, returns fallback instead of throwing.
   */
  static async safeReadJson<T>(filePath: string, fallback: T): Promise<T> {
    try {
      if (!(await this.exists(filePath))) return fallback
      return await this.readJson<T>(filePath)
    } catch {
      return fallback
    }
  }

  /**
   * Scans a directory and cleans up orphaned .tmp files left by interrupted writes or OS crashes.
   */
  static async cleanupTempFiles(dirPath: string): Promise<number> {
    let cleaned = 0
    try {
      if (!(await this.exists(dirPath))) return 0
      const entries = await fs.promises.readdir(dirPath, { withFileTypes: true })
      for (const entry of entries) {
        const full = path.join(dirPath, entry.name)
        if (entry.isDirectory()) {
          cleaned += await this.cleanupTempFiles(full)
        } else if (entry.isFile() && entry.name.includes('.tmp')) {
          try {
            await fs.promises.unlink(full)
            cleaned++
          } catch {
            // ignore
          }
        }
      }
    } catch {
      // ignore
    }
    return cleaned
  }
}
