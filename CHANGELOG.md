# Changelog

## Unreleased

- `plugin.json` sets `icon` to `./.claude-plugin/icon.png` (the existing 1024×1024 PNG). The plugin directory reads that field; the SVG stays as the source. The marketplace entry has no `icon` field, because `claude plugin validate --strict` reports it as unknown there.
- `scripts/sync-local.sh` copies a checkout over the hand-installed copy at `~/.claude/mods/token-saver/` and installs `shotprep`, `fileprep`, `ocr.swift`, and a compiled `ocr` into `~/.local/bin/`. It does not touch `~/.claude/settings.json`.
- Added `.claude-plugin/icon.png`, a 1024×1024 PNG of the existing icon, for the Claude plugin directory, which needs a square PNG. The SVG stays as the source.
- Fixed: `shotprep sim` with no booted simulator exited silently with code 148. It now says "no booted iOS simulator to capture" and exits 1.
- Test for the 150k-token status-line note.
- Docs: README section on exactly what token-saver runs and writes, and a SECURITY.md with how to report a vulnerability (both for the Claude plugin directory).

## 0.2.0 (2026-11-30)

- Fixed: two screenshots read in the same second could share one summary, so Claude got the wrong image's text. Each run now has its own folder. ([#1](https://github.com/resp76/token-saver/pull/1))
- Fixed: two different logs with the same file name overwrote each other's map. Maps are now keyed by the full path. ([#1](https://github.com/resp76/token-saver/pull/1))
- Fixed: the "idle, context reloads cold" toast fired after long turns Claude ran on its own. Idle time now counts from Claude's last model request. ([#1](https://github.com/resp76/token-saver/pull/1))
- Summaries and maps in `$TMPDIR` are deleted after a day.
- Faster: small images skip OCR entirely, and images on systems other than macOS go straight to the raw read without starting a prep.
- A screenshot saved over the same path is prepped again instead of being read raw.
- New: `TOKEN_SAVER_DEBUG=1` logs the estimated tokens saved by each read.
- Docs: README Privacy, Updating and Developing sections, script exit codes and output locations, and this changelog. CI runs the hook tests and the scripts on Linux and macOS.

## 0.1.0 (2026-11-29)

- First release: screenshots read as on-device OCR text plus one small preview, long logs as one-page maps, an idle toast and a big-context status note.
