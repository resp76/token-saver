import type { Register } from 'claude-code'

const IMAGE = /\.(png|jpe?g|heic|webp)$/i
const FULL_IMAGE = /layout[^/]*$/i // layout screenshots need pixels, not OCR text
const LOG = /(\/tool-results\/|\.(log|txt|out|json|jsonl)$)/i
const LOG_MIN_BYTES = 12_000 // ~3k tokens; smaller files are cheaper read whole
const BIG_CONTEXT = 150_000
const COLD_AFTER_MS = 60 * 60_000 // prompt cache lapses after ~1h idle

// ponytail: per-load memory; a reload forgets which paths were already prepped (worst case: one extra summary)
const prepped = new Set<string>()
let ctxTokens = 0
// when the main conversation last sent a model request: the prompt cache's lifetime counts from there,
// so a long turn Claude ran on its own keeps the cache warm even with no prompt from the person
let lastActive: number | undefined

export const register: Register = on => {
  on('tool.call', { tool: 'Read' }, async ($, e, next) => {
    const path = e.file_path
    // second Read of the same path, or a ranged read, goes to the raw file
    if (prepped.has(path) || e.offset !== undefined || e.limit !== undefined) return next(e)
    const isImage = IMAGE.test(path)
    if (isImage && FULL_IMAGE.test(path)) return next(e)
    if (!isImage && !LOG.test(path)) return next(e)
    if (!isImage) {
      const st = await $.fs.stat(path).catch(() => undefined)
      if (!st || st.size < LOG_MIN_BYTES) return next(e)
    }
    const bin = `${$.plugin.root}/bin/`
    const argv = isImage ? [bin + 'shotprep', path] : [bin + 'fileprep', path]
    const run = await $.process.run(argv, { timeoutMs: 90_000 }).catch(() => undefined)
    const summary = run?.exitCode === 0 ? run.stdout.trim().split('\n').pop() : undefined
    if (!summary) return next(e) // prep failed: fall back to the raw read
    prepped.add(path)
    const ran = await next({ ...e, file_path: summary })
    if (ran.deny !== undefined || ran.isError) return next(e)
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
