const DANGEROUS_TAG_BLOCKS = /<(script|style|iframe|object|embed|svg|math|form|input|button)[^>]*>[\s\S]*?<\/\1>/gi;
const DANGEROUS_SELF_CLOSING = /<(script|style|iframe|object|embed|svg|math|form|input|button|meta|link|base)[^>]*\/?>/gi;
const EVENT_HANDLERS = /\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;
const JAVASCRIPT_URLS = /(href|src)\s*=\s*(["'])\s*(?:javascript|vbscript|data:text\/html):[^"']*\2/gi;

export function sanitizeHtml(dirty: string): string {
  return dirty
    .replace(DANGEROUS_TAG_BLOCKS, '')
    .replace(DANGEROUS_SELF_CLOSING, '')
    .replace(EVENT_HANDLERS, '')
    .replace(JAVASCRIPT_URLS, '$1=$2#$2')
    .trim();
}
