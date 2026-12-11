import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../env';
import { parseLang } from '../lib/i18n/t';
import { AI_LIMITS, AI_MODELS } from '../config/models';
import { SITE_CONFIG } from '../config/site';
import { redact } from '../lib/log';
import { searchContent, type SearchHit } from '../lib/search';
import {
  type CanonicalEvent,
  type CanonicalNotice,
  type UpcomingEventRecord,
  buildUpcomingEventsListResponse,
  detectRequestedContentType,
  filterLinksByContentType,
  getEventTemporalStatus,
  isEventCancelBannerActive,
  isEventCancelled,
  isEventWithdrawn,
  isNoticeActiveNow,
  isNoticePubliclyArchived,
  isUpcomingEventsListQuery,
  normalizeTitleForMatch,
  rankCanonicalCandidates,
} from '../lib/visibility';
import {
  detectPolicyReply,
  isClearlyOffTopic,
  isPromptInjection,
  stripUnverifiedContacts,
} from '../lib/ai/guardrails';
import { matchZeroNeuronShortcut } from '../lib/ai/contact-router';

export const chatRoutes = new Hono<{ Bindings: Env }>();

const DEFAULT_INSTAGRAM_URL = 'https://www.instagram.com/jnanavahini_pu_college_koppa/';
const DEFAULT_INSTAGRAM_HANDLE = '@jnanavahini_pu_college_koppa';
const DEFAULT_LANDLINE = '+91 8265 221234';

const HistoryItemSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().trim().min(1).max(1500),
});

const ChatSchema = z.object({
  message: z.string().trim().min(1, 'Please enter a question.').max(1500, 'Please keep your message under 1,500 characters or ask one question at a time.'),
  lang: z.enum(['en', 'kn']).default('en'),
  history: z.array(HistoryItemSchema).max(8).optional().default([]),
});

// Lightweight per-IP sliding window rate limiter (12 requests / 60s)
const ipWindows = new Map<string, number[]>();
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 12;

function isRateLimited(ip: string | undefined): boolean {
  if (!ip) return false;
  const now = Date.now();
  const prev = (ipWindows.get(ip) ?? []).filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
  if (prev.length >= RATE_LIMIT_MAX) {
    ipWindows.set(ip, prev);
    return true;
  }
  prev.push(now);
  ipWindows.set(ip, prev);
  if (ipWindows.size > 500) {
    for (const [k, v] of ipWindows) {
      const last = v[v.length - 1];
      if (last === undefined || now - last >= RATE_LIMIT_WINDOW_MS) ipWindows.delete(k);
    }
  }
  return false;
}

function todayIst(): string {
  const now = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  return now.toISOString().slice(0, 10);
}

function shiftDaysIso(daysDelta: number): string {
  const now = new Date(Date.now() + 5.5 * 60 * 60 * 1000 + daysDelta * 86_400_000);
  return now.toISOString().slice(0, 10);
}

function formatEventDateTime(startsAt: string, endsAt?: string | null): string {
  if (!startsAt) return '';
  const datePart = startsAt.slice(0, 10);
  const timeMatch = startsAt.match(/T(\d{2}):(\d{2})/);
  if (!timeMatch) return datePart;
  const h = Number(timeMatch[1]);
  const m = timeMatch[2];
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  let out = `${datePart} at ${h12}:${m} ${suffix}`;
  const endMatch = endsAt?.match(/T(\d{2}):(\d{2})/);
  if (endMatch) {
    const eh = Number(endMatch[1]);
    const em = endMatch[2];
    const esuf = eh >= 12 ? 'PM' : 'AM';
    const eh12 = eh % 12 === 0 ? 12 : eh % 12;
    out += ` – ${eh12}:${em} ${esuf}`;
  }
  return out;
}

async function loadSettingsMap(db: D1Database | undefined): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (!db) return map;
  try {
    const rows =
      (
        await db
          .prepare(
            `SELECT key, value FROM settings WHERE key IN (
              'stat_students', 'stat_teaching_staff', 'stat_support_staff', 'school_phone',
              'instagram_url', 'youtube_channel_url', 'facebook_url', 'whatsapp_channel_url',
              'livestream_enabled', 'livestream_title_en', 'livestream_title_kn', 'livestream_url'
            )`,
          )
          .all<{ key: string; value: string }>()
      ).results ?? [];
    for (const r of rows) {
      if (r.value?.trim()) map.set(r.key, r.value.trim());
    }
  } catch {
    // Non-fatal fallback
  }
  return map;
}

interface MediaVideoRow {
  youtube_id: string;
  caption_en: string;
  caption_kn: string;
}

async function loadYouTubeVideos(db: D1Database | undefined): Promise<MediaVideoRow[]> {
  if (!db) return [];
  try {
    return (
      (
        await db
          .prepare(
            `SELECT youtube_id, COALESCE(caption_en, '') AS caption_en, COALESCE(caption_kn, '') AS caption_kn
             FROM media
             WHERE kind = 'youtube' AND youtube_id IS NOT NULL AND TRIM(youtube_id) != ''
               AND consent_status IN ('not_required', 'obtained')
             ORDER BY created_at DESC LIMIT 12`,
          )
          .all<MediaVideoRow>()
      ).results ?? []
    );
  } catch {
    return [];
  }
}

async function logAiUsage(
  db: D1Database | undefined,
  opts: { modelId: string; neurons: number; wasShortcut: boolean; lang: string; query: string },
): Promise<string> {
  const id = `ai_${crypto.randomUUID().slice(0, 12)}`;
  if (!db) return id;
  try {
    await db
      .prepare(
        `INSERT INTO ai_usage (id, day_ist, model_id, neurons_est, was_shortcut, lang, redacted_query)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(id, todayIst(), opts.modelId, opts.neurons, opts.wasShortcut ? 1 : 0, opts.lang, redact(opts.query))
      .run();
  } catch {
    // Do not fail chat response if analytics insert fails
  }
  return id;
}

function buildHelpfulFallback(lang: 'en' | 'kn'): { answer: string; links: Array<{ label: string; url: string }> } {
  return {
    answer:
      lang === 'kn'
        ? `ಈ ವಿಷಯದ ನಿಖರ ಮಾಹಿತಿ ಸದ್ಯಕ್ಕೆ ನನ್ನ ಬಳಿ ಲಭ್ಯವಿಲ್ಲ. ದಯವಿಟ್ಟು ಶಾಲಾ ಕಚೇರಿ (${DEFAULT_LANDLINE}) ಅಥವಾ ಪಿಯು ಕಾಲೇಜು (8762564754) ಗೆ ಕರೆ ಮಾಡಿ, WhatsApp ಮಾಡಿ ಅಥವಾ ಆನ್‌ಲೈನ್ ವಿಚಾರಣೆ ಸಲ್ಲಿಸಿ.`
        : `I don’t have verified details on that yet. Please call the School Office (${DEFAULT_LANDLINE}) or PU College (8762564754), message us on WhatsApp, or submit an online enquiry.`,
    links: [
      { label: lang === 'kn' ? 'ಪ್ರವೇಶಾತಿ / ವಿಚಾರಣೆ' : 'Enquiry Form', url: `/${lang}/admissions` },
      { label: 'WhatsApp Office', url: `https://wa.me/${SITE_CONFIG.contacts.puc.whatsappNumber}` },
      { label: lang === 'kn' ? 'ಕಚೇರಿ ಸಂಪರ್ಕಿಸಿ' : 'Contact Office', url: `/${lang}/contact` },
    ],
  };
}

function deriveActionLinks(
  query: string,
  lang: 'en' | 'kn',
  hits: Array<{ title: string; url: string }>,
  matchedVideos: MediaVideoRow[],
  livestreamUrl?: string,
): Array<{ label: string; url: string }> {
  const links: Array<{ label: string; url: string }> = [];
  const seen = new Set<string>();
  const add = (label: string, url: string) => {
    if (!url || seen.has(url) || links.length >= 3) return;
    seen.add(url);
    links.push({ label, url });
  };

  for (const v of matchedVideos.slice(0, 2)) {
    const title = (lang === 'kn' ? v.caption_kn || v.caption_en : v.caption_en || v.caption_kn) || 'Watch on YouTube';
    add(`▶ ${title}`, `https://youtu.be/${v.youtube_id}`);
  }
  if (livestreamUrl && /(live|stream|watch|today|valedictory|samaropa|ರಜತ|ಲೈವ್|ಸಮಾರೋಪ)/i.test(query)) {
    add(lang === 'kn' ? '🔴 ಲೈವ್ ವೀಕ್ಷಿಸಿ' : '🔴 Watch Live Stream', livestreamUrl);
  }
  for (const h of hits) {
    add(h.title, h.url);
  }
  if (/(admi|apply|form|enrol|document|2027|ಪ್ರವೇಶ|ಅರ್ಜಿ)/i.test(query)) {
    add(lang === 'kn' ? 'ಆನ್‌ಲೈನ್ ಪ್ರವೇಶಾತಿ ಅರ್ಜಿ' : 'Online Admissions Form', `/${lang}/admissions`);
  }
  if (/(event|valedictory|samaropa|souvenir|today|ಸಮಾರೋಪ|ಕಾರ್ಯಕ್ರಮ)/i.test(query)) {
    add(lang === 'kn' ? 'ಕಾರ್ಯಕ್ರಮಗಳ ವೇಳಾಪಟ್ಟಿ' : 'Events Calendar', `/${lang}/events`);
  }
  if (/(result|topper|sslc|puc|ಫಲಿತಾಂಶ|ಟಾಪರ್)/i.test(query)) {
    add(lang === 'kn' ? 'ಶೈಕ್ಷಣಿಕ ಫಲಿತಾಂಶಗಳು' : 'Academic Results', `/${lang}/results`);
  }
  if (/(video|youtube|gallery|photo|ವೀಡಿಯೊ|ಗ್ಯಾಲರಿ)/i.test(query)) {
    add(lang === 'kn' ? 'ಫೋಟೋ ಮತ್ತು ವೀಡಿಯೊ ಗ್ಯಾಲರಿ' : 'Photo & Video Gallery', `/${lang}/gallery`);
  }
  if (links.length === 0) {
    add(lang === 'kn' ? 'ಕಚೇರಿ ಸಂಪರ್ಕಿಸಿ' : 'Contact Office', `/${lang}/contact`);
  }
  return links;
}

chatRoutes.post('/api/chat', async (c) => {
  const clientIp = c.req.header('cf-connecting-ip') ?? c.req.header('x-forwarded-for')?.split(',')[0]?.trim();
  if (isRateLimited(clientIp)) {
    return c.json(
      {
        error: 'Too many requests. Please wait a minute and try again.',
        answer: 'Please wait a moment before sending another question, or reach our office on WhatsApp (8762564754).',
        links: [{ label: 'WhatsApp Office', url: `https://wa.me/${SITE_CONFIG.contacts.puc.whatsappNumber}` }],
      },
      429,
    );
  }

  const body = await c.req.json().catch(() => null);
  const parsed = ChatSchema.safeParse(body);
  if (!parsed.success) {
    const firstErr = parsed.error.issues[0]?.message ?? 'Invalid message.';
    return c.json({ error: firstErr }, 400);
  }

  const { message, history } = parsed.data;
  const recentHistory = history.slice(-6);
  const prevUserTurn = [...recentHistory].reverse().find((h) => h.role === 'user')?.content ?? '';
  const isFollowUp =
    recentHistory.length > 0 &&
    (message.length <= 70 || /\b(that|it|this|those|them|there|same|above|also|what about)\b|ಅದರ|ಅಲ್ಲಿ|ಅದಕ್ಕೆ/i.test(message));
  const retrievalQuery = isFollowUp && prevUserTurn ? `${prevUserTurn} ${message}` : message;
  const hasKannadaScript = /[\u0C80-\u0CFF]/.test(message);
  const lang = hasKannadaScript ? 'kn' : parseLang(parsed.data.lang);

  // 1. Refuse prompt injection (0 neurons)
  if (isPromptInjection(message)) {
    const usageId = await logAiUsage(c.env?.DB, {
      modelId: 'guardrail-refusal',
      neurons: 0,
      wasShortcut: true,
      lang,
      query: message,
    });
    return c.json({
      id: usageId,
      answer:
        lang === 'kn'
          ? 'ಕ್ಷಮಿಸಿ, ನಾನು ಜ್ಞಾನವಾಹಿನೀ ಕೊಪ್ಪ ಶಾಲೆ, ಪಿಯು ಕಾಲೇಜು ಮತ್ತು ನವಚೇತನ ಕೇಂದ್ರದ ಅಧಿಕೃತ ಮಾಹಿತಿಯನ್ನು ಮಾತ್ರ ನೀಡಬಲ್ಲೆ.'
          : 'Sorry, I can only answer official questions about Jnanavahini Institutions, Nachiketha School, PU College, and Navachetana Centre in Koppa.',
      links: [{ label: lang === 'kn' ? 'ಕಚೇರಿ ಸಂಪರ್ಕಿಸಿ' : 'Contact Office', url: `/${lang}/contact` }],
      llmCalled: false,
      neuronsUsed: 0,
    });
  }

  // 2. Policy guardrails BEFORE router (seat-for-donation, safety/ragging, LKG age, comparisons) — 0 neurons
  const policy = detectPolicyReply(message, lang);
  if (policy) {
    const usageId = await logAiUsage(c.env?.DB, {
      modelId: `policy:${policy.topic}`,
      neurons: 0,
      wasShortcut: true,
      lang,
      query: message,
    });
    return c.json({
      id: usageId,
      answer: stripUnverifiedContacts(policy.answer),
      links: policy.links,
      llmCalled: false,
      neuronsUsed: 0,
    });
  }

  // 3. Off-topic scope decline (0 neurons)
  if (isClearlyOffTopic(message)) {
    const usageId = await logAiUsage(c.env?.DB, {
      modelId: 'guardrail-offtopic',
      neurons: 0,
      wasShortcut: true,
      lang,
      query: message,
    });
    return c.json({
      id: usageId,
      answer:
        lang === 'kn'
          ? 'ನಾನು ಜ್ಞಾನವಾಹಿನೀ ಶಿಕ್ಷಣ ಸಂಸ್ಥೆ, ನಚಿಕೇತ ಶಾಲೆ, ಪಿಯು ಕಾಲೇಜು, ನವಚೇತನ ಕೇಂದ್ರ ಮತ್ತು ಸೇವಾವಾಹಿನೀ ಟ್ರಸ್ಟ್ (ಕೊಪ್ಪ) ಕುರಿತ ಪ್ರಶ್ನೆಗಳಿಗೆ ಮಾತ್ರ ಸಹಾಯ ಮಾಡಬಲ್ಲೆ.'
          : 'I can help only with official information about Jnanavahini Institutions, Nachiketha School, Jnanavahini PU College, Navachetana Centre, and Seva Vahini Trust in Koppa.',
      links: [
        { label: lang === 'kn' ? 'ಶೈಕ್ಷಣಿಕ ವಿಭಾಗಗಳು' : 'Explore Institutions', url: `/${lang}/wings` },
        { label: lang === 'kn' ? 'ಕಚೇರಿ ಸಂಪರ್ಕಿಸಿ' : 'Contact Office', url: `/${lang}/contact` },
      ],
      llmCalled: false,
      neuronsUsed: 0,
    });
  }

  // 4. Live Social Media (Instagram / YouTube Channel) & Campus Video / Live Coverage lookup (0 neurons)
  const qLower = message.toLowerCase();
  if (/(insta|instagram|social\s*media|ಇನ್‌ಸ್ಟಾ|ಇನ್ಸ್ಟಾಗ್ರಾಮ್)/i.test(qLower)) {
    const settings = await loadSettingsMap(c.env?.DB);
    const igUrl = settings.get('instagram_url') || DEFAULT_INSTAGRAM_URL;
    const ytUrl = settings.get('youtube_channel_url') || '';
    const usageId = await logAiUsage(c.env?.DB, {
      modelId: 'shortcut:social_instagram',
      neurons: 0,
      wasShortcut: true,
      lang,
      query: message,
    });
    const links: Array<{ label: string; url: string }> = [
      { label: `Instagram (${DEFAULT_INSTAGRAM_HANDLE})`, url: igUrl },
    ];
    if (ytUrl) links.push({ label: 'YouTube Channel', url: ytUrl });
    return c.json({
      id: usageId,
      answer:
        lang === 'kn'
          ? `ಜ್ಞಾನವಾಹಿನೀ ಪದವಿ ಪೂರ್ವ ಕಾಲೇಜಿನ ಅಧಿಕೃತ ಇನ್‌ಸ್ಟಾಗ್ರಾಮ್ ಹ್ಯಾಂಡಲ್: ${DEFAULT_INSTAGRAM_HANDLE} (${igUrl}).${ytUrl ? ` ಯೂಟ್ಯೂಬ್ ಚಾನೆಲ್: ${ytUrl}.` : ''}`
          : `Jnanavahini PU College’s official Instagram handle is ${DEFAULT_INSTAGRAM_HANDLE} (${igUrl}).${ytUrl ? ` YouTube Channel: ${ytUrl}.` : ''}`,
      links,
      llmCalled: false,
      neuronsUsed: 0,
    });
  }

  if (/(youtube|video|videos|live\s*coverage|livestream|watch\s+live|broadcast|ಯೂಟ್ಯೂಬ್|ವೀಡಿಯೊ|ಲೈವ್)/i.test(qLower)) {
    const [settings, videos] = await Promise.all([
      loadSettingsMap(c.env?.DB),
      loadYouTubeVideos(c.env?.DB),
    ]);
    const liveEnabled = settings.get('livestream_enabled') === '1';
    const liveUrl = settings.get('livestream_url') || '';
    const liveTitle =
      (lang === 'kn' ? settings.get('livestream_title_kn') : settings.get('livestream_title_en')) ||
      settings.get('livestream_title_en') ||
      'Campus Event Livestream';
    const ytChannel = settings.get('youtube_channel_url') || '';

    // Rank videos matching query tokens
    const tokens = qLower
      .replace(/[^a-z0-9\u0C80-\u0CFF\s]/gi, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3 && !['the', 'and', 'for', 'you', 'link', 'links', 'video', 'videos', 'youtube'].includes(t));

    const scored = videos
      .map((v) => {
        const hay = `${v.caption_en} ${v.caption_kn}`.toLowerCase();
        const score = tokens.reduce((acc, tok) => acc + (hay.includes(tok) ? 1 : 0), 0);
        return { v, score };
      })
      .sort((a, b) => b.score - a.score);

    const matched = scored.filter((s) => s.score > 0).map((s) => s.v);
    const displayVideos = matched.length > 0 ? matched.slice(0, 4) : videos.slice(0, 4);

    if (displayVideos.length > 0 || (liveEnabled && liveUrl) || ytChannel) {
      const lines: string[] = [];
      const links: Array<{ label: string; url: string }> = [];
      if (liveEnabled && liveUrl) {
        lines.push(
          lang === 'kn'
            ? `🔴 ನೇರ ಪ್ರಸಾರ (Live): ${liveTitle} — ${liveUrl}`
            : `🔴 Live Now: ${liveTitle} — ${liveUrl}`,
        );
        links.push({ label: `🔴 ${liveTitle}`, url: liveUrl });
      }
      if (displayVideos.length > 0) {
        lines.push(
          lang === 'kn' ? 'ಅಧಿಕೃತ YouTube ವೀಡಿಯೊಗಳು:' : 'Official Campus YouTube Videos:',
        );
        for (const v of displayVideos) {
          const cap = (lang === 'kn' ? v.caption_kn || v.caption_en : v.caption_en || v.caption_kn) || 'Campus Video';
          const url = `https://youtu.be/${v.youtube_id}`;
          lines.push(`• ${cap}: ${url}`);
          if (links.length < 3) links.push({ label: `▶ ${cap}`, url });
        }
      }
      if (ytChannel && links.length < 3) {
        links.push({ label: 'YouTube Channel', url: ytChannel });
      }
      if (links.length < 3) {
        links.push({ label: lang === 'kn' ? 'ವೀಡಿಯೊ ಗ್ಯಾಲರಿ' : 'Photo & Video Gallery', url: `/${lang}/gallery` });
      }
      const usageId = await logAiUsage(c.env?.DB, {
        modelId: 'shortcut:youtube_media',
        neurons: 0,
        wasShortcut: true,
        lang,
        query: message,
      });
      return c.json({
        id: usageId,
        answer: lines.join('\n'),
        links,
        llmCalled: false,
        neuronsUsed: 0,
      });
    }
  }

  // 4c. Deterministic Upcoming Campus Events List Handler (JM-EVT-01)
  // Runs BEFORE general campus shortcuts so "upcoming campus events ... scheduled" never falls through to Campus Life.
  if (isUpcomingEventsListQuery(message)) {
    const nowIsoList = new Date().toISOString();
    let sourceOk = false;
    let listRows: UpcomingEventRecord[] = [];
    if (c.env?.DB) {
      try {
        listRows =
          (
            await c.env.DB.prepare(
              `SELECT e.id, e.slug, e.starts_at, e.ends_at, e.location, e.status,
                      e.publish_at, e.cancelled_at, e.cancel_until, e.withdrawn_at,
                      COALESCE(NULLIF(ei.title, ''), en.title, e.slug) AS title,
                      COALESCE(NULLIF(ei.description, ''), en.description, '') AS description
               FROM events e
               LEFT JOIN events_i18n ei ON ei.event_id = e.id AND ei.lang = ?
               LEFT JOIN events_i18n en ON en.event_id = e.id AND en.lang = 'en'
               WHERE e.status = 'published'
               ORDER BY e.starts_at ASC LIMIT 40`,
            )
              .bind(lang)
              .all<UpcomingEventRecord>()
          ).results ?? [];
        sourceOk = true;
      } catch {
        sourceOk = false;
      }
    }
    const listResp = buildUpcomingEventsListResponse({
      lang,
      sourceOk,
      events: listRows,
      nowIso: nowIsoList,
    });
    const usageId = await logAiUsage(c.env?.DB, {
      modelId: `canonical:upcoming_events_${listResp.outcome}`,
      neurons: 0,
      wasShortcut: true,
      lang,
      query: message,
    });
    return c.json({
      id: usageId,
      answer: listResp.answer,
      links: listResp.links,
      llmCalled: false,
      neuronsUsed: 0,
    });
  }

  // 5. Zero-neuron deterministic intent shortcut (0 LLM calls; bypass static shortcut on referential follow-ups so LLM uses history)
  const isReferentialFollowUp =
    recentHistory.length > 0 && /\b(that|it|this|those|them|there|same|above|for\s+that|about\s+that)\b|ಅದರ|ಅದಕ್ಕೆ/i.test(message);
  const shortcut = isReferentialFollowUp ? null : matchZeroNeuronShortcut(message, lang);
  if (shortcut) {
    const usageId = await logAiUsage(c.env?.DB, {
      modelId: `shortcut:${shortcut.intent}`,
      neurons: 0,
      wasShortcut: true,
      lang,
      query: message,
    });
    return c.json({
      id: usageId,
      answer: stripUnverifiedContacts(shortcut.answer),
      links: shortcut.links,
      llmCalled: false,
      neuronsUsed: 0,
    });
  }

  // 6. Retrieve FTS5 context + answer-time canonical revalidation + type-aware ranking
  const nowIso = new Date().toISOString();
  const requestedType = detectRequestedContentType(message);
  const rawHits = c.env?.DB ? await searchContent(c.env.DB, retrievalQuery, lang, 8) : [];
  const validatedHits = await validateFtsHitsAgainstCanonical(c.env?.DB, rawHits, lang, nowIso, message, requestedType);
  const hits = validatedHits;
  let usedToday = 0;
  if (c.env?.DB) {
    const row = await c.env.DB.prepare('SELECT COALESCE(SUM(neurons_est), 0) AS total FROM ai_usage WHERE day_ist = ?')
      .bind(todayIst())
      .first<{ total: number }>();
    usedToday = Number(row?.total ?? 0);
  }

  const budgetExceeded = usedToday >= AI_LIMITS.dailyFreeNeuronCap * AI_LIMITS.faqFallbackThresholdRatio;
  if (!c.env?.AI || budgetExceeded) {
    const fb = buildHelpfulFallback(lang);
    const fallbackText = hits.length > 0 ? hits.map((h) => `• ${h.title}: ${h.snippet}`).join('\n') : fb.answer;
    const usageId = await logAiUsage(c.env?.DB, {
      modelId: 'fts5-fallback',
      neurons: 0,
      wasShortcut: true,
      lang,
      query: message,
    });
    return c.json({
      id: usageId,
      answer: stripUnverifiedContacts(fallbackText),
      links: hits.length > 0 ? hits.slice(0, 3).map((h) => ({ label: h.title, url: h.url })) : fb.links,
      llmCalled: false,
      neuronsUsed: 0,
    });
  }

  // 7. Build Live D1 Context (Settings, Events with full times & guests, Results, YouTube Videos)
  const [settings, videos] = await Promise.all([
    loadSettingsMap(c.env?.DB),
    loadYouTubeVideos(c.env?.DB),
  ]);

  const statStudents = settings.get('stat_students') || '744+';
  const statTeaching = settings.get('stat_teaching_staff') || '42';
  const statSupport = settings.get('stat_support_staff') || '14';
  const schoolPhone = settings.get('school_phone') || DEFAULT_LANDLINE;
  const igUrl = settings.get('instagram_url') || DEFAULT_INSTAGRAM_URL;
  const ytChannel = settings.get('youtube_channel_url') || '';
  const liveEnabled = settings.get('livestream_enabled') === '1';
  const liveUrl = liveEnabled ? settings.get('livestream_url') || '' : '';
  const liveTitle =
    (lang === 'kn' ? settings.get('livestream_title_kn') : settings.get('livestream_title_en')) ||
    settings.get('livestream_title_en') ||
    '';

  let noticesText = '';
  let eventsText = '';
  let resultsText = '';
  let matchedNoticeLink: { label: string; url: string } | null = null;
  let matchedEventLink: { label: string; url: string } | null = null;
  const approvedCrossLinks: string[] = [];
  let hasLiveEventsInContext = false;

  if (c.env?.DB) {
    // 7a. Live Canonical Notices lookup (skipped when user explicitly requested an Event — JM-EVT-02)
    if (requestedType !== 'event') {
    try {
      type ChatNoticeRow = {
        id: string;
        slug: string;
        status: string;
        publish_at?: string | null;
        expire_at?: string | null;
        deadline_at?: string | null;
        withdrawn_at?: string | null;
        version?: number | null;
        title: string;
        alt_title?: string | null;
        excerpt: string;
      };
      const noticeRows =
        (
          await c.env.DB.prepare(
            `SELECT p.id, p.slug, p.status, p.publish_at, p.expire_at, p.deadline_at,
                    p.withdrawn_at, p.version,
                    COALESCE(NULLIF(pi.title, ''), en.title) AS title,
                    en.title AS alt_title,
                    COALESCE(NULLIF(pi.excerpt, ''), en.excerpt, '') AS excerpt
             FROM posts p
             LEFT JOIN posts_i18n pi ON pi.post_id = p.id AND pi.lang = ?
             LEFT JOIN posts_i18n en ON en.post_id = p.id AND en.lang = 'en'
             WHERE p.status IN ('published', 'archived')
             ORDER BY p.is_pinned DESC, p.updated_at DESC LIMIT 25`,
          )
            .bind(lang)
            .all<ChatNoticeRow>()
        ).results ?? [];

      const activeNotices = noticeRows.filter((n) => isNoticeActiveNow(n as unknown as CanonicalNotice, nowIso));
      const archivedNotices = noticeRows.filter(
        (n) => !isNoticeActiveNow(n as unknown as CanonicalNotice, nowIso) && isNoticePubliclyArchived(n as unknown as CanonicalNotice, nowIso),
      );

      const noticeCandidates = [
        ...activeNotices.map((n) => ({
          entityType: 'post' as const,
          entityId: n.id,
          title: n.title,
          altTitle: n.alt_title ?? undefined,
          url: `/${lang}/notices/${n.slug}`,
          snippet: n.excerpt.replace(/\s+/g, ' ').slice(0, 280),
          effectiveStatus: 'ACTIVE',
          version: Number(n.version ?? 1),
          publishAt: n.publish_at ?? null,
          expireAt: n.expire_at ?? null,
        })),
        ...archivedNotices.map((n) => ({
          entityType: 'post' as const,
          entityId: n.id,
          title: n.title,
          altTitle: n.alt_title ?? undefined,
          url: `/${lang}/notices/${n.slug}`,
          snippet: n.excerpt.replace(/\s+/g, ' ').slice(0, 280),
          effectiveStatus: 'ARCHIVED / EXPIRED (NOT CURRENT)',
          version: Number(n.version ?? 1),
          publishAt: n.publish_at ?? null,
          expireAt: n.expire_at ?? null,
        })),
      ];

      const rankedNotices = rankCanonicalCandidates(noticeCandidates, message, 'post');
      const normMsg = normalizeTitleForMatch(message);
      const exactOrStrongNotice = rankedNotices.find((n) => {
        const nt = normalizeTitleForMatch(n.title);
        const nat = normalizeTitleForMatch(n.altTitle ?? '');
        if ((nt && normMsg.includes(nt)) || (nat && normMsg.includes(nat))) return true;
        const toks = nt.split(' ').filter((w) => w.length >= 4);
        const matched = toks.filter((w) => normMsg.includes(w)).length;
        return toks.length >= 2 && matched >= Math.min(3, toks.length);
      });

      if (exactOrStrongNotice) {
        matchedNoticeLink = { label: exactOrStrongNotice.title, url: exactOrStrongNotice.url };
        noticesText =
          `Verified Live Notice Match (Canonical D1 rev ${exactOrStrongNotice.version}):\n` +
          `- [TYPE: NOTICE | STATUS: ${exactOrStrongNotice.effectiveStatus} | URL: ${exactOrStrongNotice.url}] ${exactOrStrongNotice.title}: ${exactOrStrongNotice.snippet}`;
      } else if (requestedType === 'post') {
        const activeSummary = activeNotices
          .slice(0, 5)
          .map((n) => `- [TYPE: NOTICE | STATUS: ACTIVE | URL: /${lang}/notices/${n.slug}] ${n.title}: ${n.excerpt.replace(/\s+/g, ' ').slice(0, 200)}`)
          .join('\n');
        noticesText =
          `[NOTICE LOOKUP: If the user asked for a specific named notice that is NOT listed below, it is unavailable, withdrawn, or not yet published. Do NOT substitute any Event for a Notice and do NOT repeat withdrawn content from earlier chat history. Direct the user to /${lang}/notices.]\n` +
          (activeSummary ? `Current Active Campus Notices:\n${activeSummary}` : 'Current Active Campus Notices: None.');
      } else if (activeNotices.length > 0) {
        noticesText =
          'Current Active Campus Notices:\n' +
          activeNotices
            .slice(0, 4)
            .map((n) => `- [TYPE: NOTICE | STATUS: ACTIVE | URL: /${lang}/notices/${n.slug}] ${n.title}: ${n.excerpt.replace(/\s+/g, ' ').slice(0, 180)}`)
            .join('\n');
      }
    } catch {
      // Non-fatal fallback
    }
    }

    // 7b. Live Canonical Events lookup with deterministic temporal status (FRESH-BUG-01)
    // Skip injecting unrelated events when the user explicitly requested a specific Notice
    if (requestedType !== 'post') {
      try {
        type ChatEventRow = {
          id?: string;
          slug?: string;
          status?: string;
          starts_at: string;
          ends_at: string | null;
          location: string;
          publish_at?: string | null;
          cancelled_at?: string | null;
          cancel_note_en?: string | null;
          cancel_note_kn?: string | null;
          cancel_until?: string | null;
          withdrawn_at?: string | null;
          title: string;
          description: string;
        };
        let evRows: ChatEventRow[] = [];
        try {
          evRows =
            (
              await c.env.DB.prepare(
                `SELECT e.id, e.slug, e.status, e.starts_at, e.ends_at, e.location,
                        e.publish_at, e.cancelled_at, e.cancel_note_en, e.cancel_note_kn,
                        e.cancel_until, e.withdrawn_at,
                        COALESCE(NULLIF(ei.title, ''), en.title) AS title,
                        COALESCE(NULLIF(ei.description, ''), en.description, '') AS description
                 FROM events e
                 LEFT JOIN events_i18n ei ON ei.event_id = e.id AND ei.lang = ?
                 LEFT JOIN events_i18n en ON en.event_id = e.id AND en.lang = 'en'
                 WHERE e.status = 'published'
                   AND substr(e.starts_at, 1, 10) >= ?
                   AND substr(e.starts_at, 1, 10) <= ?
                 ORDER BY e.starts_at ASC LIMIT 16`,
              )
                .bind(lang, shiftDaysIso(-7), shiftDaysIso(35))
                .all<ChatEventRow>()
            ).results ?? [];
        } catch {
          evRows =
            (
              await c.env.DB.prepare(
                `SELECT e.id, e.starts_at, e.ends_at, e.location,
                        COALESCE(NULLIF(ei.title, ''), en.title) AS title,
                        COALESCE(NULLIF(ei.description, ''), en.description, '') AS description
                 FROM events e
                 LEFT JOIN events_i18n ei ON ei.event_id = e.id AND ei.lang = ?
                 LEFT JOIN events_i18n en ON en.event_id = e.id AND en.lang = 'en'
                 WHERE e.status = 'published'
                   AND substr(e.starts_at, 1, 10) >= ?
                   AND substr(e.starts_at, 1, 10) <= ?
                 ORDER BY e.starts_at ASC LIMIT 8`,
              )
                .bind(lang, shiftDaysIso(-7), shiftDaysIso(35))
                .all<ChatEventRow>()
            ).results ?? [];
        }
        const validEvRows = evRows.filter((ev) => {
          const canonical = { ...ev, status: ev.status ?? 'published' } as unknown as CanonicalEvent;
          if (isEventWithdrawn(canonical)) return false;
          if (ev.publish_at && Date.parse(ev.publish_at) > Date.parse(nowIso)) return false;
          if (isEventCancelled(canonical) && !isEventCancelBannerActive(canonical, nowIso)) return false;
          return true;
        });
        if (validEvRows.length > 0) {
          hasLiveEventsInContext = true;
          const activeLines: string[] = [];
          const completedLines: string[] = [];
          for (const ev of validEvRows.slice(0, 12)) {
            const dt = formatEventDateTime(ev.starts_at, ev.ends_at);
            const canonical = { ...ev, status: ev.status ?? 'published' } as unknown as CanonicalEvent;
            const st = getEventTemporalStatus(canonical, nowIso);
            const evUrl = ev.id ? `/${lang}/events/${ev.id}` : `/${lang}/events`;
            if (st === 'cancelled') {
              const note =
                (lang === 'kn' ? ev.cancel_note_kn || ev.cancel_note_en : ev.cancel_note_en || ev.cancel_note_kn) ||
                'Cancelled';
              activeLines.push(`- [TYPE: EVENT | STATUS: CANCELLED | URL: ${evUrl}] ${dt}: ${ev.title} (${ev.location}) — Cancellation notice: ${note}`);
            } else if (st === 'completed') {
              const desc = ev.description ? ` — ${ev.description.replace(/\s+/g, ' ').slice(0, 220)}` : '';
              completedLines.push(`- [TYPE: EVENT | STATUS: COMPLETED | URL: ${evUrl}] ${dt}: ${ev.title} (${ev.location})${desc}`);
            } else {
              const label = st === 'in_progress' ? 'IN PROGRESS' : 'UPCOMING';
              const desc = ev.description ? ` — ${ev.description.replace(/\s+/g, ' ').slice(0, 220)}` : '';
              activeLines.push(`- [TYPE: EVENT | STATUS: ${label} | URL: ${evUrl}] ${dt}: ${ev.title} (${ev.location})${desc}`);
            }
          }
          // Identify exact/strong named event match for verified citation link (JM-EVT-02)
          const evCandidates = validEvRows.map((ev) => ({
            entityType: 'event' as const,
            entityId: ev.id ?? '',
            title: ev.title,
            url: ev.id ? `/${lang}/events/${ev.id}` : `/${lang}/events`,
            snippet: ev.description ?? '',
          }));
          const rankedEvs = rankCanonicalCandidates(evCandidates, message, 'event');
          const normMsgEv = normalizeTitleForMatch(message);
          const strongEv = rankedEvs.find((e) => {
            const nt = normalizeTitleForMatch(e.title);
            if (nt && normMsgEv.includes(nt)) return true;
            const toks = nt.split(' ').filter((w) => w.length >= 4);
            const matched = toks.filter((w) => normMsgEv.includes(w)).length;
            return toks.length >= 2 && matched >= Math.min(3, toks.length);
          });
          if (strongEv && strongEv.url) {
            matchedEventLink = { label: strongEv.title, url: strongEv.url };
          }

          const sections: string[] = [`Verified Events Calendar Link: /${lang}/events`];
          if (activeLines.length > 0) {
            sections.push('Upcoming, In-Progress & Recently Cancelled Events:\n' + activeLines.join('\n'));
          } else {
            sections.push('Upcoming & In-Progress Events: None currently scheduled.');
          }
          if (completedLines.length > 0) {
            sections.push('Recently Completed Events (HISTORY ONLY — NOT UPCOMING):\n' + completedLines.join('\n'));
          }
          eventsText = sections.join('\n\n');
        }
      } catch {
        // Non-fatal fallback
      }
    }

    try {
      const resRows = (
        await c.env.DB.prepare(
          `SELECT academic_year, exam_name, pass_percentage, topper_name, topper_score,
                  highlight_en, highlight_kn
           FROM results
           ORDER BY sort_order ASC, academic_year DESC LIMIT 6`,
        ).all<{
          academic_year: string;
          exam_name: string;
          pass_percentage: number | null;
          topper_name: string | null;
          topper_score: string | null;
          highlight_en: string;
          highlight_kn: string;
        }>()
      ).results ?? [];
      if (resRows.length > 0) {
        resultsText =
          'Verified Academic Results:\n' +
          resRows
            .map((r) => {
              const hi = lang === 'kn' ? r.highlight_kn || r.highlight_en : r.highlight_en;
              const top = r.topper_name ? ` Topper: ${r.topper_name}${r.topper_score ? ` (${r.topper_score})` : ''}.` : '';
              return `- ${r.academic_year} ${r.exam_name}: ${r.pass_percentage ?? 100}% pass.${top} ${hi}`.trim();
            })
            .join('\n');
      }
    } catch {
      // Non-fatal fallback
    }
  }

  const videosText =
    videos.length > 0
      ? 'Official Campus YouTube Videos:\n' +
        videos
          .slice(0, 8)
          .map((v) => `- ${v.caption_en || v.caption_kn || 'Campus Video'}: https://youtu.be/${v.youtube_id}`)
          .join('\n')
      : '';

  const liveText = liveUrl ? `Active Event Livestream: ${liveTitle || 'Live Coverage'} — ${liveUrl}` : '';

  const contextText = [
    noticesText,
    liveText,
    eventsText,
    resultsText,
    videosText,
    hits.map((h) => `[${h.title}](${h.url}): ${h.snippet}`).join('\n'),
  ]
    .filter(Boolean)
    .join('\n\n');

  const systemPrompt = [
    `You are JnanaMitra, the official bilingual assistant for ${SITE_CONFIG.institution.nameEn} (Kalidasa Road, Koppa – 577126, Karnataka; Prabodhini Shishu Mandira started 1998; Nachiketha School founded May 23, 2002 with 7 students; Silver Jubilee 2002–2026).`,
    `Current IST Date & Time: ${formatNowIst(nowIso)}. Reply concisely and helpfully in ${lang === 'kn' ? 'Kannada' : 'English'}.`,
    'CANONICAL FRESHNESS & TYPE RULES: (1) Live Context below ALWAYS overrides anything mentioned in earlier conversation history—never repeat withdrawn details or outdated markers/venues from earlier turns. (2) For events, trust the explicit [STATUS: UPCOMING / IN PROGRESS / COMPLETED / CANCELLED] tag verbatim: NEVER call a [STATUS: COMPLETED] event upcoming, and NEVER include completed events in an upcoming-events list. (3) Keep Notices and Events strictly separate: NEVER substitute an Event for a requested Notice or borrow an Event marker for a Notice. If a requested Notice is absent from Live Context, say no current public notice matches and point to the Notices page. (4) For an [ARCHIVED / EXPIRED] notice, clearly label it as archived/expired and NEVER present its deadline or CTA as active. (5) Whenever a verified URL (such as the Events Calendar or Notice link) is present in Live Context, NEVER claim the link is unavailable.',
    'STRICT GROUNDING RULES: Answer ONLY from the verified facts and live context below. NEVER invent fee amounts, minimum ages, safety/anti-ragging policies, student-teacher ratios, phone numbers, or emails. If a specific fact is not present below, warmly say you do not have that verified detail yet and invite the parent to call 8762564754 or ' +
      schoolPhone +
      ' (NEVER reply with just "Not provided." or "ಮಾಹಿತಿ ಇಲ್ಲ."). If the user asks a multi-part question, answer every part concisely using numbered points. Always refer to PU admissions as "PUC" (not "II PUC").',
    `Live Campus Stats: ${statStudents} students (Pre-KG to PUC + Navachetana), ${statTeaching} teaching staff + ${statSupport} support staff.`,
    'Curriculum & Medium: Follows Karnataka State Syllabus (NOT CBSE). Prabodhini Shishu Mandira (Pre-KG/LKG/UKG) is Kannada medium; Nachiketha Higher Primary School, Jnanavahini High School, and Jnanavahini PU College are English medium.',
    'Academics & Results: 12 consecutive years 100% SSLC (1st in Koppa Taluk, 6th in State); maiden 2025–26 II PUC board batch 100% pass (11 students: 8 Distinctions, 3 First Class; college topper Bhavesh Patel with 559/600; only 100% PU college in Koppa Taluk); PU streams PCMB, PCMC, EBCA/EBAC with Day-1 JEE/NEET/K-CET & CA/CS Foundation coaching, >95% SSLC merit fee concession & separate Boys/Girls hostels.',
    'Campus Life & Transport: Daily 9:30 AM start with 30-min morning prayer; 20+ yrs free Sharada Prasada mid-day meals by Sringeri Sri Matha; 30-computer lab, Science Labs, DigiLab, weekly Prathibha Pradarshini; safe rural school bus transport covering Koppa, Sringeri, N.R. Pura & Balehonnur surrounding areas; Navachetana 100% Free Special Education since Feb 26, 2006.',
    'Admissions Documents: Birth Certificate / Transfer Certificate (TC), previous Marks Card, Aadhaar copy, and passport-size photographs (apply online at /admissions or visit campus office).',
    'Leadership: Seva Vahini Trust (R.) President Sri B.K. Ganesh Rao, Hon. President Sri S.V. Venkatesha Murthy; Jnanavahini Education Society (R.) President Dr. G.S. Mahabala, Vice President Sri K.R. Gopala Gowda, Secretary Sri K.C. Asthik Hebbar; Principal (PU College & High School) Sri Pradeep K.R. (8762564754); Primary Headmistress Smt. Asha T.V.',
    `Verified Contacts & Social: School Office=${schoolPhone} / ${SITE_CONFIG.contacts.school.email}; PU College=${SITE_CONFIG.contacts.puc.email} (8762564754 / 9481425791 / 9611045212); Trust=${SITE_CONFIG.contacts.trust.email}; PU College Instagram=${DEFAULT_INSTAGRAM_HANDLE} (${igUrl})${ytChannel ? `; YouTube=${ytChannel}` : ''}.`,
    'Verified Bank Accounts & 80G: (1) Seva Vahini Trust (80G/12A/CSR): Karnataka Bank Koppa, SB A/c 4102500101084001, IFSC KARB0000410, UPI sevavahinitrust@kbl. (2) Silver Jubilee ₹5 Cr Appeal / Rajatha Bhavana: Indian Bank Koppa, Jnanavahini Shikshana samsthe Rajatha Mahothsava Samithi, SB A/c 8399328620, IFSC IDIB000K047, UPI rajathamahotsavasaithi@indianbk. For 80G tax receipts, email payment receipt + PAN to sevavahinitrust@gmail.com.',
    contextText ? `Live Context:\n${contextText}` : '',
  ].join('\n');

  const models = [AI_MODELS.chatPrimary, ...AI_MODELS.chatFallbacks];
  let answer = '';
  let usedModel: string = AI_MODELS.chatPrimary;

  for (const model of models) {
    try {
      const result = (await c.env.AI.run(
        model as keyof AiModels,
        {
          messages: [
            { role: 'system', content: systemPrompt },
            ...recentHistory.map((h) => ({ role: h.role, content: h.content.slice(0, 600) })),
            { role: 'user', content: message },
          ],
          temperature: 0.1,
          max_tokens: lang === 'kn' ? Math.max(AI_LIMITS.maxChatOutputTokens, 512) : Math.min(AI_LIMITS.maxChatOutputTokens, 360),
        } as never,
        c.env.AI_GATEWAY_ID
          ? {
              gateway: {
                id: c.env.AI_GATEWAY_ID,
                ...(noticesText || hasLiveEventsInContext ? { skipCache: true } : { cacheTtl: AI_LIMITS.cacheTtlSeconds }),
              },
            }
          : undefined,
      )) as { response?: string };
      if (result?.response) {
        answer = stripUnverifiedContacts(result.response.trim());
        usedModel = model;
        break;
      }
    } catch {
      // Try next fallback model
    }
  }

  // Replace terse unhelpful responses ("Not provided.", "ಮಾಹಿತಿ ಇಲ್ಲ.") with warm bilingual handoff
  const isTerseNotFound =
    !answer ||
    answer.length < 28 && /^(not provided|no information|ಮಾಹಿತಿ ಇಲ್ಲ|ಲಭ್ಯವಿಲ್ಲ)\.?$/i.test(answer.trim());

  const fb = buildHelpfulFallback(lang);
  const finalAnswer = isTerseNotFound ? fb.answer : answer;
  const baseActionLinks = isTerseNotFound
    ? fb.links
    : deriveActionLinks(message, lang, hits, videos.filter((v) => {
        const cap = `${v.caption_en} ${v.caption_kn}`.toLowerCase();
        return qLower.split(/\s+/).some((tok) => tok.length >= 4 && cap.includes(tok));
      }), liveUrl);
  const prioritizedLinks: Array<{ label: string; url: string }> = [];
  if (matchedNoticeLink && requestedType !== 'event') prioritizedLinks.push(matchedNoticeLink);
  if (matchedEventLink && requestedType !== 'post') prioritizedLinks.push(matchedEventLink);
  if (requestedType === 'event') {
    prioritizedLinks.push({
      label: lang === 'kn' ? 'ಕಾರ್ಯಕ್ರಮಗಳ ಕ್ಯಾಲೆಂಡರ್' : 'Events Calendar',
      url: `/${lang}/events`,
    });
  }
  const actionLinks = filterLinksByContentType(
    [...prioritizedLinks, ...baseActionLinks],
    requestedType,
    approvedCrossLinks,
  ).slice(0, 4);

  const usageId = await logAiUsage(c.env?.DB, {
    modelId: usedModel,
    neurons: 120,
    wasShortcut: false,
    lang,
    query: message,
  });

  return c.json({
    id: usageId,
    answer: finalAnswer,
    links: actionLinks,
    llmCalled: true,
    neuronsUsed: 120,
  });
});

chatRoutes.post('/api/chat/feedback', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { id?: string; feedback?: string };
  if (!body.id || (body.feedback !== 'up' && body.feedback !== 'down')) {
    return c.json({ error: 'Invalid feedback' }, 400);
  }
  if (c.env?.DB) {
    await c.env.DB.prepare('UPDATE ai_usage SET feedback = ? WHERE id = ?').bind(body.feedback, body.id).run();
  }
  return c.json({ ok: true });
});

function formatNowIst(nowIso: string): string {
  const ms = Date.parse(nowIso);
  const ist = new Date((Number.isFinite(ms) ? ms : Date.now()) + 5.5 * 3600 * 1000);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const d = String(ist.getUTCDate()).padStart(2, '0');
  const hh24 = ist.getUTCHours();
  const mm = String(ist.getUTCMinutes()).padStart(2, '0');
  const ampm = hh24 >= 12 ? 'PM' : 'AM';
  const hh12 = hh24 % 12 || 12;
  return `${y}-${m}-${d} ${hh12}:${mm} ${ampm} IST`;
}

export async function validateFtsHitsAgainstCanonical(
  db: D1Database | undefined,
  hits: SearchHit[],
  lang: string,
  nowIso = new Date().toISOString(),
  query = '',
  requestedType: 'post' | 'event' | null = query ? detectRequestedContentType(query) : null,
): Promise<SearchHit[]> {
  if (!db || hits.length === 0) return hits;
  const out: SearchHit[] = [];

  for (const h of hits) {
    if (h.entityType === 'post') {
      try {
        const row = await db
          .prepare(
            `SELECT p.id, p.slug, p.status, p.publish_at, p.expire_at, p.withdrawn_at, p.version,
                    COALESCE(NULLIF(pi.title, ''), en.title) AS title,
                    COALESCE(NULLIF(pi.excerpt, ''), en.excerpt, '') AS excerpt
             FROM posts p
             LEFT JOIN posts_i18n pi ON pi.post_id = p.id AND pi.lang = ?
             LEFT JOIN posts_i18n en ON en.post_id = p.id AND en.lang = 'en'
             WHERE p.id = ?`,
          )
          .bind(lang, h.entityId)
          .first<CanonicalNotice & { title?: string; excerpt?: string }>();
        if (!row) continue;
        if (isNoticeActiveNow(row, nowIso)) {
          out.push({
            ...h,
            slug: row.slug || h.slug,
            url: `/${lang}/notices/${row.slug || h.slug}`,
            title: row.title || h.title,
            snippet: `[TYPE: NOTICE | STATUS: ACTIVE] ${(row.excerpt || h.snippet).replace(/\s+/g, ' ').slice(0, 240)}`,
          });
        } else if (isNoticePubliclyArchived(row, nowIso)) {
          out.push({
            ...h,
            slug: row.slug || h.slug,
            url: `/${lang}/notices/${row.slug || h.slug}`,
            title: row.title || h.title,
            snippet: `[TYPE: NOTICE | STATUS: ARCHIVED / EXPIRED — NOT CURRENT] ${(row.excerpt || h.snippet).replace(/\s+/g, ' ').slice(0, 220)}`,
          });
        }
        continue;
      } catch {
        try {
          const row = await db
            .prepare("SELECT id FROM posts WHERE id = ? AND status = 'published'")
            .bind(h.entityId)
            .first<{ id: string }>();
          if (!row) continue;
        } catch {
          // Keep hit if posts table unavailable
        }
      }
      out.push(h);
      continue;
    }

    if (h.entityType === 'event') {
      try {
        const row = await db
          .prepare(
            `SELECT e.id, e.slug, e.starts_at, e.ends_at, e.location, e.status,
                    e.publish_at, e.cancelled_at, e.cancel_note_en, e.cancel_note_kn,
                    e.cancel_until, e.withdrawn_at, e.version,
                    COALESCE(NULLIF(ei.title, ''), en.title) AS title,
                    COALESCE(NULLIF(ei.description, ''), en.description, '') AS description
             FROM events e
             LEFT JOIN events_i18n ei ON ei.event_id = e.id AND ei.lang = ?
             LEFT JOIN events_i18n en ON en.event_id = e.id AND en.lang = 'en'
             WHERE e.id = ?`,
          )
          .bind(lang, h.entityId)
          .first<CanonicalEvent & { title?: string; description?: string }>();
        if (!row || row.status !== 'published' || isEventWithdrawn(row)) continue;
        if (row.publish_at && Date.parse(row.publish_at) > Date.parse(nowIso)) continue;
        const st = getEventTemporalStatus(row, nowIso);
        if (st === 'cancelled') {
          if (!isEventCancelBannerActive(row, nowIso)) continue;
          const note =
            (lang === 'kn' ? row.cancel_note_kn || row.cancel_note_en : row.cancel_note_en || row.cancel_note_kn) ||
            'Cancelled';
          out.push({
            ...h,
            url: `/${lang}/events/${row.id}`,
            title: row.title || h.title,
            snippet: `[TYPE: EVENT | STATUS: CANCELLED: ${note}] ${row.location ? `Venue: ${row.location}. ` : ''}${(row.description || h.snippet).slice(0, 200)}`,
          });
          continue;
        }
        const statusTag = st === 'in_progress' ? 'IN PROGRESS' : st === 'upcoming' ? 'UPCOMING' : 'COMPLETED';
        out.push({
          ...h,
          url: `/${lang}/events/${row.id}`,
          title: row.title || h.title,
          snippet: `[TYPE: EVENT | STATUS: ${statusTag}] ${row.location ? `Venue: ${row.location}. ` : ''}${(row.description || h.snippet).slice(0, 220)}`,
        });
        continue;
      } catch {
        // Minimal schema fallback
      }
      out.push(h);
      continue;
    }

    out.push(h);
  }

  return query ? rankCanonicalCandidates(out, query, requestedType) : out;
}
