#!/bin/bash
# sync-local.sh — update the hand-copied macOS install from this checkout.
#   ~/.claude/mods/token-saver/   plugin tree (loaded via CLAUDE_CODE_PLUGIN_DIRS)
#   ~/.local/bin/shotprep         standalone scripts
#   ~/.local/bin/fileprep
#   ~/.local/bin/ocr.swift        shotprep compiles its helper from the .swift beside it
#   ~/.local/bin/ocr              that helper, compiled, for direct use
# Prints each path it copies, removes, or compiles. Idempotent.
# Does not read or write ~/.claude/settings.json. Refuses to run off macOS.
set -euo pipefail

if [[ "$(uname -s)" != Darwin ]]; then
  echo "sync-local: needs macOS (this updates the hand-copied install on your Mac)" >&2
  exit 1
fi

export LC_ALL=C
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEST="${HOME}/.claude/mods/token-saver"
BIN="${HOME}/.local/bin"

[[ -f "$ROOT/.claude-plugin/plugin.json" && -f "$ROOT/bin/shotprep" && -f "$ROOT/bin/fileprep" && -f "$ROOT/bin/ocr.swift" ]] || {
  echo "sync-local: $ROOT does not look like the token-saver checkout" >&2
  exit 1
}
# A copy onto the checkout itself, or the other way around, would delete the source.
case "$DEST" in
  "$ROOT"|"$ROOT"/*) echo "sync-local: refusing to sync $ROOT onto itself ($DEST)" >&2; exit 1 ;;
esac
case "$ROOT" in
  "$DEST"/*) echo "sync-local: refusing to sync $ROOT onto itself ($DEST)" >&2; exit 1 ;;
esac
if [[ -L "$DEST" ]]; then echo "sync-local: $DEST is a symlink; refusing" >&2; exit 1; fi
if [[ -e "$DEST" && ! -d "$DEST" ]]; then echo "sync-local: $DEST exists and is not a directory" >&2; exit 1; fi
# Check helper paths before copying anything, so a refusal leaves the install untouched.
for helper in shotprep fileprep ocr.swift ocr; do
  dst="$BIN/$helper"
  if [[ -L "$dst" ]]; then echo "sync-local: $dst is a symlink; refusing" >&2; exit 1; fi
  if [[ -e "$dst" && ! -f "$dst" ]]; then echo "sync-local: $dst exists and is not a file" >&2; exit 1; fi
done

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

# relative paths in the checkout, excluding .git and .DS_Store
(
  cd "$ROOT"
  find . \( -name .git -o -name .DS_Store \) -prune -o -print
) | sed 's|^\./||' | sed '/^\.$/d' | sort > "$tmp/src"

changed=0
mkdir -p "$DEST"
echo "sync-local: $ROOT/ -> $DEST/"
while IFS= read -r rel; do
  [[ -n "$rel" ]] || continue
  src="$ROOT/$rel"
  dst="$DEST/$rel"
  if [[ -d "$src" && ! -L "$src" ]]; then
    if [[ -L "$dst" ]] || [[ -e "$dst" && ! -d "$dst" ]]; then
      rm -rf "$dst"
      echo "removed $dst"
      changed=1
    fi
    if [[ ! -d "$dst" ]]; then
      mkdir -p "$dst"
      echo "created $dst/"
      changed=1
    fi
  elif [[ -f "$src" ]]; then
    mkdir -p "$(dirname "$dst")"
    if [[ -L "$dst" ]] || [[ -e "$dst" && ! -f "$dst" ]]; then
      rm -rf "$dst"
      echo "removed $dst"
      changed=1
    fi
    if [[ -f "$dst" && ! -L "$dst" ]] && cmp -s "$src" "$dst"; then
      if [[ -x "$src" && ! -x "$dst" ]]; then chmod +x "$dst"; echo "updated mode $dst"; changed=1
      elif [[ ! -x "$src" && -x "$dst" ]]; then chmod -x "$dst"; echo "updated mode $dst"; changed=1
      fi
    else
      cp -p "$src" "$dst"
      echo "copied $rel -> $dst"
      changed=1
    fi
  else
    echo "sync-local: skipping unsupported $src" >&2
    exit 1
  fi
done < "$tmp/src"

# files the checkout no longer has. Deepest paths first so a removed directory goes after its children.
(cd "$DEST" && find . -print) | sed 's|^\./||' | sed '/^\.$/d' | sort > "$tmp/dst"
comm -13 "$tmp/src" "$tmp/dst" | sort -r > "$tmp/extra"
while IFS= read -r rel; do
  [[ -n "$rel" ]] || continue
  target="$DEST/$rel"
  if [[ -e "$target" || -L "$target" ]]; then
    rm -rf "$target"
    echo "removed $target"
    changed=1
  fi
done < "$tmp/extra"
[[ "$changed" == 1 ]] || echo "  plugin tree unchanged"

install_helper() {
  local src="$1" dst="$2"
  if [[ -L "$dst" ]]; then echo "sync-local: $dst is a symlink; refusing" >&2; exit 1; fi
  if [[ -e "$dst" && ! -f "$dst" ]]; then echo "sync-local: $dst exists and is not a file" >&2; exit 1; fi
  if [[ -f "$dst" ]] && cmp -s "$src" "$dst"; then
    if [[ -x "$src" && ! -x "$dst" ]]; then chmod +x "$dst"; echo "updated mode $dst"
    elif [[ ! -x "$src" && -x "$dst" ]]; then chmod -x "$dst"; echo "updated mode $dst"
    else echo "unchanged $dst"; fi
  else
    cp -p "$src" "$dst"
    echo "copied $src -> $dst"
  fi
}

mkdir -p "$BIN"
echo "sync-local: helpers -> $BIN/"
install_helper "$ROOT/bin/shotprep" "$BIN/shotprep"
install_helper "$ROOT/bin/fileprep" "$BIN/fileprep"
install_helper "$ROOT/bin/ocr.swift" "$BIN/ocr.swift"

ocr="$BIN/ocr"
if [[ -L "$ocr" ]]; then echo "sync-local: $ocr is a symlink; refusing" >&2; exit 1; fi
if [[ -e "$ocr" && ! -f "$ocr" ]]; then echo "sync-local: $ocr exists and is not a file" >&2; exit 1; fi
if [[ -x "$ocr" && ! "$ROOT/bin/ocr.swift" -nt "$ocr" ]]; then
  echo "unchanged $ocr"
else
  command -v swiftc >/dev/null || { echo "sync-local: swiftc not found; cannot compile $ocr (install the Xcode command line tools)" >&2; exit 1; }
  swiftc -O "$ROOT/bin/ocr.swift" -o "$ocr" || { echo "sync-local: could not compile $ocr" >&2; exit 1; }
  chmod 755 "$ocr"
  echo "compiled $ROOT/bin/ocr.swift -> $ocr"
fi
