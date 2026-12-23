import type { OutgoingHttpHeaders } from 'node:http'

const POLICY = 'document-policy'

/** Lets the page use the profiler of the browser on itself. What the developer has written in this header stays. */
export function addProfiling(headers: OutgoingHttpHeaders = {}): OutgoingHttpHeaders {
  const name = Object.keys(headers).find(key => key.toLowerCase() === POLICY) ?? 'Document-Policy'
  const policies = [headers[name] ?? []].flat().map(String)
  return policies.some(policy => /\bjs-profiling\b/.test(policy)) ? {} : { [name]: [...policies, 'js-profiling'].join(', ') }
}
