/**
 * Validates a post-login return path. Only same-origin absolute paths are
 * allowed, so a crafted `?next=` cannot send someone to another site.
 */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) return '/'
  if (next === '/login' || next.startsWith('/login?')) return '/'
  return next
}
