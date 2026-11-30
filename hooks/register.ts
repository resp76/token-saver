import type { Register } from 'claude-code'

const IMAGE = /\.(png|jpe?g|heic|webp)$/i
const FULL_IMAGE = /layout[^/]*$/i // layout screenshots need pixels, not OCR text
const LOG = /(\/tool-results\/|\.(log|txt|out|json|jsonl)$)/i
const LOG_MIN_BYTES = 12_000 // ~3k tokens; smaller files are cheaper read whole
const BIG_CONTEXT = 150_000
const COLD_AFTER_MS = 60 * 60_000 // prompt cache lapses after ~1h idle

// ponytail: per-load memory; a reload forgets which files were already prepped (worst case: one extra summary)
// keyed by path + modification time, so a new screenshot saved over the same path is prepped again
const prepped = new Set<string>()
let ctxTokens = 0
// when the main conversation last sent a model request: the prompt cache's lifetime counts from there,
// so a long turn Claude ran on its own keeps the cache warm even with no prompt from the person
let lastActive: number | undefined
let isMac: Promise<boolean> | undefined // Apple Vision OCR exists only on macOS
let savedTotal = 0 // TOKEN_SAVER_DEBUG: tokens saved this load, by the scripts' own estimates

// the scripts print "token-saver-stats raw=N summary=N preview=N" (token estimates) on stderr
function stats(stderr: string) {
  const m = /token-saver-stats raw=(\d+) summary=(\d+)(?: preview=(\d+))?/.exec(stderr)
  return m ? { raw: +m[1]!, summary: +m[2]!, preview: m[3] === undefined ? undefined : +m[3] } : undefined
}
const fmt = (n: number) => `~${n.toLocaleString('en-US')}`

export const register: Register = on => {
  on('tool.call', { tool: 'Read' }, async ($, e, next) => {
    const path = e.file_path
    // a ranged read goes to the raw file
    if (e.offset !== undefined || e.limit !== undefined) return next(e)
    const isImage = IMAGE.test(path)
    if (isImage && FULL_IMAGE.test(path)) return next(e)
    if (!isImage && !LOG.test(path)) return next(e)
    if (isImage) {
      isMac ??= $.session.machine().then(m => m.sysname === 'Darwin', () => false)
      if (!(await isMac)) return next(e) // no OCR here: don't spawn a prep that can only fail
    }
    const st = await $.fs.stat(path).catch(() => undefined)
    if (!st || (!isImage && st.size < LOG_MIN_BYTES)) return next(e)
    const key = `${path}@${st.mtimeMs}`
    if (prepped.has(key)) return next(e) // second Read of the same file goes to the raw file
    const bin = `${$.plugin.root}/bin/`
    const argv = isImage ? [bin + 'shotprep', path] : [bin + 'fileprep', path]
    const run = await $.process.run(argv, { timeoutMs: 90_000 }).catch(() => undefined)
    const summary = run?.exitCode === 0 ? run.stdout.trim().split('\n').pop() : undefined
    if (!summary) return next(e) // prep failed or not worth it: fall back to the raw read
    prepped.add(key)
    const ran = await next({ ...e, file_path: summary })
    if (ran.deny !== undefined || ran.isError) return next(e)
    if (await $.env.get('TOKEN_SAVER_DEBUG').catch(() => undefined)) {
      const s = stats(run!.stderr)
      if (s) {
        savedTotal += Math.max(0, s.raw - s.summary)
        const preview = s.preview ? ` (+${fmt(s.preview)} if the preview is viewed)` : ''
        $.ui.log(`token-saver: ${path}: ${fmt(s.raw)} → ${fmt(s.summary)} tokens${preview}; ${fmt(savedTotal)} saved so far`, { to: 'transcript' })
      }
    }
    return {
      ...ran,
      context: [
        ...(ran.context ?? []),
        `token-saver: this is a local summary of ${path} (${isImage ? 'Apple Vision OCR + small preview' : 'outline map'}). Read ${path} again to get the raw ${isImage ? 'image' : 'file'}${isImage ? '' : ', or Read it with offset/limit for the lines you need'}.`,
      ],
    }
  })

  on('turn.step', async function* ($, e, next) {
    if (e.agentId === undefined) lastActive = await $.clock.now() // a subagent's requests use its own cache
    return yield* next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    const now = await $.clock.now()
    const idle = lastActive === undefined ? 0 : now - lastActive
    lastActive = now
    const u = await $.session.usage().catch(() => undefined)
    ctxTokens = u?.context.tokens ?? ctxTokens
    $.ui.status(ctxTokens > BIG_CONTEXT ? `context ${Math.round(ctxTokens / 1000)}k: a fresh session is cheaper` : undefined)
    if (idle > COLD_AFTER_MS && ctxTokens > 50_000)
      $.ui.toast(`Idle ${Math.round(idle / 60_000)} min: this turn reloads ~${Math.round(ctxTokens / 1000)}k tokens of context. New task? Start a fresh session.`)
    return next(e)
  })
}
