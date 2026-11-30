# token-saver

A Claude Code mod that makes Claude read **text instead of pixels** and **maps instead of whole logs**, using free on-device tools on your Mac. Nothing is sent anywhere; no extra API calls.

## What it does

| When Claude… | token-saver gives it first | To get the original |
|---|---|---|
| Reads a screenshot or image (png, jpg, heic, webp) | The on-screen text with positions (Apple Vision OCR), the image size, and one small preview path | Read the same path again |
| Reads a log or saved tool output over ~12 KB (`.log .txt .out .json .jsonl`, `tool-results/`) | A one-page map: line count, outline with line numbers, unique error/warning lines, head and tail | Read it again, or Read with `offset`/`limit` |
| You return after an hour or more to a big session | A toast: the next turn reloads the whole context, so a fresh session may be cheaper | — |
| Context passes 150k tokens | A status-line note | — |

Small images (under ~400 tokens) and ranged reads pass straight through, and so do images on systems other than macOS. If a prep step fails, the raw read goes ahead. A file is prepped once: the next read of it gets the original, until the file changes.

**Need the real image first time** (layout bugs, colours)? Put `layout` in the screenshot's file name (`login-layout.png`) and it is read as-is. To turn image prep off for a whole session, start Claude Code with `TOKEN_SAVER_FULL_IMAGES=1`.

**See what it saves:** start Claude Code with `TOKEN_SAVER_DEBUG=1` and each prepped read adds a line to the transcript, for example `token-saver: screen.png: ~1,500 → ~230 tokens (+~455 if the preview is viewed); ~3,810 saved so far`. The numbers are estimates: images count width × height / 750 (at most ~1,600, as the API scales big images down), text counts 4 characters per token.

## Privacy

Everything runs on your Mac. OCR uses Apple's Vision framework on-device, and logs are mapped by a local Python script. Nothing is uploaded and no extra API calls are made; Claude reads the summary instead of the original, through the same Read tool it already uses.

Summaries, previews and log maps are written to your user's temp folder (`$TMPDIR/shotprep/` and `$TMPDIR/fileprep/`). They hold the text of your screenshots and logs, are readable only by your macOS user, and are deleted after a day. Delete those folders at any time to clear them sooner.

## Measured on real sessions

Estimates from one user's 30 days of transcripts (image tokens ≈ width × height / 750):

| Read | Before | After (text only) | After (text + preview) |
|---|---|---|---|
| Text-heavy iPhone simulator screen | ~1,500 | ~230 | ~625 |
| Near-blank simulator screen | ~1,500 | ~60 | ~455 |
| 4 simulator screens | ~6,000 | ~110 | ~1,430 (one contact sheet) |
| 365-line saved tool output | ~8,560 | — | ~2,200 (map + the 40 lines needed) |

Text-only misses layout, colour and drawn (non-text) content: re-read the image when those matter.

## Install

At the prompt of a terminal Claude Code session:

```
/plugin install token-saver --marketplace resp76/token-saver
```

Answer `y` to add the marketplace, then pick a scope (user scope loads it in every session). From a shell:

```bash
claude plugin install token-saver --marketplace resp76/token-saver
```

In the desktop app: click **+** next to the prompt box, then **Plugins**, **Add marketplace** with `resp76/token-saver`, then **Add plugin**.

**Requires** macOS with the Xcode command line tools (`swiftc`, for the OCR helper compiled on first use into `~/.cache/token-saver/`), plus `ffmpeg` for multi-image contact sheets and video. On other systems the prep steps fail and every read goes through unchanged.

## The scripts on their own

`bin/shotprep <image|video|folder|sim>…` writes `summary.md` plus at most two images (one 800px preview, or contact sheets). `sim` captures the booted iOS simulator first.
`bin/fileprep <file>` writes a one-page map and prints its path.

## Developing

```bash
claude plugin validate .   # manifest, hooks module and type check
claude plugin test .       # hook tests in tests/*.test.ts (no sign-in needed)
tests/scripts.sh           # bin/fileprep everywhere; bin/shotprep with real OCR on macOS
```

To try your working copy in a session, run `claude --plugin-dir .` from the repo. Loading it writes the editor types to `.claude-plugin/types/` (git-ignored), which `tsconfig.json` extends, so your editor and `npx tsc -p .` can type-check the hooks after that first load.

CI (`.github/workflows/ci.yml`) runs all three on every pull request: the hook tests on Linux and the scripts on Linux and macOS.

## License

MIT
