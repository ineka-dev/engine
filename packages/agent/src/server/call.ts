import type { ToolResult } from '../protocol'
import type { RunningServer } from './registry'
import { Buffer } from 'node:buffer'
import { request as requestHttp } from 'node:http'
import { request as requestHttps } from 'node:https'

export const ENDPOINT = '/__ineka/'

/** Asks the development server for something, from another program. */
export function callServer(server: RunningServer, path: 'call' | 'permission', body: unknown): Promise<ToolResult> {
  const url = new URL(ENDPOINT + path, server.url)
  const content = Buffer.from(JSON.stringify(body))
  return new Promise((resolve, reject) => {
    const request = (url.protocol === 'https:' ? requestHttps : requestHttp)(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'content-length': content.length, 'authorization': `Bearer ${server.token}` },
      // The certificate of a development server is usually made by hand, and this never leaves the machine.
      rejectUnauthorized: false,
    }, (response) => {
      const chunks: Buffer[] = []
      response.on('data', (chunk: Buffer) => chunks.push(chunk))
      response.on('error', reject)
      response.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8')
        if (response.statusCode !== 200)
          reject(new Error(`The development server answered ${response.statusCode}`))
        else
          resolve(JSON.parse(text))
      })
    })
    request.on('error', reject)
    request.end(content)
  })
}
