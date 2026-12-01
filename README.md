# token-saver

A Claude Code mod that makes Claude read **text instead of pixels** and **maps instead of whole logs**, using free on-device tools on your Mac. Nothing is sent anywhere; no extra API calls.

## What it does

| When Claude… | token-saver gives it first | To get the original |
|---|---|---|
| Reads a screenshot or image (png, jpg, heic, webp) | The on-screen text with positions (Apple Vision OCR), the image size, and one small preview path | Read the same path again |
| Reads a log or saved tool output over ~12 KB (`.log .txt .out .json .jsonl`, `tool-results/`) | A one-page map: line count, outline with line numbers, unique error/warning lines, head and tail | Read it again, or Read with `offset`/`limit` |
| You send a prompt an hour or more after Claude's last request, in a session over 50k tokens | A toast: the prompt cache has lapsed, so this turn reloads the whole context and a fresh session may be cheaper | — |
| Context passes 150k tokens | A status-line note | — |

Small images (under ~400 tokens) and ranged reads pass straight through, and so do images on systems other than macOS. If a prep step fails, the raw read goes ahead. A file is prepped once: the next read of it gets the original, until the file changes.

**Need the real image first time** (layout bugs, colours)? Put `layout` in the screenshot's file name (`login-layout.png`) and it is read as-is. To turn image prep off for a whole session, start Claude Code with `TOKEN_SAVER_FULL_IMAGES=1`.

**See what it saves:** start Claude Code with `TOKEN_SAVER_DEBUG=1` and each prepped read adds a line to the transcript, for example `token-saver: screen.png: ~1,500 → ~230 tokens (+~455 if the preview is viewed); ~3,810 saved so far`. The numbers are estimates: images count width × height / 750 (at most ~1,600, as the API scales big images down), text counts 4 characters per token.

## Privacy

Everything runs on your Mac. OCR uses Apple's Vision framework on-device, and logs are mapped by a local Python script. token-saver makes no network connections, uploads nothing and makes no extra API calls; Claude reads the summary instead of the original, through the same Read tool it already uses. It collects no data and has no telemetry.

Summaries, previews and log maps are written to your user's temp folder (`$TMPDIR/shotprep/` and `$TMPDIR/fileprep/`). They hold the text of your screenshots and logs, are readable only by your macOS user, and are deleted after a day. Delete those folders at any time to clear them sooner.

## What it runs and writes

The hook (`hooks/register.ts`) only acts on Claude's Read tool calls, and only for images and long text files as described above. For those it runs one of the two bundled scripts and passes Claude the summary's path instead:

- `bin/shotprep` (bash) runs local macOS tools only: `sips` (image size and preview), `swiftc` (once, to compile the bundled `bin/ocr.swift` into `~/.cache/token-saver/ocr`), that compiled OCR helper (Apple Vision), `ffmpeg`/`ffprobe` (contact sheets and video frames, only for several images or a video), and `xcrun simctl` (only for `shotprep sim`).
- `bin/fileprep` (Python 3, standard library only) reads the file and writes its map.

Files it writes: the compiled OCR helper in `~/.cache/token-saver/`, and summaries, previews and maps under `$TMPDIR/shotprep/` and `$TMPDIR/fileprep/` (deleted after a day). It does not change your settings or permissions. Its other effects are a status-line note and a pop-up, both shown only in Claude Code.

token-saver is a Claude Code mod: it runs in Claude Code (terminal and desktop app) and does nothing in other Claude apps.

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

**Requires** macOS with the Xcode command line tools (`swiftc`, for the OCR helper compiled on first use into `~/.cache/token-saver/`, and `python3`, for log maps), plus `ffmpeg` for multi-image contact sheets and video. On other systems images are read whole as usual; log maps still work wherever `python3` is installed.

**Updating:** new versions are listed in [CHANGELOG.md](CHANGELOG.md). To get the latest, run:

```bash
claude plugin marketplace update token-saver
claude plugin update token-saver@token-saver
```

then restart Claude Code (or run `/reload-plugins`).

## The scripts on their own

`bin/shotprep [-o outdir] <image|video|folder|sim>…` writes `summary.md` plus at most two images (one 800px preview, or contact sheets) and prints the summary's path. `sim` captures the booted iOS simulator first. Each run gets its own folder under `$TMPDIR/shotprep/` (or `outdir`), and folders older than a day are removed. It exits 2 when it can't run (not macOS, or `swiftc` missing) and 3 when the image should be read whole (a single image under ~400 tokens, or `TOKEN_SAVER_FULL_IMAGES` set); `SHOTPREP_FORCE=1` preps small images anyway.

`bin/fileprep <file>` writes a one-page map to `$TMPDIR/fileprep/<path hash>-<name>.map.md` and prints its path. Maps older than a day are removed.

Both print a `token-saver-stats raw=… summary=…` line on stderr with their token estimates, which the hook shows under `TOKEN_SAVER_DEBUG=1`.

## Developing

```bash
claude plugin validate .   # manifest, hooks module and type check
claude plugin test .       # hook tests in tests/*.test.ts (no sign-in needed)
tests/scripts.sh           # bin/fileprep everywhere; bin/shotprep with real OCR on macOS
```

To try your working copy in a session, run `claude --plugin-dir .` from the repo. Loading it writes the editor types to `.claude-plugin/types/` (git-ignored), which `tsconfig.json` extends, so your editor and `npx tsc -p .` can type-check the hooks after that first load.

CI (`.github/workflows/ci.yml`) runs all three on every pull request and push to `main`: the hook tests on Linux and the scripts on Linux and macOS. Add a line to [CHANGELOG.md](CHANGELOG.md) for anything users will notice, and bump `version` in `.claude-plugin/plugin.json` when you release.

### Hand-copied install

If you keep a separate copy at `~/.claude/mods/token-saver/` (loaded with `CLAUDE_CODE_PLUGIN_DIRS` in `~/.claude/settings.json`) and use `shotprep`, `fileprep`, and `ocr` from `~/.local/bin/`, update both from a checkout on your Mac:

```bash
scripts/sync-local.sh
```

The script copies the checkout into `~/.claude/mods/token-saver/` and deletes files there that are no longer in the repo. It installs `shotprep`, `fileprep`, and `ocr.swift` into `~/.local/bin/`, and compiles `~/.local/bin/ocr` from `ocr.swift` when that source is newer (`swiftc`, from the Xcode command line tools). `shotprep` compiles its helper from the `ocr.swift` beside the script, so that file has to be installed next to it. It prints each path it copies, removes, or compiles. It does not read or write `~/.claude/settings.json`, and it exits without changing anything on systems other than macOS.

To drop the hand-copied plugin, remove `~/.claude/mods/token-saver` from `CLAUDE_CODE_PLUGIN_DIRS` yourself (the script will not edit settings), delete that folder, and install from the marketplace instead. At the prompt of a terminal Claude Code session:

```
/plugin install token-saver --marketplace resp76/token-saver
```

The `~/.local/bin` helpers are only for running the scripts outside Claude Code. The plugin runs the copies in its own `bin/`.

## Security

To report a vulnerability, see [SECURITY.md](SECURITY.md).

## License

MIT
