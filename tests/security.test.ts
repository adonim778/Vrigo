import { describe, it, expect } from 'vitest'
import { hashPassword, verifyPassword } from '../src/shared/security'

describe('Security & Book Encryption Utilities', () => {
  it('hashes password with SHA-256 and produces 64-character hex string', async () => {
    const hash = await hashPassword('vrigoSecret2026')
    expect(hash).toHaveLength(64)
    expect(/^[0-9a-f]{64}$/.test(hash)).toBe(true)
  })

  it('generates consistent hashes for identical input', async () => {
    const hash1 = await hashPassword('mySecurePassword')
    const hash2 = await hashPassword('mySecurePassword')
    expect(hash1).toBe(hash2)
  })

  it('correctly verifies matching password against expected hash', async () => {
    const password = 'AuthorSecretKey'
    const hash = await hashPassword(password)
    const isMatch = await verifyPassword(password, hash)
    expect(isMatch).toBe(true)
  })

  it('rejects incorrect password against expected hash', async () => {
    const password = 'AuthorSecretKey'
    const hash = await hashPassword(password)
    const isMatch = await verifyPassword('WrongPassword', hash)
    expect(isMatch).toBe(false)
  })

  it('handles empty input gracefully', async () => {
    const isMatch = await verifyPassword('', 'somehash')
    expect(isMatch).toBe(false)
  })
})
