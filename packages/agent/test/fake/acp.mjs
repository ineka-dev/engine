#!/usr/bin/env node
import process from 'node:process'
// Speaks the Agent Client Protocol, without a model.
import { createInterface } from 'node:readline'

const send = message => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`)
const update = change => send({ method: 'session/update', params: { sessionId: 's1', update: change } })
const say = text => update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } })
let promptId = null

for await (const line of createInterface({ input: process.stdin })) {
  const { id, method, params, result } = JSON.parse(line)
  if (method === 'initialize') {
    send({ id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true }, authMethods: [] } })
  }
  else if (method === 'session/new') {
    send({ id, result: { sessionId: 's1' } })
  }
  else if (method === 'session/load') {
    say('told again')
    send({ id, result: {} })
  }
  else if (method === 'session/prompt') {
    promptId = id
    const text = params.prompt[0].text
    if (text.endsWith('hang'))
      continue
    say('Let me ')
    say('see')
    update({ sessionUpdate: 'some_future_thing' })
    update({ sessionUpdate: 'tool_call', toolCallId: 't1', title: 'Edit a file', kind: 'edit', status: 'pending' })
    send({ id: 77, method: 'session/request_permission', params: { sessionId: 's1', toolCall: { toolCallId: 't1', title: 'Edit a file', rawInput: { path: 'a.ts' } }, options: [{ optionId: 'yes', name: 'Allow', kind: 'allow_once' }, { optionId: 'no', name: 'Reject', kind: 'reject_once' }] } })
  }
  else if (method === 'session/cancel') {
    send({ id: promptId, result: { stopReason: 'cancelled' } })
  }
  else if (id === 77) {
    const isAllowed = result.outcome.optionId === 'yes'
    update({ sessionUpdate: 'tool_call_update', toolCallId: 't1', status: isAllowed ? 'completed' : 'failed' })
    say(isAllowed ? 'Edited' : 'Not edited')
    send({ id: promptId, result: { stopReason: 'end_turn' } })
  }
}
