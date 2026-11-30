import type { On } from 'claude-code'
import { expect, mock, test, type TestBody } from 'claude-code/testing'

const HOUR = 60 * 60_000
const step = { turnId: 't1', index: 0, model: 'm', messageCount: 1 }

// a big session (200k tokens in context) whose toasts the test collects
function bigSession(on: On) {
  const toasts: string[] = []
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 200_000, window: 1_000_000 }, rateLimits: [] } }) as never)
  on('ui.toast', (_, e) => { toasts.push(e.text); return { value: undefined } as never })
  on('ui.status', () => ({ value: undefined }) as never)
  on('turn.step', async function* (_, e) { return { turnId: e.turnId, index: e.index, answer: 'ok', toolUses: [], stopReason: 'end_turn', usage: null } as never }) // stands for the model's answer
  on('prompt.submit', (_, e) => ({ text: e.text })) // stands for the turn the prompt starts
  return toasts
}

async function runStep($: Parameters<TestBody>[0], extra: object = {}) {
  const s = $.turn.step({ ...step, ...extra } as never)
  for await (const _ of s as AsyncIterable<unknown>) { /* drain */ }
}

const submit = ($: Parameters<TestBody>[0], text: string) => $.prompt.submit({ text } as never)

test('a long turn Claude ran on its own does not count as idle time', async ($, on) => {
  const clock = mock.clock(on, { now: 1_000 })
  const toasts = bigSession(on)
  await submit($, 'go')
  await clock.advance(70 * 60_000) // Claude works for 70 minutes
  await runStep($)
  await clock.advance(5 * 60_000) // the person replies 5 minutes after the last request
  await submit($, 'thanks')
  expect(toasts).toEqual([])
})

test('a real hour away still warns before the cold reload', async ($, on) => {
  const clock = mock.clock(on, { now: 1_000 })
  const toasts = bigSession(on)
  await submit($, 'go')
  await runStep($)
  await clock.advance(HOUR + 60_000)
  await submit($, 'back')
  expect(toasts.length).toBe(1)
  expect(toasts[0]).toContain('Idle 61 min')
})

test("a subagent's requests do not keep the main cache warm", async ($, on) => {
  const clock = mock.clock(on, { now: 1_000 })
  const toasts = bigSession(on)
  await submit($, 'go')
  await clock.advance(HOUR)
  await runStep($, { agentId: 'a1' })
  await clock.advance(5 * 60_000)
  await submit($, 'back')
  expect(toasts.length).toBe(1)
})

test('over 150k tokens the status line suggests a fresh session, and clears below it', async ($, on) => {
  mock.clock(on, { now: 1_000 })
  let tokens = 200_000
  const statuses: (string | undefined)[] = []
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens, window: 1_000_000 }, rateLimits: [] } }) as never)
  on('ui.status', (_, e) => { statuses.push((e as { text?: string }).text); return { value: undefined } as never })
  on('prompt.submit', (_, e) => ({ text: e.text }))
  await submit($, 'go')
  tokens = 40_000
  await submit($, 'again')
  expect(statuses).toEqual(['context 200k: a fresh session is cheaper', undefined])
})
