import { expect, test } from 'claude-code/testing'

const IMG = '/tmp/token-saver-test/screen.png'
const SMALL = '/tmp/token-saver-test/missing.json'

test('image read goes to the OCR summary first, the raw image on a second read', async ($, on) => {
  const seen: string[] = []
  const ran: string[][] = []
  on('process.run', (_, e) => { ran.push([...e.argv]); return { value: { exitCode: 0, stdout: '/tmp/shotprep/x/summary.md\n', stderr: '' } } as never })
  on('tool.call', { tool: 'Read' }, (_, e) => {
    seen.push(e.file_path)
    return { result: { type: 'text', file: { filePath: e.file_path, content: 'x', numLines: 1, startLine: 1, totalLines: 1 } } } as never
  })
  await $.tool.call({ tool: 'Read', file_path: IMG })
  await $.tool.call({ tool: 'Read', file_path: IMG })
  expect(seen[0]?.endsWith('/summary.md')).toBe(true)
  expect(seen[1]).toBe(IMG)
  expect(ran.length).toBe(1)
  expect(ran[0]?.[0]?.endsWith('/bin/shotprep')).toBe(true)
  expect(ran[0]?.[1]).toBe(IMG)
})

test('a screenshot named for layout goes straight to the real image', async ($, on) => {
  const seen: string[] = []
  const ran: string[][] = []
  on('process.run', (_, e) => { ran.push([...e.argv]); return { value: { exitCode: 0, stdout: '/tmp/shotprep/x/summary.md\n', stderr: '' } } as never })
  on('tool.call', { tool: 'Read' }, (_, e) => {
    seen.push(e.file_path)
    return { result: { type: 'text', file: { filePath: e.file_path, content: 'x', numLines: 1, startLine: 1, totalLines: 1 } } } as never
  })
  const layout = '/tmp/token-saver-test/login-Layout-bug.png'
  await $.tool.call({ tool: 'Read', file_path: layout })
  expect(seen).toEqual([layout])
  expect(ran.length).toBe(0)
})

test('small or ranged reads pass through untouched', async ($, on) => {
  const seen: string[] = []
  on('tool.call', { tool: 'Read' }, (_, e) => {
    seen.push(e.file_path)
    return { result: { type: 'text', file: { filePath: e.file_path, content: 'x', numLines: 1, startLine: 1, totalLines: 1 } } } as never
  })
  await $.tool.call({ tool: 'Read', file_path: SMALL })
  await $.tool.call({ tool: 'Read', file_path: IMG, offset: 1, limit: 5 })
  expect(seen).toEqual([SMALL, IMG])
})
