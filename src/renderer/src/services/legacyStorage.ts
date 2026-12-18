import { migrateLegacyStorage } from '../../../shared/legacyStorage'

// Imported before any store, so they read the migrated values.
if (typeof localStorage !== 'undefined') migrateLegacyStorage(localStorage)
