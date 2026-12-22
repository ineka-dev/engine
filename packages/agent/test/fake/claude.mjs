#!/usr/bin/env node
import process from 'node:process'
// Speaks as Claude Code does with stream-json, without a model.
import { createInterface } from 'node:readline'

const say = message => process.stdout.write(`${JSON.stringify({ session_id: 'session-1', ...message })}\n`)
const resumed = process.argv.includes('--resume')

for await (const line of createInterface({ input: process.stdin })) {
  const { message } = JSON.parse(line)
  const text = message.content.at(-1).text
  if (text === 'hang') {
    say({ type: 'system', subtype: 'init' })
    continue
  }
  if (text === 'crash') {
    process.stderr.write('You are not logged in')
    process.exit(1)
  }
  say({ type: 'stream_event', event: { type: 'message_start', message: { id: 'm1' } } })
  for (const part of ['Hel', 'lo'])
    say({ type: 'stream_event', event: { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: part } } })
  say({ type: 'stream_event', parent_tool_use_id: 'sub', event: { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'from a sub-agent' } } })
  say({ type: 'assistant', message: { id: 'm1', content: [{ type: 'text', text: 'Hello' }, { type: 'tool_use', id: 't0', name: 'ToolSearch', input: {} }, { type: 'tool_use', id: 't1', name: 'mcp__ineka__game_status', input: {} }] } })
  say({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't0' }, { type: 'tool_result', tool_use_id: 't1', is_error: true, content: 'No game' }] } })
  say({ type: 'stream_event', event: { type: 'message_start', message: { id: `m2-${Math.random()}` } } })
  say({ type: 'stream_event', event: { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: `resumed: ${resumed}, got: ${text}` } } })
  say({ type: 'result', subtype: 'success', is_error: false })
}
