import type { Lang } from '../config/languages';

export interface SearchHit {
  entityType: string;
  entityId: string;
  lang: Lang;
  slug: string;
  url: string;
  title: string;
  snippet: string;
}

/**
 * Cloudflare D1 enforces a hard 50-byte limit on LIKE/GLOB patterns.
 * Kannada UTF-8 characters are 3 bytes each, so we safely cap at maxBytes (default 46, leaving room for %...%).
 */
export function truncateUtf8Bytes(input: string, maxBytes = 46): string {
  const enc = new TextEncoder();
  let out = '';
  let used = 0;
  for (const ch of input) {
    const len = enc.encode(ch).byteLength;
    if (used + len > maxBytes) break;
    out += ch;
    used += len;
  }
  return out;
}

export function sanitizeFtsQuery(raw: string): string {
  const tokens = raw
    .trim()
    .replace(/["'*():^~]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 0)
    .slice(0, 8);
  if (tokens.length === 0) return '';
  return tokens.map((t) => `"${t}"*`).join(' ');
}

export async function searchContent(
  db: D1Database,
  rawQuery: string,
  lang: Lang,
  limit = 10,
): Promise<SearchHit[]> {
  const trimmed = rawQuery.trim();
  if (!trimmed) return [];

  const ftsQuery = sanitizeFtsQuery(trimmed);
  if (ftsQuery) {
    try {
      const { results } = await db
        .prepare(
          `SELECT entity_type, entity_id, lang, slug, url, title,
                  snippet(search_index, 6, '<mark>', '</mark>', '…', 20) AS snippet
           FROM search_index
           WHERE lang = ? AND search_index MATCH ?
           ORDER BY bm25(search_index)
           LIMIT ?`,
        )
        .bind(lang, ftsQuery, limit)
        .all<Record<string, unknown>>();

      if (results && results.length > 0) {
        return results.map((r) => ({
          entityType: String(r.entity_type),
          entityId: String(r.entity_id),
          lang,
          slug: String(r.slug),
          url: String(r.url),
          title: String(r.title),
          snippet: String(r.snippet ?? ''),
        }));
      }
    } catch {
      // Fall through to LIKE fallback
    }
  }

  // Kannada agglutinated suffix fallback (respects D1 50-byte LIKE pattern limit)
  const safeLike = `%${truncateUtf8Bytes(trimmed, 46)}%`;
  const { results } = await db
    .prepare(
      `SELECT entity_type, entity_id, lang, slug, url, title, substr(body, 1, 160) AS snippet
       FROM search_index
       WHERE lang = ? AND (title LIKE ? OR body LIKE ?)
       LIMIT ?`,
    )
    .bind(lang, safeLike, safeLike, limit)
    .all<Record<string, unknown>>();

  return (results ?? []).map((r) => ({
    entityType: String(r.entity_type),
    entityId: String(r.entity_id),
    lang,
    slug: String(r.slug),
    url: String(r.url),
    title: String(r.title),
    snippet: String(r.snippet ?? ''),
  }));
}
