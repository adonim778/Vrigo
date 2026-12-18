/**
 * Security and password hashing utilities for book encryption.
 * Uses Web Crypto API (SHA-256) compatible with both Node.js and Browser environments.
 */

export async function hashPassword(password: string): Promise<string> {
  const encoder = new TextEncoder()
  const data = encoder.encode(password)
  const subtle = globalThis.crypto?.subtle
  const hashBuffer = await subtle.digest('SHA-256', data)
  const hashArray = Array.from(new Uint8Array(hashBuffer))
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('')
}

export async function verifyPassword(password: string, expectedHash: string): Promise<boolean> {
  if (!password || !expectedHash) return false
  const calculatedHash = await hashPassword(password)
  return calculatedHash.toLowerCase() === expectedHash.toLowerCase()
}
