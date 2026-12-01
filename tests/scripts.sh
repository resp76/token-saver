#!/bin/bash
# tests/scripts.sh — checks bin/fileprep everywhere and bin/shotprep on macOS (real Apple Vision OCR + sips).
# Run from the repo root: tests/scripts.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
D="$(mktemp -d)"; trap 'rm -rf "$D"' EXIT
export TMPDIR="$D/tmp/"; mkdir -p "$TMPDIR"
fail() { echo "FAIL: $*" >&2; exit 1; }

# fileprep: two different logs with the same name, prepped in parallel, get separate correct maps
mkdir -p "$D/a" "$D/b"
seq 1 3000 | sed 's/^/alpha /' > "$D/a/output.log"; seq 1 3000 | sed 's/^/bravo /' > "$D/b/output.log"
"$ROOT/bin/fileprep" "$D/a/output.log" > "$D/m1" 2> "$D/e1" & "$ROOT/bin/fileprep" "$D/b/output.log" > "$D/m2" 2> "$D/e2" & wait
m1=$(cat "$D/m1"); m2=$(cat "$D/m2")
[[ "$m1" != "$m2" ]] || fail "fileprep: both logs got the same map $m1"
grep -q alpha "$m1" && ! grep -q bravo "$m1" || fail "fileprep: map 1 has the wrong log"
grep -q bravo "$m2" && ! grep -q alpha "$m2" || fail "fileprep: map 2 has the wrong log"
grep -q '^token-saver-stats raw=[0-9]* summary=[0-9]*$' "$D/e1" || fail "fileprep: no stats line"
echo "ok   fileprep: same-named logs get separate maps, stats line printed"

if [[ "$(uname -s)" != Darwin ]]; then
  set +e; "$ROOT/bin/shotprep" "$D/a/output.log" 2>/dev/null; code=$?; set -e
  [[ $code == 2 ]] || fail "shotprep off macOS: exit $code, want 2"
  echo "ok   shotprep: refuses off macOS (exit 2); OCR checks need macOS"
  home=$(mktemp -d)
  set +e; out=$(HOME="$home" "$ROOT/scripts/sync-local.sh" 2>&1); code=$?; set -e
  [[ $code -ne 0 ]] || fail "sync-local off macOS: exit 0 ($out)"
  [[ ! -e "$home/.claude/settings.json" && ! -e "$home/.claude/mods/token-saver" ]] || fail "sync-local wrote under $home off macOS"
  grep -q macOS <<<"$out" || fail "sync-local off macOS message: $out"
  echo "ok   sync-local: refuses off macOS"; exit 0
fi

# shotprep on macOS: real OCR, 800px preview, parallel runs kept apart, small images skipped, old runs removed
swiftc -O "$ROOT/tests/text-image.swift" -o "$D/text-image" 2>/dev/null
"$D/text-image" "$D/one.png" PINEAPPLE; "$D/text-image" "$D/two.png" ZEPPELIN
"$ROOT/bin/shotprep" "$D/one.png" > "$D/r1" 2> "$D/s1" & "$ROOT/bin/shotprep" "$D/two.png" > "$D/r2" 2> "$D/s2" & wait
r1=$(cat "$D/r1"); r2=$(cat "$D/r2")
[[ "$(dirname "$r1")" != "$(dirname "$r2")" ]] || fail "shotprep: parallel runs shared $(dirname "$r1")"
grep -q PINEAPPLE "$r1" && ! grep -q ZEPPELIN "$r1" || fail "shotprep: summary 1 has the wrong text: $(cat "$r1")"
grep -q ZEPPELIN "$r2" && ! grep -q PINEAPPLE "$r2" || fail "shotprep: summary 2 has the wrong text: $(cat "$r2")"
grep -q 'view-1.png (800 500 )' "$r1" || fail "shotprep: preview is not 800x500: $(grep view- "$r1")"
grep -q '^token-saver-stats raw=1600 summary=[0-9]* preview=533$' "$D/s1" || fail "shotprep: stats line: $(cat "$D/s1")"
echo "ok   shotprep: real OCR text, 800px preview, parallel runs in separate folders, stats line"
sips -Z 200 "$D/one.png" --out "$D/small.png" >/dev/null
set +e; "$ROOT/bin/shotprep" "$D/small.png" 2>/dev/null; code=$?; set -e
[[ $code == 3 ]] || fail "shotprep: small image exit $code, want 3"
echo "ok   shotprep: small image skipped (exit 3)"
mkdir "$TMPDIR/shotprep/old"; touch -t 202001010000 "$TMPDIR/shotprep/old"
"$ROOT/bin/shotprep" "$D/one.png" >/dev/null 2>&1
[[ ! -e "$TMPDIR/shotprep/old" ]] || fail "shotprep: day-old run folder not removed"
echo "ok   shotprep: run folders older than a day removed"
