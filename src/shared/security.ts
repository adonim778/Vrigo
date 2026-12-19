/**
 * Password check for a locked book. This is a lock in the interface (and against AI connections),
 * not encryption: the book's files stay readable on disk. SHA-256 through the Web Crypto API.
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
