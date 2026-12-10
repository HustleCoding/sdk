// Copy may include customer-controlled merge-field values and server/MCP-authored
// config, so it is untrusted. Merge values are HTML-escaped at substitution and
// RichText sanitizes with a DOMPurify allowlist, covering default steps/offers,
// recipes, and custom components using the exported RichText. Server render
// emits no HTML.

import { useMemo, useSyncExternalStore } from 'react'
import { cn } from '../core/utils'
import { sanitizeHtml } from './sanitize-html'

type RichTextTag = 'p' | 'div' | 'span'

interface RichTextProps {
  html: string | undefined | null
  as?: RichTextTag
  className?: string
}

const noopSubscribe = () => () => {}

// false on the server and during hydration, true after
function useIsClient(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  )
}

export function RichText({ html, as = 'p', className }: RichTextProps) {
  const isClient = useIsClient()
  const sanitizedHtml = useMemo(() => (isClient && html ? sanitizeHtml(html) : ''), [html, isClient])

  if (!html) return null
  const Tag = as
  return (
    <Tag
      // The SDK's scoped reset intentionally neutralizes bare HTML elements
      // so host-app styles cannot leak into the flow. This class opts authored
      // content back into the semantic prose rules in cancel-flow.css.
      className={cn('ck-rich-text', className)}
      // biome-ignore lint/security/noDangerouslySetInnerHtml: see file-level comment
      dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
    />
  )
}
