/**
 * Password hashing for the book lock. The lock is enforced by the interface only:
 * book files on disk are not encrypted.
 * Uses native Web Crypto API (SHA-256) with zero external dependencies.
 */

export async function hashPassword(password: string): Promise<string> {
  const encoder = new TextEncoder()
  const data = encoder.encode(password)
  const hashBuffer = await crypto.subtle.digest('SHA-256', data)
  const hashArray = Array.from(new Uint8Array(hashBuffer))
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('')
}

export async function verifyPassword(password: string, expectedHash: string): Promise<boolean> {
  if (!password || !expectedHash) return false
  const calculatedHash = await hashPassword(password)
  return calculatedHash.toLowerCase() === expectedHash.toLowerCase()
}
