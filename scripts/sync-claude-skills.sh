#!/bin/sh
set -eu

cd "$(dirname "$0")/.."
mkdir -p .claude/skills

for skill in skills/*/; do
    [ -d "$skill" ] || continue
    name=${skill#skills/}
    name=${name%/}
    [ "$name" = pdf ] && continue

    link=".claude/skills/$name"
    target="../../skills/$name"

    if [ -L "$link" ]; then
        [ "$(readlink "$link")" = "$target" ] && continue
        rm "$link"
    elif [ -e "$link" ]; then
        printf 'Cannot replace existing file or directory: %s\n' "$link" >&2
        exit 1
    fi

    ln -s "$target" "$link"
done
