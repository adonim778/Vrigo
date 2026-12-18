import { app } from 'electron'
import fs from 'fs'
import path from 'path'
import { LEGACY_APP_DATA_DIRS } from '../shared/legacy'

/**
 * Imported first by the main process. If this computer only has data from an
 * earlier build, keep using that folder so no settings are lost.
 */
const hasSettings = (dir: string): boolean => fs.existsSync(path.join(dir, 'settings.json'))

// An explicit --user-data-dir always wins.
if (app?.getPath && !app.commandLine.hasSwitch('user-data-dir') && !hasSettings(app.getPath('userData'))) {
  const legacy = LEGACY_APP_DATA_DIRS.map((n) => path.join(app.getPath('appData'), n)).find(hasSettings)
  if (legacy) app.setPath('userData', legacy)
}
