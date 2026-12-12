import { Hono } from 'hono';
import type { Env } from '../env';
import type { AuthVariables } from '../middleware/session';
import { SITE_CONFIG } from '../config/site';
import { parseLang, t } from '../lib/i18n/t';
import type { Lang } from '../config/languages';
import { pucCourseJsonLd } from '../lib/seo';
import { searchContent } from '../lib/search';
import { PublicLayout } from '../views/PublicLayout';
import {
  type CanonicalEvent,
  type CanonicalNotice,
  isEventCancelBannerActive,
  isEventCancelled,
  isEventUpcomingNow,
  isEventWithdrawn,
  isNoticeActiveNow,
  isNoticeDeadlinePassed,
  isNoticePubliclyArchived,
  isNoticeWithdrawn,
} from '../lib/visibility';

export const publicRoutes = new Hono<{ Bindings: Env; Variables: AuthVariables }>();

const GMAPS_URL =
  'https://www.google.com/maps/place/Nachiketha+School/@13.5317332,75.3584606,17z/data=!3m1!4b1!4m6!3m5!1s0x3bbb14dc4f69ba39:0xdb43da058e582139!8m2!3d13.531728!4d75.3610355!16s%2Fg%2F124yr2ppg';
const GMAPS_EMBED_URL = 'https://www.google.com/maps?q=13.531728,75.3610355&z=16&output=embed';

function getSiteUrl(env: Env | undefined): string {
  return env?.SITE_URL || 'https://jnanavahinikoppa.in';
}

function todayIsoIst(): string {
  const ist = new Date(Date.now() + 5.5 * 3600 * 1000);
  return ist.toISOString().slice(0, 10);
}

function extractYouTubeId(rawUrl: string | undefined): string {
  if (!rawUrl) return '';
  const s = rawUrl.trim();
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/live\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/,
  ];
  for (const p of patterns) {
    const m = s.match(p);
    if (m && m[1]) return m[1];
  }
  return '';
}

function getTwoLetterInitials(rawName: string): string {
  const cleaned = rawName
    .replace(/^(?:Sri|Smt\.?|Dr\.?|Prof\.?|Km\.?|Mr\.?|Mrs\.?|Ms\.?)\s+/i, '')
    .trim();
  const parts = cleaned.split(/[\s.]+/).filter((p) => /[A-Za-z\u0C80-\u0CFF]/.test(p));
  const first = parts[0];
  const second = parts[1];
  if (first && second) {
    return `${first.slice(0, 1)}${second.slice(0, 1)}`.toUpperCase();
  }
  return (cleaned.slice(0, 2) || 'JV').toUpperCase();
}

function stripHtmlTags(rawText: string): string {
  return rawText.replace(/<[^>]*>/g, '');
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function renderSearchSnippet(rawSnippet: string) {
  // Preserve only <mark>...</mark> highlight segments safely as JSX nodes & decode entities
  const safe = rawSnippet.replace(/<(?!\/?mark\b)[^>]*>/gi, '');
  const parts = safe.split(/(<mark>[\s\S]*?<\/mark>)/gi);
  return parts.map((part, i) => {
    const m = part.match(/^<mark>([\s\S]*?)<\/mark>$/i);
    if (m) {
      return (
        <mark key={i} class="bg-saffron-100 text-forest-950 font-semibold px-0.5 rounded">
          {decodeHtmlEntities(m[1] ?? '')}
        </mark>
      );
    }
    return decodeHtmlEntities(part);
  });
}

// Live JSON Search API powering the global Ctrl+K Quick-Search Modal
publicRoutes.get('/api/search', async (c) => {
  const lang = parseLang(c.req.query('lang') ?? 'en');
  const q = (c.req.query('q') ?? '').trim().slice(0, 100);
  const db = c.env?.DB;
  if (!db || !q) return c.json({ results: [] });
  try {
    const results = (await searchContent(db, q, lang)).slice(0, 8).map((r) => ({
      ...r,
      snippet: stripHtmlTags(r.snippet || ''),
    }));
    return c.json({ results });
  } catch {
    return c.json({ results: [] });
  }
});

const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_KN = ['ಜನವರಿ', 'ಫೆಬ್ರವರಿ', 'ಮಾರ್ಚ್', 'ಏಪ್ರಿಲ್', 'ಮೇ', 'ಜೂನ್', 'ಜುಲೈ', 'ಆಗಸ್ಟ್', 'ಸೆಪ್ಟೆಂಬರ್', 'ಅಕ್ಟೋಬರ್', 'ನವೆಂಬರ್', 'ಡಿಸೆಂಬರ್'];

function formatEventDate(iso: string | undefined, lang: Lang): string {
  if (!iso) return '';
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);
  if (!m) return iso;
  const year = m[1];
  const monthIdx = Math.max(0, Math.min(11, Number(m[2]) - 1));
  const day = Number(m[3]);
  const monthName = lang === 'kn' ? MONTHS_KN[monthIdx] : MONTHS_EN[monthIdx];
  if (m[4] !== undefined && m[5] !== undefined) {
    const h24 = Number(m[4]);
    const min = m[5];
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    const ampm = lang === 'kn' ? (h24 < 12 ? 'ಬೆಳಿಗ್ಗೆ' : h24 < 17 ? 'ಮಧ್ಯಾಹ್ನ' : 'ಸಂಜೆ') : h24 < 12 ? 'AM' : 'PM';
    return lang === 'kn' ? `${day} ${monthName} ${year} · ${ampm} ${h12}:${min}` : `${day} ${monthName} ${year} · ${h12}:${min} ${ampm}`;
  }
  return `${day} ${monthName} ${year}`;
}

const LEADERSHIP_ROSTER: Array<{
  category: 'trust' | 'leadership';
  nameEn: string;
  nameKn: string;
  roleEn: string;
  roleKn: string;
}> = [
  {
    category: 'trust',
    nameEn: 'Sri B.K. Ganesh Rao',
    nameKn: 'ಶ್ರೀ ಬಿ.ಕೆ. ಗಣೇಶ್ ರಾವ್',
    roleEn: 'President, Seva Vahini Trust (R.)',
    roleKn: 'ಅಧ್ಯಕ್ಷರು, ಸೇವಾವಾಹಿನೀ ಟ್ರಸ್ಟ್ (ರಿ.)',
  },
  {
    category: 'trust',
    nameEn: 'Sri S.V. Venkateshmurthy',
    nameKn: 'ಶ್ರೀ ಎಸ್.ವಿ. ವೆಂಕಟೇಶಮೂರ್ತಿ',
    roleEn: 'Honorary President (Retd. Teacher & Founding Secretary)',
    roleKn: 'ಗೌರವಾಧ್ಯಕ್ಷರು (ನಿವೃತ್ತ ಶಿಕ್ಷಕರು ಮತ್ತು ಸ್ಥಾಪಕ ಕಾರ್ಯದರ್ಶಿಗಳು)',
  },
  {
    category: 'trust',
    nameEn: 'Sri T.K. Narayan',
    nameKn: 'ಶ್ರೀ ಟಿ.ಕೆ. ನಾರಾಯಣ್',
    roleEn: 'Convener, Rajatha Jnana Sambhrama (Silver Jubilee)',
    roleKn: 'ಸಂಚಾಲಕರು, ರಜತ ಜ್ಞಾನ ಸಂಭ್ರಮ (ರಜತ ಮಹೋತ್ಸವ)',
  },
  {
    category: 'leadership',
    nameEn: 'Dr. G.S. Mahabala',
    nameKn: 'ಡಾ. ಜಿ.ಎಸ್. ಮಹಾಬಲ',
    roleEn: 'President, Jnanavahini Education Society (R.)',
    roleKn: 'ಅಧ್ಯಕ್ಷರು, ಜ್ಞಾನವಾಹಿನೀ ಶಿಕ್ಷಣ ಸಂಸ್ಥೆ (ರಿ.)',
  },
  {
    category: 'leadership',
    nameEn: 'Sri K.R. Gopala Gowda',
    nameKn: 'ಶ್ರೀ ಕೆ.ಆರ್. ಗೋಪಾಲ ಗೌಡ',
    roleEn: 'Vice President, Jnanavahini Education Society (R.)',
    roleKn: 'ಉಪಾಧ್ಯಕ್ಷರು, ಜ್ಞಾನವಾಹಿನೀ ಶಿಕ್ಷಣ ಸಂಸ್ಥೆ (ರಿ.)',
  },
  {
    category: 'leadership',
    nameEn: 'Sri K.C. Asthik Hebbar',
    nameKn: 'ಶ್ರೀ ಕೆ.ಸಿ. ಆಸ್ತಿಕ ಹೆಬ್ಬಾರ್',
    roleEn: 'Secretary, Jnanavahini Education Society (R.)',
    roleKn: 'ಕಾರ್ಯದರ್ಶಿಗಳು, ಜ್ಞಾನವಾಹಿನೀ ಶಿಕ್ಷಣ ಸಂಸ್ಥೆ (ರಿ.)',
  },
  {
    category: 'leadership',
    nameEn: 'Sri Pradeep K.R.',
    nameKn: 'ಶ್ರೀ ಪ್ರದೀಪ್ ಕೆ.ಆರ್.',
    roleEn: 'Principal, Jnanavahini PU College & High School',
    roleKn: 'ಪ್ರಾಂಶುಪಾಲರು, ಜ್ಞಾನವಾಹಿನೀ ಪಿಯು ಕಾಲೇಜು ಮತ್ತು ಪ್ರೌಢಶಾಲೆ',
  },
  {
    category: 'leadership',
    nameEn: 'Smt. Asha T.V.',
    nameKn: 'ಶ್ರೀಮತಿ ಆಶಾ ಟಿ.ವಿ.',
    roleEn: 'Headmistress, Nachiketha Higher Primary School',
    roleKn: 'ಮುಖ್ಯೋಪಾಧ್ಯಾಯಿನಿ, ನಚಿಕೇತ ಹಿರಿಯ ಪ್ರಾಥಮಿಕ ಶಾಲೆ',
  },
];

const PU_INSTAGRAM_URL = 'https://www.instagram.com/jnanavahini_pu_college_koppa/';
const PU_INSTAGRAM_HANDLE = '@jnanavahini_pu_college_koppa';

async function fetchInstagramUrl(db: D1Database | undefined): Promise<string> {
  if (!db) return PU_INSTAGRAM_URL;
  try {
    const row = await db
      .prepare("SELECT value FROM settings WHERE key = 'instagram_url'")
      .first<{ value: string }>();
    const val = row?.value?.trim();
    return val && /^https?:\/\//i.test(val) ? val : PU_INSTAGRAM_URL;
  } catch {
    return PU_INSTAGRAM_URL;
  }
}

async function fetchActivePeople(
  db: D1Database | undefined,
  lang: 'en' | 'kn',
): Promise<Array<{ name: string; role: string; qual: string; category: string; photoKey: string }>> {
  if (!db) return [];
  try {
    const rows =
      (
        await db
          .prepare(
            `SELECT p.category,
                    COALESCE(m.legacy_r2_key, '') AS photo_key,
                    COALESCE(NULLIF(pi.full_name, ''), en.full_name) AS full_name,
                    COALESCE(NULLIF(pi.designation, ''), en.designation) AS designation,
                    COALESCE(NULLIF(pi.qualification, ''), en.qualification, '') AS qualification
             FROM people p
             LEFT JOIN media m ON m.id = p.photo_media_id
             LEFT JOIN people_i18n pi ON pi.person_id = p.id AND pi.lang = ?
             LEFT JOIN people_i18n en ON en.person_id = p.id AND en.lang = 'en'
             WHERE p.is_active = 1
             ORDER BY p.sort_order ASC, full_name ASC`,
          )
          .bind(lang)
          .all<Record<string, string>>()
      ).results ?? [];
    return rows.map((r) => ({
      name: r.full_name ?? '',
      role: r.designation ?? '',
      qual: r.qualification ?? '',
      category: r.category ?? 'teaching',
      photoKey: r.photo_key ?? '',
    }));
  } catch {
    return [];
  }
}

const NAVACHETANA_GALLERY = [
  { img: 'navachetana_group.jpg', en: 'Navachetana Students, Special Educators & Trustees — Koppa', kn: 'ನವಚೇತನ ವಿಶೇಷ ಮಕ್ಕಳು, ಶಿಕ್ಷಕರು ಮತ್ತು ಟ್ರಸ್ಟಿಗಳು — ಕೊಪ್ಪ' },
  { img: 'navachetana_yoga.jpg', en: 'Therapeutic Yoga & Bhujangasana Session', kn: 'ಯೋಗ ಮತ್ತು ಭುಜಂಗಾಸನ ಅಭ್ಯಾಸ' },
  { img: 'navachetana_physio.jpg', en: 'Guided Physiotherapy & Motor-Skill Training', kn: 'ಫಿಸಿಯೋಥೆರಪಿ ಮತ್ತು ಚಲನಶೀಲತೆ ತರಬೇತಿ' },
  { img: 'navachetana_balance.jpg', en: 'Balance, Posture & Confidence Building', kn: 'ಸಮತೋಲನ ಮತ್ತು ಆತ್ಮವಿಶ್ವಾಸ ತರಬೇತಿ' },
  { img: 'navachetana_mobility.jpg', en: 'Individualized Physical Therapy & Mobility Support', kn: 'ವೈಯಕ್ತಿಕ ದೈಹಿಕ ಚಿಕಿತ್ಸೆ ಮತ್ತು ಮಾರ್ಗದರ್ಶನ' },
  { img: 'navachetana_matru.jpg', en: 'Matru Mandali & Deepa Pooja Cultural Fellowship', kn: 'ಮಾತೃ ಮಂಡಳಿ ಮತ್ತು ದೀಪ ಪೂಜಾ ಸಾಂಸ್ಕೃತಿಕ ಕಾರ್ಯಕ್ರಮ' },
];

const SPORTS_GALLERY = [
  { img: 'sports_bharath.jpg', title: 'Bharath — State Level Tennis & Volleyball (2026–27)' },
  { img: 'sports_harshith.jpg', title: 'Harshith — 1st in District Chess, State Level (2026–27)' },
  { img: 'sports_shifal.jpg', title: 'Shifal — State Level Taekwondo 68–73 kg (2026–27)' },
  { img: 'sports_shreesha.jpg', title: 'Shreesha Navilekar — 1st in District Artistic Yoga, State Level' },
  { img: 'sports_athletics.jpg', title: 'Taluk Level Athletics & Yoga Champions 2026–27' },
  { img: 'sports_u17.jpg', title: 'U/17 Taluk Sports Meet Winners (High Jump & Shot Put)' },
];

publicRoutes.get('/:lang{(en|kn)}/', async (c) => {
  const lang = parseLang(c.req.param('lang'));
  const nonce = c.get('cspNonce') ?? '';
  const db = c.env?.DB;

  const wings = db
    ? (
        await db
          .prepare(
            `SELECT d.slug, di.name, di.short_desc
             FROM departments d
             JOIN departments_i18n di ON di.department_id = d.id AND di.lang = ?
             WHERE d.is_active = 1
             ORDER BY d.sort_order`,
          )
          .bind(lang)
          .all<Record<string, string>>()
      ).results ?? []
    : [];

  const nowIso = new Date().toISOString();
  let notices: Record<string, string>[] = [];
  if (db) {
    try {
      const rawNotices =
        (
          await db
            .prepare(
              `SELECT p.id, p.slug, p.status, p.publish_at, p.expire_at, p.deadline_at, p.withdrawn_at,
                      pi.title, pi.excerpt
               FROM posts p
               JOIN posts_i18n pi ON pi.post_id = p.id AND pi.lang = ?
               WHERE p.status = 'published'
               ORDER BY p.is_pinned DESC, p.publish_at DESC
               LIMIT 20`,
            )
            .bind(lang)
            .all<Record<string, string>>()
        ).results ?? [];
      notices = rawNotices
        .filter((n) => isNoticeActiveNow(n as unknown as CanonicalNotice, nowIso))
        .slice(0, 5);
    } catch {
      notices =
        (
          await db
            .prepare(
              `SELECT p.slug, p.publish_at, pi.title, pi.excerpt
               FROM posts p
               JOIN posts_i18n pi ON pi.post_id = p.id AND pi.lang = ?
               WHERE p.status = 'published'
               ORDER BY p.is_pinned DESC, p.publish_at DESC
               LIMIT 5`,
            )
            .bind(lang)
            .all<Record<string, string>>()
        ).results ?? [];
    }
  }

  const todayIst = todayIsoIst();
  let events: Record<string, string>[] = [];
  if (db) {
    try {
      const rawEvents =
        (
          await db
            .prepare(
              `SELECT e.id, e.slug, e.starts_at, e.ends_at, e.location, e.status,
                      e.publish_at, e.cancelled_at, e.cancel_until, e.withdrawn_at,
                      ei.title, ei.description
               FROM events e
               JOIN events_i18n ei ON ei.event_id = e.id AND ei.lang = ?
               WHERE e.status = 'published'
               ORDER BY e.starts_at ASC
               LIMIT 20`,
            )
            .bind(lang)
            .all<Record<string, string>>()
        ).results ?? [];
      events = rawEvents
        .filter((e) => isEventUpcomingNow(e as unknown as CanonicalEvent, nowIso))
        .slice(0, 4);
    } catch {
      events =
        (
          await db
            .prepare(
              `SELECT e.starts_at, e.location, ei.title, ei.description
               FROM events e
               JOIN events_i18n ei ON ei.event_id = e.id AND ei.lang = ?
               WHERE e.status = 'published' AND substr(e.starts_at, 1, 10) >= ?
               ORDER BY e.starts_at ASC LIMIT 4`,
            )
            .bind(lang, todayIst)
            .all<Record<string, string>>()
        ).results ?? [];
    }
  }

  let statStudents = '742+';
  let statTeaching = 42;
  let statSupport = 14;
  let livestreamUrl = '';
  let livestreamTitle =
    lang === 'kn'
      ? 'ರಜತ ಜ್ಞಾನ ಸಂಭ್ರಮ — ನೇರಪ್ರಸಾರ ಮತ್ತು ಕಾರ್ಯಕ್ರಮದ ವೀಡಿಯೊಗಳು'
      : 'Rajatha Jnana Sambhrama — Live Stream & Event Videos';
  let livestreamActive = false;
  let homePhotos: Record<string, string>[] = [];
  let homeVideos: Record<string, string>[] = [];
  let plaquePhotoKey = '';

  if (db) {
    try {
      const settingRows =
        (
          await db
            .prepare(
              "SELECT key, value FROM settings WHERE key IN ('livestream_url', 'livestream_title', 'livestream_active', 'stat_students', 'stat_teaching_staff', 'stat_support_staff')",
            )
            .all<{ key: string; value: string }>()
        ).results ?? [];
      const sMap = new Map(settingRows.map((r) => [r.key, r.value]));
      if (sMap.get('stat_students')?.trim()) statStudents = sMap.get('stat_students')!.trim();
      if (sMap.get('stat_teaching_staff')?.trim()) statTeaching = Number(sMap.get('stat_teaching_staff')) || statTeaching;
      if (sMap.get('stat_support_staff')?.trim()) statSupport = Number(sMap.get('stat_support_staff')) || statSupport;
      livestreamUrl = (sMap.get('livestream_url') ?? '').trim();
      if (sMap.get('livestream_title')?.trim()) livestreamTitle = sMap.get('livestream_title')!.trim();
      livestreamActive = sMap.get('livestream_active') === '1' && Boolean(livestreamUrl);
    } catch {
      // settings table may not exist in minimal unit test env
    }
    try {
      homePhotos =
        (
          await db
            .prepare(
              `SELECT id, legacy_r2_key, caption_en, caption_kn
               FROM media
               WHERE kind = 'image' AND legacy_r2_key IS NOT NULL AND legacy_r2_key NOT LIKE 'faculty/%' AND id NOT LIKE 'med_fac_%' AND consent_status IN ('not_required', 'obtained')
               ORDER BY created_at DESC LIMIT 6`,
            )
            .all<Record<string, string>>()
        ).results ?? [];
      homeVideos =
        (
          await db
            .prepare(
              `SELECT id, youtube_id, caption_en, caption_kn
               FROM media
               WHERE kind = 'youtube' AND youtube_id IS NOT NULL AND consent_status IN ('not_required', 'obtained')
               ORDER BY created_at DESC LIMIT 6`,
            )
            .all<Record<string, string>>()
        ).results ?? [];
      const plaqueRow = await db
        .prepare(
          `SELECT legacy_r2_key FROM media
           WHERE kind = 'image' AND legacy_r2_key IS NOT NULL AND consent_status IN ('not_required', 'obtained')
             AND (caption_en LIKE '%Inauguration Plaque%' OR caption_en LIKE '%Rajatha Bhavana%' OR caption_en LIKE '%Belli Bhavana%')
           ORDER BY CASE WHEN caption_en LIKE '%Inauguration Plaque%' THEN 0 ELSE 1 END, created_at DESC
           LIMIT 1`,
        )
        .first<{ legacy_r2_key: string }>();
      if (plaqueRow?.legacy_r2_key) plaquePhotoKey = plaqueRow.legacy_r2_key;
    } catch {
      // media table may be absent in minimal test env
    }
  }

  const liveYtId = extractYouTubeId(livestreamUrl);
  const showcaseSlides: Array<{ img: string; title: string; subtitle: string; badge: string; fit: string }> = [
    ...homePhotos.map((p) => ({
      img: `/api/media/${p.legacy_r2_key}`,
      title: (lang === 'kn' && p.caption_kn ? p.caption_kn : p.caption_en) || 'Jnanavahini Campus Highlights',
      subtitle: lang === 'kn' ? 'ಇತ್ತೀಚಿನ ಕ್ಯಾಂಪಸ್ ಮತ್ತು ರಜತ ಮಹೋತ್ಸವದ ಕ್ಷಣಗಳು' : 'Recent Campus & Rajatha Jnana Sambhrama Moments',
      badge: lang === 'kn' ? 'ಕ್ಯಾಂಪಸ್ ಗ್ಯಾಲರಿ' : 'Live Campus Gallery',
      fit: 'object-cover',
    })),
    {
      img: lang === 'kn' ? '/assets/images/puc_results_2026_kn.jpg' : '/assets/images/puc_results_2026.jpg',
      title:
        lang === 'kn'
          ? '2025–26ರ II PUC ಶೇ.100 ಫಲಿತಾಂಶ — 8 ಅತ್ಯುನ್ನತ ಶ್ರೇಣಿ, 3 ಪ್ರಥಮ ಶ್ರೇಣಿ'
          : '100% II PUC Annual Result 2025–26 — 8 Distinctions, 3 First Class',
      subtitle:
        lang === 'kn'
          ? 'ಕೊಪ್ಪ ತಾಲೂಕಿನಲ್ಲಿ ಶೇ.100 ಫಲಿತಾಂಶ ಪಡೆದ ಏಕಮಾತ್ರ ಪಿಯು ಕಾಲೇಜು.'
          : 'The only PU College in Koppa Taluk with a 100% pass rate.',
      badge: lang === 'kn' ? 'ಶೇ.100 ಫಲಿತಾಂಶ' : '100% Board Result',
      fit: 'object-contain bg-slate-900',
    },
    {
      img: '/assets/images/puc_campus_banner.jpg',
      title:
        lang === 'kn'
          ? 'ಸುಸಜ್ಜಿತ ಪ್ರಯೋಗಾಲಯಗಳು, ಸ್ಮಾರ್ಟ್ ತರಗತಿಗಳು ಮತ್ತು 30 ಕಂಪ್ಯೂಟರ್ ಲ್ಯಾಬ್'
          : 'Modern Science Labs, Smart Classrooms & 30-Computer Lab',
      subtitle:
        lang === 'kn'
          ? 'PCMB, PCMC, EBCA ಜೊತೆಗೆ JEE / NEET / K-CET / CA & CS ತರಬೇತಿ.'
          : 'Integrated JEE, NEET, K-CET, CA & CS Foundation coaching with separate hostels.',
      badge: lang === 'kn' ? 'ಪಿಯುಸಿ ವಿಜ್ಞಾನ ಮತ್ತು ವಾಣಿಜ್ಯ' : 'PU College Facilities',
      fit: 'object-contain bg-slate-900',
    },
    ...SPORTS_GALLERY.slice(0, 4).map((s) => ({
      img: `/assets/images/${s.img}`,
      title: s.title,
      subtitle: lang === 'kn' ? 'ಜಿಲ್ಲಾ ಮತ್ತು ರಾಜ್ಯ ಮಟ್ಟದ ಕ್ರೀಡಾ ಸಾಧಕರು (2026–27)' : 'District & State-Level Sports Champions (2026–27)',
      badge: lang === 'kn' ? 'ಕ್ರೀಡಾ ಸಾಧನೆ' : 'Sports Excellence',
      fit: 'object-contain bg-slate-900',
    })),
  ];

  return c.html(
    <PublicLayout
      nonce={nonce}
      fullBleed={true}
      meta={{
        lang,
        title: t(lang, 'nav.home'),
        description: t(lang, 'site.tagline'),
        pathWithoutLang: '/',
        siteUrl: getSiteUrl(c.env),
      }}
    >
      {/* Pulsing Red WATCH LIVE Broadcast Banner (driven by Admin Settings) */}
      {livestreamActive && livestreamUrl && (
        <div class="bg-gradient-to-r from-red-700 via-red-600 to-amber-600 text-white border-b border-red-400/40">
          <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="inline-flex items-center gap-1.5 bg-white/15 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-wider shrink-0">
                <span class="w-2 h-2 rounded-full bg-white animate-pulse" />
                {lang === 'kn' ? 'ನೇರಪ್ರಸಾರ / ವೀಡಿಯೊ' : 'WATCH LIVE'}
              </span>
              <span class="text-xs sm:text-sm font-semibold truncate">{livestreamTitle}</span>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              {liveYtId ? (
                <button
                  type="button"
                  data-video-modal-yt={liveYtId}
                  data-video-title={livestreamTitle}
                  class="inline-flex items-center gap-1.5 bg-white text-red-700 hover:bg-red-50 font-bold text-xs px-3.5 py-1.5 rounded-lg shadow-sm transition-colors cursor-pointer"
                >
                  ▶ {lang === 'kn' ? 'ಇಲ್ಲಿಯೇ ವೀಕ್ಷಿಸಿ' : 'Watch Here'}
                </button>
              ) : null}
              <a
                href={livestreamUrl}
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex items-center gap-1.5 bg-black/25 hover:bg-black/35 text-white border border-white/30 font-bold text-xs px-3.5 py-1.5 rounded-lg transition-colors"
              >
                {lang === 'kn' ? 'YouTube ನಲ್ಲಿ ತೆರೆಯಿರಿ ↗' : 'Open Stream ↗'}
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Full-Bleed Crisp Campus Hero */}
      <section class="relative overflow-hidden bg-forest-900 text-white">
        <img
          src="/assets/images/campus_hero.jpg"
          alt="Jnanavahini Campus Koppa"
          fetchpriority="high"
          class="absolute inset-0 w-full h-full object-cover object-center opacity-75"
        />
        <div class="absolute inset-0 bg-gradient-to-r from-forest-900/95 via-forest-900/75 to-forest-900/20" />
        <div class="absolute inset-0 bg-gradient-to-t from-forest-900/80 via-transparent to-transparent" />

        <div class="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 sm:pt-16 lg:pt-20 pb-20 sm:pb-24">
          <div class="max-w-2xl">
            <div class="inline-flex items-center gap-2 bg-saffron-500/20 border border-saffron-400/45 text-saffron-100 px-3.5 py-1 rounded-full text-xs sm:text-sm font-semibold mb-4 backdrop-blur-sm">
              <span>{t(lang, 'home.hero_badge')}</span>
            </div>
            <h1 class="font-heading text-3xl sm:text-4xl lg:text-[42px] font-bold text-white leading-tight mb-4 drop-shadow-sm">
              {t(lang, 'home.hero_title')}
            </h1>
            <p class="text-sm sm:text-base text-forest-50/95 leading-relaxed mb-7 max-w-xl">
              {t(lang, 'home.hero_sub').replace('742+', statStudents)}
            </p>
            <div class="flex flex-wrap items-center gap-3">
              <a
                href={`/${lang}/admissions`}
                class="inline-flex items-center gap-2 bg-saffron-500 hover:bg-saffron-600 text-forest-950 font-bold text-sm px-6 py-3 rounded-xl shadow-lg transition-all"
              >
                {t(lang, 'home.cta_admissions')}
              </a>
              <a
                href={`/${lang}/donate`}
                class="inline-flex items-center gap-2 bg-white/15 hover:bg-white/25 text-white border border-white/30 backdrop-blur-md font-semibold text-sm px-6 py-3 rounded-xl transition-all"
              >
                {t(lang, 'home.cta_donate')}
              </a>
              <button
                type="button"
                data-ask-jnanamitra={lang === 'kn' ? '2026-27 ಪ್ರವೇಶಾತಿ, ಪಿಯುಸಿ ವಿಭಾಗಗಳು ಮತ್ತು ಶುಲ್ಕ ರಿಯಾಯಿತಿ ಬಗ್ಗೆ ತಿಳಿಸಿ.' : 'Tell me about 2026-27 admissions, PUC streams, and fee concessions.'}
                class="hidden sm:inline-flex items-center gap-2 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-100 border border-emerald-300/40 backdrop-blur-md font-semibold text-sm px-5 py-3 rounded-xl transition-all cursor-pointer"
              >
                ✨ {lang === 'kn' ? 'ಜ್ಞಾನಮಿತ್ರ AI ಕೇಳಿ' : 'Ask JnanaMitra AI'}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Elevated 4 Impact Stat Cards cleanly overlapping the Hero base */}
      <div class="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-10 sm:-mt-12 mb-12">
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5">
          <div class="bg-white rounded-2xl p-4 sm:p-5 shadow-lg border border-slate-200/90">
            <div class="font-heading text-2xl sm:text-3xl font-extrabold text-forest-900">{statStudents}</div>
            <div class="text-xs sm:text-sm font-bold text-forest-800 mt-1">
              {lang === 'kn' ? `ವಿದ್ಯಾರ್ಥಿಗಳು • ${statTeaching + statSupport} ಸಿಬ್ಬಂದಿ` : `Students • ${statTeaching + statSupport} Staff`}
            </div>
            <div class="text-[11px] text-slate-500 mt-0.5">
              {lang === 'kn' ? '2002 ರಲ್ಲಿ 7 ವಿದ್ಯಾರ್ಥಿಗಳಿಂದ ಆರಂಭ' : 'Grown from 7 students in 2002'}
            </div>
          </div>
          <div class="bg-white rounded-2xl p-4 sm:p-5 shadow-lg border border-slate-200/90">
            <div class="font-heading text-2xl sm:text-3xl font-extrabold text-saffron-600">12 Yrs</div>
            <div class="text-xs sm:text-sm font-bold text-forest-900 mt-1">
              {lang === 'kn' ? 'ಸತತ 100% SSLC ಫಲಿತಾಂಶ' : '100% Consecutive SSLC Pass'}
            </div>
            <div class="text-[11px] text-slate-500 mt-0.5">
              {lang === 'kn' ? 'ಕೊಪ್ಪ ತಾಲೂಕಿಗೆ 1ನೇ • ರಾಜ್ಯಕ್ಕೆ 6ನೇ' : '1st in Koppa Taluk • 6th in State'}
            </div>
          </div>
          <div class="bg-white rounded-2xl p-4 sm:p-5 shadow-lg border border-slate-200/90">
            <div class="font-heading text-2xl sm:text-3xl font-extrabold text-forest-900">100%</div>
            <div class="text-xs sm:text-sm font-bold text-forest-800 mt-1">
              {lang === 'kn' ? 'II PUC ಪ್ರಥಮ ಬ್ಯಾಚ್ ಫಲಿತಾಂಶ (2025–26)' : 'Maiden II PUC Board Pass (2025–26)'}
            </div>
            <div class="text-[11px] text-slate-500 mt-0.5">
              {lang === 'kn' ? 'ಕೊಪ್ಪ ತಾಲೂಕಿನ ಏಕಮಾತ್ರ 100% ಕಾಲೇಜು' : 'Only 100% PU College in Koppa Taluk'}
            </div>
          </div>
          <div class="bg-white rounded-2xl p-4 sm:p-5 shadow-lg border border-slate-200/90">
            <div class="font-heading text-2xl sm:text-3xl font-extrabold text-saffron-600">20+ Yrs</div>
            <div class="text-xs sm:text-sm font-bold text-forest-900 mt-1">
              {lang === 'kn' ? 'ಉಚಿತ ಮಧ್ಯಾಹ್ನದ ಭೋಜನ' : 'Free Mid-Day Meals'}
            </div>
            <div class="text-[11px] text-slate-500 mt-0.5">Sharada Prasada • Sringeri Sri Matha</div>
          </div>
        </div>
      </div>

      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        {/* 5 Institutional Wings */}
        <section>
          <div class="flex flex-wrap items-end justify-between gap-4 mb-6">
            <div>
              <p class="text-xs font-bold uppercase tracking-wider text-saffron-700">
                {lang === 'kn' ? 'ಶಿಶು ಮಂದಿರದಿಂದ ಪಿಯುಸಿವರೆಗೆ + ಉಚಿತ ವಿಶೇಷ ಶಿಕ್ಷಣ' : 'Pre-KG to PUC + Free Special Education'}
              </p>
              <h2 class="font-heading text-2xl sm:text-3xl font-bold text-forest-900 mt-1">{t(lang, 'home.wings_heading')}</h2>
            </div>
            <a href={`/${lang}/wings`} class="text-sm font-semibold text-forest-800 hover:text-saffron-700 underline">
              {lang === 'kn' ? 'ಎಲ್ಲಾ ವಿಭಾಗಗಳನ್ನು ನೋಡಿ →' : 'Explore all institutions →'}
            </a>
          </div>
          <div class="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
            {wings.map((w) => (
              <a
                href={`/${lang}/wings/${w.slug}`}
                class="group bg-white rounded-2xl p-6 border border-slate-200 hover:border-forest-600 shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
              >
                <div>
                  <span class="inline-block text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-forest-50 text-forest-800 mb-3">
                    {w.slug}
                  </span>
                  <h3 class="font-heading font-bold text-lg text-forest-900 group-hover:text-forest-700 mb-2">{w.name}</h3>
                  <p class="text-sm text-slate-600 leading-relaxed">{w.short_desc}</p>
                </div>
                <span class="mt-4 text-xs font-bold text-saffron-700">
                  {lang === 'kn' ? 'ಹೆಚ್ಚಿನ ವಿವರ →' : 'Learn more →'}
                </span>
              </a>
            ))}
          </div>
        </section>

        {/* Silver Jubilee "Rajatha Bhavana" & ₹5 Crore Vision Spotlight */}
        <section class="bg-forest-900 text-white rounded-3xl overflow-hidden shadow-lg grid md:grid-cols-2">
          <div class="p-8 sm:p-10 flex flex-col justify-center">
            <span class="inline-block w-fit text-xs font-bold uppercase tracking-wider bg-saffron-500/20 text-saffron-400 border border-saffron-400/40 px-3 py-1 rounded-full mb-4">
              {lang === 'kn' ? 'ರಜತ ಜ್ಞಾನ ಸಂಭ್ರಮ (2002–2026)' : 'Rajatha Jnana Sambhrama (2002–2026)'}
            </span>
            <h2 class="font-heading text-2xl sm:text-3xl font-bold mb-3">
              {lang === 'kn' ? 'ನೂತನ "ರಜತ ಭವನ" (₹2.30 ಕೋಟಿ) ಮತ್ತು ₹5 ಕೋಟಿ ರಜತ ಅಭಿವೃದ್ಧಿ ನಿಧಿ' : 'New "Rajatha Bhavana" (₹2.30 Cr) & ₹5 Cr Silver Jubilee Vision'}
            </h2>
            <p class="text-sm sm:text-base text-forest-100/90 leading-relaxed mb-6">
              {lang === 'kn'
                ? 'ಡಿಸೆಂಬರ್ 5, 2026 ರಂದು ಶೃಂಗೇರಿ ಶ್ರೀಮಠದ ಆಡಳಿತಾಧಿಕಾರಿ ಶ್ರೀ ಪಿ.ಎ. ಮುರಳಿ ಅವರಿಂದ ಲೋಕಾರ್ಪಣೆಗೊಂಡ ನೂತನ ರಜತ ಭವನದ ಜೊತೆಗೆ ಮಲೆನಾಡು ವಿದ್ಯಾರ್ಥಿಗಳಿಗೆ ವಸತಿ ನಿಲಯ, ಶಾಲಾ ವಾಹನಗಳು, ಗ್ರಂಥಾಲಯ, ಸಭಾಂಗಣ ಹಾಗೂ ಕನಿಷ್ಠ 100 ಆರ್ಥಿಕವಾಗಿ ಹಿಂದುಳಿದ ಮಕ್ಕಳಿಗೆ ಉಚಿತ ಶಿಕ್ಷಣ ನೀಡುವ ಗುರಿ.'
                : 'Inaugurated on December 5, 2026 by Sri P.A. Murali (Administrator, Sri Sharada Peetham, Sringeri). Join our ₹5 Crore Silver Jubilee mission to complete Rajatha Bhavana, expand Malnad student hostels & buses, build a spacious auditorium & library, and sponsor free education for 100+ deserving children.'}
            </p>
            <div class="flex flex-wrap gap-3">
              <a href={`/${lang}/donate`} class="bg-saffron-500 hover:bg-saffron-600 text-forest-950 font-bold text-sm px-5 py-2.5 rounded-xl">
                {lang === 'kn' ? 'ರಜತ ನಿಧಿಗೆ ದೇಣಿಗೆ ನೀಡಿ' : 'Support Silver Jubilee Appeal'}
              </a>
              <a href={`/${lang}/events`} class="border border-white/35 text-white hover:bg-white/10 font-semibold text-sm px-5 py-2.5 rounded-xl">
                {lang === 'kn' ? 'ಕಾರ್ಯಕ್ರಮಗಳ ವೇಳಾಪಟ್ಟಿ' : 'Celebration Schedule'}
              </a>
            </div>
          </div>
          <div class="relative min-h-[280px] bg-forest-950 flex items-center justify-center overflow-hidden">
            <img
              src={
                plaquePhotoKey
                  ? `/api/media/${plaquePhotoKey}`
                  : homePhotos.length > 0 && homePhotos[0]?.legacy_r2_key
                    ? `/api/media/${homePhotos[0].legacy_r2_key}`
                    : '/assets/images/campus_hero.jpg'
              }
              alt="Unveiling of the Rajatha Bhavana Inauguration Plaque (Dec 5, 2026) — Jnanavahini Koppa"
              loading="lazy"
              class="absolute inset-0 w-full h-full object-cover object-top opacity-85"
            />
            <div class="absolute inset-0 bg-gradient-to-t from-forest-950/90 via-forest-950/45 to-forest-950/20" />
            <div class="relative z-10 w-full p-6 sm:p-7 self-end">
              <div class="grid grid-cols-2 gap-2.5 text-left">
                <div class="bg-forest-950/80 backdrop-blur-md border border-saffron-400/35 rounded-xl p-3">
                  <div class="text-saffron-400 font-heading font-extrabold text-base">₹2.30 Cr</div>
                  <div class="text-[11px] text-forest-100 font-medium">{lang === 'kn' ? 'ನೂತನ ರಜತ ಭವನ' : 'New Rajatha Bhavana'}</div>
                </div>
                <div class="bg-forest-950/80 backdrop-blur-md border border-white/20 rounded-xl p-3">
                  <div class="text-saffron-400 font-heading font-extrabold text-base">100+</div>
                  <div class="text-[11px] text-forest-100 font-medium">{lang === 'kn' ? 'ಉಚಿತ ವಿದ್ಯಾರ್ಥಿ ವೇತನ' : 'Free Scholarships'}</div>
                </div>
                <div class="bg-forest-950/80 backdrop-blur-md border border-white/20 rounded-xl p-3">
                  <div class="text-saffron-400 font-heading font-extrabold text-base">{lang === 'kn' ? 'ಹಾಸ್ಟೆಲ್ & ಬಸ್' : 'Hostels & Buses'}</div>
                  <div class="text-[11px] text-forest-100 font-medium">{lang === 'kn' ? 'ಮಲೆನಾಡು ವಿದ್ಯಾರ್ಥಿಗಳಿಗೆ' : 'For Rural Malnad'}</div>
                </div>
                <div class="bg-forest-950/80 backdrop-blur-md border border-white/20 rounded-xl p-3">
                  <div class="text-saffron-400 font-heading font-extrabold text-base">80G · 12A</div>
                  <div class="text-[11px] text-forest-100 font-medium">{lang === 'kn' ? 'ತೆರಿಗೆ ವಿನಾಯಿತಿ' : 'CSR & Tax Exempt'}</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Live Notice Board & Upcoming Silver Jubilee Events (Human-formatted dates + Localized links) */}
        <section class="grid lg:grid-cols-2 gap-8">
          <div class="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200 shadow-sm">
            <div class="flex items-center justify-between mb-4">
              <h2 class="font-heading text-xl font-bold text-forest-900">{t(lang, 'home.notices_heading')}</h2>
              <a href={`/${lang}/notices`} class="text-xs font-bold text-saffron-700 underline">
                {lang === 'kn' ? 'ಎಲ್ಲವನ್ನೂ ನೋಡಿ' : 'View all'}
              </a>
            </div>
            <ul class="space-y-3">
              {notices.map((n) => (
                <li class="p-4 rounded-xl bg-cream border border-slate-200/80">
                  <a href={`/${lang}/notices/${n.slug}`} class="font-bold text-forest-900 hover:underline block">
                    {n.title}
                  </a>
                  <p class="text-xs text-slate-600 mt-1">{n.excerpt}</p>
                </li>
              ))}
            </ul>
          </div>

          <div class="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200 shadow-sm">
            <div class="flex items-center justify-between mb-4">
              <h2 class="font-heading text-xl font-bold text-forest-900">{t(lang, 'home.events_heading')}</h2>
              <a href={`/${lang}/events`} class="text-xs font-bold text-saffron-700 underline">
                {lang === 'kn' ? 'ಕ್ಯಾಲೆಂಡರ್ ಮತ್ತು .ics' : 'Calendar & .ics'}
              </a>
            </div>
            {events.length > 0 ? (
              <ul class="space-y-3">
                {events.map((ev) => (
                  <li class="p-4 rounded-xl bg-cream border border-slate-200/80">
                    <div class="text-[11px] font-bold text-saffron-700">{formatEventDate(ev.starts_at, lang)}</div>
                    <div class="font-bold text-forest-900 mt-0.5">{ev.title}</div>
                    <p class="text-xs text-slate-600 mt-1">{ev.description}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <div class="p-5 rounded-xl bg-cream border border-slate-200/80 text-center space-y-2">
                <p class="text-sm font-semibold text-forest-900">
                  {lang === 'kn' ? 'ಮುಂಬರುವ ಕಾರ್ಯಕ್ರಮಗಳ ವೇಳಾಪಟ್ಟಿ ಶೀಘ್ರದಲ್ಲೇ ಪ್ರಕಟವಾಗಲಿದೆ.' : 'Upcoming campus events will be announced shortly.'}
                </p>
                <p class="text-xs text-slate-600">
                  {lang === 'kn'
                    ? 'ರಜತ ಜ್ಞಾನ ಸಂಭ್ರಮದ ಇತ್ತೀಚಿನ ಕಾರ್ಯಕ್ರಮಗಳ ವಿವರಗಳಿಗಾಗಿ ಕ್ಯಾಲೆಂಡರ್ ಪುಟವನ್ನು ನೋಡಿ.'
                    : 'Browse our recent Rajatha Jnana Sambhrama highlights and completed events archive.'}
                </p>
                <a href={`/${lang}/events`} class="inline-block text-xs font-bold text-saffron-700 underline pt-1">
                  {lang === 'kn' ? 'ಇತ್ತೀಚಿನ ಕಾರ್ಯಕ್ರಮಗಳನ್ನು ನೋಡಿ →' : 'View Recent Event Highlights →'}
                </a>
              </div>
            )}
          </div>
        </section>

        {/* Interactive Campus, Silver Jubilee & Achievements Showcase Slideshow */}
        <section class="space-y-6">
          <div class="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p class="text-xs font-bold uppercase tracking-wider text-saffron-700">
                {lang === 'kn' ? 'ಕ್ಯಾಂಪಸ್ ಗ್ಯಾಲರಿ • 100% ಫಲಿತಾಂಶ • ಕ್ರೀಡಾ ಸಾಧನೆಗಳು' : 'Campus Gallery • 100% Board Results • Sports Champions'}
              </p>
              <h2 class="font-heading text-2xl sm:text-3xl font-bold text-forest-900 mt-1">
                {lang === 'kn' ? 'ಕ್ಯಾಂಪಸ್ ಮತ್ತು ರಜತ ಮಹೋತ್ಸವದ ಪ್ರದರ್ಶನ' : 'Campus & Silver Jubilee Showcase'}
              </h2>
            </div>
            <div class="flex items-center gap-4">
              <a href={`/${lang}/campus-life`} class="text-sm font-semibold text-forest-800 underline">
                {lang === 'kn' ? 'ಪೂರ್ಣ ಗ್ಯಾಲರಿ →' : 'Full Gallery →'}
              </a>
              <a href={`/${lang}/results`} class="text-sm font-semibold text-saffron-700 underline">
                {lang === 'kn' ? 'ಫಲಿತಾಂಶಗಳು →' : 'Results →'}
              </a>
            </div>
          </div>

          <div
            data-slideshow="home"
            class="relative rounded-3xl overflow-hidden bg-forest-950 border border-forest-800/40 shadow-xl"
          >
            <div class="relative aspect-[16/9] sm:aspect-[21/9] w-full overflow-hidden bg-slate-950">
              {showcaseSlides.map((slide, idx) => (
                <div
                  data-slide={String(idx)}
                  class={idx === 0 ? 'absolute inset-0 w-full h-full' : 'absolute inset-0 w-full h-full hidden'}
                >
                  <img
                    src={slide.img}
                    alt={slide.title}
                    loading={idx === 0 ? 'eager' : 'lazy'}
                    class={`w-full h-full ${slide.fit}`}
                  />
                  <div class="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
                  <div class="absolute bottom-0 left-0 right-0 p-5 sm:p-8 text-white">
                    <span class="inline-block text-[11px] font-bold uppercase tracking-wider bg-saffron-500 text-forest-950 px-3 py-0.5 rounded-full mb-2">
                      {slide.badge}
                    </span>
                    <h3 class="font-heading text-lg sm:text-2xl font-bold leading-snug max-w-3xl">{slide.title}</h3>
                    <p class="text-xs sm:text-sm text-white/85 mt-1 max-w-2xl">{slide.subtitle}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* Prev / Next Controls (positioned upper-middle on phones so captions stay clear) */}
            <button
              type="button"
              data-slide-prev="1"
              aria-label="Previous slide"
              class="absolute left-3 sm:left-4 top-[36%] sm:top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center border border-white/25 backdrop-blur-sm transition-colors cursor-pointer"
            >
              ‹
            </button>
            <button
              type="button"
              data-slide-next="1"
              aria-label="Next slide"
              class="absolute right-3 sm:right-4 top-[36%] sm:top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center border border-white/25 backdrop-blur-sm transition-colors cursor-pointer"
            >
              ›
            </button>

            {/* Bottom Dots, Pause/Play & Counter Bar */}
            <div class="bg-forest-950/95 px-4 sm:px-5 py-2.5 flex items-center justify-between gap-3 border-t border-white/10">
              <div class="flex items-center gap-1.5" role="tablist" aria-label="Slideshow navigation">
                {showcaseSlides.map((_, idx) => (
                  <button
                    type="button"
                    data-slide-dot={String(idx)}
                    aria-label={`Slide ${idx + 1}`}
                    aria-selected={idx === 0 ? 'true' : 'false'}
                    class={`h-2.5 rounded-full transition-all cursor-pointer ${idx === 0 ? 'bg-saffron-400 w-7' : 'bg-white/50 w-2.5'}`}
                  />
                ))}
              </div>
              <div class="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  data-slide-toggle="1"
                  aria-pressed="false"
                  class="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-forest-100 text-[11px] font-semibold cursor-pointer"
                >
                  {lang === 'kn' ? '❚❚ ವಿರಾಮ' : '❚❚ Pause'}
                </button>
                <span data-slide-counter="1" class="text-xs font-mono font-semibold text-forest-200">
                  1 / {showcaseSlides.length}
                </span>
              </div>
            </div>
          </div>

          {/* Latest Event Videos & Livestreams Strip */}
          {(homeVideos.length > 0 || livestreamUrl) && (
            <div class="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200 shadow-sm space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p class="text-[11px] font-bold uppercase tracking-wider text-red-600">
                    {lang === 'kn' ? 'ವೀಡಿಯೊ ಮತ್ತು ನೇರಪ್ರಸಾರ' : 'Videos & Livestreams'}
                  </p>
                  <h3 class="font-heading text-xl font-bold text-forest-900">
                    {lang === 'kn' ? 'ರಜತ ಜ್ಞಾನ ಸಂಭ್ರಮ ಮತ್ತು ಕ್ಯಾಂಪಸ್ ವೀಡಿಯೊಗಳು' : 'Rajatha Jnana Sambhrama & Campus Videos'}
                  </h3>
                </div>
                {livestreamUrl && (
                  <a
                    href={livestreamUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    class="inline-flex items-center gap-1.5 bg-red-600 hover:bg-red-700 text-white font-bold text-xs px-4 py-2 rounded-xl transition-colors"
                  >
                    ▶ {lang === 'kn' ? 'ಎಲ್ಲಾ ನೇರಪ್ರಸಾರ ವೀಡಿಯೊಗಳು ↗' : 'Watch Live / Event Channel ↗'}
                  </a>
                )}
              </div>
              {homeVideos.length > 0 && (
                <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {homeVideos.slice(0, 3).map((v) => {
                    const vTitle = (lang === 'kn' && v.caption_kn ? v.caption_kn : v.caption_en) || 'Campus Video';
                    return (
                      <button
                        type="button"
                        data-video-modal-yt={v.youtube_id}
                        data-video-title={vTitle}
                        class="group text-left bg-slate-900 rounded-2xl overflow-hidden border border-slate-200 shadow-sm hover:shadow-md transition-all cursor-pointer"
                      >
                        <div class="relative aspect-video bg-slate-900 overflow-hidden">
                          <img
                            src={`https://i.ytimg.com/vi/${v.youtube_id}/hqdefault.jpg`}
                            alt={vTitle}
                            loading="lazy"
                            class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 opacity-90"
                          />
                          <div class="absolute inset-0 flex items-center justify-center bg-black/25 group-hover:bg-black/40 transition-colors">
                            <span class="w-12 h-12 rounded-full bg-red-600 text-white flex items-center justify-center text-lg shadow-lg">▶</span>
                          </div>
                        </div>
                        <div class="p-3 bg-white text-xs font-bold text-forest-900 line-clamp-2">{vTitle}</div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Navachetana Free Special Education Spotlight */}
        <section class="bg-white rounded-3xl overflow-hidden border-2 border-forest-800/20 shadow-sm grid lg:grid-cols-5 items-stretch">
          <div class="lg:col-span-3 p-7 sm:p-10 flex flex-col justify-between gap-5">
            <div>
              <span class="inline-block text-xs font-bold uppercase tracking-wider bg-forest-50 text-forest-800 border border-forest-200 px-3 py-1 rounded-full mb-3">
                100% Free Seva Since Feb 26, 2006 • Seva Vahini Trust (80G / 12A / CSR)
              </span>
              <h2 class="font-heading text-2xl sm:text-3xl font-bold text-forest-900 mb-2">{t(lang, 'wing.navachetana')}</h2>
              <p class="text-sm sm:text-base text-slate-700 leading-relaxed">
                {lang === 'kn'
                  ? 'ಬೆಂಗಳೂರಿನ ಅರುಣಚೇತನ ಸಂಸ್ಥೆಯ ಮಾರ್ಗದರ್ಶನದಲ್ಲಿ 2006 ರಲ್ಲಿ ಆರಂಭಗೊಂಡ ನವಚೇತನ ಕೇಂದ್ರವು ವಿಶೇಷ ಅಗತ್ಯವಿರುವ ಮಕ್ಕಳಿಗೆ ಸಂಪೂರ್ಣ ಉಚಿತ IEP, ವಾಕ್ ಚಿಕಿತ್ಸೆ, ಫಿಸಿಯೋಥೆರಪಿ, ವೃತ್ತಿಪರ ಮಾರ್ಗದರ್ಶನ ಮತ್ತು ಪೋಷಕರ ಸಮಾಲೋಚನೆ ನೀಡುತ್ತಿದೆ.'
                  : 'Established on February 26, 2006 with guidance from Sri Arunachetana (Bengaluru) and classroom support from Karnataka Bank, Navachetana provides 100% free Individualized Education Plans (IEP), Speech Therapy, Physiotherapy, Occupational Guidance, and Parent Counseling across Malnad.'}
              </p>
            </div>
            <div class="flex flex-wrap gap-3">
              <a href={`/${lang}/wings/navachetana`} class="bg-forest-900 hover:bg-forest-800 text-white font-bold text-sm px-5 py-2.5 rounded-xl">
                {lang === 'kn' ? 'ನವಚೇತನ ವಿವರ ಮತ್ತು ಫೋಟೋಗಳು' : 'Explore Navachetana'}
              </a>
              <a href={`/${lang}/donate`} class="bg-saffron-500 hover:bg-saffron-600 text-forest-950 font-bold text-sm px-5 py-2.5 rounded-xl">
                {lang === 'kn' ? 'ದೇಣಿಗೆ ನೀಡಿ (80G)' : 'Donate (80G)'}
              </a>
            </div>
          </div>
          <div class="lg:col-span-2 min-h-[240px] bg-forest-50">
            <img
              src="/assets/images/navachetana_group.jpg"
              alt="Navachetana Special Education Centre, Koppa"
              loading="lazy"
              class="w-full h-full object-cover"
            />
          </div>
        </section>
      </div>
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/about', async (c) => {
  const lang = parseLang(c.req.param('lang'));
  let statStudents = '742+';
  if (c.env?.DB) {
    try {
      const sRow = await c.env.DB.prepare("SELECT value FROM settings WHERE key = 'stat_students'").first<{ value: string }>();
      if (sRow?.value?.trim()) statStudents = sRow.value.trim();
    } catch {
      // fallback
    }
  }
  const dbPeople = await fetchActivePeople(c.env?.DB, lang);
  const trustMembers = dbPeople.filter((p) => p.category === 'trust');
  const societyMembers = dbPeople.filter((p) => p.category === 'leadership');
  const displayTrust =
    trustMembers.length > 0
      ? trustMembers
      : LEADERSHIP_ROSTER.filter((p) => p.category === 'trust').map((p) => ({
          name: lang === 'kn' ? p.nameKn : p.nameEn,
          role: lang === 'kn' ? p.roleKn : p.roleEn,
          qual: '',
          category: 'trust',
          photoKey: '',
        }));
  const displaySociety =
    societyMembers.length > 0
      ? societyMembers
      : LEADERSHIP_ROSTER.filter((p) => p.category === 'leadership').map((p) => ({
          name: lang === 'kn' ? p.nameKn : p.nameEn,
          role: lang === 'kn' ? p.roleKn : p.roleEn,
          qual: '',
          category: 'leadership',
          photoKey: '',
        }));
  const pillars = [
    {
      titleEn: 'Physically Vibrant',
      titleKn: 'ದೈಹಿಕ ಸದೃಢತೆ',
      descEn: 'Daily yoga, outdoor sports, bandset discipline, and healthy habits.',
      descKn: 'ದೈನಂದಿನ ಯೋಗ, ಹೊರಾಂಗಣ ಕ್ರೀಡೆ, ಬ್ಯಾಂಡ್‌ಸೆಟ್ ಶಿಸ್ತು ಮತ್ತು ಆರೋಗ್ಯಕರ ಅಭ್ಯಾಸಗಳು.',
    },
    {
      titleEn: 'Intellectually Superior',
      titleKn: 'ಬೌದ್ಧಿಕ ಶ್ರೇಷ್ಠತೆ',
      descEn: 'Strong academics, science & computer labs, and original thinking.',
      descKn: 'ಗಟ್ಟಿ ಶೈಕ್ಷಣಿಕ ತಳಹದಿ, ವಿಜ್ಞಾನ ಮತ್ತು ಕಂಪ್ಯೂಟರ್ ಲ್ಯಾಬ್‌ಗಳು ಹಾಗೂ ಸೃಜನಶೀಲ ಚಿಂತನೆ.',
    },
    {
      titleEn: 'Emotionally Patriotic',
      titleKn: 'ಭಾವನಾತ್ಮಕ ದೇಶಪ್ರೇಮ',
      descEn: 'Love for motherland, family respect, and fearless confidence.',
      descKn: 'ದೇಶಭಕ್ತಿ, ಕುಟುಂಬ ಗೌರವ ಮತ್ತು ನಿರ್ಭೀತ ಆತ್ಮವಿಶ್ವಾಸ.',
    },
    {
      titleEn: 'Socially Useful',
      titleKn: 'ಸಾಮಾಜಿಕ ಉಪಯುಕ್ತತೆ',
      descEn: 'Co-operation over competition, empathy, and rural community seva.',
      descKn: 'ಪೈಪೋಟಿಗಿಂತ ಸಹಕಾರ, ಅನುಕಂಪ ಮತ್ತು ಗ್ರಾಮೀಣ ಸಮಾಜ ಸೇವೆ.',
    },
    {
      titleEn: 'Spiritually Rooted',
      titleKn: 'ಆಧ್ಯಾತ್ಮಿಕ ಬೇರುಗಳು',
      descEn: 'Indian cultural ethos, daily gratitude, and enduring moral character.',
      descKn: 'ಭಾರತೀಯ ಸಂಸ್ಕೃತಿ, ದೈನಂದಿನ ಪ್ರಾರ್ಥನೆ ಮತ್ತು ಶಾಶ್ವತ ನೈತಿಕ ಮೌಲ್ಯಗಳು.',
    },
  ];

  const timeline = [
    {
      year: '1998',
      titleEn: 'Prabodhini Shishu Mandira',
      titleKn: 'ಪ್ರಬೋಧಿನಿ ಶಿಶು ಮಂದಿರ',
      descEn: 'Began on a humble home verandah and moved into its own tiled building in 1998, sowing the seeds of joyful mother-tongue early education.',
      descKn: 'ಹರಿಹರಪುರ ಪ್ರಬೋಧಿನಿ ಗುರುಕುಲದ ಪ್ರೇರಣೆಯಿಂದ ಕೊಪ್ಪದಲ್ಲಿ ಮಾತೃಭಾಷಾ ಪೂರ್ವ ಪ್ರಾಥಮಿಕ ಶಿಕ್ಷಣದ ಬೀಜಾಂಕುರ.',
    },
    {
      year: 'May 2002',
      titleEn: 'Nachiketha Primary School — 7 Children in a Rented Room',
      titleKn: 'ನಚಿಕೇತ ಪ್ರಾಥಮಿಕ ಶಾಲೆ — 7 ಮಕ್ಕಳೊಂದಿಗೆ ಆರಂಭ',
      descEn: 'Started on May 23, 2002 with just 7 children in a temporary rented room at Bettigere Krishnabhatta Brahmana Vidyarthi Nilaya, guided by Vidya Bharati.',
      descKn: 'ಮೇ 23, 2002 ರಂದು ಶ್ರೀ ಸ್ವಯಂಪ್ರಕಾಶ ಸಚ್ಚಿದಾನಂದ ಸರಸ್ವತಿ ಸ್ವಾಮೀಜಿ ಅವರಿಂದ 7 ವಿದ್ಯಾರ್ಥಿಗಳೊಂದಿಗೆ ಉದ್ಘಾಟನೆ.',
    },
    {
      year: 'Nov 2005',
      titleEn: 'Seva Vahini Trust (R.) & Own Campus',
      titleKn: 'ಸೇವಾವಾಹಿನೀ ಟ್ರಸ್ಟ್ (ರಿ.) ಮತ್ತು ಸ್ವಂತ ಕ್ಯಾಂಪಸ್',
      descEn: 'Seva Vahini Trust (R.) established (80G, 12A, CSR); land in Koppa donated by Smt. Uma Krishnamurthy, and own school building inaugurated on Nov 11, 2005.',
      descKn: 'ಶ್ರೀಮತಿ ಉಮಾ ಕೃಷ್ಣಮೂರ್ತಿ ದಾನ ನೀಡಿದ ಕಾಳಿದಾಸ ರಸ್ತೆಯ ನಿವೇಶನದಲ್ಲಿ ನವೆಂಬರ್ 11, 2005 ರಂದು ಸ್ವಂತ ಶಾಲಾ ಕಟ್ಟಡ ಉದ್ಘಾಟನೆ.',
    },
    {
      year: 'Feb 2006',
      titleEn: 'Navachetana — Flagship Philanthropic Seva',
      titleKn: 'ನವಚೇತನ — ಉಚಿತ ವಿಶೇಷ ಶಿಕ್ಷಣ ಕೇಂದ್ರ',
      descEn: 'Launched on Feb 26, 2006 with guidance from Sri Arunachetana, Bengaluru — 100% free education & therapy for differently-abled children across Koppa taluk.',
      descKn: 'ಫೆಬ್ರವರಿ 26, 2006 ರಂದು ವಿಶೇಷ ಅಗತ್ಯವಿರುವ ಮಕ್ಕಳಿಗಾಗಿ ಸಂಪೂರ್ಣ ಉಚಿತ ಶಿಕ್ಷಣ ಮತ್ತು ಥೆರಪಿ ಕೇಂದ್ರ ಆರಂಭ.',
    },
    {
      year: 'Jul 2011',
      titleEn: 'Jnanavahini English Medium High School',
      titleKn: 'ಜ್ಞಾನವಾಹಿನೀ ಆಂಗ್ಲ ಮಾಧ್ಯಮ ಪ್ರೌಢಶಾಲೆ',
      descEn: 'Inaugurated on July 18, 2011 by Education Minister Sri Vishveshwara Hegde Kageri. Achieved 12 consecutive years of 100% SSLC pass (1st in Koppa Taluk, 6th in State).',
      descKn: 'ಜುಲೈ 18, 2011 ರಂದು ಪ್ರೌಢಶಾಲೆ ಉದ್ಘಾಟನೆ; 2013–14 ರಿಂದ ಸತತ 12 ವರ್ಷ 100% SSLC ಫಲಿತಾಂಶ.',
    },
    {
      year: '2024–26',
      titleEn: 'Jnanavahini Pre-University College',
      titleKn: 'ಜ್ಞಾನವಾಹಿನೀ ಪದವಿಪೂರ್ವ ಕಾಲೇಜು',
      descEn: 'Launched Commerce (2024–25, 100% pass in maiden II PUC board batch) and Science (PCMB/PCMC) with ~100 students, 12 lecturers, and integrated NEET, JEE, K-CET & CA/CS coaching.',
      descKn: 'ಮೇ 2024 ರಲ್ಲಿ ಪಿಯು ಕಾಲೇಜು ಆರಂಭ (ಪ್ರಥಮ ಬ್ಯಾಚ್ 100% ಫಲಿತಾಂಶ); ವಿಜ್ಞಾನ (PCMB/PCMC) ಮತ್ತು ವಾಣಿಜ್ಯ (EBCA) ವಿಭಾಗಗಳು.',
    },
    {
      year: 'Dec 2026',
      titleEn: 'Silver Jubilee & Rajatha Bhavana Inauguration',
      titleKn: 'ರಜತ ಮಹೋತ್ಸವ ಮತ್ತು ರಜತ ಭವನ ಲೋಕಾರ್ಪಣೆ',
      descEn: `Inauguration of ₹2.30 Crore Rajatha Bhavana on Dec 5, 2026 with Sringeri Sri Matha & Karnataka Bank CSR support, celebrating 25 years and ${statStudents} students.`,
      descKn: `ಡಿಸೆಂಬರ್ 5, 2026 ರಂದು ₹2.30 ಕೋಟಿ ವೆಚ್ಚದ ರಜತ ಭವನ ಲೋಕಾರ್ಪಣೆ — 25 ವರ್ಷಗಳ ಸಂಭ್ರಮ ಹಾಗೂ ${statStudents} ವಿದ್ಯಾರ್ಥಿಗಳು.`,
    },
  ];

  const specialities: Array<{ en: string; kn: string }> = [
    { en: 'Mother-tongue (Kannada) education in Pre-Primary for natural early growth', kn: 'ಪೂರ್ವ ಪ್ರಾಥಮಿಕ ಹಂತದಲ್ಲಿ ಸಹಜ ಬೆಳವಣಿಗೆಗಾಗಿ ಮಾತೃಭಾಷಾ (ಕನ್ನಡ) ಶಿಕ್ಷಣ' },
    { en: 'Co-operation rather than cut-throat competition among students', kn: 'ವಿದ್ಯಾರ್ಥಿಗಳಲ್ಲಿ ಪೈಪೋಟಿಗಿಂತ ಸಹಕಾರ ಮನೋಭಾವದ ಬೆಳವಣಿಗೆ' },
    { en: 'Daily Yoga & 30-min morning prayer (9:30 AM) for mind-body balance', kn: 'ಮನಸ್ಸು-ದೇಹದ ಸಮತೋಲನಕ್ಕೆ ಪ್ರತಿದಿನ ಬೆಳಿಗ್ಗೆ 9:30ಕ್ಕೆ ಯೋಗ ಮತ್ತು 30 ನಿಮಿಷದ ಪ್ರಾರ್ಥನೆ' },
    { en: 'Weekly Prathibha Pradarshini stage-confidence sessions with parents as judges', kn: 'ಪೋಷಕರೇ ತೀರ್ಪುಗಾರರಾಗಿರುವ ವಾರದ ಪ್ರತಿಭಾ ಪ್ರದರ್ಶಿನಿ ವೇದಿಕೆ' },
    { en: 'Deep immersion in Indian cultural heritage, Bhagavad Gita & festivals', kn: 'ಭಾರತೀಯ ಸಾಂಸ್ಕೃತಿಕ ಪರಂಪರೆ, ಭಗವದ್ಗೀತೆ ಮತ್ತು ಹಬ್ಬಗಳ ಆಚರಣೆ' },
    { en: 'Personal care and dedicated attention for slow learners', kn: 'ನಿಧಾನವಾಗಿ ಕಲಿಯುವ ವಿದ್ಯಾರ್ಥಿಗಳಿಗೆ ವೈಯಕ್ತಿಕ ಕಾಳಜಿ ಮತ್ತು ವಿಶೇಷ ಗಮನ' },
    { en: 'Primary computer literacy (30-computer lab) & DigiLab smart classes', kn: '30 ಕಂಪ್ಯೂಟರ್ ಲ್ಯಾಬ್ ಮತ್ತು ಡಿಜಿಲ್ಯಾಬ್ ಸ್ಮಾರ್ಟ್ ತರಗತಿಗಳ ಸೌಲಭ್ಯ' },
    { en: 'English medium instruction from Primary through High School & PU College', kn: 'ಪ್ರಾಥಮಿಕದಿಂದ ಪ್ರೌಢಶಾಲೆ ಹಾಗೂ ಪಿಯು ಕಾಲೇಜಿನವರೆಗೆ ಆಂಗ್ಲ ಮಾಧ್ಯಮ ಶಿಕ್ಷಣ' },
    { en: '20+ years of free Sharada Prasada mid-day meals by Sringeri Sri Matha', kn: 'ಶೃಂಗೇರಿ ಶ್ರೀಮಠದಿಂದ 20+ ವರ್ಷಗಳ ನಿರಂತರ ಉಚಿತ ಶಾರದಾ ಪ್ರಸಾದ ಭೋಜನ' },
    { en: 'Well-equipped Library, Prayer Hall, Science Labs & spacious playground', kn: 'ಸುಸಜ್ಜಿತ ಗ್ರಂಥಾಲಯ, ಪ್ರಾರ್ಥನಾ ಮಂದಿರ, ವಿಜ್ಞಾನ ಲ್ಯಾಬ್ ಮತ್ತು ವಿಶಾಲ ಆಟದ ಮೈದಾನ' },
    { en: 'Karate, Ghosh, Bandset, Spoken English/Hindi & monthly Samarpana Nidhi', kn: 'ಕರಾಟೆ, ಘೋಷ್, ಬ್ಯಾಂಡ್‌ಸೆಟ್, ಸ್ಪೋಕನ್ ಇಂಗ್ಲಿಷ್/ಹಿಂದಿ ಮತ್ತು ಮಾಸಿಕ ಸಮರ್ಪಣಾ ನಿಧಿ' },
    { en: 'Chaitanya Summer Camps, Malnad Trekking, and Educational Tours', kn: 'ಚೈತನ್ಯ ಬೇಸಿಗೆ ಶಿಬಿರ, ಮಲೆನಾಡು ಚಾರಣ ಮತ್ತು ಶೈಕ್ಷಣಿಕ ಪ್ರವಾಸಗಳು' },
  ];

  const trustInitiatives: Array<{ titleEn: string; titleKn: string; descEn: string; descKn: string }> = [
    { titleEn: 'Balagokula', titleKn: 'ಬಾಲಗೋಕುಲ', descEn: 'Weekly value-building sessions for neighbourhood children through stories, games, bhajans, and Indian heritage.', descKn: 'ಕಥೆ, ಆಟ, ಭಜನೆ ಮತ್ತು ಭಾರತೀಯ ಸಂಸ್ಕೃತಿಯ ಮೂಲಕ ಮಕ್ಕಳಲ್ಲಿ ಸಂಸ್ಕಾರ ಬೆಳೆಸುವ ವಾರದ ಕಾರ್ಯಕ್ರಮ.' },
    { titleEn: 'Matru Mandali', titleKn: 'ಮಾತೃ ಮಂಡಳಿ', descEn: 'Empowering mothers through cultural fellowship, family value dialogues, and active participation in school life.', descKn: 'ಸಾಂಸ್ಕೃತಿಕ ಸಂವಾದ ಮತ್ತು ಶಾಲಾ ಚಟುವಟಿಕೆಗಳಲ್ಲಿ ತಾಯಂದಿರ ಸಕ್ರಿಯ ಪಾಲ್ಗೊಳ್ಳುವಿಕೆ.' },
    { titleEn: 'Sanskrit Conversation Camps', titleKn: 'ಸಂಸ್ಕೃತ ಸಂಭಾಷಣಾ ಶಿಬಿರಗಳು', descEn: 'Practical spoken-Sanskrit programmes reviving everyday appreciation for India’s classical language.', descKn: 'ದೈನಂದಿನ ಸಂಭಾಷಣೆಯಲ್ಲಿ ಸಂಸ್ಕೃತ ಭಾಷೆಯನ್ನು ಜನಪ್ರಿಯಗೊಳಿಸುವ ಪ್ರಾಯೋಗಿಕ ಶಿಬಿರಗಳು.' },
    { titleEn: 'Yoga Camps & Therapy', titleKn: 'ಯೋಗ ಶಿಬಿರ ಮತ್ತು ಚಿಕಿತ್ಸೆ', descEn: 'Community yoga and wellness therapy camps conducted by certified yoga experts for Koppa residents.', descKn: 'ಕೊಪ್ಪದ ನಾಗರಿಕರಿಗಾಗಿ ನುರಿತ ಯೋಗ ತಜ್ಞರಿಂದ ಸಮುದಾಯ ಯೋಗ ಮತ್ತು ಆರೋಗ್ಯ ಶಿಬಿರಗಳು.' },
    { titleEn: 'Self-Help Group Sponsorship', titleKn: 'ಸ್ವಸಹಾಯ ಸಂಘಗಳ ಪೋಷಣೆ', descEn: 'Supporting local women’s and rural self-help groups to foster dignity and grassroots self-reliance.', descKn: 'ಗ್ರಾಮೀಣ ಮಹಿಳಾ ಸ್ವಸಹಾಯ ಸಂಘಗಳಿಗೆ ಸ್ವಾವಲಂಬನೆಗಾಗಿ ಪ್ರೋತ್ಸಾಹ ಮತ್ತು ನೆರವು.' },
    { titleEn: 'Personality & Teacher Orientation', titleKn: 'ವ್ಯಕ್ತಿತ್ವ ವಿಕಸನ ಮತ್ತು ಶಿಕ್ಷಕ ತರಬೇತಿ', descEn: 'Regular personality development workshops for youth and pedagogical orientation camps for teachers.', descKn: 'ಯುವಕರಿಗೆ ವ್ಯಕ್ತಿತ್ವ ವಿಕಸನ ಕಾರ್ಯಾಗಾರಗಳು ಹಾಗೂ ಶಿಕ್ಷಕರಿಗೆ ವಿಶೇಷ ತರಬೇತಿ ಶಿಬಿರಗಳು.' },
  ];

  return c.html(
    <PublicLayout
      nonce={c.get('cspNonce') ?? ''}
      fullBleed={true}
      meta={{
        lang,
        title: t(lang, 'nav.about'),
        description: SITE_CONFIG.institution.guidance,
        pathWithoutLang: '/about',
        siteUrl: getSiteUrl(c.env),
      }}
    >
      {/* Forest-Green Page Header Banner matching v1 */}
      <section class="bg-forest-900 text-white py-10 border-b-4 border-saffron-500">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div class="text-xs text-forest-200/80 mb-2">
            <a href={`/${lang}/`} class="hover:text-white">{t(lang, 'nav.home')}</a> / <span class="text-saffron-400 font-semibold">{t(lang, 'nav.about')}</span>
          </div>
          <p class="text-[11px] font-bold uppercase tracking-widest text-saffron-400">
            {lang === 'kn' ? 'ನಮ್ಮ ಪರಂಪರೆ ಮತ್ತು ಶೈಕ್ಷಣಿಕ ತತ್ವ' : 'OUR HERITAGE & PHILOSOPHY'}
          </p>
          <h1 class="font-heading text-3xl sm:text-4xl font-bold mt-1">
            {lang === 'kn' ? 'ಪ್ರಾಚೀನ ಬೇರುಗಳು, ಆಧುನಿಕ ಫಲಗಳು' : 'Ancient Roots with Modern Fruit'}
          </h1>
        </div>
      </section>

      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-12">
        {/* Story Hero Card with 3 Side Callouts matching v1 */}
        <section class="bg-forest-900 text-white rounded-3xl p-7 sm:p-10 shadow-lg grid lg:grid-cols-5 gap-8 items-center">
          <div class="lg:col-span-3 space-y-4">
            <span class="inline-block text-[11px] font-bold uppercase tracking-wider bg-saffron-500/20 text-saffron-400 border border-saffron-400/40 px-3 py-1 rounded-full">
              {lang === 'kn' ? 'ನಮ್ಮ ವಿನಮ್ರ ಆರಂಭ • ಮೇ 23, 2002' : 'OUR HUMBLE BEGINNINGS • MAY 23, 2002'}
            </span>
            <h2 class="font-heading text-2xl sm:text-3xl font-bold leading-snug">
              {lang === 'kn' ? `ಬಾಡಿಗೆ ಕೊಠಡಿಯ 7 ಮಕ್ಕಳಿಂದ ${statStudents} ವಿದ್ಯಾರ್ಥಿಗಳವರೆಗೆ` : `From Just 7 Children in a Temporary Rented Room to ${statStudents} Students`}
            </h2>
            <p class="text-sm text-forest-100/90 leading-relaxed">
              {lang === 'kn'
                ? 'ನಮ್ಮ ಪಯಣ ದೊಡ್ಡ ಕಟ್ಟಡಗಳಿಂದಲ್ಲ, ದೃಢ ಸಂಕಲ್ಪದಿಂದ ಆರಂಭವಾಯಿತು. 1998ರಲ್ಲಿ ಪ್ರಬೋಧಿನಿ ಶಿಶು ಮಂದಿರ ಮನೆಯ ಜಗಲಿಯಲ್ಲಿ ಹೆಜ್ಜೆ ಇಟ್ಟಿತು. ಮೇ 23, 2002ರಂದು ವಿದ್ಯಾಭಾರತಿ ಮತ್ತು ಹರಿಹರಪುರ ಪ್ರಬೋಧಿನಿ ಗುರುಕುಲದ ಮಾರ್ಗದರ್ಶನದಲ್ಲಿ ಬೆಟ್ಟಿಗೆರೆ ಕೃಷ್ಣಭಟ್ಟ ಬ್ರಾಹ್ಮಣ ವಿದ್ಯಾರ್ಥಿ ನಿಲಯದ ಬಾಡಿಗೆ ಕೊಠಡಿಯಲ್ಲಿ ಕೇವಲ 7 ಮಕ್ಕಳೊಂದಿಗೆ ನಚಿಕೇತ ಪ್ರಾಥಮಿಕ ಶಾಲೆ ಆರಂಭವಾಯಿತು.'
                : 'Our story began with quiet conviction rather than grand buildings. In 1998, Prabodhini Shishu Mandira took its first steps on a home verandah. On May 23, 2002, service-minded citizens of Koppa — guided by Vidya Bharati Akhil Bharatiya Shiksha Sansthan and Prabodhini Gurukula, Hariharapura — started Nachiketha Higher Primary School with just 7 children in a temporary rented room at Bettigere Krishnabhatta Brahmana Vidyarthi Nilaya.'}
            </p>
            <p class="text-sm text-forest-100/90 leading-relaxed">
              {lang === 'kn'
                ? '2005ರಲ್ಲಿ ಸೇವಾವಾಹಿನೀ ಟ್ರಸ್ಟ್ (ರಿ.) ಸ್ಥಾಪನೆಯಾಯಿತು. ಶ್ರೀಮತಿ ಉಮಾ ಕೃಷ್ಣಮೂರ್ತಿ ಅವರ ಉದಾರ ಭೂದಾನದಿಂದ ನವೆಂಬರ್ 11, 2005ರಂದು ಸ್ವಂತ ಶಾಲಾ ಕಟ್ಟಡ ಉದ್ಘಾಟನೆಗೊಂಡಿತು. ಇಂದು 25 ವರ್ಷಗಳ ನಂತರ ಐದು ಶೈಕ್ಷಣಿಕ ವಿಭಾಗಗಳು, 50 ಸಮರ್ಪಿತ ಸಿಬ್ಬಂದಿ ಹಾಗೂ ₹2.30 ಕೋಟಿ ವೆಚ್ಚದ ರಜತ ಭವನದೊಂದಿಗೆ ಈ ಸೇವಾ ವೃಕ್ಷ ಹೆಮ್ಮರವಾಗಿ ಬೆಳೆದಿದೆ.'
                : 'In 2005, Seva Vahini Trust (R.) was established to nurture this rural Malnad mission. Through the generous land donation of Smt. Uma Krishnamurthy, our own school building opened on November 11, 2005. Today, 25 years later, that humble seed has blossomed into five educational wings, 50 dedicated staff, and a ₹2.30 Crore Silver Jubilee Rajatha Bhavana.'}
            </p>
          </div>
          <div class="lg:col-span-2 space-y-3">
            <div class="bg-forest-800/80 border border-forest-700 rounded-2xl p-4 flex items-center gap-4">
              <div class="w-12 h-12 rounded-xl bg-saffron-500/20 text-saffron-400 font-heading font-extrabold text-sm flex items-center justify-center shrink-0">1998</div>
              <div>
                <div class="font-bold text-sm text-white">{lang === 'kn' ? 'ಮನೆಯ ಜಗಲಿಯ ಬೀಜಾಂಕುರ' : 'Home Verandah Seed'}</div>
                <div class="text-xs text-forest-200/85">{lang === 'kn' ? 'ಕನ್ನಡ ಮಾತೃಭಾಷೆಯಲ್ಲಿ ಪ್ರಬೋಧಿನಿ ಶಿಶು ಮಂದಿರ ಆರಂಭ' : 'Prabodhini Shishu Mandira begins in Kannada mother tongue'}</div>
              </div>
            </div>
            <div class="bg-forest-800/80 border border-forest-700 rounded-2xl p-4 flex items-center gap-4">
              <div class="w-12 h-12 rounded-xl bg-saffron-500 text-forest-950 font-heading font-extrabold text-lg flex items-center justify-center shrink-0">7</div>
              <div>
                <div class="font-bold text-sm text-white">{lang === 'kn' ? '7 ವಿದ್ಯಾರ್ಥಿಗಳು • ಮೇ 23, 2002' : '7 Students • May 23, 2002'}</div>
                <div class="text-xs text-forest-200/85">{lang === 'kn' ? 'ಬೆಟ್ಟಿಗೆರೆ ಕೃಷ್ಣಭಟ್ಟ ವಿದ್ಯಾರ್ಥಿ ನಿಲಯದ ಬಾಡಿಗೆ ಕೊಠಡಿಯಲ್ಲಿ ಆರಂಭ' : 'Temporary rented room at Bettigere Krishnabhatta Brahmana Vidyarthi Nilaya'}</div>
              </div>
            </div>
            <div class="bg-forest-800/80 border border-forest-700 rounded-2xl p-4 flex items-center gap-4">
              <div class="w-12 h-12 rounded-xl bg-forest-700 text-white font-heading font-extrabold text-sm flex items-center justify-center shrink-0">{statStudents}</div>
              <div>
                <div class="font-bold text-sm text-white">{lang === 'kn' ? '25 ವರ್ಷಗಳು • ರಜತ ಮಹೋತ್ಸವ 2026' : '25 Years • Silver Jubilee 2026'}</div>
                <div class="text-xs text-forest-200/85">{lang === 'kn' ? 'ಶಿಶು ಮಂದಿರದಿಂದ ಪಿಯುಸಿವರೆಗೆ 5 ವಿಭಾಗಗಳು, ನವಚೇತನ ಮತ್ತು ರಜತ ಭವನ' : '5 wings from Pre-KG to PUC, Navachetana Seva & Rajatha Bhavana'}</div>
              </div>
            </div>
          </div>
        </section>

        {/* Panchamukhi Shikshana Philosophy + 5 Pillars */}
        <section class="bg-white rounded-3xl p-7 sm:p-9 border border-slate-200 shadow-sm space-y-6">
          <div class="grid lg:grid-cols-2 gap-6 items-center">
            <div>
              <p class="text-[11px] font-bold uppercase tracking-wider text-saffron-700">
                {lang === 'kn' ? 'ನಮ್ಮ ಶೈಕ್ಷಣಿಕ ದೃಷ್ಟಿಕೋನ' : 'OUR EDUCATIONAL PHILOSOPHY'}
              </p>
              <h2 class="font-heading text-2xl sm:text-3xl font-bold text-forest-900 mt-1">
                {lang === 'kn' ? 'ಪ್ರಾಚೀನ ಬೇರುಗಳು, ಆಧುನಿಕ ಫಲಗಳು — ಪಂಚಮುಖಿ ಶಿಕ್ಷಣ' : 'Ancient Roots with Modern Fruit — Panchamukhi Shikshana'}
              </h2>
            </div>
            <blockquote class="bg-forest-50 border-l-4 border-forest-800 rounded-r-xl p-4 text-xs sm:text-sm italic text-forest-900 leading-relaxed">
              {lang === 'kn'
                ? '“ಮಕ್ಕಳು ಕೇವಲ ಅಂಕ ಗಳಿಸುವ ಯಂತ್ರಗಳಲ್ಲ; ಅವರು ಬುದ್ಧಿ ಮತ್ತು ಆಧ್ಯಾತ್ಮದ ಸಾಕಾರ ರೂಪ. ಮಗುವನ್ನು ಸ್ವಾವಲಂಬಿ, ಸ್ವತಂತ್ರ, ಸೃಜನಶೀಲ ಮತ್ತು ನೈತಿಕವಾಗಿ ಸದೃಢ ವ್ಯಕ್ತಿಯನ್ನಾಗಿ ರೂಪಿಸುವುದೇ ಶಿಕ್ಷಣದ ಮೂಲ ಉದ್ದೇಶ.”'
                : '"Children are not scoring machines; they are the embodiment of intellect and spirituality. The main purpose of education is to make a child a practical, self-reliant, independent, original being and train their moral nature by preserving creative tendencies."'}
            </blockquote>
          </div>
          <div class="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {pillars.map((p, idx) => (
              <div class="bg-cream rounded-2xl p-4 border border-slate-200/80">
                <div class="w-8 h-8 rounded-lg bg-forest-900 text-saffron-400 font-bold text-xs flex items-center justify-center mb-3">0{idx + 1}</div>
                <h3 class="font-bold text-forest-900 text-sm">{lang === 'kn' ? p.titleKn : p.titleEn}</h3>
                <p class="text-xs text-slate-600 mt-1 leading-relaxed">{lang === 'kn' ? p.descKn : p.descEn}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 2-Column Split: Connected Vertical Timeline (Left) + Track Record & Silver Jubilee Vision (Right) */}
        <section class="grid lg:grid-cols-5 gap-8 items-start">
          <div class="lg:col-span-3 bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm">
            <div class="flex items-center justify-between mb-6">
              <h2 class="font-heading text-2xl font-bold text-forest-900">
                {lang === 'kn' ? '25 ವರ್ಷಗಳ ಸಾರ್ಥಕ ಪಯಣ (1998–2026)' : '25-Year Journey (1998–2026)'}
              </h2>
              <span class="text-xs font-bold bg-saffron-50 text-saffron-700 border border-saffron-400/40 px-3 py-1 rounded-full">{lang === 'kn' ? 'ರಜತ ಮಹೋತ್ಸವ' : 'Silver Jubilee'}</span>
            </div>

            {/* Elevated 25-Year Connected Milestone Timeline (v1-inspired gradient spine + glowing nodes) */}
            <ol class="relative ml-3 sm:ml-4 space-y-6 before:content-[''] before:absolute before:left-0 before:top-2 before:bottom-2 before:w-1 before:rounded-full before:bg-gradient-to-b before:from-forest-700 before:via-emerald-500 before:to-saffron-500">
              {timeline.map((item, idx) => (
                <li class="pl-7 sm:pl-9 relative group">
                  <span
                    class={`absolute -left-[9px] top-4 w-5 h-5 rounded-full flex items-center justify-center ring-4 ring-white shadow-sm transition-transform group-hover:scale-110 ${
                      idx === timeline.length - 1
                        ? 'bg-saffron-500 border-2 border-forest-900'
                        : 'bg-forest-900 border-2 border-saffron-400'
                    }`}
                  >
                    <span class="w-1.5 h-1.5 rounded-full bg-white" />
                  </span>
                  <div class="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-cream via-white to-emerald-50/40 border border-slate-200/90 group-hover:border-forest-200 group-hover:shadow-md transition-all">
                    <div class="flex flex-wrap items-center gap-2.5 mb-1.5">
                      <span
                        class={`inline-block text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                          idx === timeline.length - 1
                            ? 'bg-saffron-500 text-forest-950'
                            : 'bg-forest-900 text-saffron-400'
                        }`}
                      >
                        {item.year}
                      </span>
                      <h3 class="font-heading font-bold text-forest-900 text-sm sm:text-base">
                        {lang === 'kn' ? item.titleKn : item.titleEn}
                      </h3>
                    </div>
                    <p class="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {lang === 'kn' ? item.descKn : item.descEn}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div class="lg:col-span-2 space-y-6">
            <div class="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
              <div>
                <p class="text-[11px] font-bold uppercase tracking-wider text-saffron-700">
                  {lang === 'kn' ? 'ಸಾಧನೆಗಳ ಪರಂಪರೆ' : 'TRACK RECORD OF EXCELLENCE'}
                </p>
                <h2 class="font-heading text-xl font-bold text-forest-900 mt-1">
                  {lang === 'kn' ? 'ಶೈಕ್ಷಣಿಕ, ಕ್ರೀಡಾ ಮತ್ತು ಸಾಂಸ್ಕೃತಿಕ ಸಾಧನೆಗಳು' : 'Academic, Sports & Cultural Distinctions'}
                </h2>
              </div>
              <div class="space-y-3">
                <div class="p-4 rounded-2xl bg-forest-50 border border-forest-200/80">
                  <div class="font-bold text-forest-900 text-sm">{lang === 'kn' ? 'ಸತತ 12 ವರ್ಷ 100% SSLC ಫಲಿತಾಂಶ' : '12 Consecutive Years of 100% SSLC Pass'}</div>
                  <p class="text-xs text-slate-600 mt-1">
                    {lang === 'kn'
                      ? '2013–14ರ ಪ್ರಥಮ ಬ್ಯಾಚ್‌ನಿಂದ ಕೊಪ್ಪ ತಾಲೂಕಿಗೆ ಪ್ರಥಮ (95% ಗುಣಮಟ್ಟ) ಮತ್ತು ಕರ್ನಾಟಕ ರಾಜ್ಯಕ್ಕೆ 6ನೇ ಸ್ಥಾನ.'
                      : 'Ranked 1st in Koppa Taluk (95% quality score) and 6th across Karnataka State since our maiden 2013–14 batch.'}
                  </p>
                </div>
                <div class="p-4 rounded-2xl bg-cream border border-slate-200/80">
                  <div class="font-bold text-forest-900 text-sm">{lang === 'kn' ? 'ಪ್ರಥಮ II PUC ಬ್ಯಾಚ್‌ನಲ್ಲಿ 100% ಫಲಿತಾಂಶ' : '100% Pass in Maiden II PUC Board Batch'}</div>
                  <p class="text-xs text-slate-600 mt-1">
                    {lang === 'kn'
                      ? 'ಕೊಪ್ಪ ತಾಲೂಕಿನ ಏಕಮಾತ್ರ 100% ಪಿಯು ಕಾಲೇಜು (2025–26: 8 ಡಿಸ್ಟಿಂಕ್ಷನ್, 3 ಪ್ರಥಮ ದರ್ಜೆ). ವಿಜ್ಞಾನ (PCMB/PCMC) ಮತ್ತು ವಾಣಿಜ್ಯ (EBCA) + NEET/JEE/KCET/CA ತರಬೇತಿ.'
                      : 'Only 100% PU College in Koppa Taluk (2025–26: 8 Distinctions, 3 First Class). Expanded into Science (PCMB/PCMC) with integrated NEET, JEE, K-CET & CA/CS coaching.'}
                  </p>
                </div>
                <div class="p-4 rounded-2xl bg-saffron-50/70 border border-saffron-400/40">
                  <div class="font-bold text-forest-900 text-sm">{lang === 'kn' ? 'ರಾಜ್ಯ ಮಟ್ಟದ ಕ್ರೀಡಾ ಮತ್ತು ಸಾಂಸ್ಕೃತಿಕ ವಿಜೇತರು' : 'State-Level Sports & Cultural Champions'}</div>
                  <p class="text-xs text-slate-600 mt-1">
                    {lang === 'kn'
                      ? 'ಪ್ರತಿವರ್ಷ 50+ ತಾಲೂಕು ಮಟ್ಟದ ಸಾಂಸ್ಕೃತಿಕ ಬಹುಮಾನಗಳು ಹಾಗೂ ಚೆಸ್, ಯೋಗ, ಟೆನಿಸ್, ವಾಲಿಬಾಲ್ ಮತ್ತು ಟೇಕ್ವಾಂಡೋದಲ್ಲಿ ರಾಜ್ಯ ಮಟ್ಟದ ಆಯ್ಕೆ.'
                      : '50+ Taluk-level cultural prizes annually plus 2026–27 State-Level selections in Chess, Artistic Yoga, Tennis, Volleyball & Taekwondo.'}
                  </p>
                </div>
              </div>
            </div>

            <div class="bg-forest-900 text-white rounded-3xl p-6 shadow-md space-y-4">
              <p class="text-[11px] font-bold uppercase tracking-wider text-saffron-400">
                {lang === 'kn' ? 'ರಜತ ಜ್ಞಾನ ಸಂಭ್ರಮ • ಮುಂದಿನ ಗುರಿ' : 'RAJATHA JNANA SAMBHRAMA • LOOKING AHEAD'}
              </p>
              <h3 class="font-heading text-xl font-bold">
                {lang === 'kn' ? 'ಗ್ರಾಮೀಣ ಮಲೆನಾಡಿಗಾಗಿ ನಮ್ಮ ರಜತ ಮಹೋತ್ಸವ ಕನಸು' : 'Our Silver Jubilee Vision for Rural Malnad'}
              </h3>
              <ul class="space-y-2 text-xs text-forest-100/90">
                <li>• {lang === 'kn' ? '₹2.30 ಕೋಟಿ ವೆಚ್ಚದ ರಜತ ಭವನ ಮತ್ತು ವಿಶಾಲ ಸಭಾಂಗಣ ಪೂರ್ಣಗೊಳಿಸುವಿಕೆ' : 'Complete ₹2.30 Cr Rajatha Bhavana & Spacious Auditorium'}</li>
                <li>• {lang === 'kn' ? 'ಮಲೆನಾಡು ವಿದ್ಯಾರ್ಥಿ ವಸತಿ ನಿಲಯ (₹80 ಲಕ್ಷ) ಮತ್ತು ಶಾಲಾ ವಾಹನಗಳು (₹40 ಲಕ್ಷ)' : 'Malnad Student Hostel (₹80L) & School Vehicles (₹40L)'}</li>
                <li>• {lang === 'kn' ? 'ನವಚೇತನ ಉಚಿತ ಸೇವೆ ವಿಸ್ತರಣೆ ಮತ್ತು 100 ಬಡ ಮಕ್ಕಳಿಗೆ ಉಚಿತ ಶಿಕ್ಷಣ' : 'Expand Navachetana Free Seva & sponsor 100 disadvantaged children'}</li>
              </ul>
              <a href={`/${lang}/donate`} class="inline-block bg-saffron-500 hover:bg-saffron-600 text-forest-950 font-bold text-xs px-4 py-2.5 rounded-xl">
                {lang === 'kn' ? 'ರಜತ ಮಹೋತ್ಸವ ಯೋಜನೆಗಳಿಗೆ ನೆರವಾಗಿ (80G) →' : 'Support Silver Jubilee Projects (80G) →'}
              </a>
            </div>
          </div>
        </section>

        {/* 12 Specialities of Our School */}
        <section class="bg-white rounded-3xl p-7 sm:p-9 border border-slate-200 shadow-sm">
          <p class="text-[11px] font-bold uppercase tracking-wider text-saffron-700">
            {lang === 'kn' ? 'ಜ್ಞಾನವಾಹಿನಿಯ ವೈಶಿಷ್ಟ್ಯಗಳು' : 'WHAT MAKES JNANAVAHINI UNIQUE'}
          </p>
          <h2 class="font-heading text-2xl font-bold text-forest-900 mt-1 mb-6">
            {lang === 'kn' ? 'ನಮ್ಮ ಶಾಲೆಯ 12 ವಿಶೇಷತೆಗಳು' : '12 Specialities of Our School'}
          </h2>
          <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {specialities.map((sp, i) => (
              <div class="bg-cream rounded-xl p-3.5 border border-slate-200/80 flex items-start gap-3">
                <span class="w-7 h-7 rounded-lg bg-saffron-100 text-saffron-700 font-bold text-xs flex items-center justify-center shrink-0">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <p class="text-xs text-slate-700 leading-relaxed">{lang === 'kn' ? sp.kn : sp.en}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 6 Socio-Educational & Community Service Initiatives */}
        <section class="bg-forest-50/70 rounded-3xl p-7 sm:p-9 border border-forest-200/70">
          <p class="text-[11px] font-bold uppercase tracking-wider text-saffron-700">
            {lang === 'kn' ? 'ತರಗತಿಯಾಚೆಗಿನ ಸೇವೆ • ಸೇವಾವಾಹಿನೀ ಟ್ರಸ್ಟ್ (ರಿ.)' : 'BEYOND THE CLASSROOM • SEVA VAHINI TRUST (R.)'}
          </p>
          <h2 class="font-heading text-2xl font-bold text-forest-900 mt-1 mb-2">
            {lang === 'kn' ? 'ಸಾಮಾಜಿಕ-ಶೈಕ್ಷಣಿಕ ಮತ್ತು ಸಮುದಾಯ ಸೇವಾ ಚಟುವಟಿಕೆಗಳು' : 'Socio-Educational & Community Service Initiatives'}
          </h2>
          <p class="text-xs sm:text-sm text-slate-600 mb-6">
            {lang === 'kn'
              ? '2005ರಲ್ಲಿ ಸ್ಥಾಪನೆಯಾದ ಸೇವಾವಾಹಿನೀ ಟ್ರಸ್ಟ್ ಕೊಪ್ಪದಾದ್ಯಂತ ನಿರಂತರ ಸಾಂಸ್ಕೃತಿಕ, ಆರೋಗ್ಯ ಮತ್ತು ಸಮುದಾಯ ಸಬಲೀಕರಣ ಕಾರ್ಯಕ್ರಮಗಳನ್ನು ನಡೆಸುತ್ತಿದೆ.'
              : 'Founded in 2005 to guide citizens dedicated to serving society and the nation through continuous cultural, health, and community empowerment programmes across Koppa.'}
          </p>
          <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {trustInitiatives.map((init) => (
              <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs">
                <h3 class="font-heading font-bold text-forest-900 text-base mb-1.5">{lang === 'kn' ? init.titleKn : init.titleEn}</h3>
                <p class="text-xs text-slate-600 leading-relaxed">{lang === 'kn' ? init.descKn : init.descEn}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Governance & Academic Leadership */}
        <section class="bg-white rounded-3xl p-7 sm:p-9 border border-slate-200 shadow-sm">
          <div class="flex flex-wrap items-center justify-between gap-4 mb-6">
            <div>
              <p class="text-[11px] font-bold uppercase tracking-wider text-saffron-700">
                {lang === 'kn' ? 'ಆಡಳಿತ ಮಂಡಳಿ ಮತ್ತು ಶೈಕ್ಷಣಿಕ ನಾಯಕತ್ವ' : 'GOVERNANCE & ACADEMIC LEADERSHIP'}
              </p>
              <h2 class="font-heading text-2xl font-bold text-forest-900 mt-1">
                {lang === 'kn' ? 'ಸೇವಾವಾಹಿನೀ ಟ್ರಸ್ಟ್ ಮತ್ತು ಜ್ಞಾನವಾಹಿನೀ ಶಿಕ್ಷಣ ಸಂಸ್ಥೆ' : 'Seva Vahini Trust & Jnanavahini Education Society'}
              </h2>
            </div>
            <a href={`/${lang}/faculty`} class="text-xs font-bold bg-forest-50 hover:bg-forest-100 text-forest-900 border border-forest-200 px-4 py-2 rounded-xl">
              {lang === 'kn' ? 'ನಮ್ಮ ಶಿಕ್ಷಕರು ಮತ್ತು ಸಿಬ್ಬಂದಿಯನ್ನು ಭೇಟಿ ಮಾಡಿ →' : 'Meet Our Faculty & Staff →'}
            </a>
          </div>
          <div class="space-y-7">
            <div>
              <h3 class="text-xs font-extrabold uppercase tracking-wider text-forest-800 mb-3 flex items-center gap-2">
                <span class="w-2 h-2 rounded-full bg-saffron-500" />
                {lang === 'kn' ? 'ಸೇವಾವಾಹಿನೀ ಟ್ರಸ್ಟ್ (ರಿ.)' : 'Seva Vahini Trust (R.)'}
              </h3>
              <div class="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {displayTrust.map((p) => (
                  <div class="bg-cream rounded-xl p-4 border border-saffron-400/35 flex items-start gap-3">
                    {p.photoKey ? (
                      <img src={`/api/media/${p.photoKey}`} alt={p.name} loading="lazy" class="w-10 h-10 rounded-full object-cover border border-saffron-400/50 shrink-0" />
                    ) : null}
                    <div class="min-w-0">
                      <div class="font-bold text-forest-900 text-sm">{p.name}</div>
                      <div class="text-xs text-slate-600 mt-1">{p.role}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 class="text-xs font-extrabold uppercase tracking-wider text-forest-800 mb-3 flex items-center gap-2">
                <span class="w-2 h-2 rounded-full bg-forest-700" />
                {lang === 'kn' ? 'ಜ್ಞಾನವಾಹಿನೀ ಶಿಕ್ಷಣ ಸಂಸ್ಥೆ (ರಿ.)' : 'Jnanavahini Education Society (R.)'}
              </h3>
              <div class="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {displaySociety.map((p) => (
                  <div class="bg-cream rounded-xl p-4 border border-slate-200/80 flex items-start gap-3">
                    {p.photoKey ? (
                      <img src={`/api/media/${p.photoKey}`} alt={p.name} loading="lazy" class="w-10 h-10 rounded-full object-cover border border-slate-300 shrink-0" />
                    ) : null}
                    <div class="min-w-0">
                      <div class="font-bold text-forest-900 text-sm">{p.name}</div>
                      <div class="text-xs text-slate-600 mt-1">{p.role}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/wings', async (c) => {
  const lang = parseLang(c.req.param('lang'));
  const db = c.env?.DB;
  const instagramUrl = await fetchInstagramUrl(db);
  const wings = db
    ? (
        await db
          .prepare(
            `SELECT d.slug, di.name, di.short_desc
             FROM departments d
             JOIN departments_i18n di ON di.department_id = d.id AND di.lang = ?
             ORDER BY d.sort_order`,
          )
          .bind(lang)
          .all<Record<string, string>>()
      ).results ?? []
    : [];

  let facultyList: Array<{ name: string; role: string; qual: string; category: string; photoKey: string }> = [];
  if (db) {
    facultyList = await fetchActivePeople(db, lang);
  }
  if (!facultyList.length) {
    facultyList = LEADERSHIP_ROSTER.map((l) => ({
      name: lang === 'kn' ? l.nameKn : l.nameEn,
      role: lang === 'kn' ? l.roleKn : l.roleEn,
      qual: '',
      category: l.category,
      photoKey: '',
    }));
  }

  return c.html(
    <PublicLayout
      nonce={c.get('cspNonce') ?? ''}
      meta={{
        lang,
        title: t(lang, 'nav.wings'),
        description: t(lang, 'home.wings_heading'),
        pathWithoutLang: '/wings',
        siteUrl: getSiteUrl(c.env),
      }}
    >
      <div class="space-y-12">
        <div>
          <p class="text-xs font-bold uppercase tracking-wider text-saffron-700 mb-1">
            {lang === 'kn' ? 'ಶಿಶು ಮಂದಿರದಿಂದ ಪಿಯುಸಿವರೆಗೆ ಸಮಗ್ರ ಶಿಕ್ಷಣ' : 'Seamless Education from Pre-KG to PUC'}
          </p>
          <h1 class="font-heading text-3xl sm:text-4xl font-bold text-forest-900">{t(lang, 'home.wings_heading')}</h1>
        </div>

        {/* Interactive 5-Wing Explorer (v1-inspired dark forest showcase panel) */}
        {wings.length > 0 && (
          <section class="bg-forest-900 text-white rounded-3xl p-6 sm:p-8 shadow-lg border border-forest-800 space-y-6">
            <div class="flex flex-wrap gap-2" role="tablist" aria-label="Educational Wings Explorer">
              {wings.map((w, idx) => (
                <button
                  type="button"
                  role="tab"
                  data-wing-tab={w.slug}
                  aria-selected={idx === 0 ? 'true' : 'false'}
                  class={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                    idx === 0
                      ? 'bg-saffron-500 text-forest-950 shadow-sm'
                      : 'bg-forest-800 text-forest-100 hover:bg-forest-700'
                  }`}
                >
                  {w.name}
                </button>
              ))}
            </div>

            {wings.map((w, idx) => (
              <div
                data-wing-panel={w.slug}
                class={`grid lg:grid-cols-3 gap-6 items-center bg-forest-950/60 rounded-2xl p-6 border border-white/10 ${
                  idx === 0 ? '' : 'hidden'
                }`}
              >
                <div class="lg:col-span-2 space-y-3">
                  <h2 class="font-heading text-2xl font-bold text-white">{w.name}</h2>
                  <p class="text-sm sm:text-base text-forest-100/90 leading-relaxed">{w.short_desc}</p>
                  <div class="flex flex-wrap gap-3 pt-2">
                    <a
                      href={`/${lang}/wings/${w.slug}`}
                      class="inline-flex items-center gap-1.5 bg-saffron-500 hover:bg-saffron-400 text-forest-950 font-bold text-xs sm:text-sm px-4 py-2.5 rounded-xl transition-colors"
                    >
                      {lang === 'kn' ? 'ಸಂಪೂರ್ಣ ವಿವರ ನೋಡಿ →' : 'Explore Wing Details →'}
                    </a>
                    <a
                      href={`/${lang}/admissions`}
                      class="inline-flex items-center gap-1.5 bg-white/10 hover:bg-white/20 text-white border border-white/20 font-semibold text-xs sm:text-sm px-4 py-2.5 rounded-xl transition-colors"
                    >
                      {lang === 'kn' ? 'ಪ್ರವೇಶಾತಿ ಅರ್ಜಿ' : 'Apply for Admission'}
                    </a>
                    {w.slug === 'puc' && (
                      <a
                        href={instagramUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        class="inline-flex items-center gap-1.5 bg-white/10 hover:bg-white/20 text-saffron-400 border border-saffron-400/40 font-semibold text-xs sm:text-sm px-4 py-2.5 rounded-xl transition-colors"
                      >
                        <span>📸</span>
                        <span>{lang === 'kn' ? 'ಇನ್‌ಸ್ಟಾಗ್ರಾಮ್' : 'Instagram'} · {PU_INSTAGRAM_HANDLE}</span>
                      </a>
                    )}
                    <button
                      type="button"
                      data-ask-jnanamitra={`Tell me about ${w.name} at Jnanavahini Koppa, including syllabus, facilities, and admissions.`}
                      class="inline-flex items-center gap-1.5 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-100 border border-emerald-400/30 font-semibold text-xs sm:text-sm px-4 py-2.5 rounded-xl transition-colors cursor-pointer"
                    >
                      ✨ {lang === 'kn' ? 'ಜ್ಞಾನಮಿತ್ರ ಕೇಳಿ' : 'Ask JnanaMitra'}
                    </button>
                  </div>
                </div>
                {(() => {
                  const tabHighlights: Record<string, Array<{ en: string; kn: string }>> = {
                    shishu: [
                      { en: 'Joyful mother-tongue (Kannada) early learning for ages 3–6', kn: '3–6 ವರ್ಷದ ಮಕ್ಕಳಿಗೆ ಮಾತೃಭಾಷೆ ಕನ್ನಡದಲ್ಲಿ ಆನಂದದಾಯಕ ಕಲಿಕೆ' },
                      { en: 'Stories, shlokas, clay modeling & nature-based play', kn: 'ಕಥೆ, ಶ್ಲೋಕ, ಜೇಡಿಮಣ್ಣಿನ ಕಲೆ ಮತ್ತು ಪ್ರಕೃತಿ ಆಧಾರಿತ ಚಟುವಟಿಕೆ' },
                      { en: 'Safe nurturing care & free Sharada Prasada mid-day meals', kn: 'ಸುರಕ್ಷಿತ ವಾತಾವರಣ ಮತ್ತು ಶೃಂಗೇರಿ ಶ್ರೀಮಠದ ಉಚಿತ ಶಾರದಾ ಪ್ರಸಾದ' },
                    ],
                    primary: [
                      { en: 'Karnataka State Syllabus (Grades 1–7, English Medium)', kn: 'ಕರ್ನಾಟಕ ರಾಜ್ಯ ಪಠ್ಯಕ್ರಮ (1–7ನೇ ತರಗತಿ, ಆಂಗ್ಲ ಮಾಧ್ಯಮ)' },
                      { en: 'Weekly Thursday Prathibha Pradarshini stage showcase', kn: 'ಪ್ರತಿ ಗುರುವಾರ ಪ್ರತಿಭಾ ಪ್ರದರ್ಶಿನಿ ವೇದಿಕೆ ಮತ್ತು 30 ಕಂಪ್ಯೂಟರ್ ಲ್ಯಾಬ್' },
                      { en: 'Free Sharada Prasada meals, Yoga, Karate & rural school buses', kn: 'ಉಚಿತ ಶಾರದಾ ಪ್ರಸಾದ, ಯೋಗ, ಕರಾಟೆ ಮತ್ತು ಗ್ರಾಮೀಣ ಶಾಲಾ ಬಸ್ ಸೌಲಭ್ಯ' },
                    ],
                    highschool: [
                      { en: '12 consecutive years of 100% SSLC pass (1st in Koppa Taluk)', kn: 'ಸತತ 12 ವರ್ಷ 100% SSLC ಫಲಿತಾಂಶ (ಕೊಪ್ಪ ತಾಲೂಕಿಗೆ ಪ್ರಥಮ)' },
                      { en: 'Physics, Chemistry, Biology & DigiLab smart classrooms', kn: 'ಸುಸಜ್ಜಿತ ವಿಜ್ಞಾನ ಪ್ರಯೋಗಾಲಯಗಳು ಮತ್ತು ಡಿಜಿಲ್ಯಾಬ್ ಸ್ಮಾರ್ಟ್ ತರಗತಿಗಳು' },
                      { en: 'State-level sports, Ghosh, Bandset & evening study circles', kn: 'ರಾಜ್ಯ ಮಟ್ಟದ ಕ್ರೀಡಾ ತರಬೇತಿ, ಘೋಷ್, ಬ್ಯಾಂಡ್‌ಸೆಟ್ ಮತ್ತು ಸಂಜೆ ಅಧ್ಯಯನ' },
                    ],
                    puc: [
                      { en: 'Only 100% II PUC College in Koppa Taluk (Science & Commerce)', kn: 'ಕೊಪ್ಪ ತಾಲೂಕಿನ ಏಕಮಾತ್ರ 100% ಪಿಯು ಕಾಲೇಜು (ವಿಜ್ಞಾನ ಮತ್ತು ವಾಣಿಜ್ಯ)' },
                      { en: 'PCMB, PCMC & EBCA with integrated NEET, JEE, K-CET & CA/CS', kn: 'PCMB, PCMC, EBCA + ಮೊದಲ ದಿನದಿಂದಲೇ NEET, JEE, KCET, CA ತರಬೇತಿ' },
                      { en: '95%+ SSLC merit fee concession & separate Boys/Girls hostels', kn: '95%+ SSLC ಶುಲ್ಕ ರಿಯಾಯಿತಿ ಹಾಗೂ ಪ್ರತ್ಯೇಕ ಬಾಲಕ-ಬಾಲಕಿಯರ ಹಾಸ್ಟೆಲ್' },
                    ],
                    navachetana: [
                      { en: '100% FREE Special Education & Therapy since 2006', kn: '2006ರಿಂದ 100% ಉಚಿತ ವಿಶೇಷ ಶಿಕ್ಷಣ ಮತ್ತು ಥೆರಪಿ ಸೇವೆ' },
                      { en: 'Individualized Education Plans (IEP), Speech & Physiotherapy', kn: 'ಪ್ರತಿ ಮಗುವಿಗೆ ಪ್ರತ್ಯೇಕ IEP, ವಾಕ್ ಚಿಕಿತ್ಸೆ, ಫಿಸಿಯೋಥೆರಪಿ ಮತ್ತು ಯೋಗ' },
                      { en: 'Guided by Sri Arunachetana & Karnataka Bank CSR support', kn: 'ಅರುಣಚೇತನ ಮಾರ್ಗದರ್ಶನ ಮತ್ತು ಕರ್ನಾಟಕ ಬ್ಯಾಂಕ್ CSR ನೆರವು' },
                    ],
                  };
                  const items = tabHighlights[w.slug ?? ''] ?? tabHighlights['primary']!;
                  return (
                    <div class="bg-forest-900/90 rounded-2xl p-5 border border-forest-700/60 space-y-2 text-xs text-forest-100">
                      <div class="font-bold text-saffron-400 uppercase tracking-wider text-[11px]">
                        {lang === 'kn' ? 'ಪ್ರಮುಖ ವಿಶೇಷತೆಗಳು' : 'Key Highlights'}
                      </div>
                      <ul class="space-y-1.5">
                        {items.map((hl) => (
                          <li>✓ {lang === 'kn' ? hl.kn : hl.en}</li>
                        ))}
                      </ul>
                    </div>
                  );
                })()}
              </div>
            ))}
          </section>
        )}

        {/* Quick Overview Cards */}
        <div class="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {wings.map((w) => (
            <a
              href={`/${lang}/wings/${w.slug}`}
              class="bg-white p-6 rounded-2xl border border-slate-200 hover:border-forest-600 shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
            >
              <div>
                <h2 class="font-heading text-lg font-bold text-forest-900 mb-2">{w.name}</h2>
                <p class="text-slate-600 text-sm leading-relaxed">{w.short_desc}</p>
              </div>
              <span class="text-xs font-bold text-saffron-700 mt-4 inline-block">
                {lang === 'kn' ? 'ವಿವರ ನೋಡಿ →' : 'View curriculum & details →'}
              </span>
            </a>
          ))}
        </div>

        {/* Live Faculty & Staff Directory (from D1) */}
        <section class="space-y-5">
          <div class="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p class="text-xs font-bold uppercase tracking-wider text-saffron-700">
                {lang === 'kn' ? 'ನಮ್ಮ ಮಾರ್ಗದರ್ಶಕರು ಮತ್ತು ಶಿಕ್ಷಕ ವೃಂದ' : 'Our Mentors & Educators'}
              </p>
              <h2 class="font-heading text-2xl sm:text-3xl font-bold text-forest-900 mt-1">
                {lang === 'kn' ? 'ಶಿಕ್ಷಕರು ಮತ್ತು ಸಿಬ್ಬಂದಿ ವಿವರ (Faculty & Staff Directory)' : 'Faculty & Staff Directory'}
              </h2>
            </div>
            <div class="flex flex-wrap gap-2">
              {[
                { key: 'all', en: 'All Staff', kn: 'ಎಲ್ಲರೂ' },
                { key: 'trust', en: 'Seva Vahini Trust', kn: 'ಸೇವಾವಾಹಿನೀ ಟ್ರಸ್ಟ್' },
                { key: 'leadership', en: 'Jnanavahini Education Society', kn: 'ಜ್ಞಾನವಾಹಿನೀ ಶಿಕ್ಷಣ ಸಂಸ್ಥೆ' },
                { key: 'teaching', en: 'Teaching', kn: 'ಶಿಕ್ಷಕರು' },
                { key: 'support', en: 'Support', kn: 'ಸಿಬ್ಬಂದಿ' },
              ].map((f, idx) => (
                <button
                  type="button"
                  data-faculty-filter={f.key}
                  class={`px-3.5 py-1.5 rounded-full text-xs font-bold border border-slate-200 transition-colors cursor-pointer ${
                    idx === 0 ? 'bg-forest-900 text-white' : 'bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {lang === 'kn' ? f.kn : f.en}
                </button>
              ))}
            </div>
          </div>

          <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {facultyList.map((member) => (
              <div
                data-faculty-cat={member.category}
                class="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-start gap-3.5"
              >
                {member.photoKey ? (
                  <img
                    src={`/api/media/${member.photoKey}`}
                    alt={member.name}
                    loading="lazy"
                    class="w-11 h-11 rounded-full object-cover border border-saffron-400/50 shadow-xs shrink-0"
                  />
                ) : (
                  <div class="w-11 h-11 rounded-full bg-forest-900 text-saffron-400 font-heading font-extrabold text-sm flex items-center justify-center shrink-0 border border-saffron-400/40 shadow-xs">
                    {getTwoLetterInitials(member.name)}
                  </div>
                )}
                <div class="min-w-0">
                  <div class="font-bold text-forest-900 text-sm">{member.name}</div>
                  <div class="text-xs text-slate-600 mt-0.5">{member.role}</div>
                  {member.qual && (
                    <span class="inline-block mt-1.5 text-[11px] font-semibold bg-emerald-50 text-forest-800 px-2 py-0.5 rounded-md border border-emerald-100">
                      {member.qual}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </PublicLayout>,
  );
});

const CANONICAL_WING_SLUGS = new Set(['shishu', 'primary', 'highschool', 'puc', 'navachetana']);

publicRoutes.get('/:lang{(en|kn)}/wings/:slug', async (c) => {
  const lang = parseLang(c.req.param('lang'));
  const slug = c.req.param('slug');
  const db = c.env?.DB;
  const wing = db
    ? await db
        .prepare(
          `SELECT d.id, d.slug, di.name, di.short_desc
           FROM departments d
           JOIN departments_i18n di ON di.department_id = d.id AND di.lang = ?
           WHERE d.slug = ?`,
        )
        .bind(lang, slug)
        .first<Record<string, string>>()
    : null;

  if (!CANONICAL_WING_SLUGS.has(slug) || (db && !wing)) {
    return c.html(
      <PublicLayout
        nonce={c.get('cspNonce') ?? ''}
        meta={{
          lang,
          title: lang === 'kn' ? 'ವಿಭಾಗ ಕಂಡುಬಂದಿಲ್ಲ (404)' : 'Institution Wing Not Found (404)',
          description: t(lang, 'site.tagline'),
          pathWithoutLang: '/wings',
          siteUrl: getSiteUrl(c.env),
        }}
      >
        <div class="bg-white rounded-3xl p-8 sm:p-10 border border-slate-200 shadow-sm max-w-xl mx-auto text-center space-y-4">
          <div class="text-xs font-extrabold uppercase tracking-widest text-saffron-700">404</div>
          <h1 class="font-heading text-2xl sm:text-3xl font-bold text-forest-900">
            {lang === 'kn' ? 'ನೀವು ಹುಡುಕುತ್ತಿರುವ ಶೈಕ್ಷಣಿಕ ವಿಭಾಗ ಕಂಡುಬಂದಿಲ್ಲ' : 'Educational Wing Not Found'}
          </h1>
          <p class="text-sm text-slate-600">
            {lang === 'kn'
              ? 'ದಯವಿಟ್ಟು ನಮ್ಮ ಐದು ಶೈಕ್ಷಣಿಕ ವಿಭಾಗಗಳ ಪಟ್ಟಿಯಿಂದ ಆಯ್ಕೆಮಾಡಿ.'
              : 'The page you requested does not match one of our five educational wings.'}
          </p>
          <a
            href={`/${lang}/wings`}
            class="inline-flex items-center gap-1.5 bg-forest-900 hover:bg-forest-800 text-white text-sm font-semibold px-5 py-2.5 rounded-xl"
          >
            ← {lang === 'kn' ? 'ಎಲ್ಲಾ ವಿಭಾಗಗಳನ್ನು ನೋಡಿ' : 'View All 5 Institutions'}
          </a>
        </div>
      </PublicLayout>,
      404,
    );
  }

  const programs =
    db && wing
      ? (
          await db
            .prepare(
              `SELECT p.code, pi.title, pi.summary, pi.eligibility
               FROM programs p
               JOIN programs_i18n pi ON pi.program_id = p.id AND pi.lang = ?
               WHERE p.department_id = ?
               ORDER BY p.sort_order`,
            )
            .bind(lang, wing.id)
            .all<Record<string, string>>()
        ).results ?? []
      : [];

  const title = wing?.name ?? slug.toUpperCase();
  const siteUrl = getSiteUrl(c.env);
  const instagramUrl = slug === 'puc' ? await fetchInstagramUrl(db) : PU_INSTAGRAM_URL;

  return c.html(
    <PublicLayout
      nonce={c.get('cspNonce') ?? ''}
      meta={{
        lang,
        title,
        description: wing?.short_desc ?? t(lang, 'site.tagline'),
        pathWithoutLang: `/wings/${slug}`,
        siteUrl,
        ogImage: `${siteUrl}/assets/images/og_share_campus.jpg`,
        jsonLd: slug === 'puc' ? [pucCourseJsonLd(siteUrl)] : [],
      }}
    >
      {/* Breadcrumb Back Link + 5-Wing Quick Switcher */}
      <div class="flex flex-wrap items-center justify-between gap-3 mb-6 pb-4 border-b border-slate-200">
        <a
          href={`/${lang}/wings`}
          class="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-forest-900 hover:text-saffron-700 bg-white border border-slate-200 px-3.5 py-2 rounded-xl shadow-xs transition-colors"
        >
          ← {lang === 'kn' ? 'ಎಲ್ಲಾ ವಿಭಾಗಗಳಿಗೆ ಹಿಂತಿರುಗಿ' : 'Back to All Institutions'}
        </a>
        <div class="flex flex-wrap gap-1.5">
          {[
            { slug: 'shishu', en: 'Shishu Mandira', kn: 'ಶಿಶು ಮಂದಿರ' },
            { slug: 'primary', en: 'Primary (1–7)', kn: 'ಪ್ರಾಥಮಿಕ (1–7)' },
            { slug: 'highschool', en: 'High School (8–10)', kn: 'ಪ್ರೌಢಶಾಲೆ (8–10)' },
            { slug: 'puc', en: 'PU College (+2)', kn: 'ಪಿಯು ಕಾಲೇಜು (+2)' },
            { slug: 'navachetana', en: 'Navachetana', kn: 'ನವಚೇತನ' },
          ].map((wItem) => (
            <a
              href={`/${lang}/wings/${wItem.slug}`}
              class={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                slug === wItem.slug
                  ? 'bg-forest-900 text-saffron-400'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-forest-50'
              }`}
            >
              {lang === 'kn' ? wItem.kn : wItem.en}
            </a>
          ))}
        </div>
      </div>

      <div class="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm mb-8 space-y-6">
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div class="max-w-3xl">
            <h1 class="font-heading text-3xl sm:text-4xl font-bold text-forest-900 mb-3">{title}</h1>
            <p class="text-slate-700 text-base leading-relaxed">{wing?.short_desc ?? ''}</p>
          </div>
          <div class="flex flex-wrap gap-2 shrink-0">
            <a
              href={slug === 'puc' ? 'tel:+919481425791' : 'tel:+918762564754'}
              class="inline-flex items-center justify-center gap-1.5 min-h-[42px] bg-forest-50 hover:bg-forest-100 text-forest-900 border border-forest-200 font-bold text-xs sm:text-sm px-3.5 py-2 rounded-xl"
            >
              📞 {lang === 'kn' ? 'ಕರೆ ಮಾಡಿ' : 'Call Office'}
            </a>
            <a
              href="https://wa.me/918762564754"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex items-center justify-center gap-1.5 min-h-[42px] bg-emerald-50 hover:bg-emerald-100 text-forest-900 border border-emerald-200 font-bold text-xs sm:text-sm px-3.5 py-2 rounded-xl"
            >
              💬 WhatsApp
            </a>
            {slug === 'puc' && (
              <a
                href={instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex items-center justify-center gap-1.5 min-h-[42px] bg-cream hover:bg-saffron-50 text-forest-900 border border-saffron-400/50 font-bold text-xs sm:text-sm px-3.5 py-2 rounded-xl"
              >
                📸 {PU_INSTAGRAM_HANDLE}
              </a>
            )}
            <a
              href={`/${lang}/admissions`}
              class="inline-flex items-center justify-center gap-1.5 min-h-[42px] bg-saffron-500 hover:bg-saffron-600 text-forest-950 font-bold text-xs sm:text-sm px-4 py-2 rounded-xl shadow-xs"
            >
              📝 {lang === 'kn' ? 'ಪ್ರವೇಶಾತಿ ಅರ್ಜಿ' : 'Apply'}
            </a>
            <button
              type="button"
              data-ask-jnanamitra={`Tell me detailed syllabus, timings, facilities, and admission info for ${title} at Jnanavahini Koppa.`}
              class="inline-flex items-center justify-center gap-1.5 min-h-[42px] bg-forest-900 hover:bg-forest-800 text-white font-semibold text-xs sm:text-sm px-4 py-2 rounded-xl cursor-pointer"
            >
              ✨ {lang === 'kn' ? 'ಜ್ಞಾನಮಿತ್ರ ಕೇಳಿ' : 'Ask JnanaMitra'}
            </button>
          </div>
        </div>

        {(slug === 'highschool' || slug === 'puc') && (
          <div class="bg-gradient-to-r from-forest-900 to-forest-800 text-white rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 border border-saffron-400/40">
            <div>
              <p class="text-[11px] font-bold uppercase tracking-wider text-saffron-400">
                {lang === 'kn' ? 'ಹೊಸದು · ಜ್ಞಾನವಾಹಿನಿ ವಿದ್ಯಾರ್ಥಿ ಕೇಂದ್ರ' : 'New · Jnanavahini Student Hub'}
              </p>
              <p class="text-sm sm:text-base font-bold mt-0.5">
                {slug === 'highschool'
                  ? lang === 'kn'
                    ? '10ನೇ ತರಗತಿ (SSLC) ಅಭ್ಯಾಸ, KSEAB ಅಧಿಕೃತ ಪತ್ರಿಕೆಗಳು ಮತ್ತು ಮುಂದಿನ ದಾರಿ'
                    : 'Class 10 (SSLC) Daily Practice, Official KSEAB Papers & What Next?'
                  : lang === 'kn'
                    ? 'ದ್ವಿತೀಯ ಪಿಯುಸಿ ಅಭ್ಯಾಸ, ಕಿರು ಮಾದರಿ ಪರೀಕ್ಷೆ ಮತ್ತು ಪದವಿ ಮಾರ್ಗದರ್ಶನ'
                    : 'II PUC Daily Practice, Short Mocks, Official DPUE Links & What Next?'}
              </p>
            </div>
            <a
              href={`/${lang}/students?grade=${slug === 'highschool' ? 'class_10' : 'ii_puc'}`}
              class="inline-flex items-center justify-center bg-saffron-500 hover:bg-saffron-400 text-forest-950 font-bold text-xs sm:text-sm px-4 py-2.5 rounded-xl shrink-0 transition-colors"
            >
              🎓 {lang === 'kn' ? 'ವಿದ್ಯಾರ್ಥಿ ಕೇಂದ್ರ ತೆರೆಯಿರಿ →' : 'Open Student Hub →'}
            </a>
          </div>
        )}

        {/* Rich Wing-Specific Highlights */}
        {(() => {
          const wingDetails: Record<string, { cards: Array<{ titleEn: string; titleKn: string; descEn: string; descKn: string }> }> = {
            shishu: {
              cards: [
                { titleEn: 'Joyful Early Learning', titleKn: 'ಆನಂದದಾಯಕ ಪ್ರಾರಂಭಿಕ ಕಲಿಕೆ', descEn: 'Activity-based learning through stories, shlokas, nature walks, clay modeling, and mother-tongue foundational literacy.', descKn: 'ಕಥೆ, ಶ್ಲೋಕ, ಪ್ರಕೃತಿ ವೀಕ್ಷಣೆ ಮತ್ತು ಚಟುವಟಿಕೆ ಆಧಾರಿತ ಕಲಿಕೆ.' },
                { titleEn: 'Samskara & Nutrition', titleKn: 'ಸಂಸ್ಕಾರ ಮತ್ತು ಪೌಷ್ಟಿಕ ಆಹಾರ', descEn: 'Morning Saraswati Vandana, free Sharada Prasada mid-day meals, and safe, loving care for ages 3–6.', descKn: 'ಬೆಳಿಗ್ಗೆ ಸರಸ್ವತಿ ವಂದನೆ, ಉಚಿತ ಶಾರದಾ ಪ್ರಸಾದ ಹಾಗೂ ಸುರಕ್ಷಿತ ವಾತಾವರಣ.' },
                { titleEn: 'Parent Partnership', titleKn: 'ಪೋಷಕರ ಸಹಭಾಗಿತ್ವ', descEn: 'Regular Matru Mandali interactions and milestone celebrations to nurture curiosity and confidence.', descKn: 'ಮಾತೃ ಮಂಡಳಿ ಸಭೆಗಳು ಮತ್ತು ಮಕ್ಕಳ ಪ್ರತಿಭಾ ಪ್ರದರ್ಶನ.' },
              ],
            },
            primary: {
              cards: [
                { titleEn: 'Karnataka State Syllabus (Grades 1–7)', titleKn: 'ಕರ್ನಾಟಕ ರಾಜ್ಯ ಪಠ್ಯಕ್ರಮ (1–7ನೇ ತರಗತಿ)', descEn: 'English-medium instruction with strong foundations in Kannada, English, Hindi/Sanskrit, Mathematics, Science, and Social Studies.', descKn: 'ಕನ್ನಡ, ಇಂಗ್ಲಿಷ್, ಗಣಿತ, ವಿಜ್ಞಾನ ಮತ್ತು ಸಮಾಜ ವಿಜ್ಞಾನದಲ್ಲಿ ಭದ್ರ ಬುನಾದಿ.' },
                { titleEn: 'Prathibha Pradarshini & Labs', titleKn: 'ಪ್ರತಿಭಾ ಪ್ರದರ್ಶಿನಿ ಮತ್ತು ಲ್ಯಾಬ್', descEn: 'Every Thursday stage-confidence showcase judged by parents, plus 30-computer lab, library, Yoga, and Karate.', descKn: 'ಪ್ರತಿ ಗುರುವಾರ ಪ್ರತಿಭಾ ಪ್ರದರ್ಶಿನಿ ವೇದಿಕೆ, 30 ಕಂಪ್ಯೂಟರ್ ಲ್ಯಾಬ್, ಯೋಗ ಮತ್ತು ಕರಾಟೆ.' },
                { titleEn: 'Free Sharada Prasada & Rural Transport', titleKn: 'ಉಚಿತ ಶಾರದಾ ಪ್ರಸಾದ ಮತ್ತು ವಾಹನ ಸೌಲಭ್ಯ', descEn: '20+ years of free Sringeri Sri Matha mid-day meals and school bus routes covering Koppa, Sringeri, N.R. Pura, and Balehonnur.', descKn: 'ಶೃಂಗೇರಿ ಶ್ರೀಮಠದ ಉಚಿತ ಮಧ್ಯಾಹ್ನದ ಭೋಜನ ಹಾಗೂ ಗ್ರಾಮೀಣ ಶಾಲಾ ಬಸ್ ಸೌಲಭ್ಯ.' },
              ],
            },
            highschool: {
              cards: [
                { titleEn: '12-Year 100% SSLC Track Record', titleKn: 'ಸತತ 12 ವರ್ಷ 100% SSLC ಸಾಧನೆ', descEn: 'Ranked 1st in Koppa Taluk (95% quality score) and 6th in Karnataka State with personalized mentoring and evening study circles.', descKn: 'ಕೊಪ್ಪ ತಾಲೂಕಿಗೆ ಪ್ರಥಮ ಮತ್ತು ರಾಜ್ಯಕ್ಕೆ 6ನೇ ಸ್ಥಾನ — ವೈಯಕ್ತಿಕ ಮಾರ್ಗದರ್ಶನ.' },
                { titleEn: 'Science Labs, DigiLab & Sports', titleKn: 'ವಿಜ್ಞಾನ ಪ್ರಯೋಗಾಲಯ ಮತ್ತು ಕ್ರೀಡೆ', descEn: 'Hands-on Physics/Chemistry/Biology labs, Smart Classrooms, weekly Wednesday Prathibha Pradarshini, and State-level sports coaching.', descKn: 'ಸುಸಜ್ಜಿತ ವಿಜ್ಞಾನ ಲ್ಯಾಬ್, ಸ್ಮಾರ್ಟ್ ಕ್ಲಾಸ್ ಹಾಗೂ ರಾಜ್ಯ ಮಟ್ಟದ ಕ್ರೀಡಾ ತರಬೇತಿ.' },
                { titleEn: 'Value-Based Holistic Growth', titleKn: 'ಮೌಲ್ಯಾಧಾರಿತ ಸಮಗ್ರ ವಿಕಾಸ', descEn: 'Panchamukhi Shikshana combining academics with Yoga, Ghosh, Bandset, Trekking, Bhagavad Gita, and civic responsibility.', descKn: 'ಯೋಗ, ಘೋಷ್, ಚಾರಣ ಮತ್ತು ಭಗವದ್ಗೀತೆಯೊಂದಿಗೆ ಪಂಚಮುಖಿ ಶಿಕ್ಷಣ.' },
              ],
            },
            puc: {
              cards: [
                { titleEn: '100% II PUC Pass & Merit Concessions', titleKn: '100% II PUC ಫಲಿತಾಂಶ ಮತ್ತು ಶುಲ್ಕ ರಿಯಾಯಿತಿ', descEn: 'Only 100% PU College in Koppa Taluk (2025–26: 8 Distinctions, 3 First Class). Fee concessions for 95%+ SSLC achievers.', descKn: 'ಕೊಪ್ಪ ತಾಲೂಕಿನ ಏಕಮಾತ್ರ 100% ಪಿಯು ಕಾಲೇಜು. 95%+ SSLC ಅಂಕಗಳಿಗೆ ಶುಲ್ಕ ರಿಯಾಯಿತಿ.' },
                { titleEn: 'PCMB, PCMC & EBCA + Competitive Coaching', titleKn: 'PCMB, PCMC, EBCA + ಸ್ಪರ್ಧಾತ್ಮಕ ತರಬೇತಿ', descEn: 'Integrated Day-1 coaching for NEET, JEE, K-CET, CA & CS Foundation alongside 30-computer and full PU Science labs.', descKn: 'NEET, JEE, K-CET, CA ಮತ್ತು CS ತರಬೇತಿ ಹಾಗೂ ಆಧುನಿಕ ಪ್ರಯೋಗಾಲಯಗಳು.' },
                { titleEn: 'Separate Boys & Girls Hostels', titleKn: 'ಪ್ರತ್ಯೇಕ ಬಾಲಕ-ಬಾಲಕಿಯರ ಹಾಸ್ಟೆಲ್', descEn: 'Safe, disciplined residential hostels for Malnad students, healthy meals, and direct helpline support (8762564754).', descKn: 'ಮಲೆನಾಡು ವಿದ್ಯಾರ್ಥಿಗಳಿಗೆ ಸುರಕ್ಷಿತ ಪ್ರತ್ಯೇಕ ವಸತಿ ನಿಲಯ ಸೌಲಭ್ಯ.' },
              ],
            },
            navachetana: {
              cards: [
                { titleEn: '100% Free Special Education (Since 2006)', titleKn: '100% ಉಚಿತ ವಿಶೇಷ ಶಿಕ್ಷಣ (2006ರಿಂದ)', descEn: 'Guided by Sri Arunachetana (Bengaluru) and supported by Karnataka Bank CSR & Seva Vahini Trust (80G/12A).', descKn: 'ಬೆಂಗಳೂರಿನ ಅರುಣಚೇತನ ಮಾರ್ಗದರ್ಶನ ಮತ್ತು ಕರ್ನಾಟಕ ಬ್ಯಾಂಕ್ CSR ನೆರವಿನೊಂದಿಗೆ ಉಚಿತ ಸೇವೆ.' },
                { titleEn: 'IEP, Speech & Physiotherapy', titleKn: 'IEP, ವಾಕ್ ಚಿಕಿತ್ಸೆ ಮತ್ತು ಫಿಸಿಯೋಥೆರಪಿ', descEn: 'Every child receives an Individualized Education Plan (IEP), speech therapy, physiotherapy, and therapeutic yoga.', descKn: 'ಪ್ರತಿ ಮಗುವಿಗೆ ಪ್ರತ್ಯೇಕ ಕಲಿಕಾ ಯೋಜನೆ, ವಾಕ್ ಚಿಕಿತ್ಸೆ, ಫಿಸಿಯೋಥೆರಪಿ ಮತ್ತು ಯೋಗ.' },
                { titleEn: 'Parent Counseling & Vocational Care', titleKn: 'ಪೋಷಕರ ಸಮಾಲೋಚನೆ ಮತ್ತು ತರಬೇತಿ', descEn: 'Empowering families across Malnad with parent counseling, life-skills training, and free mid-day meals.', descKn: 'ಪೋಷಕರಿಗೆ ಸಮಾಲೋಚನೆ, ಜೀವನ ಕೌಶಲ್ಯ ತರಬೇತಿ ಹಾಗೂ ಉಚಿತ ಮಧ್ಯಾಹ್ನದ ಭೋಜನ.' },
              ],
            },
          };
          const details = wingDetails[slug] ?? wingDetails['primary']!;
          return (
            <div class="grid md:grid-cols-3 gap-4 pt-2">
              {details.cards.map((card) => (
                <div class="bg-cream rounded-2xl p-4 border border-slate-200/80">
                  <h2 class="font-heading font-bold text-forest-900 text-sm mb-1.5">{lang === 'kn' ? card.titleKn : card.titleEn}</h2>
                  <p class="text-xs text-slate-600 leading-relaxed">{lang === 'kn' ? card.descKn : card.descEn}</p>
                </div>
              ))}
            </div>
          );
        })()}
      </div>
      {slug === 'navachetana' ? (
        <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-5 mb-8">
          {NAVACHETANA_GALLERY.map((item) => (
            <figure class="bg-white rounded-2xl overflow-hidden border border-slate-200 shadow-sm">
              <img src={`/assets/images/${item.img}`} alt={lang === 'kn' ? item.kn : item.en} loading="lazy" class="w-full h-56 object-cover" />
              <figcaption class="p-3 text-xs font-semibold text-forest-900 border-t border-slate-100">
                {lang === 'kn' ? item.kn : item.en}
              </figcaption>
            </figure>
          ))}
        </div>
      ) : null}
      {slug === 'puc' ? (
        <div class="grid md:grid-cols-2 gap-5 mb-8">
          <img
            src="/assets/images/puc_campus_banner.jpg"
            alt="Jnanavahini PU College Campus and Labs"
            class="w-full rounded-2xl border border-slate-200 shadow-sm object-contain bg-white"
          />
          <img
            src={lang === 'kn' ? '/assets/images/puc_results_2026_kn.jpg' : '/assets/images/puc_results_2026.jpg'}
            alt="Jnanavahini PU College 100% 2nd PUC Result 2025-26"
            class="w-full rounded-2xl border border-slate-200 shadow-sm object-contain bg-white"
          />
        </div>
      ) : null}
      {programs.length > 0 ? (
        <div class="grid md:grid-cols-2 gap-4">
          {programs.map((pr) => (
            <div class="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <h2 class="font-bold text-forest-900 text-lg">{pr.title}</h2>
              <p class="text-sm text-slate-700 mt-1">{pr.summary}</p>
              <p class="text-xs text-saffron-700 font-medium mt-2">{pr.eligibility}</p>
            </div>
          ))}
        </div>
      ) : null}
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/admissions', async (c) => {
  const lang = parseLang(c.req.param('lang'));
  let showSchoolBus = false;
  if (c.env?.DB) {
    try {
      const busRow = await c.env.DB
        .prepare("SELECT value FROM settings WHERE key = 'show_school_bus_option'")
        .first<{ value: string }>();
      showSchoolBus = busRow?.value === '1' || busRow?.value === 'true';
    } catch {
      showSchoolBus = false;
    }
  }
  const waNum = SITE_CONFIG.contacts.puc.whatsappNumber;
  const waHref = `https://wa.me/${waNum}?text=${encodeURIComponent('Hello Jnanavahini Koppa, I would like admission details for 2026-27.')}`;

  return c.html(
    <PublicLayout
      nonce={c.get('cspNonce') ?? ''}
      meta={{
        lang,
        title: t(lang, 'admissions.title'),
        description: t(lang, 'admissions.subtitle'),
        pathWithoutLang: '/admissions',
        siteUrl: getSiteUrl(c.env),
      }}
    >
      <h1 class="font-heading text-3xl font-bold text-forest-900 mb-2">{t(lang, 'admissions.title')}</h1>
      <p class="text-slate-700 mb-3">{t(lang, 'admissions.subtitle')}</p>
      <p class="bg-saffron-50 border border-saffron-500 text-saffron-700 font-medium p-3 rounded-lg mb-6">
        {t(lang, 'admissions.concession')}
      </p>

      <div class="mb-6 flex flex-wrap gap-3">
        <a href={waHref} rel="noopener noreferrer" class="inline-block bg-forest-800 hover:bg-forest-900 text-white font-semibold px-5 py-2.5 rounded-lg">
          {t(lang, 'admissions.whatsapp_cta')}
        </a>
      </div>

      {/* Smart PU Stream & 95%+ SSLC Fee Concession Finder (Zero-Latency Interactive Helper) */}
      <section
        id="stream-finder"
        class="mb-8 bg-gradient-to-br from-forest-900 to-forest-950 text-white rounded-3xl p-6 sm:p-7 shadow-md border border-forest-800"
      >
        <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <span class="inline-block text-[11px] font-bold uppercase tracking-wider bg-saffron-500/20 text-saffron-100 border border-saffron-400/30 px-2.5 py-0.5 rounded-full mb-1.5">
              ✨ {lang === 'kn' ? 'ಸ್ಮಾರ್ಟ್ ವಿಭಾಗ ಮತ್ತು ಶುಲ್ಕ ರಿಯಾಯಿತಿ ಮಾರ್ಗದರ್ಶಿ' : 'Smart Stream & Fee Concession Finder'}
            </span>
            <h2 class="font-heading text-xl sm:text-2xl font-bold">
              {lang === 'kn' ? 'ನಿಮ್ಮ ಮಗುವಿಗೆ ಸೂಕ್ತ ವಿಭಾಗವನ್ನು 10 ಸೆಕೆಂಡ್‌ನಲ್ಲಿ ತಿಳಿಯಿರಿ' : 'Find the Right Wing, PUC Stream & Merit Concession'}
            </h2>
          </div>
          <button
            type="button"
            data-ask-jnanamitra={lang === 'kn' ? 'ಪಿಯುಸಿ PCMB, PCMC, EBCA ಮತ್ತು 95%+ SSLC ಶುಲ್ಕ ರಿಯಾಯಿತಿ ವಿವರ ನೀಡಿ.' : 'Compare PUC PCMB, PCMC, and EBCA streams and explain the 95%+ SSLC fee concession.'}
            class="text-xs font-bold bg-white/10 hover:bg-white/20 text-white border border-white/25 px-3.5 py-2 rounded-xl transition-colors cursor-pointer"
          >
            ✨ {lang === 'kn' ? 'ಜ್ಞಾನಮಿತ್ರ AI ಸಲಹೆ ಪಡೆಯಿರಿ' : 'Ask JnanaMitra AI'}
          </button>
        </div>

        <div class="grid sm:grid-cols-2 gap-4 mb-4">
          <div>
            <label for="sf-goal" class="block text-xs font-semibold text-forest-200 mb-1">
              {lang === 'kn' ? 'ವಿದ್ಯಾರ್ಥಿಯ ಗುರಿ / ತರಗತಿ' : 'Student Goal / Stage'}
            </label>
            <select id="sf-goal" class="w-full bg-forest-800 border border-forest-600 text-white text-sm rounded-xl px-3 py-2.5">
              <option value="neet">{lang === 'kn' ? 'PUC ವಿಜ್ಞಾನ — ವೈದ್ಯಕೀಯ / NEET / KCET (PCMB)' : 'PUC Science — Medical / NEET / KCET (PCMB)'}</option>
              <option value="jee">{lang === 'kn' ? 'PUC ವಿಜ್ಞಾನ — ಇಂಜಿನಿಯರಿಂಗ್ / JEE / CS (PCMC)' : 'PUC Science — Engineering / JEE / Computer Science (PCMC)'}</option>
              <option value="commerce">{lang === 'kn' ? 'PUC ವಾಣಿಜ್ಯ — CA / CS / ಬ್ಯಾಂಕಿಂಗ್ (EBCA)' : 'PUC Commerce — CA / CS / Banking (EBCA)'}</option>
              <option value="school">{lang === 'kn' ? 'ಶಾಲಾ ಪ್ರವೇಶಾತಿ (ಶಿಶು ಮಂದಿರದಿಂದ 10ನೇ ತರಗತಿ)' : 'Nachiketha School (Pre-KG to 10th Standard)'}</option>
              <option value="navachetana">{lang === 'kn' ? 'ನವಚೇತನ ವಿಶೇಷ ಶಿಕ್ಷಣ ಕೇಂದ್ರ (100% ಉಚಿತ)' : 'Navachetana Special Education Centre (100% Free)'}</option>
            </select>
          </div>
          <div>
            <label for="sf-score" class="block text-xs font-semibold text-forest-200 mb-1">
              {lang === 'kn' ? 'SSLC ಅಂಕಗಳು (ಪಿಯುಸಿ ಅರ್ಜಿದಾರರಿಗೆ)' : 'SSLC Score (for PUC Applicants)'}
            </label>
            <select id="sf-score" class="w-full bg-forest-800 border border-forest-600 text-white text-sm rounded-xl px-3 py-2.5">
              <option value="95plus">{lang === 'kn' ? '95% ಮತ್ತು ಅದಕ್ಕಿಂತ ಹೆಚ್ಚು (ಶುಲ್ಕ ರಿಯಾಯಿತಿ ಅರ್ಹ)' : '95% & above (Merit Fee Concession Eligible)'}</option>
              <option value="standard">{lang === 'kn' ? '95% ಕ್ಕಿಂತ ಕಡಿಮೆ / ಶಾಲಾ ಪ್ರವೇಶಾತಿ' : 'Below 95% / School Admission'}</option>
            </select>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-4 bg-white/10 rounded-2xl p-4 border border-white/15">
          <p id="sf-result" class="text-sm text-saffron-100 font-medium leading-relaxed flex-1 min-w-[220px]">
            Recommended: PUC Science — PCMB with integrated Day-1 NEET &amp; KCET coaching.
          </p>
          <button
            type="button"
            id="sf-prefill-btn"
            class="bg-saffron-500 hover:bg-saffron-400 text-forest-950 font-bold text-xs sm:text-sm px-4 py-2.5 rounded-xl shadow-sm shrink-0 cursor-pointer"
          >
            {lang === 'kn' ? 'ಅರ್ಜಿಯಲ್ಲಿ ತುಂಬಿಸಿ ↓' : 'Pre-fill Inquiry Form ↓'}
          </button>
        </div>
      </section>

      <div id="admissions-form" class="grid lg:grid-cols-5 gap-8 items-start">
        <form method="post" action="/api/forms/admissions" class="lg:col-span-3 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <input type="hidden" name="lang" value={lang} />
          <input type="text" name="website_hp" tabindex={-1} autocomplete="off" class="hidden" aria-hidden="true" />
          <div>
            <label class="block text-sm font-medium mb-1" for="student_name">Student Name</label>
            <input id="student_name" name="student_name" autocomplete="name" required class="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-base sm:text-sm" />
          </div>
          <div>
            <label class="block text-sm font-medium mb-1" for="parent_name">Parent / Guardian Name</label>
            <input id="parent_name" name="parent_name" autocomplete="name" required class="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-base sm:text-sm" />
          </div>
          <div class="grid md:grid-cols-2 gap-4">
            <div>
              <label class="block text-sm font-medium mb-1" for="phone">{lang === 'kn' ? 'ಮೊಬೈಲ್ ಸಂಖ್ಯೆ' : 'Phone Number'}</label>
              <input
                id="phone"
                name="phone"
                type="tel"
                inputmode="tel"
                autocomplete="tel-national"
                pattern="^(\+?91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}$"
                title="Enter a valid 10-digit Indian mobile number (e.g. 98765 43210 or +91 98765 43210)"
                placeholder="98765 43210"
                required
                class="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-base sm:text-sm"
              />
              <p class="text-[11px] text-slate-500 mt-1">
                {lang === 'kn' ? '10 ಅಂಕಿಯ ಮೊಬೈಲ್ ಸಂಖ್ಯೆ (ಉದಾ: 98765 43210)' : '10-digit Indian mobile (spaces or +91 accepted)'}
              </p>
            </div>
            <div>
              <label class="block text-sm font-medium mb-1" for="village">Village / Town</label>
              <input id="village" name="village" autocomplete="address-level2" required class="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-base sm:text-sm" />
            </div>
          </div>
          <div class={showSchoolBus ? 'grid md:grid-cols-3 gap-4' : 'grid md:grid-cols-2 gap-4'}>
            <div>
              <label class="block text-sm font-medium mb-1" for="wing_slug">{lang === 'kn' ? 'ವಿಭಾಗ (Wing)' : 'Wing'}</label>
              <select id="wing_slug" name="wing_slug" required class="w-full border rounded px-3 py-2 bg-white">
                <option value="shishu">{t(lang, 'wing.shishu')}</option>
                <option value="primary">{t(lang, 'wing.primary')}</option>
                <option value="highschool">{t(lang, 'wing.highschool')}</option>
                <option value="puc-science">{lang === 'kn' ? 'ಪಿಯುಸಿ ವಿಜ್ಞಾನ (PCMB/PCMC + NEET/JEE/KCET)' : 'PUC Science (PCMB/PCMC + NEET/JEE/KCET)'}</option>
                <option value="puc-commerce">{lang === 'kn' ? 'ಪಿಯುಸಿ ವಾಣಿಜ್ಯ (EBCA + CA/CS)' : 'PUC Commerce (EBCA + CA/CS)'}</option>
                <option value="navachetana">{t(lang, 'wing.navachetana')}</option>
              </select>
            </div>
            {showSchoolBus ? (
              <div>
                <label class="block text-sm font-medium mb-1" for="bus_needed">{lang === 'kn' ? 'ಶಾಲಾ ಬಸ್ ಬೇಕೇ?' : 'School Bus Needed?'}</label>
                <select id="bus_needed" name="bus_needed" class="w-full border rounded px-3 py-2 bg-white">
                  <option value="No">{lang === 'kn' ? 'ಬೇಡ (No)' : 'No'}</option>
                  <option value="Yes">{lang === 'kn' ? 'ಬೇಕು (Yes)' : 'Yes'}</option>
                </select>
              </div>
            ) : null}
            <div id="hostel-field-wrap" class="hidden">
              <label class="block text-sm font-medium mb-1" for="hostel_needed">{lang === 'kn' ? 'ಪಿಯು ಹಾಸ್ಟೆಲ್ ಬೇಕೇ?' : 'PU Hostel Needed?'}</label>
              <select id="hostel_needed" name="hostel_needed" class="w-full border rounded px-3 py-2 bg-white">
                <option value="No">{lang === 'kn' ? 'ಬೇಡ (No)' : 'No'}</option>
                <option value="Yes">{lang === 'kn' ? 'ಬೇಕು (Yes)' : 'Yes'}</option>
              </select>
            </div>
          </div>
          <div class="grid md:grid-cols-2 gap-4">
            <div>
              <label class="block text-sm font-medium mb-1" for="adm_email">{lang === 'kn' ? 'ಇಮೇಲ್ (ಐಚ್ಛಿಕ)' : 'Email (Optional)'}</label>
              <input id="adm_email" name="email" type="email" autocomplete="email" class="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-base sm:text-sm" />
            </div>
            <div>
              <label class="block text-sm font-medium mb-1" for="adm_source">{lang === 'kn' ? 'ನಮ್ಮ ಬಗ್ಗೆ ಹೇಗೆ ತಿಳಿಯಿತು?' : 'How did you hear about us?'}</label>
              <select id="adm_source" name="source" class="w-full border rounded px-3 py-2 bg-white">
                <option value="website">{lang === 'kn' ? 'ವೆಬ್‌ಸೈಟ್ / ಗೂಗಲ್ ಹುಡುಕಾಟ' : 'Website / Google Search'}</option>
                <option value="parent_referral">{lang === 'kn' ? 'ಪೋಷಕರು / ಹಳೆಯ ವಿದ್ಯಾರ್ಥಿಗಳ ಶಿಫಾರಸು' : 'Parent / Alumni Referral'}</option>
                <option value="whatsapp_social">{lang === 'kn' ? 'ವಾಟ್ಸಾಪ್ / ಸಾಮಾಜಿಕ ಜಾಲತಾಣ' : 'WhatsApp / Social Media'}</option>
                <option value="banner_newspaper">{lang === 'kn' ? 'ಬ್ಯಾನರ್ / ಪತ್ರಿಕೆ / ಕರಪತ್ರ' : 'Banner / Newspaper / Pamphlet'}</option>
                <option value="campus_visit">{lang === 'kn' ? 'ನೇರ ಕ್ಯಾಂಪಸ್ ಭೇಟಿ' : 'Direct Campus Visit'}</option>
              </select>
            </div>
          </div>
          <label class="flex items-start gap-2.5 text-sm cursor-pointer">
            <input type="checkbox" name="guardian_consent" value="1" required class="mt-0.5 w-5 h-5 shrink-0 accent-forest-900" />
            <span>
              {lang === 'kn'
                ? 'ನಾನು ಪೋಷಕ/ಪಾಲಕನಾಗಿದ್ದು, ಈ ಪ್ರವೇಶಾತಿ ವಿಚಾರಣೆಯ ಕುರಿತು ಜ್ಞಾನವಾಹಿನಿ ಸಂಸ್ಥೆ ಸಂಪರ್ಕಿಸಲು ಸಮ್ಮತಿಸುತ್ತೇನೆ.'
                : 'I am the parent/guardian and consent to Jnanavahini contacting me regarding this enquiry.'}
            </span>
          </label>
          <button type="submit" class="bg-forest-900 hover:bg-forest-800 text-white font-semibold px-6 py-2.5 rounded-lg">
            {t(lang, 'admissions.submit')}
          </button>
        </form>

        <figure class="lg:col-span-2 bg-white rounded-2xl overflow-hidden border border-slate-200 shadow-sm">
          <img
            src={lang === 'kn' ? '/assets/images/puc_admission_kn.jpg' : '/assets/images/puc_admission_en.jpg'}
            alt="Jnanavahini PU College Admissions Poster"
            loading="lazy"
            class="w-full object-contain"
          />
        </figure>
      </div>

      {/* Admission Process & Documents Checklist */}
      <section class="mt-10 grid md:grid-cols-2 gap-6">
        <div class="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-3">
          <p class="text-[11px] font-bold uppercase tracking-widest text-saffron-700">
            {lang === 'kn' ? 'ಪ್ರವೇಶಾತಿ ಪ್ರಕ್ರಿಯೆ' : 'HOW ADMISSION WORKS'}
          </p>
          <h2 class="font-heading text-xl font-bold text-forest-900">
            {lang === 'kn' ? '3 ಸರಳ ಹಂತಗಳಲ್ಲಿ ಪ್ರವೇಶಾತಿ' : '3 Simple Steps to Enrol'}
          </h2>
          <ol class="list-decimal list-inside space-y-2 text-sm text-slate-700 leading-relaxed">
            <li>
              {lang === 'kn'
                ? 'ಮೇಲಿನ ಆನ್‌ಲೈನ್ ವಿಚಾರಣೆ ಅರ್ಜಿಯನ್ನು ಸಲ್ಲಿಸಿ ಅಥವಾ ಪ್ರವೇಶಾತಿ ಸಹಾಯವಾಣಿಗೆ ಕರೆ ಮಾಡಿ (+91 87625 64754).'
                : 'Submit the online enquiry form above or call our Admissions Desk (+91 87625 64754).'}
            </li>
            <li>
              {lang === 'kn'
                ? 'ಕೊಪ್ಪದ ಕಾಳಿದಾಸ ರಸ್ತೆಯಲ್ಲಿರುವ ಕ್ಯಾಂಪಸ್‌ಗೆ ಪೋಷಕರು ಮತ್ತು ವಿದ್ಯಾರ್ಥಿಯೊಂದಿಗೆ ಭೇಟಿ ನೀಡಿ.'
                : 'Visit our Kalidasa Road campus in Koppa with parent/guardian for a campus tour & stream counselling.'}
            </li>
            <li>
              {lang === 'kn'
                ? 'ಅಗತ್ಯ ದಾಖಲೆಗಳನ್ನು ಸಲ್ಲಿಸಿ ಪ್ರವೇಶಾತಿಯನ್ನು ದೃಢಪಡಿಸಿಕೊಳ್ಳಿ (SSLC 95%+ ಅಂಕಗಳಿಗೆ ಶುಲ್ಕ ರಿಯಾಯಿತಿ ಲಭ್ಯ).'
                : 'Verify documents and confirm seat allotment (Merit fee concession available for 95%+ SSLC scorers).'}
            </li>
          </ol>
        </div>

        <div class="bg-emerald-50/60 rounded-2xl p-6 border border-emerald-200/80 shadow-sm space-y-3">
          <p class="text-[11px] font-bold uppercase tracking-widest text-forest-800">
            {lang === 'kn' ? 'ಅಗತ್ಯ ದಾಖಲೆಗಳು' : 'DOCUMENTS CHECKLIST'}
          </p>
          <h2 class="font-heading text-xl font-bold text-forest-900">
            {lang === 'kn' ? 'ಕ್ಯಾಂಪಸ್ ಭೇಟಿಯ ಸಮಯದಲ್ಲಿ ತರಬೇಕಾದ ದಾಖಲೆಗಳು' : 'Documents to Bring During Campus Visit'}
          </h2>
          <ul class="space-y-2 text-sm text-slate-700">
            <li>✓ {lang === 'kn' ? 'ಜನನ ಪ್ರಮಾಣಪತ್ರ (Birth Certificate) ಮತ್ತು ಹಿಂದಿನ ಶಾಲೆಯ ವರ್ಗಾವಣೆ ಪತ್ರ (TC)' : 'Birth Certificate & Transfer Certificate (TC) from previous school'}</li>
            <li>✓ {lang === 'kn' ? 'SSLC / ಹಿಂದಿನ ತರಗತಿಯ ಅಂಕಪಟ್ಟಿ ಪ್ರತಿ (PUC ಪ್ರವೇಶಕ್ಕೆ)' : 'SSLC / Previous Class Marks Card copy (for Primary, High School & PUC)'}</li>
            <li>✓ {lang === 'kn' ? 'ವಿದ್ಯಾರ್ಥಿ ಮತ್ತು ಪೋಷಕರ ಆಧಾರ್ ಕಾರ್ಡ್ ಪ್ರತಿ + 4 ಪಾಸ್‌ಪೋರ್ಟ್ ಫೋಟೋಗಳು' : 'Student & Parent Aadhaar copy + 4 recent passport-size photographs'}</li>
            <li>✓ {lang === 'kn' ? 'ಜಾತಿ ಮತ್ತು ಆದಾಯ ಪ್ರಮಾಣಪತ್ರ (ಅನ್ವಯಿಸಿದರೆ / ವಿದ್ಯಾರ್ಥಿವೇತನಕ್ಕೆ)' : 'Caste & Income Certificate (if applicable, for government scholarships)'}</li>
          </ul>
        </div>
      </section>
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/alumni', async (c) => {
  const lang = parseLang(c.req.param('lang'));
  const db = c.env?.DB;
  let statAlumniTotal = '350+';
  let statSslcBatches = '12';
  let statPrimaryBatches = '2';
  let committee: Array<{ id: string; name: string; role: string; batch: string; city: string }> = [];

  if (db) {
    try {
      const sRows =
        (
          await db
            .prepare("SELECT key, value FROM settings WHERE key IN ('stat_alumni_total', 'stat_sslc_batches', 'stat_primary_batches', 'alumni_committee_json')")
            .all<{ key: string; value: string }>()
        ).results ?? [];
      const sMap = new Map(sRows.map((r) => [r.key, r.value]));
      if (sMap.get('stat_alumni_total')?.trim()) statAlumniTotal = sMap.get('stat_alumni_total')!.trim();
      if (sMap.get('stat_sslc_batches')?.trim()) statSslcBatches = sMap.get('stat_sslc_batches')!.trim();
      if (sMap.get('stat_primary_batches')?.trim()) statPrimaryBatches = sMap.get('stat_primary_batches')!.trim();
      if (sMap.get('alumni_committee_json')) {
        const parsed = JSON.parse(sMap.get('alumni_committee_json')!);
        if (Array.isArray(parsed)) committee = parsed;
      }
    } catch {
      // fallback to defaults
    }
  }

  return c.html(
    <PublicLayout
      nonce={c.get('cspNonce') ?? ''}
      meta={{
        lang,
        title: t(lang, 'alumni.title'),
        description: t(lang, 'alumni.subtitle'),
        pathWithoutLang: '/alumni',
        siteUrl: getSiteUrl(c.env),
      }}
    >
      <div class="space-y-10">
        {/* Full-Width Hero & Impact Stats Row */}
        <section class="bg-forest-900 text-white rounded-3xl p-7 sm:p-10 shadow-lg space-y-6">
          <div class="max-w-3xl">
            <span class="inline-block text-[11px] font-bold uppercase tracking-wider bg-saffron-500/20 text-saffron-100 border border-saffron-400/35 px-3 py-1 rounded-full mb-3">
              {lang === 'kn' ? 'ಪೂರ್ವಛಾತ್ರ ಪರಿಷತ್ • ಸ್ಥಾಪನೆ 2023–24' : 'Poorvachatra Parishat • Founded 2023–24'}
            </span>
            <h1 class="font-heading text-3xl sm:text-4xl font-bold text-white mb-2">{t(lang, 'alumni.title')}</h1>
            <p class="text-sm sm:text-base text-forest-100/90 leading-relaxed">
              {lang === 'kn'
                ? 'ಕಳೆದ 25 ವರ್ಷಗಳಲ್ಲಿ ನಚಿಕೇತ ಮತ್ತು ಜ್ಞಾನವಾಹಿನಿಯಿಂದ ಹೊರಹೊಮ್ಮಿದ ನೂರಾರು ವಿದ್ಯಾರ್ಥಿಗಳು ಇಂದು ವಿಜ್ಞಾನ, ವೈದ್ಯಕೀಯ, ಎಂಜಿನಿಯರಿಂಗ್, ಉದ್ಯಮ ಮತ್ತು ಸಾರ್ವಜನಿಕ ಸೇವೆಯಲ್ಲಿ ದೇಶ-ವಿದೇಶಗಳಲ್ಲಿ ಸೇವೆ ಸಲ್ಲಿಸುತ್ತಿದ್ದಾರೆ.'
                : 'Connecting graduates of Nachiketha School & Jnanavahini Institutions across 25 years of value-based education — united ahead of our Rajatha Jnana Sambhrama Silver Jubilee.'}
            </p>
          </div>

          <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div class="bg-forest-950/75 border border-saffron-400/30 rounded-2xl p-4 sm:p-5">
              <div class="font-heading text-2xl sm:text-3xl font-extrabold text-saffron-400">{statAlumniTotal}</div>
              <div class="text-xs sm:text-sm font-bold text-white mt-1">
                {lang === 'kn' ? 'ಒಟ್ಟು ಹಳೆಯ ವಿದ್ಯಾರ್ಥಿಗಳು' : 'Total Alumni Graduates'}
              </div>
              <div class="text-[11px] text-forest-200 mt-0.5">
                {lang === 'kn' ? 'ದೇಶ-ವಿದೇಶಗಳಲ್ಲಿ ಸೇವೆ' : 'Across India & Worldwide'}
              </div>
            </div>
            <div class="bg-forest-950/75 border border-white/15 rounded-2xl p-4 sm:p-5">
              <div class="font-heading text-2xl sm:text-3xl font-extrabold text-saffron-400">{statSslcBatches}</div>
              <div class="text-xs sm:text-sm font-bold text-white mt-1">
                {lang === 'kn' ? '10ನೇ ತರಗತಿ (SSLC) ಬ್ಯಾಚ್‌ಗಳು' : '10th (SSLC) Batches'}
              </div>
              <div class="text-[11px] text-forest-200 mt-0.5">
                {lang === 'kn' ? '100% ಫಲಿತಾಂಶದ ಪರಂಪರೆ' : 'All 12 with 100% Pass Rate'}
              </div>
            </div>
            <div class="bg-forest-950/75 border border-white/15 rounded-2xl p-4 sm:p-5">
              <div class="font-heading text-2xl sm:text-3xl font-extrabold text-saffron-400">{statPrimaryBatches}</div>
              <div class="text-xs sm:text-sm font-bold text-white mt-1">
                {lang === 'kn' ? 'ಆರಂಭಿಕ 7ನೇ ತರಗತಿ ಬ್ಯಾಚ್‌ಗಳು' : 'Early 7th Std Batches'}
              </div>
              <div class="text-[11px] text-forest-200 mt-0.5">
                {lang === 'kn' ? 'ಪ್ರೌಢಶಾಲೆ ಆರಂಭಕ್ಕೂ ಮುನ್ನ' : 'Prior to High School Founding'}
              </div>
            </div>
            <div class="bg-forest-950/75 border border-white/15 rounded-2xl p-4 sm:p-5">
              <div class="font-heading text-2xl sm:text-3xl font-extrabold text-saffron-400">2023–24</div>
              <div class="text-xs sm:text-sm font-bold text-white mt-1">
                {lang === 'kn' ? 'ಪೂರ್ವಛಾತ್ರ ಪರಿಷತ್' : 'Association Founded'}
              </div>
              <div class="text-[11px] text-forest-200 mt-0.5">
                {lang === 'kn' ? 'ಮಾರ್ಗದರ್ಶನ ಮತ್ತು ಸೇವಾ ವೇದಿಕೆ' : 'Alumni Fellowship & Seva'}
              </div>
            </div>
          </div>
        </section>

        {/* Full-Width 2-Column Workspace */}
        <div class="grid lg:grid-cols-5 gap-8 items-start">
          <form method="post" action="/api/forms/alumni" class="lg:col-span-3 bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 shadow-sm space-y-4">
            <div>
              <h2 class="font-heading text-xl font-bold text-forest-900">
                {lang === 'kn' ? 'ಹಳೆಯ ವಿದ್ಯಾರ್ಥಿ ನೋಂದಣಿ ಅರ್ಜಿ' : 'Alumni Directory Registration'}
              </h2>
              <p class="text-xs text-slate-500 mt-0.5">
                {lang === 'kn' ? 'ರಜತ ಮಹೋತ್ಸವದ ಆಹ್ವಾನ ಮತ್ತು ಪರಿಷತ್ ಸಂಪರ್ಕಕ್ಕಾಗಿ ನೋಂದಾಯಿಸಿ.' : 'Join the official directory for Silver Jubilee invites and batch reunions.'}
              </p>
            </div>
            <input type="hidden" name="lang" value={lang} />
            <input type="text" name="website_hp" tabindex={-1} autocomplete="off" class="hidden" aria-hidden="true" />
            <div class="grid md:grid-cols-2 gap-4">
              <div>
                <label class="block text-sm font-medium mb-1" for="full_name">Full Name</label>
                <input id="full_name" name="full_name" autocomplete="name" required class="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-base sm:text-sm" />
              </div>
              <div>
                <label class="block text-sm font-medium mb-1" for="father_name">Father's Name</label>
                <input id="father_name" name="father_name" required class="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-base sm:text-sm" />
              </div>
              <div>
                <label class="block text-sm font-medium mb-1" for="batch_year">Batch (Year Passed Out)</label>
                <input id="batch_year" name="batch_year" inputmode="numeric" required placeholder="e.g. 2016" class="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-base sm:text-sm" />
              </div>
              <div>
                <label class="block text-sm font-medium mb-1" for="wing_studied">Wing Studied</label>
                <select id="wing_studied" name="wing_studied" required class="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-base sm:text-sm bg-white">
                  <option value="primary">{t(lang, 'wing.primary')}</option>
                  <option value="highschool">{t(lang, 'wing.highschool')}</option>
                  <option value="puc">{t(lang, 'wing.puc')}</option>
                </select>
              </div>
              <div>
                <label class="block text-sm font-medium mb-1" for="education">Education</label>
                <input id="education" name="education" class="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-base sm:text-sm" />
              </div>
              <div>
                <label class="block text-sm font-medium mb-1" for="occupation">Current Occupation</label>
                <input id="occupation" name="occupation" autocomplete="organization-title" class="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-base sm:text-sm" />
              </div>
              <div>
                <label class="block text-sm font-medium mb-1" for="organization">Organization</label>
                <input id="organization" name="organization" autocomplete="organization" class="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-base sm:text-sm" />
              </div>
              <div>
                <label class="block text-sm font-medium mb-1" for="city">City</label>
                <input id="city" name="city" autocomplete="address-level2" class="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-base sm:text-sm" />
              </div>
              <div>
                <label class="block text-sm font-medium mb-1" for="phone">Phone</label>
                <input id="phone" name="phone" type="tel" inputmode="tel" autocomplete="tel-national" pattern="^(\+?91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}$" placeholder="98765 43210" required class="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-base sm:text-sm" />
              </div>
              <div>
                <label class="block text-sm font-medium mb-1" for="email">Email</label>
                <input id="email" name="email" type="email" autocomplete="email" class="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-base sm:text-sm" />
              </div>
            </div>
            <label class="flex items-center gap-2.5 text-sm cursor-pointer">
              <input type="checkbox" name="whatsapp_opt_in" value="1" class="w-5 h-5 shrink-0 accent-forest-900" />
              <span>Receive Silver Jubilee &amp; alumni updates on WhatsApp</span>
            </label>
            <label class="flex items-center gap-2.5 text-sm cursor-pointer">
              <input type="checkbox" name="privacy_consent" value="1" required class="w-5 h-5 shrink-0 accent-forest-900" />
              <span>I agree to the Jnanavahini Alumni Privacy Policy.</span>
            </label>
            <button type="submit" class="bg-forest-900 hover:bg-forest-800 text-white font-semibold px-6 py-2.5 rounded-xl cursor-pointer">
              {t(lang, 'alumni.submit')}
            </button>
          </form>

          <div class="lg:col-span-2 space-y-6">
            <div class="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-3">
              <h2 class="font-heading text-lg font-bold text-forest-900">
                {lang === 'kn' ? 'ಪೂರ್ವಛಾತ್ರ ಪರಿಷತ್ ಉದ್ದೇಶಗಳು' : 'About Poorvachatra Parishat'}
              </h2>
              <p class="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {lang === 'kn'
                  ? '2023–24ರಲ್ಲಿ ಸ್ಥಾಪನೆಯಾದ ಪೂರ್ವಛಾತ್ರ ಪರಿಷತ್ ಹಳೆಯ ವಿದ್ಯಾರ್ಥಿಗಳನ್ನು ಒಗ್ಗೂಡಿಸಿ ವೃತ್ತಿ ಮಾರ್ಗದರ್ಶನ, ರಜತ ಮಹೋತ್ಸವದ ಸಹಕಾರ ಮತ್ತು ನವಚೇತನ ಹಾಗೂ ಗ್ರಾಮೀಣ ವಿದ್ಯಾರ್ಥಿಗಳಿಗೆ ಪ್ರೇರಣೆ ನೀಡುವ ಸೇವಾ ಸಂಘಟನೆಯಾಗಿದೆ.'
                  : 'Established in 2023–24, Poorvachatra Parishat brings together alumni from our earliest 7th-standard batches and 12 SSLC batches to foster lifelong fellowship, career guidance for current high school & PU students, and Silver Jubilee community initiatives.'}
              </p>
            </div>

            <div class="bg-forest-50 border border-forest-200 rounded-3xl p-6 space-y-3">
              <div class="text-[11px] font-bold uppercase tracking-wider text-saffron-700">
                {lang === 'kn' ? 'ಹಳೆಯ ವಿದ್ಯಾರ್ಥಿಗಳ ಸಾಧನೆ' : 'Alumni Spotlights'}
              </div>
              <div class="space-y-2.5 text-xs sm:text-sm text-slate-700">
                <div class="bg-white rounded-xl p-3.5 border border-emerald-100">
                  <div class="font-bold text-forest-900">Akshay Shastry</div>
                  <div class="text-xs text-slate-600">Scientist-C, Space Mechanisms Division, Bellatrix Aerospace</div>
                </div>
                <div class="bg-white rounded-xl p-3.5 border border-emerald-100">
                  <div class="font-bold text-forest-900">Shyam Pramod</div>
                  <div class="text-xs text-slate-600">Rashtrotthana Tapas Scholar, NITK Surathkal</div>
                </div>
              </div>
            </div>

            <div class="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-3">
              <h2 class="font-heading text-lg font-bold text-forest-900">
                {lang === 'kn' ? 'ಪರಿಷತ್ ಪದಾಧಿಕಾರಿಗಳು ಮತ್ತು ಸಮಿತಿ' : 'Association Core Committee'}
              </h2>
              {committee.length > 0 ? (
                <div class="space-y-2.5">
                  {committee.map((m) => (
                    <div class="flex items-center gap-3 p-3 rounded-xl bg-cream border border-slate-200/80">
                      <div class="w-10 h-10 rounded-full bg-forest-900 text-saffron-400 font-heading font-bold text-xs flex items-center justify-center shrink-0">
                        {getTwoLetterInitials(m.name)}
                      </div>
                      <div class="min-w-0">
                        <div class="text-[10px] font-extrabold uppercase tracking-wider text-saffron-700">{m.role}</div>
                        <div class="font-bold text-sm text-forest-900 truncate">{m.name}</div>
                        {(m.batch || m.city) && (
                          <div class="text-[11px] text-slate-500 truncate">{[m.batch, m.city].filter(Boolean).join(' · ')}</div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p class="text-xs text-slate-500 leading-relaxed">
                  {lang === 'kn'
                    ? 'ಅಧ್ಯಕ್ಷರು, ಕಾರ್ಯದರ್ಶಿ, ಖಜಾಂಚಿ ಮತ್ತು ಕಾರ್ಯಕಾರಿ ಸಮಿತಿಯ ವಿವರಗಳನ್ನು ಆಡಳಿತ ವಿಭಾಗದಿಂದ ಪ್ರಕಟಿಸಲಾಗುವುದು.'
                    : 'Office bearers (President, Secretary, Treasurer & Core Committee) can be published directly from Staff Admin → Alumni.'}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/donate', async (c) => {
  const lang = parseLang(c.req.param('lang'));
  const db = c.env?.DB;
  const causes = db
    ? (
        await db
          .prepare(
            `SELECT dc.tax_benefit, dci.title, dci.summary, dci.impact_note
             FROM donation_causes dc
             JOIN donation_causes_i18n dci ON dci.cause_id = dc.id AND dci.lang = ?
             WHERE dc.is_active = 1
             ORDER BY dc.sort_order`,
          )
          .bind(lang)
          .all<Record<string, string>>()
      ).results ?? []
    : [];

  return c.html(
    <PublicLayout
      nonce={c.get('cspNonce') ?? ''}
      meta={{
        lang,
        title: t(lang, 'donate.title'),
        description: t(lang, 'donate.subtitle'),
        pathWithoutLang: '/donate',
        siteUrl: getSiteUrl(c.env),
      }}
    >
      <h1 class="font-heading text-3xl font-bold text-forest-900 mb-2">{t(lang, 'donate.title')}</h1>
      <p class="text-slate-700 mb-6">{t(lang, 'donate.subtitle')}</p>

      <div class="grid md:grid-cols-3 gap-5 mb-8">
        {causes.map((cs) => (
          <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <span class="text-xs font-bold text-saffron-700">{cs.tax_benefit}</span>
            <h2 class="font-heading text-lg font-bold text-forest-900 mt-1">{cs.title}</h2>
            <p class="text-sm text-slate-700 mt-2">{cs.summary}</p>
            <p class="text-xs text-forest-700 font-medium mt-3">{cs.impact_note}</p>
          </div>
        ))}
      </div>

      {/* Two Official Bank Accounts + Official Silver Jubilee Appeal Poster with QR */}
      <div class="grid lg:grid-cols-5 gap-6 items-start">
        <div class="lg:col-span-3 space-y-5">
          <div class="bg-white p-6 rounded-2xl border-2 border-forest-800/25 shadow-sm">
            <span class="inline-block text-xs font-bold uppercase tracking-wider bg-forest-50 text-forest-800 px-2.5 py-1 rounded-full mb-2">
              80G • 12A • CSR Eligible
            </span>
            <h2 class="font-heading text-xl font-bold text-forest-900 mb-3">
              {lang === 'kn' ? '1. ಸೇವಾವಾಹಿನೀ ಟ್ರಸ್ಟ್ (ರಿ.) — ನಿಯಮಿತ ದೇಣಿಗೆ ಖಾತೆ' : '1. Seva Vahini Trust (R.) — Regular 80G / CSR Account'}
            </h2>
            <dl class="grid sm:grid-cols-2 gap-3 text-sm">
              <div><dt class="text-xs text-slate-500">{lang === 'kn' ? 'ಖಾತೆದಾರರ ಹೆಸರು' : 'Account Name'}</dt><dd class="font-bold text-forest-900">Seva Vahini Trust (R.), Koppa</dd></div>
              <div><dt class="text-xs text-slate-500">{lang === 'kn' ? 'ಬ್ಯಾಂಕ್ ಮತ್ತು ಶಾಖೆ' : 'Bank & Branch'}</dt><dd class="font-semibold">Karnataka Bank, Koppa Branch</dd></div>
              <div>
                <dt class="text-xs text-slate-500">{lang === 'kn' ? 'ಉಳಿತಾಯ ಖಾತೆ ಸಂಖ್ಯೆ' : 'SB Account Number'}</dt>
                <dd class="mt-0.5 flex items-center gap-2 flex-wrap">
                  <span class="font-mono font-bold text-forest-900">4102500101084001</span>
                  <button type="button" data-copy-text="4102500101084001" class="min-h-[40px] text-xs font-bold px-3 py-1.5 rounded-lg bg-forest-50 hover:bg-forest-100 text-forest-900 border border-forest-200 cursor-pointer">
                    {lang === 'kn' ? 'ನಕಲಿಸಿ' : 'Copy'}
                  </button>
                </dd>
              </div>
              <div>
                <dt class="text-xs text-slate-500">IFSC Code</dt>
                <dd class="mt-0.5 flex items-center gap-2 flex-wrap">
                  <span class="font-mono font-bold text-forest-900">KARB0000410</span>
                  <button type="button" data-copy-text="KARB0000410" class="min-h-[40px] text-xs font-bold px-3 py-1.5 rounded-lg bg-forest-50 hover:bg-forest-100 text-forest-900 border border-forest-200 cursor-pointer">
                    {lang === 'kn' ? 'ನಕಲಿಸಿ' : 'Copy'}
                  </button>
                </dd>
              </div>
              <div class="sm:col-span-2 pt-2 border-t border-slate-100">
                <dt class="text-xs text-slate-500">{lang === 'kn' ? 'ಅಧಿಕೃತ UPI ಐಡಿ' : 'Official UPI ID'}</dt>
                <dd class="mt-1 flex items-center gap-2 flex-wrap">
                  <span class="font-mono font-bold text-forest-900 break-all">sevavahinitrust@kbl</span>
                  <button type="button" data-copy-text="sevavahinitrust@kbl" class="min-h-[40px] text-xs font-bold px-3 py-1.5 rounded-lg bg-forest-50 hover:bg-forest-100 text-forest-900 border border-forest-200 cursor-pointer">
                    {lang === 'kn' ? 'UPI ನಕಲಿಸಿ' : 'Copy UPI'}
                  </button>
                  <a
                    href="upi://pay?pa=sevavahinitrust@kbl&pn=Seva%20Vahini%20Trust%20Koppa&cu=INR&tn=80G%20Donation%20Seva%20Vahini%20Trust"
                    class="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-lg bg-forest-900 hover:bg-forest-800 text-white text-xs font-bold shadow-xs"
                  >
                    ⚡ {lang === 'kn' ? 'UPI ಆ್ಯಪ್‌ನಲ್ಲಿ ಪಾವತಿಸಿ' : 'Pay via UPI App'}
                  </a>
                </dd>
              </div>
            </dl>
            <p class="text-xs text-slate-600 mt-4">
              {lang === 'kn' ? '80G ತೆರಿಗೆ ರಶೀದಿ ಮತ್ತು CSR ಪಾಲುದಾರಿಕೆಗಾಗಿ ಇಮೇಲ್ ಮಾಡಿ: ' : 'For 80G tax receipts & CSR partnerships, email '}
              <a class="underline font-semibold text-forest-900" href={`mailto:${SITE_CONFIG.contacts.trust.email}`}>{SITE_CONFIG.contacts.trust.email}</a>.
            </p>
          </div>

          <div class="bg-white p-6 rounded-2xl border-2 border-saffron-500/40 shadow-sm">
            <span class="inline-block text-xs font-bold uppercase tracking-wider bg-saffron-50 text-saffron-700 px-2.5 py-1 rounded-full mb-2">
              {lang === 'kn' ? 'ರಜತ ಮಹೋತ್ಸವ ನಿಧಿ • ₹5 ಕೋಟಿ ಗುರಿ' : 'Silver Jubilee Appeal • ₹5 Crore Vision'}
            </span>
            <h2 class="font-heading text-xl font-bold text-forest-900 mb-3">
              {lang === 'kn' ? '2. ರಜತ ಮಹೋತ್ಸವ ಸಮಿತಿ — ರಜತ ಭವನ ಮತ್ತು ಅಭಿವೃದ್ಧಿ ನಿಧಿ' : '2. Silver Jubilee Building & Development Fund (Rajatha Bhavana)'}
            </h2>
            <dl class="grid sm:grid-cols-2 gap-3 text-sm">
              <div class="sm:col-span-2"><dt class="text-xs text-slate-500">{lang === 'kn' ? 'ಖಾತೆದಾರರ ಹೆಸರು' : 'Account Name'}</dt><dd class="font-bold text-forest-900">Jnanavahini Shikshana samsthe Rajatha Mahothsava Samithi</dd></div>
              <div><dt class="text-xs text-slate-500">{lang === 'kn' ? 'ಬ್ಯಾಂಕ್ ಮತ್ತು ಶಾಖೆ' : 'Bank & Branch'}</dt><dd class="font-semibold">Indian Bank, Koppa Branch</dd></div>
              <div>
                <dt class="text-xs text-slate-500">{lang === 'kn' ? 'ಉಳಿತಾಯ ಖಾತೆ ಸಂಖ್ಯೆ' : 'SB Account Number'}</dt>
                <dd class="mt-0.5 flex items-center gap-2 flex-wrap">
                  <span class="font-mono font-bold text-forest-900">8399328620</span>
                  <button type="button" data-copy-text="8399328620" class="min-h-[40px] text-xs font-bold px-3 py-1.5 rounded-lg bg-saffron-50 hover:bg-saffron-100 text-forest-900 border border-saffron-400/40 cursor-pointer">
                    {lang === 'kn' ? 'ನಕಲಿಸಿ' : 'Copy'}
                  </button>
                </dd>
              </div>
              <div>
                <dt class="text-xs text-slate-500">IFSC Code</dt>
                <dd class="mt-0.5 flex items-center gap-2 flex-wrap">
                  <span class="font-mono font-bold text-forest-900">IDIB000K047</span>
                  <button type="button" data-copy-text="IDIB000K047" class="min-h-[40px] text-xs font-bold px-3 py-1.5 rounded-lg bg-saffron-50 hover:bg-saffron-100 text-forest-900 border border-saffron-400/40 cursor-pointer">
                    {lang === 'kn' ? 'ನಕಲಿಸಿ' : 'Copy'}
                  </button>
                </dd>
              </div>
              <div class="sm:col-span-2 pt-2 border-t border-slate-100">
                <dt class="text-xs text-slate-500">{lang === 'kn' ? 'ರಜತ ಮಹೋತ್ಸವ UPI ಐಡಿ' : 'Silver Jubilee UPI ID'}</dt>
                <dd class="mt-1 flex items-center gap-2 flex-wrap">
                  <span class="font-mono font-bold text-forest-900 break-all">rajathamahotsavasaithi@indianbk</span>
                  <button type="button" data-copy-text="rajathamahotsavasaithi@indianbk" class="min-h-[40px] text-xs font-bold px-3 py-1.5 rounded-lg bg-saffron-50 hover:bg-saffron-100 text-forest-900 border border-saffron-400/40 cursor-pointer">
                    {lang === 'kn' ? 'UPI ನಕಲಿಸಿ' : 'Copy UPI'}
                  </button>
                  <a
                    href="upi://pay?pa=rajathamahotsavasaithi@indianbk&pn=Rajatha%20Mahotsava%20Samithi&cu=INR&tn=Rajatha%20Bhavana%20Silver%20Jubilee"
                    class="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-lg bg-saffron-500 hover:bg-saffron-600 text-forest-950 text-xs font-bold shadow-xs"
                  >
                    ⚡ {lang === 'kn' ? 'UPI ಆ್ಯಪ್‌ನಲ್ಲಿ ಪಾವತಿಸಿ' : 'Pay via UPI App'}
                  </a>
                </dd>
              </div>
            </dl>
            <p class="text-xs text-slate-600 mt-4">
              {lang === 'kn'
                ? 'ರಜತ ಭವನ (₹2.30 ಕೋಟಿ), ಮಲೆನಾಡು ವಿದ್ಯಾರ್ಥಿ ವಸತಿ ನಿಲಯ (₹80 ಲಕ್ಷ), ಶಾಲಾ ವಾಹನಗಳು (₹40 ಲಕ್ಷ), ಸಭಾಂಗಣ, ಗ್ರಂಥಾಲಯ ಹಾಗೂ 100 ಬಡ ಮಕ್ಕಳ ಉಚಿತ ಶಿಕ್ಷಣಕ್ಕೆ ನೆರವಾಗುತ್ತದೆ.'
                : 'Supports completing Rajatha Bhavana (₹2.30 Cr), Malnad Student Hostel (₹80L), School Vehicles (₹40L), Auditorium & Library, and Free Education for 100 disadvantaged children.'}
            </p>
          </div>

          <div class="bg-forest-50 p-5 rounded-2xl border border-forest-200 space-y-2.5">
            <h3 class="font-heading font-bold text-forest-900 text-base">
              {lang === 'kn' ? '80G ತೆರಿಗೆ ವಿನಾಯಿತಿ ರಶೀದಿ ಪಡೆಯುವುದು ಹೇಗೆ? (3 ಸುಲಭ ಹಂತಗಳು)' : 'How to Receive Your 80G Tax Receipt (3 Simple Steps)'}
            </h3>
            <ol class="list-decimal list-inside space-y-1.5 text-xs sm:text-sm text-slate-700">
              <li>{lang === 'kn' ? 'ಮೇಲಿನ ಅಧಿಕೃತ ಖಾತೆಗೆ NEFT / IMPS / UPI ಮೂಲಕ ದೇಣಿಗೆ ವರ್ಗಾಯಿಸಿ.' : 'Transfer your contribution via NEFT, IMPS, or the official UPI QR code.'}</li>
              <li>
                {lang === 'kn' ? 'ವರ್ಗಾವಣೆ ವಿವರ (UTR/Ref), ನಿಮ್ಮ ಪೂರ್ಣ ಹೆಸರು, ವಿಳಾಸ ಮತ್ತು PAN ಸಂಖ್ಯೆಯನ್ನು ' : 'Email your transaction reference (UTR), full name, address, and PAN number to '}
                <a class="underline font-semibold text-forest-900" href={`mailto:${SITE_CONFIG.contacts.trust.email}`}>{SITE_CONFIG.contacts.trust.email}</a>
                {lang === 'kn' ? ' ಗೆ ಕಳುಹಿಸಿ.' : '.'}
              </li>
              <li>{lang === 'kn' ? 'ಸೇವಾವಾಹಿನೀ ಟ್ರಸ್ಟ್ (ರಿ.) ವತಿಯಿಂದ ಅಧಿಕೃತ 80G ರಶೀದಿಯನ್ನು ಇಮೇಲ್ ಮೂಲಕ ಕಳುಹಿಸಲಾಗುತ್ತದೆ.' : 'Receive your signed 80G tax-exemption receipt from Seva Vahini Trust (R.) by email.'}</li>
            </ol>
          </div>
        </div>

        <figure class="lg:col-span-2 bg-white rounded-2xl overflow-hidden border border-slate-200 shadow-sm">
          <img
            src="/assets/images/silver_jubilee_appeal.jpg"
            alt="Silver Jubilee Appeal & Official UPI QR Code"
            loading="lazy"
            class="w-full object-contain"
          />
          <figcaption class="p-3 text-xs text-slate-600 border-t border-slate-100">
            Official Rajatha Mahothsava Samithi Appeal &amp; UPI QR Code
          </figcaption>
        </figure>
      </div>
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/notices', async (c) => {
  const lang = parseLang(c.req.param('lang'));
  const db = c.env?.DB;
  const nowIso = new Date().toISOString();
  let items: Record<string, string>[] = [];
  if (db) {
    try {
      const raw =
        (
          await db
            .prepare(
              `SELECT p.id, p.slug, p.status, p.publish_at, p.expire_at, p.deadline_at, p.withdrawn_at,
                      pi.title, pi.excerpt
               FROM posts p
               JOIN posts_i18n pi ON pi.post_id = p.id AND pi.lang = ?
               WHERE p.status = 'published'
               ORDER BY p.is_pinned DESC, p.publish_at DESC`,
            )
            .bind(lang)
            .all<Record<string, string>>()
        ).results ?? [];
      items = raw.filter((n) => isNoticeActiveNow(n as unknown as CanonicalNotice, nowIso));
    } catch {
      items =
        (
          await db
            .prepare(
              `SELECT p.slug, p.publish_at, pi.title, pi.excerpt
               FROM posts p
               JOIN posts_i18n pi ON pi.post_id = p.id AND pi.lang = ?
               WHERE p.status = 'published'
               ORDER BY p.is_pinned DESC, p.publish_at DESC`,
            )
            .bind(lang)
            .all<Record<string, string>>()
        ).results ?? [];
    }
  }

  return c.html(
    <PublicLayout
      nonce={c.get('cspNonce') ?? ''}
      meta={{ lang, title: t(lang, 'nav.notices'), description: t(lang, 'home.notices_heading'), pathWithoutLang: '/notices', siteUrl: getSiteUrl(c.env) }}
    >
      <h1 class="font-heading text-3xl font-bold text-forest-900 mb-6">{t(lang, 'nav.notices')}</h1>
      {items.length > 0 ? (
        <ul class="space-y-4">
          {items.map((n) => {
            const deadlinePassed = isNoticeDeadlinePassed(n as unknown as CanonicalNotice, nowIso);
            return (
              <li class="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                <div class="flex flex-wrap items-center gap-2">
                  <a href={`/${lang}/notices/${n.slug}`} class="text-lg font-bold text-forest-900 hover:underline">{n.title}</a>
                  {deadlinePassed && (
                    <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                      {lang === 'kn' ? 'ಅಂತಿಮ ದಿನಾಂಕ ಮುಗಿದಿದೆ' : 'Deadline passed'}
                    </span>
                  )}
                </div>
                <p class="text-sm text-slate-700 mt-1">{n.excerpt}</p>
              </li>
            );
          })}
        </ul>
      ) : (
        <div class="bg-cream p-6 rounded-2xl border border-slate-200 text-sm text-slate-600">
          {lang === 'kn' ? 'ಪ್ರಸ್ತುತ ಯಾವುದೇ ಸಕ್ರಿಯ ಸೂಚನೆಗಳಿಲ್ಲ.' : 'No active campus notices at the moment.'}
        </div>
      )}
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/notices/:slug', async (c) => {
  const lang = parseLang(c.req.param('lang'));
  const slug = c.req.param('slug');
  const db = c.env?.DB;
  const nowIso = new Date().toISOString();

  let post: Record<string, string> | null = null;
  if (db) {
    try {
      post = await db
        .prepare(
          `SELECT p.id, p.slug, p.status, p.publish_at, p.expire_at, p.deadline_at,
                  p.linked_event_id, p.withdrawn_at,
                  pi.title AS raw_lang_title, pi.tr_status AS lang_tr_status,
                  COALESCE(NULLIF(pi.title, ''), en.title) AS title,
                  COALESCE(NULLIF(pi.excerpt, ''), en.excerpt, '') AS excerpt
           FROM posts p
           LEFT JOIN posts_i18n pi ON pi.post_id = p.id AND pi.lang = ?
           LEFT JOIN posts_i18n en ON en.post_id = p.id AND en.lang = 'en'
           WHERE p.slug = ?`,
        )
        .bind(lang, slug)
        .first<Record<string, string>>();
    } catch {
      post = await db
        .prepare(
          `SELECT pi.title, pi.excerpt, p.publish_at, p.status
           FROM posts p
           JOIN posts_i18n pi ON pi.post_id = p.id AND pi.lang = ?
           WHERE p.slug = ? AND p.status = 'published'`,
        )
        .bind(lang, slug)
        .first<Record<string, string>>();
    }
  }

  if (!post) return c.text('Notice not found', 404);

  if (isNoticeWithdrawn(post as unknown as CanonicalNotice)) {
    return c.html(
      <PublicLayout
        nonce={c.get('cspNonce') ?? ''}
        meta={{
          lang,
          title: lang === 'kn' ? 'ಸೂಚನೆ ಲಭ್ಯವಿಲ್ಲ' : 'Notice No Longer Available',
          description: lang === 'kn' ? 'ಈ ಸೂಚನೆಯನ್ನು ಹಿಂಪಡೆಯಲಾಗಿದೆ.' : 'This notice is no longer available.',
          pathWithoutLang: `/notices/${slug}`,
          siteUrl: getSiteUrl(c.env),
        }}
      >
        <div class="max-w-2xl mx-auto bg-white p-8 rounded-2xl border border-slate-200 shadow-sm text-center space-y-3">
          <h1 class="font-heading text-2xl font-bold text-forest-900">
            {lang === 'kn' ? 'ಈ ಸೂಚನೆ ಈಗ ಲಭ್ಯವಿಲ್ಲ' : 'This Notice Is No Longer Available'}
          </h1>
          <p class="text-sm text-slate-600">
            {lang === 'kn'
              ? 'ಇತ್ತೀಚಿನ ಕ್ಯಾಂಪಸ್ ಸೂಚನೆಗಳಿಗಾಗಿ ದಯವಿಟ್ಟು ಸೂಚನಾ ಫಲಕವನ್ನು ವೀಕ್ಷಿಸಿ.'
              : 'Please check the Notice Board for current campus announcements.'}
          </p>
          <div class="pt-2">
            <a href={`/${lang}/notices`} class="inline-flex items-center px-4 py-2 rounded-xl bg-forest-900 text-white text-xs font-bold hover:bg-forest-800">
              {lang === 'kn' ? 'ಸೂಚನಾ ಫಲಕಕ್ಕೆ ಹಿಂತಿರುಗಿ' : 'Back to Notices'}
            </a>
          </div>
        </div>
      </PublicLayout>,
      410,
    );
  }

  const postCanonical = post as unknown as CanonicalNotice;
  const isFallbackLocale = lang === 'kn' && (post.lang_tr_status === 'missing' || !post.raw_lang_title);

  if (!isNoticeActiveNow(postCanonical, nowIso)) {
    if (isNoticePubliclyArchived(postCanonical, nowIso)) {
      return c.html(
        <PublicLayout
          nonce={c.get('cspNonce') ?? ''}
          meta={{
            lang,
            title: `${post.title ?? slug} (${lang === 'kn' ? 'ಸಂಗ್ರಹಿತ' : 'Archived'})`,
            description: post.excerpt ?? '',
            pathWithoutLang: `/notices/${slug}`,
            siteUrl: getSiteUrl(c.env),
          }}
        >
          <div class="space-y-4">
            <div class="p-4 rounded-2xl bg-slate-100 border border-slate-300 text-slate-800 space-y-1.5">
              <div class="flex flex-wrap items-center gap-2">
                <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-700 text-white uppercase tracking-wide">
                  {lang === 'kn' ? 'ಸಂಗ್ರಹಿತ / ಅವಧಿ ಮುಗಿದ ಸೂಚನೆ' : 'Archived / Expired Notice'}
                </span>
                {post.publish_at && (
                  <span class="text-xs text-slate-600">
                    {lang === 'kn' ? 'ಪ್ರಕಟಣೆ:' : 'Published:'} {post.publish_at.slice(0, 10)}
                  </span>
                )}
                {post.expire_at && (
                  <span class="text-xs text-slate-600">
                    · {lang === 'kn' ? 'ಅವಧಿ ಮುಕ್ತಾಯ:' : 'Expired:'} {post.expire_at.slice(0, 10)}
                  </span>
                )}
              </div>
              <p class="text-xs text-slate-600">
                {lang === 'kn'
                  ? 'ಈ ಸೂಚನೆಯ ಅವಧಿ ಮುಗಿದಿದೆ ಮತ್ತು ಇದನ್ನು ದಾಖಲೆಗಾಗಿ ಮಾತ್ರ ಸಂಗ್ರಹಿಸಲಾಗಿದೆ. ಇದರ ಅರ್ಜಿಗಳು ಅಥವಾ ದಿನಾಂಕಗಳು ಈಗ ಸಕ್ರಿಯವಾಗಿಲ್ಲ.'
                  : 'This notice has expired and is preserved for reference only. Any earlier dates, deadlines, or actions in this notice are no longer active.'}
              </p>
            </div>
            {isFallbackLocale && (
              <div class="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-medium">
                ಕನ್ನಡ ಅನುವಾದ ಇನ್ನೂ ಲಭ್ಯವಿಲ್ಲ — ಇಂಗ್ಲಿಷ್ ಮೂಲವನ್ನು ತೋರಿಸಲಾಗುತ್ತಿದೆ.
              </div>
            )}
            <h1 class="font-heading text-3xl font-bold text-slate-800">{post.title}</h1>
            <p class="text-slate-700 leading-relaxed">{post.excerpt}</p>
            <div class="pt-3">
              <a href={`/${lang}/notices`} class="inline-flex items-center px-4 py-2 rounded-xl bg-forest-900 text-white text-xs font-bold hover:bg-forest-800">
                {lang === 'kn' ? 'ಪ್ರಸ್ತುತ ಸೂಚನೆಗಳನ್ನು ವೀಕ್ಷಿಸಿ' : 'View Active Notices'}
              </a>
            </div>
          </div>
        </PublicLayout>,
        200,
      );
    }
    return c.text('Notice not found', 404);
  }

  const deadlinePassed = isNoticeDeadlinePassed(post as unknown as CanonicalNotice, nowIso);
  let linkedEvent: Record<string, string> | null = null;
  if (db && post.linked_event_id) {
    try {
      linkedEvent = await db
        .prepare(
          `SELECT e.id, e.slug, e.starts_at, e.ends_at, e.location, e.status,
                  e.cancelled_at, e.cancel_note_en, e.cancel_note_kn, e.cancel_until, e.withdrawn_at,
                  COALESCE(NULLIF(ei.title, ''), en.title) AS title,
                  COALESCE(NULLIF(ei.description, ''), en.description, '') AS description
           FROM events e
           LEFT JOIN events_i18n ei ON ei.event_id = e.id AND ei.lang = ?
           LEFT JOIN events_i18n en ON en.event_id = e.id AND en.lang = 'en'
           WHERE e.id = ?`,
        )
        .bind(lang, post.linked_event_id)
        .first<Record<string, string>>();
    } catch {
      linkedEvent = null;
    }
  }

  const linkedEvCanonical = linkedEvent as unknown as CanonicalEvent | null;
  const linkedEvVisible = linkedEvCanonical && !isEventWithdrawn(linkedEvCanonical) && linkedEvCanonical.status === 'published';
  const linkedEvCancelled = linkedEvVisible && isEventCancelled(linkedEvCanonical);

  return c.html(
    <PublicLayout
      nonce={c.get('cspNonce') ?? ''}
      meta={{ lang, title: post.title ?? slug, description: post.excerpt ?? '', pathWithoutLang: `/notices/${slug}`, siteUrl: getSiteUrl(c.env) }}
    >
      <div class="space-y-4">
        <div class="flex flex-wrap items-center gap-2.5">
          <h1 class="font-heading text-3xl font-bold text-forest-900">{post.title}</h1>
          {deadlinePassed && (
            <span class="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
              {lang === 'kn' ? 'ಅಂತಿಮ ದಿನಾಂಕ ಮುಗಿದಿದೆ' : 'Deadline passed'}
            </span>
          )}
        </div>
        {deadlinePassed && (
          <div class="p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-950 font-medium">
            {lang === 'kn'
              ? 'ಈ ಸೂಚನೆಯ ಅರ್ಜಿ / ನೋಂದಣಿ ಅಂತಿಮ ದಿನಾಂಕ ಮುಗಿದಿದೆ. ಹೆಚ್ಚಿನ ಮಾಹಿತಿಗಾಗಿ ಕ್ಯಾಂಪಸ್ ಕಚೇರಿಯನ್ನು ಸಂಪರ್ಕಿಸಿ.'
              : 'The submission or registration deadline for this notice has passed. Please contact the campus office for further assistance.'}
          </div>
        )}
        <p class="text-slate-800 leading-relaxed">{post.excerpt}</p>

        {linkedEvVisible && linkedEvent && (
          <div class={linkedEvCancelled ? 'p-5 rounded-2xl bg-red-50 border border-red-200 space-y-2' : 'p-5 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2'}>
            <div class="flex flex-wrap items-center gap-2">
              <span class={linkedEvCancelled ? 'px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-red-600 text-white uppercase' : 'px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-700 text-white uppercase'}>
                {linkedEvCancelled
                  ? lang === 'kn' ? 'ಕಾರ್ಯಕ್ರಮ ರದ್ದಾಗಿದೆ' : 'Event Cancelled'
                  : lang === 'kn' ? 'ಸಂಬಂಧಿತ ಕಾರ್ಯಕ್ರಮ' : 'Linked Event'}
              </span>
              <span class="font-bold text-forest-900 text-base">{linkedEvent.title}</span>
            </div>
            <p class="text-xs font-semibold text-saffron-800">
              {formatEventDate(linkedEvent.starts_at, lang)} · {linkedEvent.location}
            </p>
            {linkedEvCancelled ? (
              <p class="text-sm text-red-900 font-medium">
                {(lang === 'kn' ? linkedEvent.cancel_note_kn || linkedEvent.cancel_note_en : linkedEvent.cancel_note_en || linkedEvent.cancel_note_kn) ||
                  (lang === 'kn' ? 'ಈ ಕಾರ್ಯಕ್ರಮವನ್ನು ರದ್ದುಗೊಳಿಸಲಾಗಿದೆ / ಮುಂದೂಡಲಾಗಿದೆ.' : 'This scheduled event has been cancelled or postponed.')}
              </p>
            ) : (
              !deadlinePassed && (
                <div class="pt-1">
                  <a
                    href={`/${lang}/calendar.ics?id=${encodeURIComponent(linkedEvent.id ?? '')}`}
                    class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-forest-900 text-white text-xs font-bold hover:bg-forest-800"
                  >
                    ⬇ {lang === 'kn' ? 'ಕ್ಯಾಲೆಂಡರ್ (.ics)' : 'Download .ics'}
                  </a>
                </div>
              )
            )}
          </div>
        )}
      </div>
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/events', async (c) => {
  const lang = parseLang(c.req.param('lang'));
  const db = c.env?.DB;
  const todayIst = todayIsoIst();
  const nowIso = new Date().toISOString();
  let events: Record<string, string>[] = [];
  if (db) {
    try {
      events =
        (
          await db
            .prepare(
              `SELECT e.id, e.slug, e.starts_at, e.ends_at, e.location, e.status,
                      e.publish_at, e.cancelled_at, e.cancel_note_en, e.cancel_note_kn,
                      e.cancel_until, e.withdrawn_at, e.version,
                      ei.title, ei.description
               FROM events e
               JOIN events_i18n ei ON ei.event_id = e.id AND ei.lang = ?
               WHERE e.status = 'published'
               ORDER BY e.starts_at ASC`,
            )
            .bind(lang)
            .all<Record<string, string>>()
        ).results ?? [];
    } catch {
      events =
        (
          await db
            .prepare(
              `SELECT e.id, e.starts_at, e.location, ei.title, ei.description
               FROM events e
               JOIN events_i18n ei ON ei.event_id = e.id AND ei.lang = ?
               WHERE e.status = 'published'
               ORDER BY e.starts_at ASC`,
            )
            .bind(lang)
            .all<Record<string, string>>()
        ).results ?? [];
    }
  }

  return c.html(
    <PublicLayout
      nonce={c.get('cspNonce') ?? ''}
      meta={{ lang, title: t(lang, 'nav.events'), description: t(lang, 'home.events_heading'), pathWithoutLang: '/events', siteUrl: getSiteUrl(c.env) }}
    >
      <div class="flex items-center justify-between mb-6">
        <h1 class="font-heading text-3xl font-bold text-forest-900">{t(lang, 'nav.events')}</h1>
        <a href={`/${lang}/calendar.ics`} class="text-sm font-semibold text-forest-800 underline">
          {lang === 'kn' ? 'ಕ್ಯಾಲೆಂಡರ್ ಡೌನ್‌ಲೋಡ್ (.ics)' : 'Download .ics'}
        </a>
      </div>
      <div class="mb-6 bg-white rounded-2xl overflow-hidden border border-slate-200 shadow-sm">
        <img src="/assets/images/silver_jubilee_banner.jpg" alt="Rajatha Jnana Sambhrama 2026-27" class="w-full max-h-60 object-cover" />
      </div>
      {(() => {
        const visible = events.filter((ev) => !isEventWithdrawn(ev as unknown as CanonicalEvent));
        const cancelledBanners = visible.filter((ev) => isEventCancelBannerActive(ev as unknown as CanonicalEvent, nowIso));
        const upcoming = visible.filter((ev) =>
          ev.status ? isEventUpcomingNow(ev as unknown as CanonicalEvent, nowIso) : (ev.starts_at ?? '').slice(0, 10) >= todayIst,
        );
        const upcomingIds = new Set(upcoming.map((e) => e.id));
        const past = visible
          .filter(
            (ev) =>
              !isEventCancelled(ev as unknown as CanonicalEvent) &&
              !upcomingIds.has(ev.id) &&
              (!ev.publish_at || Date.parse(ev.publish_at) <= Date.parse(nowIso)),
          )
          .reverse();
        return (
          <div class="space-y-10">
            {cancelledBanners.length > 0 && (
              <section class="space-y-3">
                <div class="flex items-center gap-2">
                  <span class="w-2.5 h-2.5 rounded-full bg-red-600" />
                  <h2 class="font-heading text-xl font-bold text-red-900">
                    {lang === 'kn' ? 'ರದ್ದಾದ / ಮುಂದೂಡಲ್ಪಟ್ಟ ಕಾರ್ಯಕ್ರಮಗಳು' : 'Cancelled / Postponed Events'}
                  </h2>
                </div>
                <div class="space-y-3">
                  {cancelledBanners.map((ev) => {
                    const note =
                      (lang === 'kn' ? ev.cancel_note_kn || ev.cancel_note_en : ev.cancel_note_en || ev.cancel_note_kn) ||
                      (lang === 'kn' ? 'ಈ ಕಾರ್ಯಕ್ರಮವನ್ನು ರದ್ದುಗೊಳಿಸಲಾಗಿದೆ.' : 'This event has been cancelled.');
                    return (
                      <article class="bg-red-50/90 p-5 rounded-2xl border-l-4 border-l-red-600 border border-red-200 shadow-sm">
                        <div class="flex flex-wrap items-center gap-2">
                          <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-red-600 text-white uppercase">
                            {lang === 'kn' ? 'ರದ್ದಾಗಿದೆ' : 'Cancelled'}
                          </span>
                          <h3 class="text-lg font-bold text-red-950 line-through">{ev.title}</h3>
                        </div>
                        <p class="text-xs text-red-800 font-semibold mt-1">
                          {formatEventDate(ev.starts_at, lang)} · {ev.location}
                        </p>
                        <p class="text-sm text-red-950 font-medium mt-2">{note}</p>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            <section class="space-y-4">
              <div class="flex items-center gap-2">
                <span class="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                <h2 class="font-heading text-2xl font-bold text-forest-900">
                  {lang === 'kn' ? 'ಮುಂಬರುವ ಕಾರ್ಯಕ್ರಮಗಳು' : 'Upcoming Events'}
                </h2>
              </div>
              {upcoming.length > 0 ? (
                <div class="space-y-4">
                  {upcoming.map((ev) => (
                    <article class="bg-white p-5 rounded-2xl border-l-4 border-l-emerald-600 border border-slate-200 shadow-sm flex flex-wrap items-start justify-between gap-4">
                      <div class="min-w-0 flex-1">
                        <h3 class="text-lg font-bold text-forest-900">{ev.title}</h3>
                        <p class="text-xs text-saffron-700 font-semibold mt-1">
                          {formatEventDate(ev.starts_at, lang)} · {ev.location}
                        </p>
                        <p class="text-sm text-slate-700 mt-2">{ev.description}</p>
                      </div>
                      <div class="shrink-0 flex flex-wrap gap-2">
                        <a
                          href={`https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(ev.title ?? '')}&dates=${formatIcsLocal(ev.starts_at)}/${ev.ends_at ? formatIcsLocal(ev.ends_at, 12) : addTwoHoursIcs(ev.starts_at)}&details=${encodeURIComponent(ev.description ?? '')}&location=${encodeURIComponent(ev.location ?? 'Jnanavahini Campus, Koppa')}&ctz=Asia/Kolkata`}
                          target="_blank"
                          rel="noopener noreferrer"
                          class="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg bg-forest-900 hover:bg-forest-800 text-white text-xs font-bold transition-colors"
                        >
                          📅 {lang === 'kn' ? 'Google ಕ್ಯಾಲೆಂಡರ್' : 'Google Calendar'}
                        </a>
                        <a
                          href={`/${lang}/calendar.ics?id=${encodeURIComponent(ev.id ?? '')}`}
                          class="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-forest-900 text-xs font-bold transition-colors"
                        >
                          ⬇ .ics
                        </a>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div class="bg-cream p-6 rounded-2xl border border-slate-200 text-sm text-slate-600">
                  {lang === 'kn'
                    ? 'ಪ್ರಸ್ತುತ ಯಾವುದೇ ಮುಂಬರುವ ಕಾರ್ಯಕ್ರಮ ನಿಗದಿಯಾಗಿಲ್ಲ. ಕೆಳಗೆ ಇತ್ತೀಚಿನ ಪೂರ್ಣಗೊಂಡ ಕಾರ್ಯಕ್ರಮಗಳನ್ನು ವೀಕ್ಷಿಸಿ.'
                    : 'No upcoming events scheduled yet. Explore our recent completed highlights below.'}
                </div>
              )}
            </section>

            {past.length > 0 && (
              <details class="space-y-4 group" open={upcoming.length === 0}>
                <summary class="cursor-pointer list-none flex items-center justify-between gap-3 bg-slate-100 hover:bg-slate-200/70 px-5 py-3.5 rounded-2xl border border-slate-200 transition-colors">
                  <div class="flex items-center gap-2.5">
                    <span class="w-2.5 h-2.5 rounded-full bg-slate-400" />
                    <h2 class="font-heading text-lg sm:text-xl font-bold text-slate-700">
                      {lang === 'kn' ? `ಇತ್ತೀಚಿನ ಪೂರ್ಣಗೊಂಡ ಕಾರ್ಯಕ್ರಮಗಳು (${past.length})` : `Show Past & Completed Events (${past.length})`}
                    </h2>
                  </div>
                  <span class="text-xs font-bold text-forest-800">{lang === 'kn' ? 'ವೀಕ್ಷಿಸಿ / ಮರೆಮಾಡಿ ▾' : 'Toggle ▾'}</span>
                </summary>
                <div class="grid md:grid-cols-2 gap-4 pt-2">
                  {past.map((ev) => (
                    <article class="bg-slate-50/90 p-5 rounded-2xl border border-slate-200/90">
                      <span class="inline-block text-[10px] font-bold uppercase tracking-wider bg-slate-200 text-slate-700 px-2 py-0.5 rounded-full mb-1.5">
                        {lang === 'kn' ? 'ಪೂರ್ಣಗೊಂಡಿದೆ' : 'Completed'}
                      </span>
                      <h3 class="text-base font-bold text-forest-900">{ev.title}</h3>
                      <p class="text-xs text-saffron-700 font-semibold mt-1">
                        {formatEventDate(ev.starts_at, lang)} · {ev.location}
                      </p>
                      <p class="text-xs text-slate-600 mt-2 leading-relaxed">{ev.description}</p>
                    </article>
                  ))}
                </div>
              </details>
            )}
          </div>
        );
      })()}
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/events/:id', async (c) => {
  const lang = parseLang(c.req.param('lang'));
  const id = c.req.param('id');
  const db = c.env?.DB;
  let ev: Record<string, string> | null = null;
  if (db) {
    try {
      ev = await db
        .prepare(
          `SELECT e.id, e.slug, e.starts_at, e.ends_at, e.location, e.status,
                  e.publish_at, e.cancelled_at, e.cancel_note_en, e.cancel_note_kn,
                  e.cancel_until, e.withdrawn_at, e.version,
                  COALESCE(NULLIF(ei.title, ''), en.title) AS title,
                  COALESCE(NULLIF(ei.description, ''), en.description, '') AS description
           FROM events e
           LEFT JOIN events_i18n ei ON ei.event_id = e.id AND ei.lang = ?
           LEFT JOIN events_i18n en ON en.event_id = e.id AND en.lang = 'en'
           WHERE e.id = ? OR e.slug = ?`,
        )
        .bind(lang, id, id)
        .first<Record<string, string>>();
    } catch {
      ev = await db
        .prepare(
          `SELECT e.id, e.starts_at, e.ends_at, e.location, e.status, ei.title, ei.description
           FROM events e
           JOIN events_i18n ei ON ei.event_id = e.id AND ei.lang = ?
           WHERE e.id = ?`,
        )
        .bind(lang, id)
        .first<Record<string, string>>();
    }
  }
  if (!ev) return c.text('Event not found', 404);
  if (isEventWithdrawn(ev as unknown as CanonicalEvent)) {
    return c.html(
      <PublicLayout
        nonce={c.get('cspNonce') ?? ''}
        meta={{
          lang,
          title: lang === 'kn' ? 'ಕಾರ್ಯಕ್ರಮ ಲಭ್ಯವಿಲ್ಲ' : 'Event No Longer Available',
          description: lang === 'kn' ? 'ಈ ಕಾರ್ಯಕ್ರಮ ಈಗ ಲಭ್ಯವಿಲ್ಲ.' : 'This event is no longer available.',
          pathWithoutLang: `/events/${id}`,
          siteUrl: getSiteUrl(c.env),
        }}
      >
        <div class="max-w-2xl mx-auto bg-white p-8 rounded-2xl border border-slate-200 shadow-sm text-center space-y-3">
          <h1 class="font-heading text-2xl font-bold text-forest-900">
            {lang === 'kn' ? 'ಈ ಕಾರ್ಯಕ್ರಮ ಈಗ ಲಭ್ಯವಿಲ್ಲ' : 'This Event Is No Longer Available'}
          </h1>
          <p class="text-sm text-slate-600">
            {lang === 'kn' ? 'ಪ್ರಸ್ತುತ ಕ್ಯಾಂಪಸ್ ಕಾರ್ಯಕ್ರಮಗಳಿಗಾಗಿ ಕಾರ್ಯಕ್ರಮ ಪಟ್ಟಿಯನ್ನು ವೀಕ್ಷಿಸಿ.' : 'Please visit the Events page for current campus schedules.'}
          </p>
          <div class="pt-2">
            <a href={`/${lang}/events`} class="inline-flex items-center px-4 py-2 rounded-xl bg-forest-900 text-white text-xs font-bold hover:bg-forest-800">
              {lang === 'kn' ? 'ಕಾರ್ಯಕ್ರಮಗಳಿಗೆ ಹಿಂತಿರುಗಿ' : 'Back to Events'}
            </a>
          </div>
        </div>
      </PublicLayout>,
      410,
    );
  }
  if (ev.status !== 'published') return c.text('Event not found', 404);
  const cancelled = isEventCancelled(ev as unknown as CanonicalEvent);
  return c.html(
    <PublicLayout
      nonce={c.get('cspNonce') ?? ''}
      meta={{ lang, title: ev.title ?? id, description: ev.description ?? '', pathWithoutLang: `/events/${id}`, siteUrl: getSiteUrl(c.env) }}
    >
      <div class="space-y-4">
        {cancelled && (
          <div class="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-900 text-sm font-semibold">
            {lang === 'kn' ? 'ರದ್ದಾಗಿದೆ: ' : 'Cancelled: '}
            {(lang === 'kn' ? ev.cancel_note_kn || ev.cancel_note_en : ev.cancel_note_en || ev.cancel_note_kn) ||
              (lang === 'kn' ? 'ಈ ಕಾರ್ಯಕ್ರಮವನ್ನು ರದ್ದುಗೊಳಿಸಲಾಗಿದೆ.' : 'This event has been cancelled.')}
          </div>
        )}
        <h1 class={cancelled ? 'font-heading text-3xl font-bold text-red-950 line-through' : 'font-heading text-3xl font-bold text-forest-900'}>{ev.title}</h1>
        <p class="text-sm text-saffron-700 font-semibold">{formatEventDate(ev.starts_at, lang)} · {ev.location}</p>
        <p class="text-slate-800 leading-relaxed">{ev.description}</p>
      </div>
    </PublicLayout>,
  );
});

function formatIcsLocal(iso: string | undefined, fallbackHour = 10): string {
  const raw = (iso ?? '').trim();
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);
  if (!m) return '20261208T100000';
  const hh = m[4] ?? String(fallbackHour).padStart(2, '0');
  const mm = m[5] ?? '00';
  return `${m[1]}${m[2]}${m[3]}T${hh}${mm}00`;
}

function addTwoHoursIcs(iso: string | undefined): string {
  const raw = (iso ?? '').trim();
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);
  if (!m) return '20261208T120000';
  const startHr = m[4] ? Number(m[4]) : 10;
  const endHr = Math.min(23, startHr + 2);
  const mm = m[5] ?? '00';
  return `${m[1]}${m[2]}${m[3]}T${String(endHr).padStart(2, '0')}${mm}00`;
}

publicRoutes.get('/:lang{(en|kn)}/calendar.ics', async (c) => {
  const lang = parseLang(c.req.param('lang'));
  const eventId = (c.req.query('id') ?? '').trim();
  const db = c.env?.DB;
  const nowIso = new Date().toISOString();
  let rows: Record<string, string>[] = [];
  if (db) {
    try {
      rows = eventId
        ? (
            await db
              .prepare(
                `SELECT e.id, e.starts_at, e.ends_at, e.location, e.status,
                        e.publish_at, e.cancelled_at, e.cancel_until, e.withdrawn_at, e.version,
                        ei.title
                 FROM events e
                 JOIN events_i18n ei ON ei.event_id = e.id AND ei.lang = ?
                 WHERE e.status = 'published' AND e.id = ?`,
              )
              .bind(lang, eventId)
              .all<Record<string, string>>()
          ).results ?? []
        : (
            await db
              .prepare(
                `SELECT e.id, e.starts_at, e.ends_at, e.location, e.status,
                        e.publish_at, e.cancelled_at, e.cancel_until, e.withdrawn_at, e.version,
                        ei.title
                 FROM events e
                 JOIN events_i18n ei ON ei.event_id = e.id AND ei.lang = ?
                 WHERE e.status = 'published'`,
              )
              .bind(lang)
              .all<Record<string, string>>()
          ).results ?? [];
    } catch {
      rows = eventId
        ? (
            await db
              .prepare(
                `SELECT e.id, e.starts_at, e.ends_at, e.location, ei.title
                 FROM events e
                 JOIN events_i18n ei ON ei.event_id = e.id AND ei.lang = ?
                 WHERE e.status = 'published' AND e.id = ?`,
              )
              .bind(lang, eventId)
              .all<Record<string, string>>()
          ).results ?? []
        : (
            await db
              .prepare(
                `SELECT e.id, e.starts_at, e.ends_at, e.location, ei.title
                 FROM events e
                 JOIN events_i18n ei ON ei.event_id = e.id AND ei.lang = ?
                 WHERE e.status = 'published'`,
              )
              .bind(lang)
              .all<Record<string, string>>()
          ).results ?? [];
    }
  }

  if (eventId && rows.length === 1 && isEventWithdrawn(rows[0] as unknown as CanonicalEvent)) {
    return c.text('Event no longer available', 410);
  }

  const eligibleRows = rows.filter((r) => {
    const ev = r as unknown as CanonicalEvent;
    if (isEventWithdrawn(ev)) return false;
    if (isEventCancelled(ev)) return Boolean(eventId) || isEventCancelBannerActive(ev, nowIso);
    if (ev.publish_at && Date.parse(ev.publish_at) > Date.parse(nowIso)) return false;
    return true;
  });

  const vevents = eligibleRows.map((r) => {
    const ev = r as unknown as CanonicalEvent;
    const cancelled = isEventCancelled(ev);
    const seq = Math.max(0, Number(r.version ?? 1) - 1);
    const dtStart = formatIcsLocal(r.starts_at, 10);
    const dtEnd = r.ends_at ? formatIcsLocal(r.ends_at, 12) : addTwoHoursIcs(r.starts_at);
    return [
      'BEGIN:VEVENT',
      `UID:${r.id}@jnanavahinikoppa.in`,
      `SEQUENCE:${seq}`,
      `STATUS:${cancelled ? 'CANCELLED' : 'CONFIRMED'}`,
      `DTSTART;TZID=Asia/Kolkata:${dtStart}`,
      `DTEND;TZID=Asia/Kolkata:${dtEnd}`,
      `SUMMARY:${(cancelled ? '[CANCELLED] ' : '') + (r.title ?? '').replace(/[\r\n]+/g, ' ')}`,
      `LOCATION:${(r.location ?? 'Jnanavahini Campus, Koppa').replace(/[\r\n]+/g, ' ')}`,
      'END:VEVENT',
    ].join('\r\n');
  });
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Jnanavahini Koppa//v2//EN',
    'X-WR-TIMEZONE:Asia/Kolkata',
    'BEGIN:VTIMEZONE',
    'TZID:Asia/Kolkata',
    'BEGIN:STANDARD',
    'DTSTART:19700101T000000',
    'TZOFFSETFROM:+0530',
    'TZOFFSETTO:+0530',
    'TZNAME:IST',
    'END:STANDARD',
    'END:VTIMEZONE',
    ...vevents,
    'END:VCALENDAR',
    '',
  ].join('\r\n');
  return c.body(ics, 200, { 'Content-Type': 'text/calendar; charset=utf-8' });
});

publicRoutes.get('/:lang{(en|kn)}/results', async (c) => {
  const lang = parseLang(c.req.param('lang'));
  const db = c.env?.DB;
  const rows = db
    ? (await db.prepare('SELECT academic_year, exam_name, pass_percentage, highlight_en, highlight_kn FROM results ORDER BY sort_order').all<Record<string, string>>()).results ?? []
    : [];
  return c.html(
    <PublicLayout
      nonce={c.get('cspNonce') ?? ''}
      meta={{ lang, title: t(lang, 'nav.results'), description: t(lang, 'home.stat_sslc'), pathWithoutLang: '/results', siteUrl: getSiteUrl(c.env) }}
    >
      <h1 class="font-heading text-3xl font-bold text-forest-900 mb-6">{t(lang, 'nav.results')}</h1>
      <div class="grid md:grid-cols-2 gap-6 mb-8">
        <figure class="bg-white rounded-2xl overflow-hidden border border-slate-200 shadow-sm">
          <img
            src={lang === 'kn' ? '/assets/images/puc_results_2026_kn.jpg' : '/assets/images/puc_results_2026.jpg'}
            alt="Jnanavahini PU College 100% 2nd PUC Results 2025-26"
            class="w-full object-contain bg-slate-50"
          />
        </figure>
        <div class="space-y-4">
          {rows.map((r) => (
            <div class="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div class="text-xs font-bold text-saffron-700">{r.academic_year}</div>
              <h2 class="font-bold text-forest-900 text-lg mt-0.5">{r.exam_name}</h2>
              <p class="text-sm text-slate-700 mt-1">{lang === 'kn' && r.highlight_kn ? r.highlight_kn : r.highlight_en}</p>
            </div>
          ))}
        </div>
      </div>
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/campus-life', async (c) => {
  const lang = parseLang(c.req.param('lang'));
  const db = c.env?.DB;
  // Strictly enforce photo consent at the SQL layer!
  const media = db
    ? (
        await db
          .prepare(
            `SELECT id, kind, legacy_r2_key, youtube_id, caption_en, caption_kn
             FROM media
             WHERE consent_status IN ('not_required', 'obtained')
               AND (legacy_r2_key IS NULL OR legacy_r2_key NOT LIKE 'faculty/%')
               AND id NOT LIKE 'med_fac_%'
             ORDER BY created_at DESC LIMIT 24`,
          )
          .all<Record<string, string>>()
      ).results ?? []
    : [];

  return c.html(
    <PublicLayout
      nonce={c.get('cspNonce') ?? ''}
      meta={{ lang, title: t(lang, 'nav.campus_life'), description: t(lang, 'home.stat_meals'), pathWithoutLang: '/campus-life', siteUrl: getSiteUrl(c.env) }}
    >
      <div class="space-y-8">
        <section class="grid lg:grid-cols-3 gap-6 items-stretch">
          <div class="lg:col-span-2 bg-white rounded-3xl p-7 sm:p-8 border border-slate-200 shadow-sm flex flex-col justify-between gap-4">
            <div>
              <p class="text-xs font-bold uppercase tracking-wider text-saffron-700 mb-1">
                {lang === 'kn' ? 'ಸಂಸ್ಕಾರ • ಕ್ರೀಡೆ • ಕಲೆ • ಸೇವೆ' : 'Samskara • Sports • Culture • Seva'}
              </p>
              <h1 class="font-heading text-3xl sm:text-4xl font-bold text-forest-900 mb-3">{t(lang, 'nav.campus_life')}</h1>
              <p class="text-slate-700 text-sm sm:text-base leading-relaxed">
                {lang === 'kn'
                  ? 'ಪ್ರತಿದಿನ ಬೆಳಿಗ್ಗೆ 9:30ಕ್ಕೆ 30 ನಿಮಿಷಗಳ ಸಾಮೂಹಿಕ ಪ್ರಾರ್ಥನೆಯೊಂದಿಗೆ ಶಾಲಾ ದಿನ ಆರಂಭವಾಗುತ್ತದೆ. ಪಾಠದ ಜೊತೆಗೆ ಯೋಗ, ಕರಾಟೆ, ಘೋಷ್, ಚಾರಣ, ಪ್ರತಿಭಾ ಪ್ರದರ್ಶಿನಿ ಮತ್ತು ಶೃಂಗೇರಿ ಶ್ರೀಮಠದ ಉಚಿತ ಶಾರದಾ ಪ್ರಸಾದ ಭೋಜನ ವಿದ್ಯಾರ್ಥಿಗಳ ಸರ್ವಾಂಗೀಣ ಬೆಳವಣಿಗೆಗೆ ಪೂರಕವಾಗಿದೆ.'
                  : 'Every campus day begins at 9:30 AM with a serene 30-minute prayer assembly. Beyond classroom excellence, students thrive through daily Yoga, Karate, weekly Prathibha Pradarshini stage showcases, trekking in the Malnad hills, and 20+ years of free Sharada Prasada mid-day meals.'}
              </p>
            </div>
            <div class="flex flex-wrap gap-2">
              <a
                href="#gallery"
                class="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-forest-900 hover:bg-forest-800 text-saffron-400 text-xs font-bold shadow-xs transition-colors"
              >
                {lang === 'kn' ? 'ಫೋಟೋ ಗ್ಯಾಲರಿಗೆ ಹೋಗಿ ↓' : 'Jump to Photo Gallery ↓'}
              </a>
              <span class="px-3 py-1.5 rounded-full bg-forest-50 text-forest-900 text-xs font-semibold border border-forest-200">9:30 AM Morning Assembly</span>
              <span class="px-3 py-1.5 rounded-full bg-saffron-50 text-saffron-700 text-xs font-semibold border border-saffron-100">Free Sharada Prasada</span>
              <span class="px-3 py-1.5 rounded-full bg-emerald-50 text-forest-800 text-xs font-semibold border border-emerald-200">Weekly Prathibha Pradarshini</span>
            </div>
          </div>
          <div class="bg-forest-900 text-white rounded-3xl p-6 sm:p-7 shadow-sm flex flex-col justify-between gap-4">
            <div>
              <div class="text-[11px] font-bold uppercase tracking-wider text-saffron-400">
                {lang === 'kn' ? 'ದೈನಂದಿನ ವಿಶೇಷತೆ' : 'Daily Campus Rhythm'}
              </div>
              <h2 class="font-heading text-xl font-bold mt-1">
                {lang === 'kn' ? 'ಪಂಚಮುಖಿ ಜೀವನ ಶೈಲಿ' : 'Panchamukhi Campus Life'}
              </h2>
              <ul class="mt-3 space-y-2 text-xs text-forest-100">
                <li>✓ {lang === 'kn' ? 'ಸರಸ್ವತಿ ವಂದನೆ, ಪ್ರಾಣಾಯಾಮ ಮತ್ತು ಭಗವದ್ಗೀತೆ' : 'Saraswati Vandana, Pranayama & Bhagavad Gita'}</li>
                <li>✓ {lang === 'kn' ? '30 ಕಂಪ್ಯೂಟರ್ ಲ್ಯಾಬ್ ಮತ್ತು ಡಿಜಿಲ್ಯಾಬ್' : '30-Computer Lab, Science Labs & DigiLab'}</li>
                <li>✓ {lang === 'kn' ? 'ಬುಧವಾರ (ಪ್ರೌಢ) & ಗುರುವಾರ (ಪ್ರಾಥಮಿಕ) ಪ್ರತಿಭಾ ಪ್ರದರ್ಶಿನಿ' : 'Wed (High School) & Thu (Primary) Stage Showcase'}</li>
                <li>✓ {lang === 'kn' ? 'ಬಾಲಗೋಕುಲ, ಸಮರ್ಪಣ ನಿಧಿ ಮತ್ತು ಮಾತೃ ಮಂಡಳಿ' : 'Balagokula, Samarpana Nidhi & Matru Mandali'}</li>
              </ul>
            </div>
            <a href={`/${lang}/admissions`} class="inline-flex items-center justify-center bg-saffron-500 hover:bg-saffron-600 text-forest-950 font-bold text-xs px-4 py-2.5 rounded-xl">
              {lang === 'kn' ? 'ಕ್ಯಾಂಪಸ್ ಭೇಟಿ / ಪ್ರವೇಶಾತಿ →' : 'Visit Campus & Apply →'}
            </a>
          </div>
        </section>

        {/* 6 Campus Life Pillars */}
        <section class="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[
            { enT: 'Morning Prayer & Yoga', knT: 'ಬೆಳಿಗ್ಗೆ ಪ್ರಾರ್ಥನೆ ಮತ್ತು ಯೋಗ', enD: '30-minute daily assembly with Saraswati Vandana, Yoga, Pranayama, Gita chanting, and Chintana reflections.', knD: 'ಸರಸ್ವತಿ ವಂದನೆ, ಯೋಗ, ಪ್ರಾಣಾಯಾಮ, ಭಗವದ್ಗೀತೆ ಮತ್ತು ಚಿಂತನೆಯೊಂದಿಗೆ ದಿನದ ಆರಂಭ.' },
            { enT: 'Sharada Prasada (20+ Yrs)', knT: 'ಶಾರದಾ ಪ್ರಸಾದ (20+ ವರ್ಷ)', enD: 'Wholesome, free mid-day meals lovingly supported by Sri Sharada Peetham, Sringeri for all school children.', knD: 'ಶೃಂಗೇರಿ ಶ್ರೀ ಶಾರದಾ ಪೀಠದ ಸಹಕಾರದಿಂದ ಎಲ್ಲಾ ಮಕ್ಕಳಿಗೆ ಉಚಿತ ಮಧ್ಯಾಹ್ನದ ಭೋಜನ.' },
            { enT: 'Prathibha Pradarshini', knT: 'ಪ್ರತಿಭಾ ಪ್ರದರ್ಶಿನಿ', enD: 'Weekly stage-confidence programme (Wed High School, Thu Primary) with parents invited as judges.', knD: 'ಪ್ರತಿ ವಾರ ಪೋಷಕರೇ ತೀರ್ಪುಗಾರರಾಗಿರುವ ವಿದ್ಯಾರ್ಥಿ ಪ್ರತಿಭಾ ಪ್ರದರ್ಶನ ವೇದಿಕೆ.' },
            { enT: 'Labs, Library & DigiLab', knT: 'ಪ್ರಯೋಗಾಲಯ ಮತ್ತು ಗ್ರಂಥಾಲಯ', enD: '30-computer lab, dedicated Physics/Chemistry/Biology labs, smart classrooms, and rich bilingual library.', knD: '30 ಕಂಪ್ಯೂಟರ್ ಲ್ಯಾಬ್, ವಿಜ್ಞಾನ ಪ್ರಯೋಗಾಲಯಗಳು, ಸ್ಮಾರ್ಟ್ ತರಗತಿ ಮತ್ತು ಗ್ರಂಥಾಲಯ.' },
            { enT: 'Sports, Karate & Trekking', knT: 'ಕ್ರೀಡೆ, ಕರಾಟೆ ಮತ್ತು ಚಾರಣ', enD: 'State-level athletics, Yoga, Chess, Taekwondo, Volleyball, Ghosh, Bandset, and Malnad nature treks.', knD: 'ರಾಜ್ಯ ಮಟ್ಟದ ಕ್ರೀಡೆ, ಯೋಗ, ಚೆಸ್, ಟೇಕ್ವಾಂಡೋ, ಘೋಷ್, ಬ್ಯಾಂಡ್‌ಸೆಟ್ ಮತ್ತು ಚಾರಣ.' },
            { enT: 'Samarpana Nidhi & Seva', knT: 'ಸಮರ್ಪಣ ನಿಧಿ ಮತ್ತು ಸೇವೆ', enD: 'Students save small amounts in Samarpana Nidhi to support Navachetana Special Education and rural outreach.', knD: 'ನವಚೇತನ ವಿಶೇಷ ಮಕ್ಕಳ ಸೇವೆಗಾಗಿ ವಿದ್ಯಾರ್ಥಿಗಳೇ ಸಂಗ್ರಹಿಸುವ ಸಮರ್ಪಣ ನಿಧಿ.' },
          ].map((p) => (
            <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
              <h2 class="font-heading font-bold text-forest-900 text-sm mb-1.5">{lang === 'kn' ? p.knT : p.enT}</h2>
              <p class="text-xs text-slate-600 leading-relaxed">{lang === 'kn' ? p.knD : p.enD}</p>
            </div>
          ))}
        </section>

        <section>
          <h2 class="font-heading text-2xl font-bold text-forest-900 mb-4">
            {lang === 'kn' ? 'ಜಿಲ್ಲಾ ಮತ್ತು ರಾಜ್ಯ ಮಟ್ಟದ ಕ್ರೀಡಾ ಸಾಧಕರು (2026–27)' : 'District & State-Level Sports Champions (2026–27)'}
          </h2>
          <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {SPORTS_GALLERY.map((item) => (
              <figure class="bg-white rounded-2xl overflow-hidden border border-slate-200 shadow-sm">
                <img src={`/assets/images/${item.img}`} alt={item.title} loading="lazy" class="w-full h-72 object-contain bg-slate-50" />
                <figcaption class="p-3 text-xs font-semibold text-forest-900 border-t border-slate-100">{item.title}</figcaption>
              </figure>
            ))}
          </div>
        </section>

        <section>
          <h2 class="font-heading text-2xl font-bold text-forest-900 mb-4">
            {lang === 'kn' ? 'ನವಚೇತನ ವಿಶೇಷ ಶಿಕ್ಷಣ ಕೇಂದ್ರ — ಯೋಗ, ಫಿಸಿಯೋಥೆರಪಿ ಮತ್ತು ಸೇವೆ' : 'Navachetana Special Education — Therapy, Yoga & Community'}
          </h2>
          <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {NAVACHETANA_GALLERY.map((item) => {
              const cap = lang === 'kn' ? item.kn : item.en;
              return (
                <figure class="bg-white rounded-2xl overflow-hidden border border-slate-200 shadow-sm hover:shadow-md transition-all">
                  <button
                    type="button"
                    data-photo-lightbox={`/assets/images/${item.img}`}
                    data-photo-caption={cap}
                    class="group block w-full overflow-hidden cursor-pointer"
                  >
                    <img src={`/assets/images/${item.img}`} alt={cap} loading="lazy" class="w-full h-60 object-cover group-hover:scale-105 transition-transform duration-300" />
                  </button>
                  <figcaption class="p-3 text-xs font-semibold text-forest-900 border-t border-slate-100">{cap}</figcaption>
                </figure>
              );
            })}
          </div>
        </section>

        {media.length > 0 ? (
          <section id="gallery" class="space-y-4 scroll-mt-20">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <h2 class="font-heading text-2xl font-bold text-forest-900">
                {lang === 'kn' ? 'ಕ್ಯಾಂಪಸ್ ಫೋಟೋ ಮತ್ತು ವೀಡಿಯೊ ಗ್ಯಾಲರಿ' : 'Campus Photo & Video Gallery'}
              </h2>
              <div class="flex flex-wrap gap-2">
                {[
                  { key: 'all', en: 'All', kn: 'ಎಲ್ಲಾ' },
                  { key: 'image', en: 'Photos', kn: 'ಫೋಟೋಗಳು' },
                  { key: 'youtube', en: 'Videos', kn: 'ವೀಡಿಯೊಗಳು' },
                ].map((f, idx) => (
                  <button
                    type="button"
                    data-gallery-filter={f.key}
                    class={`px-3.5 py-1.5 rounded-full text-xs font-bold border border-slate-200 transition-colors cursor-pointer ${
                      idx === 0 ? 'bg-forest-900 text-white' : 'bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {lang === 'kn' ? f.kn : f.en}
                  </button>
                ))}
              </div>
            </div>
            <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {media.map((m) => {
                const cap = (lang === 'kn' && m.caption_kn ? m.caption_kn : m.caption_en) || 'Jnanavahini Campus';
                const kind = m.kind === 'youtube' ? 'youtube' : 'image';
                return (
                  <figure
                    data-gallery-kind={kind}
                    class="bg-white rounded-2xl overflow-hidden border border-slate-200 shadow-sm hover:shadow-md transition-all"
                  >
                    {m.kind === 'youtube' && m.youtube_id ? (
                      <button
                        type="button"
                        data-video-modal-yt={m.youtube_id}
                        data-video-title={cap}
                        class="group relative block w-full aspect-video bg-slate-900 overflow-hidden cursor-pointer"
                      >
                        <img
                          src={`https://i.ytimg.com/vi/${m.youtube_id}/hqdefault.jpg`}
                          alt={cap}
                          loading="lazy"
                          class="w-full h-full object-cover opacity-90 group-hover:scale-105 transition-transform duration-300"
                        />
                        <div class="absolute inset-0 flex items-center justify-center bg-black/25 group-hover:bg-black/40">
                          <span class="w-12 h-12 rounded-full bg-red-600 text-white flex items-center justify-center text-lg shadow-lg">▶</span>
                        </div>
                      </button>
                    ) : m.legacy_r2_key ? (
                      <button
                        type="button"
                        data-photo-lightbox={`/api/media/${m.legacy_r2_key}`}
                        data-photo-caption={cap}
                        class="group block w-full overflow-hidden cursor-pointer"
                      >
                        <img src={`/api/media/${m.legacy_r2_key}`} alt={cap} loading="lazy" class="w-full h-56 object-cover group-hover:scale-105 transition-transform duration-300" />
                      </button>
                    ) : null}
                    <figcaption class="p-3.5 text-xs font-semibold text-forest-900 border-t border-slate-100">{cap}</figcaption>
                  </figure>
                );
              })}
            </div>
          </section>
        ) : null}
      </div>
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/faculty', async (c) => {
  const lang = parseLang(c.req.param('lang'));
  const dbPeople = await fetchActivePeople(c.env?.DB, lang);
  const dbTrust = dbPeople.filter((p) => p.category === 'trust');
  const dbSociety = dbPeople.filter((p) => p.category === 'leadership');
  const teaching = dbPeople.filter((p) => p.category === 'teaching');
  const support = dbPeople.filter((p) => p.category === 'support');

  const trustList =
    dbTrust.length > 0
      ? dbTrust
      : LEADERSHIP_ROSTER.filter((p) => p.category === 'trust').map((p) => ({
          name: lang === 'kn' ? p.nameKn : p.nameEn,
          role: lang === 'kn' ? p.roleKn : p.roleEn,
          qual: '',
          category: 'trust',
          photoKey: '',
        }));

  const societyList =
    dbSociety.length > 0
      ? dbSociety
      : LEADERSHIP_ROSTER.filter((p) => p.category === 'leadership').map((p) => ({
          name: lang === 'kn' ? p.nameKn : p.nameEn,
          role: lang === 'kn' ? p.roleKn : p.roleEn,
          qual: '',
          category: 'leadership',
          photoKey: '',
        }));

  return c.html(
    <PublicLayout nonce={c.get('cspNonce') ?? ''} meta={{ lang, title: t(lang, 'nav.faculty'), description: t(lang, 'nav.faculty'), pathWithoutLang: '/faculty', siteUrl: getSiteUrl(c.env) }}>
      <h1 class="font-heading text-3xl font-bold text-forest-900 mb-2">{t(lang, 'nav.faculty')}</h1>
      <p class="text-slate-700 mb-8">
        {lang === 'kn'
          ? 'ಸೇವಾವಾಹಿನೀ ಟ್ರಸ್ಟ್ (ರಿ.) ಮತ್ತು ಜ್ಞಾನವಾಹಿನೀ ಶಿಕ್ಷಣ ಸಂಸ್ಥೆ (ರಿ.) ಆಡಳಿತ ಮಂಡಳಿ ಹಾಗೂ ಸಮರ್ಪಿತ ಬೋಧಕ ಮತ್ತು ಬೋಧಕೇತರ ಸಿಬ್ಬಂದಿ.'
          : 'Governance leadership of Seva Vahini Trust (R.) and Jnanavahini Education Society (R.), supported by our dedicated teaching and support staff.'}
      </p>

      <div class="space-y-10">
        {/* Leadership 1: Seva Vahini Trust (R.) */}
        <section>
          <p class="text-[11px] font-bold uppercase tracking-widest text-saffron-700 mb-1">
            {lang === 'kn' ? 'ನಾಯಕತ್ವ · ಟ್ರಸ್ಟ್ ಮಂಡಳಿ' : 'LEADERSHIP · TRUST'}
          </p>
          <h2 class="font-heading text-2xl font-bold text-forest-900 mb-4">
            {lang === 'kn' ? 'ಸೇವಾವಾಹಿನೀ ಟ್ರಸ್ಟ್ (ರಿ.)' : 'Seva Vahini Trust (R.)'}
          </h2>
          <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {trustList.map((p) => (
              <div class="bg-white p-5 rounded-2xl border border-saffron-400/40 shadow-sm flex items-start gap-3.5">
                {p.photoKey ? (
                  <img src={`/api/media/${p.photoKey}`} alt={p.name} loading="lazy" class="w-11 h-11 rounded-full object-cover border border-saffron-400/50 shrink-0" />
                ) : (
                  <div class="w-11 h-11 rounded-full bg-forest-900 text-saffron-400 font-heading font-extrabold text-sm flex items-center justify-center shrink-0">{getTwoLetterInitials(p.name)}</div>
                )}
                <div class="min-w-0">
                  <h3 class="font-heading font-bold text-forest-900 text-base">{p.name}</h3>
                  <p class="text-xs sm:text-sm text-slate-600 mt-0.5">{p.role}</p>
                  {p.qual && <span class="inline-block mt-1.5 text-[11px] font-semibold bg-saffron-50 text-saffron-700 px-2 py-0.5 rounded-md">{p.qual}</span>}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Leadership 2: Jnanavahini Education Society (R.) */}
        <section>
          <p class="text-[11px] font-bold uppercase tracking-widest text-saffron-700 mb-1">
            {lang === 'kn' ? 'ನಾಯಕತ್ವ · ಶಿಕ್ಷಣ ಸಂಸ್ಥೆ' : 'LEADERSHIP · EDUCATION SOCIETY'}
          </p>
          <h2 class="font-heading text-2xl font-bold text-forest-900 mb-4">
            {lang === 'kn' ? 'ಜ್ಞಾನವಾಹಿನೀ ಶಿಕ್ಷಣ ಸಂಸ್ಥೆ (ರಿ.)' : 'Jnanavahini Education Society (R.)'}
          </h2>
          <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {societyList.map((p) => (
              <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-start gap-3.5">
                {p.photoKey ? (
                  <img src={`/api/media/${p.photoKey}`} alt={p.name} loading="lazy" class="w-11 h-11 rounded-full object-cover border border-saffron-400/50 shrink-0" />
                ) : (
                  <div class="w-11 h-11 rounded-full bg-forest-800 text-saffron-400 font-heading font-extrabold text-sm flex items-center justify-center shrink-0">{getTwoLetterInitials(p.name)}</div>
                )}
                <div class="min-w-0">
                  <h3 class="font-heading font-bold text-forest-900 text-base">{p.name}</h3>
                  <p class="text-xs sm:text-sm text-slate-600 mt-0.5">{p.role}</p>
                  {p.qual && <span class="inline-block mt-1.5 text-[11px] font-semibold bg-emerald-50 text-forest-800 px-2 py-0.5 rounded-md">{p.qual}</span>}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Teaching Faculty */}
        {teaching.length > 0 && (
          <section>
            <h2 class="font-heading text-2xl font-bold text-forest-900 mb-4">
              {lang === 'kn' ? 'ಬೋಧಕ ವೃಂದ (Teaching Faculty)' : 'Teaching Faculty'}
            </h2>
            <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {teaching.map((p) => (
                <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-start gap-3.5">
                  {p.photoKey ? (
                    <img src={`/api/media/${p.photoKey}`} alt={p.name} loading="lazy" class="w-11 h-11 rounded-full object-cover border border-saffron-400/50 shrink-0" />
                  ) : (
                    <div class="w-11 h-11 rounded-full bg-emerald-50 text-forest-900 border border-emerald-200 font-heading font-extrabold text-sm flex items-center justify-center shrink-0">{getTwoLetterInitials(p.name)}</div>
                  )}
                  <div class="min-w-0">
                    <h3 class="font-bold text-forest-900 text-sm">{p.name}</h3>
                    <p class="text-xs text-slate-600 mt-0.5">{p.role}</p>
                    {p.qual && <span class="inline-block mt-1.5 text-[11px] font-semibold bg-emerald-50 text-forest-800 px-2 py-0.5 rounded-md">{p.qual}</span>}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Support Staff */}
        {support.length > 0 && (
          <section>
            <h2 class="font-heading text-2xl font-bold text-forest-900 mb-4">
              {lang === 'kn' ? 'ಬೋಧಕೇತರ ಸಿಬ್ಬಂದಿ (Support Staff)' : 'Support Staff'}
            </h2>
            <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {support.map((p) => (
                <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-start gap-3.5">
                  {p.photoKey ? (
                    <img src={`/api/media/${p.photoKey}`} alt={p.name} loading="lazy" class="w-11 h-11 rounded-full object-cover border border-saffron-400/50 shrink-0" />
                  ) : (
                    <div class="w-11 h-11 rounded-full bg-slate-100 text-forest-900 border border-slate-200 font-heading font-extrabold text-sm flex items-center justify-center shrink-0">{getTwoLetterInitials(p.name)}</div>
                  )}
                  <div class="min-w-0">
                    <h3 class="font-bold text-forest-900 text-sm">{p.name}</h3>
                    <p class="text-xs text-slate-600 mt-0.5">{p.role}</p>
                    {p.qual && <span class="inline-block mt-1.5 text-[11px] font-semibold bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md">{p.qual}</span>}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/downloads', (c) => {
  const lang = parseLang(c.req.param('lang'));
  return c.html(
    <PublicLayout nonce={c.get('cspNonce') ?? ''} meta={{ lang, title: t(lang, 'nav.downloads'), description: t(lang, 'nav.downloads'), pathWithoutLang: '/downloads', siteUrl: getSiteUrl(c.env) }}>
      <h1 class="font-heading text-3xl font-bold text-forest-900 mb-4">{t(lang, 'nav.downloads')}</h1>
      <p class="text-slate-700 mb-6">Official admission brochures, Silver Jubilee appeal, and circulars.</p>
      <div class="grid sm:grid-cols-3 gap-4">
        <a href="/assets/images/puc_admission_en.jpg" class="bg-white p-5 rounded-xl border border-slate-200 hover:border-forest-600 shadow-sm block">
          <div class="font-bold text-forest-900">PU College Admissions Brochure (EN)</div>
          <p class="text-xs text-slate-600 mt-1">PCMB, PCMC, EBCA &amp; Integrated Coaching</p>
        </a>
        <a href="/assets/images/puc_admission_kn.jpg" class="bg-white p-5 rounded-xl border border-slate-200 hover:border-forest-600 shadow-sm block">
          <div class="font-bold text-forest-900">ಪಿಯು ಕಾಲೇಜು ಪ್ರವೇಶಾತಿ ಕೈಪಿಡಿ (KN)</div>
          <p class="text-xs text-slate-600 mt-1">ವಿಜ್ಞಾನ, ವಾಣಿಜ್ಯ ಮತ್ತು ಸಂಯೋಜಿತ ತರಬೇತಿ</p>
        </a>
        <a href="/assets/images/silver_jubilee_appeal.jpg" class="bg-white p-5 rounded-xl border border-slate-200 hover:border-forest-600 shadow-sm block">
          <div class="font-bold text-forest-900">Silver Jubilee Appeal &amp; Bank Details</div>
          <p class="text-xs text-slate-600 mt-1">{lang === 'kn' ? 'ರಜತ ಭವನ ಮತ್ತು ₹5 ಕೋಟಿ ಗುರಿ' : 'Rajatha Bhavana & ₹5 Crore Vision'}</p>
        </a>
      </div>
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/contact', async (c) => {
  const lang = parseLang(c.req.param('lang'));
  const topic = (c.req.query('topic') ?? 'general').trim();
  const instagramUrl = await fetchInstagramUrl(c.env?.DB);
  return c.html(
    <PublicLayout
      nonce={c.get('cspNonce') ?? ''}
      fullBleed={true}
      meta={{ lang, title: t(lang, 'contact.title'), description: SITE_CONFIG.institution.address, pathWithoutLang: '/contact', siteUrl: getSiteUrl(c.env) }}
    >
      {/* Forest-Green Contact & Location Header matching v1 */}
      <section class="bg-forest-900 text-white py-10 border-b-4 border-saffron-500">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div class="text-xs text-forest-200/80 mb-2">
            <a href={`/${lang}/`} class="hover:text-white">{t(lang, 'nav.home')}</a> / <span class="text-saffron-400 font-semibold">{t(lang, 'nav.contact')}</span>
          </div>
          <p class="text-[11px] font-bold uppercase tracking-widest text-saffron-400">VISIT OUR CAMPUS</p>
          <h1 class="font-heading text-3xl sm:text-4xl font-bold mt-1">{t(lang, 'contact.title')}</h1>
        </div>
      </section>

      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        {/* Mobile-First 3-Tap Quick Action Tiles (Call · WhatsApp · Directions) */}
        <div class="grid grid-cols-3 gap-2.5 sm:gap-4">
          <a
            href="tel:+918762564754"
            class="flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2 min-h-[60px] p-3 rounded-2xl bg-forest-900 hover:bg-forest-800 text-white font-bold text-xs sm:text-sm shadow-sm text-center"
          >
            <span class="text-base">📞</span>
            <span>{lang === 'kn' ? 'ಕರೆ ಮಾಡಿ' : 'Call Office'}</span>
          </a>
          <a
            href="https://wa.me/918762564754"
            target="_blank"
            rel="noopener noreferrer"
            class="flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2 min-h-[60px] p-3 rounded-2xl bg-emerald-50 hover:bg-emerald-100 text-forest-900 border border-emerald-200 font-bold text-xs sm:text-sm shadow-xs text-center"
          >
            <span class="text-base">💬</span>
            <span>WhatsApp</span>
          </a>
          <a
            href={GMAPS_URL}
            target="_blank"
            rel="noopener noreferrer"
            class="flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2 min-h-[60px] p-3 rounded-2xl bg-saffron-50 hover:bg-saffron-100 text-forest-900 border border-saffron-400/40 font-bold text-xs sm:text-sm shadow-xs text-center"
          >
            <span class="text-base">🗺</span>
            <span>{lang === 'kn' ? 'ಮಾರ್ಗದರ್ಶನ' : 'Directions'}</span>
          </a>
        </div>

        {/* Address + Interactive Google Map matching v1 */}
        <div class="grid lg:grid-cols-12 gap-8 items-start">
          <div class="lg:col-span-5 space-y-5">
            <p class="text-sm text-slate-700 leading-relaxed">
              {lang === 'kn'
                ? 'ಚಿಕ್ಕಮಗಳೂರು ಜಿಲ್ಲೆಯ ಕೊಪ್ಪದ ಮಲೆನಾಡು ಪರಿಸರದಲ್ಲಿದೆ. ಪ್ರವೇಶಾತಿ, CSR ಪಾಲುದಾರಿಕೆ ಅಥವಾ ಹಳೆಯ ವಿದ್ಯಾರ್ಥಿಗಳ ಭೇಟಿಗಾಗಿ ನಮ್ಮ ಕ್ಯಾಂಪಸ್ ಕಚೇರಿಗೆ ಭೇಟಿ ನೀಡಿ.'
                : 'Located in the serene Malnad hills of Koppa, Chikkamagaluru District. Visit our campus office for admissions, CSR partnerships, or alumni visits.'}
            </p>
            <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4 text-sm">
              <div>
                <div class="font-bold text-forest-900">{lang === 'kn' ? 'ಕ್ಯಾಂಪಸ್ ವಿಳಾಸ' : 'Campus Address'}</div>
                <p class="text-slate-600 mt-0.5">{SITE_CONFIG.institution.address}</p>
                <p class="text-xs text-slate-500 mt-1">Daily Timings: 9:30 AM (Morning Prayer &amp; 8 Periods)</p>
              </div>
              <div>
                <div class="font-bold text-forest-900">{lang === 'kn' ? 'ಅಧಿಕೃತ ಇಮೇಲ್‌ಗಳು' : 'Official Emails'}</div>
                <ul class="mt-1 space-y-1 text-slate-700">
                  <li>Trust (80G/CSR): <a class="underline text-forest-800" href={`mailto:${SITE_CONFIG.contacts.trust.email}`}>{SITE_CONFIG.contacts.trust.email}</a></li>
                  <li>School Office: <a class="underline text-forest-800" href={`mailto:${SITE_CONFIG.contacts.school.email}`}>{SITE_CONFIG.contacts.school.email}</a></li>
                  <li>PU College: <a class="underline text-forest-800" href={`mailto:${SITE_CONFIG.contacts.puc.email}`}>{SITE_CONFIG.contacts.puc.email}</a></li>
                </ul>
              </div>
              <div class="pt-1 border-t border-slate-100">
                <div class="font-bold text-forest-900">{lang === 'kn' ? 'ಅಧಿಕೃತ ಸಾಮಾಜಿಕ ಜಾಲತಾಣ' : 'Official Social Media'}</div>
                <p class="mt-1 text-slate-700">
                  {lang === 'kn' ? 'ಪಿಯು ಕಾಲೇಜು ಇನ್‌ಸ್ಟಾಗ್ರಾಮ್' : 'PU College Instagram'}:{' '}
                  <a
                    class="underline font-semibold text-forest-800 hover:text-saffron-700"
                    href={instagramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {PU_INSTAGRAM_HANDLE}
                  </a>
                </p>
              </div>
            </div>

            <a
              href={GMAPS_URL}
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex items-center gap-2 bg-forest-800 hover:bg-forest-900 text-white text-sm font-semibold px-5 py-2.5 rounded-xl shadow-sm transition-colors"
            >
              <svg class="w-4 h-4 text-saffron-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <polygon points="3 11 22 2 13 21 11 13 3 11" />
              </svg>
              <span>{lang === 'kn' ? 'ಗೂಗಲ್ ಮ್ಯಾಪ್ಸ್‌ನಲ್ಲಿ ತೆರೆಯಿರಿ' : 'Open in Google Maps'}</span>
            </a>
          </div>

          <div
            id="campus-map-container"
            class="lg:col-span-7 bg-forest-900/95 rounded-2xl overflow-hidden border border-slate-200 shadow-sm h-[360px] relative flex flex-col items-center justify-center text-center p-6 text-white"
          >
            <img
              src="/assets/images/campus_hero.jpg"
              alt="Jnanavahini Campus, Koppa"
              loading="lazy"
              class="absolute inset-0 w-full h-full object-cover opacity-25"
            />
            <div class="relative z-10 max-w-md space-y-3">
              <div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-saffron-500/20 border border-saffron-400/40 text-saffron-400 text-[11px] font-bold uppercase tracking-wider">
                {lang === 'kn' ? 'ಗೌಪ್ಯತೆ ಸ್ನೇಹಿ ನಕ್ಷೆ' : 'Privacy-First Campus Map'}
              </div>
              <h2 class="font-heading text-xl font-bold">Jnanavahini &amp; Nachiketha Campus, Koppa</h2>
              <p class="text-xs text-forest-100 leading-relaxed">
                {lang === 'kn'
                  ? 'ಗೂಗಲ್ ಮ್ಯಾಪ್ಸ್ ಲೋಡ್ ಮಾಡಲು ಕೆಳಗಿನ ಬಟನ್ ಒತ್ತಿ (ನೀವು ಒತ್ತುವವರೆಗೆ ಯಾವುದೇ ಥರ್ಡ್-ಪಾರ್ಟಿ ಕುಕೀ ಲೋಡ್ ಆಗುವುದಿಲ್ಲ).'
                  : 'Click below to load the interactive Google Map (no third-party cookies are loaded until you click).'}
              </p>
              <div class="flex flex-wrap items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  data-load-map={GMAPS_EMBED_URL}
                  class="px-5 py-2.5 rounded-xl bg-saffron-500 hover:bg-saffron-400 text-forest-950 text-xs font-extrabold cursor-pointer shadow-sm"
                >
                  {lang === 'kn' ? 'ಸಂವಾದಾತ್ಮಕ ನಕ್ಷೆ ಲೋಡ್ ಮಾಡಿ' : 'Load Interactive Google Map'}
                </button>
                <a
                  href={GMAPS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  class="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold border border-white/25"
                >
                  {lang === 'kn' ? 'ಹೊಸ ಟ್ಯಾಬ್‌ನಲ್ಲಿ ತೆರೆಯಿರಿ ↗' : 'Open in Google Maps ↗'}
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Dark Forest-Green PU College Admission Inquiries Bar matching v1 */}
        <section class="bg-forest-900 text-white rounded-3xl p-6 sm:p-8 shadow-lg space-y-5">
          <div class="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p class="text-[11px] font-bold uppercase tracking-widest text-saffron-400">JNANAVAHINI PU COLLEGE (+2) • SCIENCE (PCMB/PCMC) &amp; COMMERCE (EBCA)</p>
              <h2 class="font-heading text-2xl font-bold mt-1">
                {lang === 'kn' ? 'ಪಿಯು ಕಾಲೇಜು ಪ್ರವೇಶಾತಿ ವಿಚಾರಣೆ' : 'PU College Admission Inquiries'}
              </h2>
            </div>
            <a
              href={`mailto:${SITE_CONFIG.contacts.puc.email}`}
              class="inline-flex items-center gap-2 bg-forest-800 hover:bg-forest-700 border border-forest-700 text-forest-100 text-xs font-semibold px-4 py-2 rounded-xl"
            >
              {SITE_CONFIG.contacts.puc.email}
            </a>
          </div>

          <div class="grid sm:grid-cols-3 gap-4">
            {SITE_CONFIG.contacts.puc.staff.map((s) => (
              <a
                href={`tel:+91${s.phone.replace(/\D/g, '')}`}
                class="bg-forest-800/80 hover:bg-forest-800 border border-forest-700 rounded-2xl p-4 flex items-center gap-3 transition-colors"
              >
                <span class="w-9 h-9 rounded-xl bg-saffron-500/20 text-saffron-400 flex items-center justify-center shrink-0">
                  <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                  </svg>
                </span>
                <div>
                  <div class="font-bold text-sm text-white">{s.name}</div>
                  <div class="text-xs text-forest-200 font-mono">{s.phone}</div>
                </div>
              </a>
            ))}
          </div>

          <p class="text-xs text-saffron-400 font-medium">
            ★ {lang === 'kn' ? 'SSLC ಪರೀಕ್ಷೆಯಲ್ಲಿ 95% ಕ್ಕಿಂತ ಹೆಚ್ಚು ಅಂಕ ಪಡೆದ ವಿದ್ಯಾರ್ಥಿಗಳಿಗೆ ಪಿಯು ಕಾಲೇಜು ಶುಲ್ಕ ರಿಯಾಯಿತಿ ಲಭ್ಯ.' : 'Merit fee concession available for students scoring above 95% in 10th Board (SSLC) exams.'}
          </p>
        </section>

        {/* Direct Message & DPDP Photo Removal Request Form */}
        <section id="contact-form" class={`bg-white rounded-3xl p-6 sm:p-8 border shadow-sm ${topic === 'photo-removal' ? 'border-saffron-500 ring-2 ring-saffron-100' : 'border-slate-200'}`}>
          <div class="max-w-2xl mb-6">
            <p class="text-[11px] font-bold uppercase tracking-widest text-saffron-700">
              {topic === 'photo-removal'
                ? lang === 'kn' ? 'DPDP 2023 • ಗೌಪ್ಯತೆ ಮತ್ತು ಫೋಟೋ ತೆಗೆದುಹಾಕುವಿಕೆ' : 'DPDP ACT 2023 • PHOTO & DATA REMOVAL'
                : lang === 'kn' ? 'ನೇರ ಸಂದೇಶ ಕಳುಹಿಸಿ' : 'SEND US A MESSAGE'}
            </p>
            <h2 class="font-heading text-2xl font-bold text-forest-900 mt-1">
              {topic === 'photo-removal'
                ? lang === 'kn' ? 'ಫೋಟೋ ಅಥವಾ ವೈಯಕ್ತಿಕ ಮಾಹಿತಿ ತೆಗೆದುಹಾಕುವ ವಿನಂತಿ' : 'Request Photo or Personal Data Removal'
                : lang === 'kn' ? 'ಕ್ಯಾಂಪಸ್ ಕಚೇರಿ / ಸೇವಾವಾಹಿನೀ ಟ್ರಸ್ಟ್ ಸಂಪರ್ಕ ಅರ್ಜಿ' : 'Contact Campus Office or Seva Vahini Trust'}
            </h2>
            <p class="text-xs sm:text-sm text-slate-600 mt-1">
              {lang === 'kn'
                ? 'ಸಾಮಾನ್ಯ ವಿಚಾರಣೆ, CSR/80G ದೇಣಿಗೆ, ಅಥವಾ ವೆಬ್‌ಸೈಟ್ ಗ್ಯಾಲರಿಯಿಂದ ಫೋಟೋ ತೆಗೆದುಹಾಕುವ ವಿನಂತಿಗಾಗಿ ಈ ಅರ್ಜಿಯನ್ನು ಬಳಸಿ.'
                : 'Use this form for general enquiries, 80G/CSR partnerships, or requesting prompt removal of a campus photo under India DPDP Act 2023.'}
            </p>
          </div>
          <form method="post" action="/api/forms/contact" class="grid sm:grid-cols-2 gap-4 max-w-3xl">
            <input type="hidden" name="lang" value={lang} />
            <input type="text" name="website_hp" tabindex={-1} autocomplete="off" class="hidden" aria-hidden="true" />
            <div>
              <label for="contact_name" class="block text-xs font-bold text-slate-700 mb-1">
                {lang === 'kn' ? 'ನಿಮ್ಮ ಹೆಸರು *' : 'Your Name *'}
              </label>
              <input id="contact_name" name="name" autocomplete="name" required class="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-base sm:text-sm bg-white" />
            </div>
            <div>
              <label for="contact_phone" class="block text-xs font-bold text-slate-700 mb-1">
                {lang === 'kn' ? 'ಮೊಬೈಲ್ ಸಂಖ್ಯೆ *' : 'Phone Number *'}
              </label>
              <input id="contact_phone" name="phone" type="tel" inputmode="tel" autocomplete="tel-national" pattern="^(\+?91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}$" placeholder="98765 43210" required class="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-base sm:text-sm bg-white" />
            </div>
            <div>
              <label for="contact_email" class="block text-xs font-bold text-slate-700 mb-1">
                {lang === 'kn' ? 'ಇಮೇಲ್ (ಐಚ್ಛಿಕ)' : 'Email (Optional)'}
              </label>
              <input id="contact_email" name="email" type="email" autocomplete="email" class="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-base sm:text-sm bg-white" />
            </div>
            <div>
              <label for="contact_topic" class="block text-xs font-bold text-slate-700 mb-1">
                {lang === 'kn' ? 'ವಿಷಯ' : 'Topic'}
              </label>
              <select id="contact_topic" name="topic" class="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-base sm:text-sm bg-white">
                <option value="general" selected={topic === 'general'}>{lang === 'kn' ? 'ಸಾಮಾನ್ಯ ವಿಚಾರಣೆ' : 'General Enquiry'}</option>
                <option value="photo-removal" selected={topic === 'photo-removal'}>{lang === 'kn' ? 'ಫೋಟೋ / ಮಾಹಿತಿ ತೆಗೆದುಹಾಕುವ ವಿನಂತಿ (DPDP)' : 'Photo / Data Removal Request (DPDP)'}</option>
                <option value="csr-80g" selected={topic === 'csr-80g'}>{lang === 'kn' ? '80G ರಶೀದಿ / CSR ಪಾಲುದಾರಿಕೆ' : '80G Tax Receipt / CSR Partnership'}</option>
                <option value="alumni" selected={topic === 'alumni'}>{lang === 'kn' ? 'ಪೂರ್ವಛಾತ್ರ ಪರಿಷತ್ (ಹಳೆಯ ವಿದ್ಯಾರ್ಥಿಗಳು)' : 'Poorvachatra Parishat (Alumni)'}</option>
              </select>
            </div>
            <div class="sm:col-span-2">
              <label for="contact_message" class="block text-xs font-bold text-slate-700 mb-1">
                {lang === 'kn' ? 'ಸಂದೇಶ / ಫೋಟೋ ವಿವರ *' : 'Message / Photo Details *'}
              </label>
              <textarea
                id="contact_message"
                name="message"
                rows={4}
                required
                placeholder={topic === 'photo-removal'
                  ? lang === 'kn' ? 'ದಯವಿಟ್ಟು ಫೋಟೋ ಇರುವ ಪುಟ/ವಿವರ ಮತ್ತು ನಿಮ್ಮ ಸಂಬಂಧವನ್ನು ತಿಳಿಸಿ...' : 'Please describe the page/photo to remove and your relation to the student...'
                  : lang === 'kn' ? 'ನಿಮ್ಮ ಸಂದೇಶವನ್ನು ಇಲ್ಲಿ ಬರೆಯಿರಿ...' : 'Write your message here...'}
                class="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-base sm:text-sm bg-white"
              />
            </div>
            <div class="sm:col-span-2">
              <button type="submit" class="bg-forest-900 hover:bg-forest-800 text-white font-bold text-sm px-6 py-2.5 rounded-xl shadow-sm cursor-pointer">
                {lang === 'kn' ? 'ಸಂದೇಶ ಕಳುಹಿಸಿ →' : 'Submit Request →'}
              </button>
            </div>
          </form>
        </section>
      </div>
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/search', async (c) => {
  const lang = parseLang(c.req.param('lang'));
  const q = c.req.query('q') ?? '';
  const hits = q && c.env?.DB ? await searchContent(c.env.DB, q, lang) : [];
  return c.html(
    <PublicLayout nonce={c.get('cspNonce') ?? ''} meta={{ lang, title: t(lang, 'nav.search'), description: t(lang, 'nav.search'), pathWithoutLang: '/search', siteUrl: getSiteUrl(c.env) }}>
      <h1 class="font-heading text-3xl font-bold text-forest-900 mb-4">{t(lang, 'nav.search')}</h1>
      <form method="get" action={`/${lang}/search`} class="flex gap-2 mb-6 max-w-xl">
        <input type="search" name="q" enterkeyhint="search" value={q} placeholder={t(lang, 'search.placeholder')} class="flex-1 border border-slate-300 rounded-xl px-3.5 py-2.5 text-base sm:text-sm bg-white" />
        <button type="submit" class="bg-forest-900 text-white px-5 py-2 rounded font-semibold">{t(lang, 'search.button')}</button>
      </form>
      {q && hits.length === 0 ? (
        <p class="text-sm text-slate-600">
          {lang === 'kn' ? 'ಯಾವುದೇ ಫಲಿತಾಂಶ ಕಂಡುಬಂದಿಲ್ಲ. ಬೇರೆ ಪದಗಳನ್ನು ಪ್ರಯತ್ನಿಸಿ.' : 'No matching results found. Try different keywords.'}
        </p>
      ) : null}
      <ul class="space-y-3">
        {hits.map((h) => (
          <li class="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
            <a href={h.url} class="font-bold text-forest-900 hover:underline">{h.title}</a>
            <p class="text-sm text-slate-700 mt-1">{renderSearchSnippet(h.snippet || '')}</p>
          </li>
        ))}
      </ul>
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/privacy', (c) => {
  const lang = parseLang(c.req.param('lang'));
  return c.html(
    <PublicLayout nonce={c.get('cspNonce') ?? ''} meta={{ lang, title: t(lang, 'footer.privacy'), description: t(lang, 'footer.privacy'), pathWithoutLang: '/privacy', siteUrl: getSiteUrl(c.env) }}>
      <div class="max-w-3xl space-y-6">
        <div>
          <p class="text-xs font-bold uppercase tracking-wider text-saffron-700 mb-1">
            {lang === 'kn' ? 'ಭಾರತೀಯ ಡಿಜಿಟಲ್ ವೈಯಕ್ತಿಕ ದತ್ತಾಂಶ ಸಂರಕ್ಷಣಾ ಕಾಯ್ದೆ 2023 (DPDP)' : 'INDIA DPDP ACT 2023 COMPLIANCE'}
          </p>
          <h1 class="font-heading text-3xl font-bold text-forest-900">{t(lang, 'footer.privacy')}</h1>
        </div>
        <div class="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 shadow-sm space-y-5 text-sm text-slate-700 leading-relaxed">
          <section class="space-y-1.5">
            <h2 class="font-heading font-bold text-forest-900 text-lg">
              {lang === 'kn' ? '1. ನಾವು ಸಂಗ್ರಹಿಸುವ ಮಾಹಿತಿ' : '1. Information We Collect'}
            </h2>
            <p>
              {lang === 'kn'
                ? 'ಪ್ರವೇಶಾತಿ ವಿಚಾರಣೆ, ಪೂರ್ವಛಾತ್ರ ಪರಿಷತ್ (ಹಳೆಯ ವಿದ್ಯಾರ್ಥಿ) ನೋಂದಣಿ ಮತ್ತು ಸಂಪರ್ಕ/ಫೋಟೋ ತೆಗೆದುಹಾಕುವ ಅರ್ಜಿಗಳಲ್ಲಿ ನೀವು ಸ್ವಯಂಪ್ರೇರಿತವಾಗಿ ಸಲ್ಲಿಸುವ ಹೆಸರು, ದೂರವಾಣಿ ಸಂಖ್ಯೆ, ಇಮೇಲ್, ಗ್ರಾಮ ಮತ್ತು ಸಂದೇಶದ ವಿವರಗಳನ್ನು ಮಾತ್ರ ನಾವು ಸಂಗ್ರಹಿಸುತ್ತೇವೆ.'
                : 'We collect only the information you voluntarily submit through our Admissions Enquiry, Poorvachatra Parishat (Alumni Registration), and Contact / Photo Removal forms (such as name, phone number, optional email, village/city, and enquiry message).'}
            </p>
          </section>
          <section class="space-y-1.5">
            <h2 class="font-heading font-bold text-forest-900 text-lg">
              {lang === 'kn' ? '2. ಜ್ಞಾನಮಿತ್ರ AI, ಕುಕೀ-ರಹಿತ ವಿಶ್ಲೇಷಣೆ ಮತ್ತು ಬಾಹ್ಯ ಸೇವೆಗಳು' : '2. JnanaMitra AI, Cookie-Free Analytics & Third-Party Embeds'}
            </h2>
            <p>
              {lang === 'kn'
                ? 'ಈ ವೆಬ್‌ಸೈಟ್ ಯಾವುದೇ ಜಾಹೀರಾತು ಅಥವಾ ಟ್ರ್ಯಾಕಿಂಗ್ ಕುಕೀಗಳನ್ನು ಬಳಸುವುದಿಲ್ಲ. ಸೈಟ್ ಬಳಕೆಯ ಅಂಕಿಅಂಶಗಳನ್ನು 100% ಕುಕೀ-ರಹಿತವಾಗಿ Cloudflare D1 ನಲ್ಲಿ ಸಂಗ್ರಹಿಸಲಾಗುತ್ತದೆ. ಜ್ಞಾನಮಿತ್ರ AI ಪ್ರಶ್ನೆಗಳನ್ನು Cloudflare Workers AI ಮೂಲಕ ಸಂಸ್ಕರಿಸಲಾಗುತ್ತದೆ. ವೀಡಿಯೊಗಳಿಗೆ ಗೌಪ್ಯತೆ-ವರ್ಧಿತ YouTube (youtube-nocookie.com), ನಕ್ಷೆಗಾಗಿ Google Maps ಮತ್ತು ಸ್ಪ್ಯಾಮ್ ತಡೆಗಾಗಿ Cloudflare Turnstile ಬಳಸಲಾಗುತ್ತದೆ.'
                : 'This website uses zero third-party advertising or tracking cookies. Visitor metrics are recorded 100% cookie-free in Cloudflare D1. Questions asked to JnanaMitra AI are processed via Cloudflare Workers AI without storing personal profiles. Embedded videos use privacy-enhanced YouTube (youtube-nocookie.com), campus maps use Google Maps, and form protection uses Cloudflare Turnstile.'}
            </p>
          </section>
          <section class="space-y-1.5">
            <h2 class="font-heading font-bold text-forest-900 text-lg">
              {lang === 'kn' ? '3. ದತ್ತಾಂಶ ಸಂಗ್ರಹಣೆ ಮತ್ತು ನಿಮ್ಮ ಹಕ್ಕುಗಳು' : '3. Data Retention & Your Rights'}
            </h2>
            <p>
              {lang === 'kn'
                ? 'ಶೈಕ್ಷಣಿಕ ಪ್ರವೇಶಾತಿ, ಹಳೆಯ ವಿದ್ಯಾರ್ಥಿಗಳ ಸಂಪರ್ಕ ಮತ್ತು ಟ್ರಸ್ಟ್ ದಾಖಲೆಗಳಿಗೆ ಅಗತ್ಯವಿರುವ ಅವಧಿಯವರೆಗೆ ಮಾತ್ರ ಮಾಹಿತಿಯನ್ನು ಸುರಕ್ಷಿತವಾಗಿ ಇರಿಸಲಾಗುತ್ತದೆ. ನಿಮ್ಮ ಮಾಹಿತಿಯ ತಿದ್ದುಪಡಿ, ಅಳಿಸುವಿಕೆ ಅಥವಾ ಗ್ಯಾಲರಿಯಿಂದ ಫೋಟೋ ತೆಗೆದುಹಾಕಲು ನೀವು ಯಾವುದೇ ಸಮಯದಲ್ಲಿ ವಿನಂತಿಸಬಹುದು.'
                : 'Submitted records are retained securely only as long as needed for admissions follow-up, alumni fellowship, or statutory trust records. Under the India DPDP Act 2023, you may request access, correction, erasure, or prompt removal of any student photo at any time.'}
            </p>
          </section>
          <section class="bg-forest-50 p-4 rounded-xl border border-forest-200 space-y-1.5">
            <h2 class="font-heading font-bold text-forest-900 text-base">
              {lang === 'kn' ? 'ದೂರು ಪರಿಹಾರ ಅಧಿಕಾರಿ (Grievance Officer)' : 'Grievance Officer & Contact'}
            </h2>
            <p class="text-xs sm:text-sm">
              {lang === 'kn' ? 'ಸೇವಾವಾಹಿನೀ ಟ್ರಸ್ಟ್ (ರಿ.), ಕಾಳಿದಾಸ ರಸ್ತೆ, ಕೊಪ್ಪ – 577126 · ಇಮೇಲ್: ' : 'Seva Vahini Trust (R.), Kalidasa Road, Koppa – 577126 · Email: '}
              <a class="underline font-semibold text-forest-900" href={`mailto:${SITE_CONFIG.contacts.trust.email}`}>{SITE_CONFIG.contacts.trust.email}</a>
              {' · '}
              <a class="underline font-semibold text-saffron-700" href={`/${lang}/contact?topic=photo-removal`}>
                {lang === 'kn' ? 'ಆನ್‌ಲೈನ್ ಫೋಟೋ ತೆಗೆದುಹಾಕುವ ಅರ್ಜಿ →' : 'Online Photo Removal Form →'}
              </a>
            </p>
          </section>
        </div>
      </div>
    </PublicLayout>,
  );
});

publicRoutes.get('/:lang{(en|kn)}/accessibility', (c) => {
  const lang = parseLang(c.req.param('lang'));
  return c.html(
    <PublicLayout nonce={c.get('cspNonce') ?? ''} meta={{ lang, title: t(lang, 'footer.accessibility'), description: t(lang, 'footer.accessibility'), pathWithoutLang: '/accessibility', siteUrl: getSiteUrl(c.env) }}>
      <div class="max-w-3xl space-y-6">
        <div>
          <p class="text-xs font-bold uppercase tracking-wider text-saffron-700 mb-1">WCAG 2.2 AA</p>
          <h1 class="font-heading text-3xl font-bold text-forest-900">{t(lang, 'footer.accessibility')}</h1>
        </div>
        <div class="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 shadow-sm space-y-4 text-sm text-slate-700 leading-relaxed">
          <p>
            {lang === 'kn'
              ? 'ಜ್ಞಾನವಾಹಿನಿ ಕೊಪ್ಪ ಪ್ಲಾಟ್‌ಫಾರ್ಮ್ v2 ಕನ್ನಡ ಮತ್ತು ಇಂಗ್ಲಿಷ್ ಎರಡೂ ಭಾಷೆಗಳಲ್ಲಿ WCAG 2.2 AA ಪ್ರವೇಶಸಾಧ್ಯತಾ ಮಾನದಂಡಗಳನ್ನು ಪಾಲಿಸಲು ವಿನ್ಯಾಸಗೊಳಿಸಲಾಗಿದೆ.'
              : 'Jnanavahini Koppa Platform v2 is designed to meet WCAG 2.2 AA accessibility guidelines across both English and Kannada.'}
          </p>
          <ul class="list-disc list-inside space-y-1.5">
            <li>{lang === 'kn' ? 'ಸಂಪೂರ್ಣ ಕೀಬೋರ್ಡ್ ನ್ಯಾವಿಗೇಷನ್ ಮತ್ತು "ಮುಖ್ಯ ವಿಷಯಕ್ಕೆ ಹೋಗಿ" (Skip to Content) ಕೊಂಡಿ.' : 'Full keyboard navigation, visible focus states, and a Skip-to-Content shortcut.'}</li>
            <li>{lang === 'kn' ? 'ಸ್ಪಷ್ಟವಾಗಿ ಓದಬಹುದಾದ ಬಣ್ಣದ ಕಾಂಟ್ರಾಸ್ಟ್ ಮತ್ತು ಕನ್ನಡ ಯೂನಿಕೋಡ್ ಫಾಂಟ್‌ಗಳು.' : 'High-contrast color palettes and crisp Noto Sans/Serif Kannada & Inter/Merriweather typography.'}</li>
            <li>{lang === 'kn' ? 'ಜಾವಾಸ್ಕ್ರಿಪ್ಟ್ ಇಲ್ಲದೆಯೂ ಕಾರ್ಯನಿರ್ವಹಿಸುವ ಪ್ರವೇಶಾತಿ, ಹಳೆಯ ವಿದ್ಯಾರ್ಥಿ ಮತ್ತು ಸಂಪರ್ಕ ಅರ್ಜಿಗಳು.' : 'No-JavaScript HTML form fallbacks for Admissions, Alumni, Contact, and Search.'}</li>
            <li>{lang === 'kn' ? 'ಮೊಬೈಲ್‌ನಲ್ಲಿ 44px+ ಸ್ಪರ್ಶ ಗುಂಡಿಗಳು ಮತ್ತು ಸ್ಕ್ರೀನ್ ರೀಡರ್ ARIA ಲೇಬಲ್‌ಗಳು.' : 'Touch-friendly 44px+ mobile navigation targets and descriptive ARIA landmarks.'}</li>
          </ul>
          <p class="text-xs text-slate-600 pt-2">
            {lang === 'kn' ? 'ಪ್ರವೇಶಸಾಧ್ಯತೆಯ ಕುರಿತು ಯಾವುದೇ ಸಲಹೆ ಅಥವಾ ಸಮಸ್ಯೆ ಇದ್ದಲ್ಲಿ ದಯವಿಟ್ಟು ' : 'If you encounter any accessibility barrier, please contact us at '}
            <a class="underline font-semibold text-forest-900" href={`mailto:${SITE_CONFIG.contacts.school.email}`}>{SITE_CONFIG.contacts.school.email}</a>
            {lang === 'kn' ? ' ಗೆ ತಿಳಿಸಿ.' : '.'}
          </p>
        </div>
      </div>
    </PublicLayout>,
  );
});
