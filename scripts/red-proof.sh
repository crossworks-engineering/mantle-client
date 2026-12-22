#!/usr/bin/env bash
# One-off proof, not for main: puts one fault in the tree.
set -euo pipefail
new=client/web/components/planted.tsx
case "$1" in
  control) ;;
  type-package)
    echo "export const planted: number = 'text';" >>packages/web-ui/src/ui-prefs.ts ;;
  type-web)
    echo "export const planted: number = 'text';" >>client/web/lib/apps-screen.ts ;;
  own-rule) # eslint-rules/house-style.mjs, require-noopener
    printf '%s\n' "export function Planted() {" "  return (" "    <a href=\"https://example.com\" target=\"_blank\">" "      text" "    </a>" "  );" "}" >$new ;;
  ts-rule) # @typescript-eslint/no-explicit-any
    echo "export const planted = (x: any) => x;" >>client/web/lib/apps-screen.ts ;;
  hook-rule) # react-hooks/rules-of-hooks
    printf '%s\n' "import { useState } from 'react';" "" "export function Planted({ on }: { on: boolean }) {" \
      "  if (on) useState(0);" "  return null;" "}" >$new ;;
  format)
    echo 'export const planted  = "text"' >>client/web/lib/apps-screen.ts ;;
  *) echo "no such case: $1" >&2; exit 2 ;;
esac
git add -A -N .
git --no-pager diff
