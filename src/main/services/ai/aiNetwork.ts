import dns from 'dns'

let networkConfigured = false

/**
 * Configures the global DNS resolution order for Node.js / Electron.
 * Prioritizes IPv4 lookups so hostnames without IPv6 AAAA records resolve instantly.
 */
export function setupAiNetwork(): void {
  if (networkConfigured) return
  networkConfigured = true

  try {
    dns.setDefaultResultOrder('ipv4first')
  } catch {
    // ignore if not supported in runtime
  }
}
