import {
  InstallationDetectionResult,
  ProjectMigrationResult,
  SystemUpdateResult,
  IpcResult
} from '../types'

export class ClientMigrationService {
  /**
   * Scans system for existing Vrigo installation and outdated projects.
   */
  static async detectInstallation(): Promise<IpcResult<InstallationDetectionResult>> {
    const api = window.vrigoApi
    if (!api?.detectInstallation) {
      return { success: false, error: 'Update/Migration API is not available' }
    }
    return await api.detectInstallation()
  }

  /**
   * Executes database and schema migration for a specific project.
   */
  static async migrateProject(projectPath: string): Promise<IpcResult<ProjectMigrationResult>> {
    const api = window.vrigoApi
    if (!api?.migrateProject) {
      return { success: false, error: 'Migration API is not available' }
    }
    return await api.migrateProject(projectPath)
  }

  /**
   * Migrates all detected projects on the computer.
   */
  static async migrateAllProjects(): Promise<IpcResult<ProjectMigrationResult[]>> {
    const api = window.vrigoApi
    if (!api?.migrateAllProjects) {
      return { success: false, error: 'Migration API is not available' }
    }
    return await api.migrateAllProjects()
  }

  /**
   * Executes complete update workflow with automated backup, schema migration, and verification.
   */
  static async performUpdate(): Promise<IpcResult<SystemUpdateResult>> {
    const api = window.vrigoApi
    if (!api?.performUpdate) {
      return { success: false, error: 'Update API is not available' }
    }
    return await api.performUpdate()
  }

  /**
   * Rolls back update using safety backup in case of emergency.
   */
  static async rollbackUpdate(backupPath: string): Promise<IpcResult<boolean>> {
    const api = window.vrigoApi
    if (!api?.rollbackUpdate) {
      return { success: false, error: 'Rollback API is not available' }
    }
    return await api.rollbackUpdate(backupPath)
  }
}
