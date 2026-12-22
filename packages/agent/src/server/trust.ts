import type { IncomingMessage } from 'node:http'

/**
 * Whether a request comes from a page of this very server, opened on this machine.
 *
 * The chat can start an agent that runs commands: neither the network, nor another website open in the
 * browser, nor a name that points to this machine (DNS rebinding, tunnels) may reach it. The token of the
 * websocket of Vite only stops the second one.
 */
export function isTrustedPage(request: IncomingMessage, { needsOrigin }: { needsOrigin: boolean }): boolean {
  const { host, origin } = request.headers
  if (!isLoopback(request.socket.remoteAddress) || !host || !isLocalName(host))
    return false
  // A proxy or a tunnel runs on this machine too, and says who it speaks for.
  if (request.headers['x-forwarded-for'] || request.headers.forwarded || request.headers['x-forwarded-host'])
    return false
  // Browsers say it for scripts too, where they do not send an origin.
  const site = request.headers['sec-fetch-site']
  if (site !== undefined && site !== 'same-origin')
    return false
  if (!origin)
    return !needsOrigin
  try {
    return new URL(origin).host === host
  }
  catch {
    return false
  }
}

/** Whether a request comes from a program of this machine, and not from a browser. */
export function isLocalProgram(request: IncomingMessage): boolean {
  return isLoopback(request.socket.remoteAddress)
    && request.headers.origin === undefined
    && request.headers['sec-fetch-site'] === undefined
}

export function isLoopback(address: string | undefined): boolean {
  return address !== undefined && (address === '::1' || /^(?:::ffff:)?127\.\d+\.\d+\.\d+$/.test(address))
}

function isLocalName(host: string): boolean {
  const name = host.replace(/:\d+$/, '').toLowerCase()
  return name === 'localhost' || name.endsWith('.localhost') || name === '[::1]' || /^127\.\d+\.\d+\.\d+$/.test(name)
}
