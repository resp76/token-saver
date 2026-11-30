import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

const IMG = '/tmp/token-saver-test/screen.png'
const LOG = '/tmp/token-saver-test/build.log'
const SUMMARY = '/tmp/shotprep/x/summary.md'
const MAP = '/tmp/fileprep/abc-build.log.map.md'
const STATS = 'token-saver-stats raw=1500 summary=230 preview=455\n'

type World = {
  sysname?: string // what $.session.machine() reports (Darwin unless given)
  exitCode?: number // what the prep scripts exit with (0 unless given)
  files?: Record<string, { size: number; mtimeMs?: number }> // what $.fs.stat finds
}

// stands for the engine: the files on disk, the machine, the prep scripts and the Read tool itself
function world(on: On, w: World = {}) {
  const files = w.files ?? { [IMG]: { size: 900_000 }, [LOG]: { size: 50_000 } }
  const seen: string[] = [] // the paths the Read tool really read
  const ran: string[][] = [] // the prep scripts run
  const logs: string[] = [] // $.ui.log lines
  on('session.machine', () => ({ value: { sysname: w.sysname ?? 'Darwin', release: '25', machine: 'arm64', packageManagers: [], runtimes: [] } }) as never)
  on('fs.stat', (_, e) => {
    const f = files[e.path]
    if (!f) throw new Error(`ENOENT: ${e.path}`)
    return { value: { kind: 'file', size: f.size, mtimeMs: f.mtimeMs ?? 1, isLink: false } } as never
  })
  on('process.run', (_, e) => {
    ran.push([...e.argv])
    const out = e.argv[0]!.endsWith('/shotprep') ? SUMMARY : MAP
    return { value: { exitCode: w.exitCode ?? 0, stdout: `${out}\n`, stderr: STATS } } as never
  })
  on('ui.log', (_, e) => { logs.push(e.text); return { value: undefined } as never })
  on('tool.call', { tool: 'Read' }, (_, e) => {
    seen.push(e.file_path)
    return { result: { type: 'text', file: { filePath: e.file_path, content: 'x', numLines: 1, startLine: 1, totalLines: 1 } } } as never
  })
  return { seen, ran, logs, files }
}

test('image read goes to the OCR summary first, the raw image on a second read', async ($, on) => {
  const { seen, ran } = world(on)
  await $.tool.call({ tool: 'Read', file_path: IMG })
  await $.tool.call({ tool: 'Read', file_path: IMG })
  expect(seen).toEqual([SUMMARY, IMG])
  expect(ran.length).toBe(1)
  expect(ran[0]?.[0]?.endsWith('/bin/shotprep')).toBe(true)
  expect(ran[0]?.[1]).toBe(IMG)
})

test('a new screenshot saved over the same path is prepped again', async ($, on) => {
  const { seen, ran, files } = world(on)
  await $.tool.call({ tool: 'Read', file_path: IMG })
  files[IMG] = { size: 900_000, mtimeMs: 2 }
  await $.tool.call({ tool: 'Read', file_path: IMG })
  expect(seen).toEqual([SUMMARY, SUMMARY])
  expect(ran.length).toBe(2)
})

test('a screenshot named for layout goes straight to the real image', async ($, on) => {
  const { seen, ran } = world(on)
  const layout = '/tmp/token-saver-test/login-Layout-bug.png'
  await $.tool.call({ tool: 'Read', file_path: layout })
  expect(seen).toEqual([layout])
  expect(ran.length).toBe(0)
})

test('off macOS, images are read whole without running shotprep', async ($, on) => {
  const { seen, ran } = world(on, { sysname: 'Linux' })
  await $.tool.call({ tool: 'Read', file_path: IMG })
  expect(seen).toEqual([IMG])
  expect(ran.length).toBe(0)
})

test('a long log goes to the fileprep map first, the raw log on a second read', async ($, on) => {
  const { seen, ran } = world(on)
  await $.tool.call({ tool: 'Read', file_path: LOG })
  await $.tool.call({ tool: 'Read', file_path: LOG })
  expect(seen).toEqual([MAP, LOG])
  expect(ran.length).toBe(1)
  expect(ran[0]?.[0]?.endsWith('/bin/fileprep')).toBe(true)
})

test('a log under 12 KB, a missing file and ranged reads pass through untouched', async ($, on) => {
  const small = '/tmp/token-saver-test/small.json'
  const missing = '/tmp/token-saver-test/missing.log'
  const { seen, ran } = world(on, { files: { [small]: { size: 11_999 }, [IMG]: { size: 900_000 } } })
  await $.tool.call({ tool: 'Read', file_path: small })
  await $.tool.call({ tool: 'Read', file_path: missing })
  await $.tool.call({ tool: 'Read', file_path: IMG, offset: 1, limit: 5 })
  expect(seen).toEqual([small, missing, IMG])
  expect(ran.length).toBe(0)
})

test('when prep fails, the raw file is read', async ($, on) => {
  const { seen, ran } = world(on, { exitCode: 2 })
  await $.tool.call({ tool: 'Read', file_path: IMG })
  await $.tool.call({ tool: 'Read', file_path: LOG })
  expect(seen).toEqual([IMG, LOG])
  expect(ran.length).toBe(2)
})

test('TOKEN_SAVER_DEBUG logs what each read saved', async ($, on) => {
  mock.env(on, { TOKEN_SAVER_DEBUG: '1' })
  const { logs } = world(on)
  await $.tool.call({ tool: 'Read', file_path: IMG })
  await $.tool.call({ tool: 'Read', file_path: LOG })
  expect(logs).toEqual([
    `token-saver: ${IMG}: ~1,500 → ~230 tokens (+~455 if the preview is viewed); ~1,270 saved so far`,
    `token-saver: ${LOG}: ~1,500 → ~230 tokens (+~455 if the preview is viewed); ~2,540 saved so far`,
  ])
})

test('without TOKEN_SAVER_DEBUG nothing is logged', async ($, on) => {
  mock.env(on, {})
  const { logs } = world(on)
  await $.tool.call({ tool: 'Read', file_path: IMG })
  expect(logs).toEqual([])
})
