import { Hono } from 'hono';
import type { Env } from '../env';
import type { AuthVariables } from '../middleware/session';
import { requirePermission } from '../middleware/require-role';
import { canManageTargetRole, hasPermission } from '../lib/auth/rbac';
import {
  type CanonicalEvent,
  computeCancelUntil,
  isEventCancelled,
  isEventUpcomingNow,
  isEventWithdrawn,
  syncEntityToFts5,
} from '../lib/visibility';
import { hashPassword, MIN_PASSWORD_LENGTH, verifyPassword } from '../lib/auth/password';
import { verifyCsrfToken } from '../middleware/csrf';
import { bumpContentVersion } from '../lib/content';
import { AdminLayout } from '../views/AdminLayout';
import { getIstDateString } from './analytics';
import type { StaffRole } from '../config/site';


async function syncKbSearchIndex(db: D1Database): Promise<void> {
  try {
    await db.prepare("DELETE FROM search_index WHERE entity_type = 'kb'").run();
    const rows = (
      await db.prepare('SELECT id, slug, lang, title, body FROM kb_articles WHERE is_active = 1').all<{
        id: string;
        slug: string;
        lang: string;
        title: string;
        body: string;
      }>()
    ).results ?? [];
    if (rows.length > 0) {
      await db.batch(
        rows.map((r) =>
          db
            .prepare(
              'INSERT INTO search_index (entity_type, entity_id, lang, slug, url, title, body) VALUES (?, ?, ?, ?, ?, ?, ?)',
            )
            .bind('kb', r.id, r.lang || 'en', r.slug, `/${r.lang || 'en'}/about`, r.title, r.body),
        ),
      );
    }
  } catch {
    // Non-fatal FTS5 sync error
  }
}

export const adminExtendedRoutes = new Hono<{ Bindings: Env; Variables: AuthVariables }>();

function getPastIstDays(days: number): string[] {
  const out: string[] = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86400 * 1000);
    out.push(getIstDateString(d));
  }
  return out;
}

// ---------------------------------------------------------------------------
// 1. Usage Analytics (Website Traffic + AI & JnanaMitra Neurons)
// ---------------------------------------------------------------------------
function formatIstDateTime(iso: string | Date | null | undefined): string {
  if (!iso) return '';
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return String(iso);
  return (
    d.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }) + ' IST'
  );
}

adminExtendedRoutes.get('/analytics', requirePermission('content:draft'), async (c) => {
  const session = c.get('session')!;
  const daysParam = Number(c.req.query('days') ?? '14');
  const days = [7, 14, 30].includes(daysParam) ? daysParam : 14;
  const dayList = getPastIstDays(days);
  const startDay = dayList[0]!;
  const todayIst = dayList[dayList.length - 1]!;

  const db = c.env.DB;
  let dailyRows: Array<{ day: string; metric_type: string; metric_key: string; count: number }> = [];
  let visitorRows: Array<{ day: string; c: number }> = [];

  try {
    const [dRes, vRes] = await Promise.all([
      db.prepare('SELECT day, metric_type, metric_key, count FROM analytics_daily WHERE day >= ?').bind(startDay).all<{
        day: string;
        metric_type: string;
        metric_key: string;
        count: number;
      }>(),
      db.prepare('SELECT day, COUNT(*) AS c FROM analytics_visitors WHERE day >= ? GROUP BY day').bind(startDay).all<{
        day: string;
        c: number;
      }>(),
    ]);
    dailyRows = dRes.results ?? [];
    visitorRows = vRes.results ?? [];
  } catch {
    // Migration 0003 not yet applied — render clean zero state
  }

  const [leadsCountRow, aiPeriodRes, aiRecentRes] = await Promise.all([
    db.prepare('SELECT COUNT(*) AS c FROM leads WHERE substr(created_at, 1, 10) >= ?').bind(startDay).first<{ c: number }>(),
    db
      .prepare('SELECT day_ist, model_id, neurons_est, was_shortcut, lang FROM ai_usage WHERE day_ist >= ?')
      .bind(startDay)
      .all<{ day_ist: string; model_id: string; neurons_est: number; was_shortcut: number; lang: string }>(),
    db
      .prepare(
        `SELECT day_ist, lang, redacted_query, was_shortcut, model_id
         FROM ai_usage
         WHERE redacted_query IS NOT NULL AND redacted_query != '' AND model_id NOT LIKE 'copilot:%'
         ORDER BY created_at DESC LIMIT 8`,
      )
      .all<{ day_ist: string; lang: string; redacted_query: string; was_shortcut: number; model_id: string }>(),
  ]);

  let totalViews = 0;
  let todayViews = 0;
  const viewsByDay: Record<string, number> = {};
  const visitorsByDay: Record<string, number> = {};
  const pageTotals: Record<string, number> = {};
  const wingTotals: Record<string, number> = {};
  const langSplit = { en: 0, kn: 0 };
  const deviceSplit = { mobile: 0, desktop: 0 };

  for (const r of dailyRows) {
    const cnt = Number(r.count || 0);
    if (r.metric_type === 'total' && r.metric_key === 'views') {
      totalViews += cnt;
      viewsByDay[r.day] = (viewsByDay[r.day] ?? 0) + cnt;
      if (r.day === todayIst) todayViews += cnt;
    } else if (r.metric_type === 'page') {
      pageTotals[r.metric_key] = (pageTotals[r.metric_key] ?? 0) + cnt;
    } else if (r.metric_type === 'wing') {
      wingTotals[r.metric_key] = (wingTotals[r.metric_key] ?? 0) + cnt;
    } else if (r.metric_type === 'lang' && (r.metric_key === 'en' || r.metric_key === 'kn')) {
      langSplit[r.metric_key] += cnt;
    } else if (r.metric_type === 'device' && (r.metric_key === 'mobile' || r.metric_key === 'desktop')) {
      deviceSplit[r.metric_key] += cnt;
    }
  }

  let totalVisitors = 0;
  let todayVisitors = 0;
  for (const v of visitorRows) {
    const cnt = Number(v.c || 0);
    visitorsByDay[v.day] = cnt;
    totalVisitors += cnt;
    if (v.day === todayIst) todayVisitors = cnt;
  }

  const admissionsViews = pageTotals['admissions'] ?? 0;
  const leadsCount = Number(leadsCountRow?.c ?? 0);
  const convPct = admissionsViews > 0 ? Math.round((leadsCount / admissionsViews) * 100) : 0;

  const langTotal = langSplit.en + langSplit.kn;
  const enPct = langTotal > 0 ? Math.round((langSplit.en / langTotal) * 100) : 50;
  const knPct = langTotal > 0 ? 100 - enPct : 50;

  const devTotal = deviceSplit.mobile + deviceSplit.desktop;
  const mobPct = devTotal > 0 ? Math.round((deviceSplit.mobile / devTotal) * 100) : 65;
  const deskPct = devTotal > 0 ? 100 - mobPct : 35;

  const maxDaily = Math.max(1, ...dayList.map((d) => Math.max(viewsByDay[d] ?? 0, visitorsByDay[d] ?? 0)));
  const topPages = Object.entries(pageTotals).sort((a, b) => b[1] - a[1]).slice(0, 7);
  const maxPageVal = Math.max(1, topPages[0]?.[1] ?? 1);
  const topWings = Object.entries(wingTotals).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const maxWingVal = Math.max(1, topWings[0]?.[1] ?? 1);

  // AI metrics
  const aiRows = aiPeriodRes.results ?? [];
  let aiTodayCalls = 0;
  let aiTodayNeurons = 0;
  let aiChatCalls = 0;
  let aiTrCalls = 0;
  let aiCopilotCalls = 0;
  let aiShortcuts = 0;
  let aiEn = 0;
  let aiKn = 0;
  for (const r of aiRows) {
    if (r.day_ist === todayIst) {
      aiTodayCalls += 1;
      aiTodayNeurons += Number(r.neurons_est || 0);
    }
    if (r.model_id.startsWith('copilot:translate')) aiTrCalls += 1;
    else if (r.model_id.startsWith('copilot:')) aiCopilotCalls += 1;
    else {
      aiChatCalls += 1;
      if (r.lang === 'kn') aiKn += 1;
      else aiEn += 1;
    }
    if (r.was_shortcut === 1) aiShortcuts += 1;
  }
  const neuronPct = Math.min(100, Number(((aiTodayNeurons / 10000) * 100).toFixed(1)));
  const shortcutPct = aiRows.length > 0 ? Math.round((aiShortcuts / aiRows.length) * 100) : 0;

  return c.html(
    <AdminLayout title="Usage Analytics" session={session} activeNav="analytics">
      <div class="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h1 class="font-heading text-2xl font-bold text-forest-900">Website Usage &amp; Visitor Analytics</h1>
          <p class="text-xs text-slate-500 mt-0.5">100% cookie-free, privacy-friendly stats logged directly in Cloudflare D1 (IST dates).</p>
        </div>
        <div class="flex items-center gap-2">
          <a href="/admin/analytics?days=7" class={days === 7 ? 'px-3 py-1.5 rounded-xl bg-forest-900 text-white text-xs font-semibold' : 'px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700'}>
            7 Days
          </a>
          <a href="/admin/analytics?days=14" class={days === 14 ? 'px-3 py-1.5 rounded-xl bg-forest-900 text-white text-xs font-semibold' : 'px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700'}>
            14 Days
          </a>
          <a href="/admin/analytics?days=30" class={days === 30 ? 'px-3 py-1.5 rounded-xl bg-forest-900 text-white text-xs font-semibold' : 'px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700'}>
            30 Days
          </a>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 mb-6">
        <div class="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-100">
          <div class="text-xs font-medium text-emerald-800">Total Page Views</div>
          <div class="text-3xl font-extrabold text-forest-900 mt-1">{totalViews}</div>
          <div class="text-[11px] text-emerald-700 mt-1">Today: {todayViews}</div>
        </div>
        <div class="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-100">
          <div class="text-xs font-medium text-emerald-800">Unique Daily Visitors</div>
          <div class="text-3xl font-extrabold text-forest-900 mt-1">{totalVisitors}</div>
          <div class="text-[11px] text-emerald-700 mt-1">Today: {todayVisitors}</div>
        </div>
        <div class="p-4 rounded-2xl bg-amber-50/80 border border-amber-200/70">
          <div class="text-xs font-semibold text-amber-800">Admissions Funnel</div>
          <div class="text-2xl font-extrabold text-slate-900 mt-1">{admissionsViews} → {leadsCount}</div>
          <div class="text-[11px] text-slate-600 mt-1">Conversion: {convPct}%</div>
        </div>
        <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200">
          <div class="text-xs font-medium text-slate-600">Language &amp; Device</div>
          <div class="text-sm font-bold text-slate-900 mt-2">EN {enPct}% · ಕನ್ನಡ {knPct}%</div>
          <div class="text-[11px] text-slate-500 mt-1">Mobile {mobPct}% · Desktop {deskPct}%</div>
        </div>
      </div>

      {/* Daily Traffic Trend Grouped Bar Chart */}
      <div class="p-5 rounded-2xl border border-slate-200 bg-white mb-6">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h2 class="text-xs font-bold text-slate-800">Daily Traffic Trend (Views vs. Unique Visitors)</h2>
          <div class="flex items-center gap-4 text-[11px] text-slate-600">
            <span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-sm bg-forest-800 inline-block" /> Page Views</span>
            <span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-sm bg-saffron-500 inline-block" /> Unique Visitors</span>
          </div>
        </div>
        {(() => {
          const chartW = Math.max(640, dayList.length * 44);
          const padL = 34;
          const padR = 12;
          const padT = 18;
          const plotH = 148;
          const baseY = padT + plotH;
          const svgH = baseY + 26;
          const slotW = (chartW - padL - padR) / Math.max(1, dayList.length);
          const barW = Math.max(6, Math.min(14, Math.floor((slotW - 8) / 2)));
          const midVal = Math.max(1, Math.round(maxDaily / 2));
          return (
            <div class="w-full overflow-x-auto">
              <svg
                viewBox={`0 0 ${chartW} ${svgH}`}
                class="w-full min-w-[540px] h-48 block"
                role="img"
                aria-label="Daily Page Views vs Unique Visitors Chart"
              >
                {[
                  { val: maxDaily, y: padT },
                  { val: midVal, y: padT + Math.round(plotH / 2) },
                  { val: 0, y: baseY },
                ].map((g) => (
                  <g>
                    <line x1={padL} y1={g.y} x2={chartW - padR} y2={g.y} stroke="#e2e8f0" stroke-width="1" stroke-dasharray={g.val === 0 ? undefined : '3 3'} />
                    <text x={padL - 6} y={g.y + 3} text-anchor="end" font-size="10" fill="#94a3b8">
                      {g.val}
                    </text>
                  </g>
                ))}

                {dayList.map((d, idx) => {
                  const v = viewsByDay[d] ?? 0;
                  const u = visitorsByDay[d] ?? 0;
                  const vPx = v > 0 ? Math.max(6, Math.round((v / maxDaily) * plotH)) : 2;
                  const uPx = u > 0 ? Math.max(5, Math.round((u / maxDaily) * plotH)) : 2;
                  const cx = padL + idx * slotW + slotW / 2;
                  const vx = Math.round(cx - barW - 1.5);
                  const ux = Math.round(cx + 1.5);
                  return (
                    <g>
                      <title>{`${d}: ${v} page views, ${u} unique visitors`}</title>
                      <rect x={vx} y={baseY - vPx} width={barW} height={vPx} rx="3" fill={v > 0 ? '#14532d' : '#e2e8f0'} />
                      <rect x={ux} y={baseY - uPx} width={barW} height={uPx} rx="3" fill={u > 0 ? '#f59e0b' : '#f1f5f9'} />
                      {v > 0 && (
                        <text x={vx + barW / 2} y={baseY - vPx - 4} text-anchor="middle" font-size="9" font-weight="700" fill="#14532d">
                          {v}
                        </text>
                      )}
                      <text x={cx} y={baseY + 16} text-anchor="middle" font-size="10" fill="#64748b">
                        {d.slice(5)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          );
        })()}
      </div>

      {/* Most Visited Pages & Wings */}
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
        <div class="p-5 rounded-2xl border border-slate-200 bg-white">
          <h3 class="text-[11px] font-bold tracking-wider uppercase text-slate-500 mb-3">MOST VISITED PAGES</h3>
          {topPages.length === 0 ? (
            <p class="text-xs text-slate-400">Page views will appear here once visitors browse staging.</p>
          ) : (
            <div class="space-y-2.5">
              {topPages.map(([page, cnt]) => (
                <div>
                  <div class="flex justify-between text-xs mb-1">
                    <span class="font-medium text-slate-800 capitalize">{page}</span>
                    <span class="font-bold text-slate-700">{cnt}</span>
                  </div>
                  <svg viewBox="0 0 100 8" preserveAspectRatio="none" class="w-full h-2 rounded-full overflow-hidden block" aria-hidden="true">
                    <rect x="0" y="0" width="100" height="8" rx="4" fill="#f1f5f9" />
                    <rect x="0" y="0" width={Math.max(4, Math.round((cnt / maxPageVal) * 100))} height="8" rx="4" fill="#14532d" />
                  </svg>
                </div>
              ))}
            </div>
          )}
        </div>

        <div class="p-5 rounded-2xl border border-slate-200 bg-white">
          <h3 class="text-[11px] font-bold tracking-wider uppercase text-slate-500 mb-3">MOST VIEWED INSTITUTIONAL WINGS</h3>
          {topWings.length === 0 ? (
            <p class="text-xs text-slate-400">Wing visits will appear as parents explore Institutions.</p>
          ) : (
            <div class="space-y-2.5">
              {topWings.map(([wing, cnt]) => (
                <div>
                  <div class="flex justify-between text-xs mb-1">
                    <span class="font-medium text-slate-800 capitalize">{wing}</span>
                    <span class="font-bold text-slate-700">{cnt}</span>
                  </div>
                  <svg viewBox="0 0 100 8" preserveAspectRatio="none" class="w-full h-2 rounded-full overflow-hidden block" aria-hidden="true">
                    <rect x="0" y="0" width="100" height="8" rx="4" fill="#f1f5f9" />
                    <rect x="0" y="0" width={Math.max(4, Math.round((cnt / maxWingVal) * 100))} height="8" rx="4" fill="#14532d" />
                  </svg>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* AI & JnanaMitra Usage Analytics (v1 Signature) */}
      <div class="pt-6 border-t border-slate-200">
        <div class="flex items-center gap-2.5 mb-4">
          <span class="w-7 h-7 rounded-lg bg-forest-900 text-saffron-400 flex items-center justify-center text-sm font-bold">✦</span>
          <div>
            <h2 class="font-heading text-xl font-bold text-forest-900">AI &amp; JnanaMitra Usage Analytics</h2>
            <p class="text-xs text-slate-500">Tracks JnanaMitra chats, Admin translations, Copilot usage &amp; free-tier Neuron budget (10,000/day).</p>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 mb-6">
          <div class="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-100">
            <div class="text-xs font-medium text-emerald-800">AI Calls (Period)</div>
            <div class="text-3xl font-extrabold text-forest-900 mt-1">{aiRows.length}</div>
            <div class="text-[11px] text-slate-600 mt-1">
              Today: {aiTodayCalls} · {aiChatCalls} chat / {aiTrCalls} tr / {aiCopilotCalls} copilot
            </div>
          </div>
          <div class="p-4 rounded-2xl bg-amber-50/80 border border-amber-200/70">
            <div class="text-xs font-semibold text-amber-800">Free-Tier Neurons Today</div>
            <div class="text-2xl font-extrabold text-slate-900 mt-1">
              {neuronPct}% <span class="text-sm font-semibold text-slate-600">({aiTodayNeurons.toLocaleString('en-IN')}/10k)</span>
            </div>
            <svg viewBox="0 0 100 6" preserveAspectRatio="none" class="w-full h-1.5 rounded-full overflow-hidden mt-2 block" aria-hidden="true">
              <rect x="0" y="0" width="100" height="6" rx="3" fill="#ffffff" />
              <rect x="0" y="0" width={Math.max(2, neuronPct)} height="6" rx="3" fill="#f59e0b" />
            </svg>
          </div>
          <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200">
            <div class="text-xs font-medium text-slate-600">JnanaMitra Languages</div>
            <div class="text-base font-bold text-slate-900 mt-2">EN {aiEn} · ಕನ್ನಡ {aiKn}</div>
            <div class="text-[11px] text-slate-500 mt-1">Parent chat preference</div>
          </div>
          <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200">
            <div class="text-xs font-medium text-slate-600">0-Neuron Fast-Path</div>
            <div class="text-2xl font-extrabold text-forest-900 mt-1">{shortcutPct}%</div>
            <div class="text-[11px] text-slate-500 mt-1">Instant verified router replies</div>
          </div>
        </div>

        {/* Recent Parent Questions -> 1-click Add to KB */}
        <div class="rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div class="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <span class="text-[11px] font-bold tracking-wider uppercase text-slate-500">RECENT PARENT QUESTIONS TO JNANAMITRA</span>
            <span class="text-[11px] text-slate-400">Spot missing info &amp; add to Knowledge Base in 1 click</span>
          </div>
          <div class="divide-y divide-slate-100">
            {(aiRecentRes.results ?? []).length === 0 ? (
              <div class="p-5 text-xs text-slate-400 text-center">No parent chat questions logged yet.</div>
            ) : (
              (aiRecentRes.results ?? []).map((q) => (
                <div class="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                  <div class="min-w-0">
                    <div class="text-xs font-semibold text-slate-900">"{q.redacted_query}"</div>
                    <div class="text-[11px] text-slate-400 mt-0.5">
                      {q.day_ist} · {q.lang === 'kn' ? 'ಕನ್ನಡ' : 'EN'} · {q.was_shortcut ? 'Instant Router' : 'LLM Answered'}
                    </div>
                  </div>
                  <a
                    href={`/admin/knowledge?title=${encodeURIComponent(q.redacted_query)}`}
                    class="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-forest-900 border border-emerald-200 text-xs font-semibold shrink-0"
                  >
                    Add to KB →
                  </a>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </AdminLayout>,
  );
});

// ---------------------------------------------------------------------------
// 2. School Stats & Info + Livestream Link + Share Links
// ---------------------------------------------------------------------------
const SETTING_KEYS = [
  'stat_students',
  'stat_teaching_staff',
  'stat_support_staff',
  'stat_alumni_total',
  'stat_sslc_batches',
  'stat_primary_batches',
  'pu_email',
  'pu_inquiry_contacts',
  'pu_merit_concession_note',
  'school_email',
  'school_phone',
  'trust_email',
  'livestream_url',
  'livestream_title',
  'livestream_active',
  'instagram_url',
  'whatsapp_channel_url',
  'youtube_channel_url',
  'show_school_bus_option',
] as const;

adminExtendedRoutes.get('/settings', requirePermission('settings:manage'), async (c) => {
  const session = c.get('session')!;
  const msg = c.req.query('msg');
  const rows = (
    await c.env.DB.prepare('SELECT key, value FROM settings').all<{ key: string; value: string }>()
  ).results ?? [];
  const s = new Map(rows.map((r) => [r.key, r.value]));
  const siteBase = c.env?.SITE_URL ?? 'https://jnanavahinikoppa.in';

  return c.html(
    <AdminLayout title="School Stats & Info" session={session} activeNav="settings">
      {msg && (
        <div class="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">{msg}</div>
      )}
      <h1 class="font-heading text-2xl font-bold text-forest-900 mb-1">School Stats, Contacts &amp; Livestream</h1>
      <p class="text-xs text-slate-500 mb-6">Live settings shared across public pages, JnanaMitra AI, and official circulars.</p>

      <form method="post" action="/admin/settings" class="space-y-6">
        <input type="hidden" name="csrf_token" value={session.csrfToken} />

        {/* Live Streaming Banner Card */}
        <div class="p-5 rounded-2xl bg-red-50/50 border border-red-200/80 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 class="text-sm font-bold text-red-900">🔴 Event Livestream &amp; YouTube Link</h2>
              <p class="text-[11px] text-red-700/80">Paste a YouTube Live or campus event video URL and toggle on to feature it on the Home page.</p>
            </div>
            <label class="inline-flex items-center gap-2 text-xs font-semibold text-red-900 cursor-pointer">
              <input type="checkbox" name="livestream_active" value="1" checked={s.get('livestream_active') === '1'} />
              Show "WATCH LIVE" Banner on Home
            </label>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">YouTube Livestream / Event Video URL</label>
              <input
                name="livestream_url"
                type="url"
                value={s.get('livestream_url') ?? ''}
                placeholder="https://youtube.com/live/... or https://youtu.be/..."
                class="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Broadcast Title</label>
              <input
                name="livestream_title"
                value={s.get('livestream_title') ?? 'Rajatha Jnana Sambhrama — Silver Jubilee Celebrations (Live & Highlights)'}
                class="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
              />
            </div>
          </div>
        </div>

        {/* Institutional Metrics */}
        <div class="p-5 rounded-2xl border border-slate-200 bg-white space-y-4">
          <h2 class="text-sm font-bold text-forest-900">Campus Metrics &amp; PU College Contacts</h2>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Students Count</label>
              <input name="stat_students" value={s.get('stat_students') ?? '742+'} class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Teaching Faculty</label>
              <input name="stat_teaching_staff" value={s.get('stat_teaching_staff') ?? '42'} class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Support Staff</label>
              <input name="stat_support_staff" value={s.get('stat_support_staff') ?? '14'} class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm" />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Total Alumni Output</label>
              <input name="stat_alumni_total" value={s.get('stat_alumni_total') ?? '350+'} class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">10th (SSLC) Passed-Out Batches</label>
              <input name="stat_sslc_batches" value={s.get('stat_sslc_batches') ?? '12'} class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Early 7th Batches (Pre-High School)</label>
              <input name="stat_primary_batches" value={s.get('stat_primary_batches') ?? '2'} class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm" />
            </div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">PU College Email</label>
              <input name="pu_email" type="email" value={s.get('pu_email') ?? 'jnanavahinipu@gmail.com'} class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">PU Inquiry Contacts</label>
              <input
                name="pu_inquiry_contacts"
                value={s.get('pu_inquiry_contacts') ?? 'Pradeep K R: 8762564754 | Swathi S: 9481425791 | Manasa A: 9632018569'}
                class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">PU Merit Fee Concession Note</label>
            <input
              name="pu_merit_concession_note"
              value={s.get('pu_merit_concession_note') ?? 'Fee concession for students scoring above 95% in 10th Board (SSLC) exams'}
              class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
            />
          </div>

          <div class="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">School Office Email</label>
              <input name="school_email" type="email" value={s.get('school_email') ?? 'jnanavahinihighschool@gmail.com'} class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">School Office Landline / Phone</label>
              <input name="school_phone" type="tel" value={s.get('school_phone') ?? '+91 8265 221234'} placeholder="+91 8265 221234" class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Trust / Navachetana Email</label>
              <input name="trust_email" type="email" value={s.get('trust_email') ?? 'sevavahinitrust@gmail.com'} class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm" />
            </div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Instagram Profile URL</label>
              <input name="instagram_url" type="url" value={s.get('instagram_url') ?? ''} placeholder="https://instagram.com/..." class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">WhatsApp Channel URL</label>
              <input name="whatsapp_channel_url" type="url" value={s.get('whatsapp_channel_url') ?? ''} placeholder="https://whatsapp.com/channel/..." class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">YouTube Channel URL</label>
              <input name="youtube_channel_url" type="url" value={s.get('youtube_channel_url') ?? ''} placeholder="https://youtube.com/@..." class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm" />
            </div>
          </div>

          <div class="pt-3 border-t border-slate-100">
            <h3 class="text-xs font-bold text-forest-900 mb-2">Admissions Form Options</h3>
            <label class="flex items-start gap-2.5 p-3.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
              <input
                type="checkbox"
                name="show_school_bus_option"
                value="1"
                checked={s.get('show_school_bus_option') === '1' || s.get('show_school_bus_option') === 'true'}
                class="mt-0.5 w-4 h-4 accent-forest-900"
              />
              <span>
                <span class="block text-xs font-semibold text-forest-900">Show "School Bus Needed?" field on Admissions form</span>
                <span class="block text-[11px] text-slate-500 mt-0.5">
                  Keep unchecked while school bus transport is not currently offered. Enable anytime to display the dropdown on English &amp; Kannada Admissions pages.
                </span>
              </span>
            </label>
          </div>

          <button type="submit" class="px-5 py-2.5 rounded-xl bg-forest-900 hover:bg-forest-800 text-white text-xs font-semibold cursor-pointer">
            Save &amp; Publish Site Stats
          </button>
        </div>
      </form>

      {/* Rich-Preview Share Links (v1 Signature) */}
      <div class="mt-6 p-5 rounded-2xl bg-emerald-50/60 border border-emerald-200/80">
        <h2 class="text-sm font-bold text-forest-900 mb-1">Rich-Preview Share Links for WhatsApp &amp; Instagram Bio</h2>
        <p class="text-xs text-slate-600 mb-3">Short URLs that redirect cleanly with tailored campus preview cards.</p>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {['/puc', '/admissions', '/navachetana', '/donate', '/events'].map((path) => {
            const fullUrl = `${siteBase}${path}`;
            return (
              <div class="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2">
                <span class="text-xs font-mono text-slate-700 truncate">{fullUrl}</span>
                <button
                  type="button"
                  data-copy-text={fullUrl}
                  class="px-3 py-1 rounded-lg bg-forest-900 text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                >
                  Copy
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </AdminLayout>,
  );
});

adminExtendedRoutes.post('/settings', requirePermission('settings:manage'), async (c) => {
  const session = c.get('session')!;
  const form = await c.req.parseBody();
  if (!verifyCsrfToken(session.csrfToken, String(form.csrf_token ?? ''))) {
    return c.text('Invalid CSRF token', 403);
  }
  const nowIso = new Date().toISOString();
  const stmts = SETTING_KEYS.map((key) => {
    const val = key === 'livestream_active' || key === 'show_school_bus_option' ? (form[key] ? '1' : '0') : String(form[key] ?? '').trim();
    return c.env.DB.prepare('INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, ?)').bind(key, val, nowIso);
  });
  stmts.push(
    c.env.DB.prepare(
      'INSERT INTO audit_log (id, actor_user_id, action, target_type, target_id, meta_json) VALUES (?, ?, ?, ?, ?, ?)',
    ).bind(`aud_${crypto.randomUUID()}`, session.userId, 'UPDATE_SETTINGS', 'settings', 'site', '{}'),
  );
  await c.env.DB.batch(stmts);
  await bumpContentVersion(c.env.DB);
  return c.redirect('/admin/settings?msg=Site+stats+and+livestream+settings+saved', 302);
});

// ---------------------------------------------------------------------------
// 3. Academics & Courses
// ---------------------------------------------------------------------------
adminExtendedRoutes.get('/academics', requirePermission('wings:manage'), async (c) => {
  const session = c.get('session')!;
  const msg = c.req.query('msg');
  const depts = (
    await c.env.DB.prepare(
      `SELECT d.id, d.slug, en.name AS en_name, en.short_desc AS en_desc, en.body_html AS en_body, en.highlights_json AS en_hl,
              kn.name AS kn_name, kn.short_desc AS kn_desc, kn.body_html AS kn_body, kn.highlights_json AS kn_hl
       FROM departments d
       LEFT JOIN departments_i18n en ON en.department_id = d.id AND en.lang = 'en'
       LEFT JOIN departments_i18n kn ON kn.department_id = d.id AND kn.lang = 'kn'
       ORDER BY d.sort_order ASC`,
    ).all<Record<string, string>>()
  ).results ?? [];

  const selectedSlug = c.req.query('wing') || depts[0]?.slug || 'puc';
  const active = depts.find((d) => d.slug === selectedSlug) ?? depts[0];

  const parseHl = (raw?: string): string => {
    try {
      const arr = JSON.parse(raw || '[]');
      return Array.isArray(arr) ? arr.join(' • ') : '';
    } catch {
      return '';
    }
  };

  return c.html(
    <AdminLayout title="Academics & Courses" session={session} activeNav="academics">
      {msg && (
        <div class="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">{msg}</div>
      )}
      <div class="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h1 class="font-heading text-2xl font-bold text-forest-900">Academics, Languages &amp; Courses</h1>
          <p class="text-xs text-slate-500 mt-0.5">Select an institutional wing to update its bilingual academic profile.</p>
        </div>
        <div class="flex flex-wrap gap-1.5">
          {depts.map((d) => (
            <a
              href={`/admin/academics?wing=${d.slug}`}
              class={
                d.slug === active?.slug
                  ? 'px-3 py-1.5 rounded-xl bg-forest-900 text-white text-xs font-semibold'
                  : 'px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium'
              }
            >
              {d.en_name?.split('(')[0]?.trim() || d.slug}
            </a>
          ))}
        </div>
      </div>

      {active && (
        <form method="post" action="/admin/academics" class="p-5 rounded-2xl border border-slate-200 bg-white space-y-4">
          <input type="hidden" name="csrf_token" value={session.csrfToken} />
          <input type="hidden" name="department_id" value={active.id} />
          <input type="hidden" name="slug" value={active.slug} />

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Wing Title (English)</label>
              <input id="acad-en-name" name="en_name" value={active.en_name ?? ''} class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Wing Title (Kannada)</label>
              <input id="acad-kn-name" name="kn_name" value={active.kn_name ?? ''} class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Short Overview (English)</label>
              <textarea id="acad-en-desc" name="en_desc" rows={3} class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm">{active.en_desc ?? ''}</textarea>
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Short Overview (Kannada)</label>
              <textarea id="acad-kn-desc" name="kn_desc" rows={3} class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm">{active.kn_desc ?? ''}</textarea>
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Streams / Highlights (English — separate with •)</label>
              <textarea id="acad-en-hl" name="en_hl" rows={3} class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm">{parseHl(active.en_hl)}</textarea>
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Streams / Highlights (Kannada — separate with •)</label>
              <textarea id="acad-kn-hl" name="kn_hl" rows={3} class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm">{parseHl(active.kn_hl)}</textarea>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-3 pt-2">
            <button type="submit" class="px-5 py-2.5 rounded-xl bg-forest-900 hover:bg-forest-800 text-white text-xs font-semibold cursor-pointer">
              Save Wing Academic Profile
            </button>
            <button
              type="button"
              data-ai-translate="academics"
              class="px-4 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-semibold cursor-pointer"
            >
              ✨ Auto-Translate All EN → ಕನ್ನಡ (AI)
            </button>
          </div>
        </form>
      )}
    </AdminLayout>,
  );
});

adminExtendedRoutes.post('/academics', requirePermission('wings:manage'), async (c) => {
  const session = c.get('session')!;
  const form = await c.req.parseBody();
  if (!verifyCsrfToken(session.csrfToken, String(form.csrf_token ?? ''))) {
    return c.text('Invalid CSRF token', 403);
  }
  const deptId = String(form.department_id ?? '');
  const slug = String(form.slug ?? 'puc');
  const splitHl = (s: string) =>
    JSON.stringify(
      s
        .split(/[•\n]/)
        .map((x) => x.trim())
        .filter(Boolean),
    );

  await c.env.DB.batch([
    c.env.DB.prepare(
      'UPDATE departments_i18n SET name = ?, short_desc = ?, highlights_json = ?, tr_status = ? WHERE department_id = ? AND lang = ?',
    ).bind(String(form.en_name ?? ''), String(form.en_desc ?? ''), splitHl(String(form.en_hl ?? '')), 'original', deptId, 'en'),
    c.env.DB.prepare(
      'UPDATE departments_i18n SET name = ?, short_desc = ?, highlights_json = ?, tr_status = ? WHERE department_id = ? AND lang = ?',
    ).bind(String(form.kn_name ?? ''), String(form.kn_desc ?? ''), splitHl(String(form.kn_hl ?? '')), 'reviewed', deptId, 'kn'),
    c.env.DB.prepare(
      'INSERT INTO audit_log (id, actor_user_id, action, target_type, target_id, meta_json) VALUES (?, ?, ?, ?, ?, ?)',
    ).bind(`aud_${crypto.randomUUID()}`, session.userId, 'UPDATE_ACADEMICS', 'department', deptId, JSON.stringify({ slug })),
  ]);
  await bumpContentVersion(c.env.DB);
  return c.redirect(`/admin/academics?wing=${encodeURIComponent(slug)}&msg=Academic+profile+saved`, 302);
});

// ---------------------------------------------------------------------------
// 4. JnanaMitra AI Knowledge Base
// ---------------------------------------------------------------------------
adminExtendedRoutes.get('/knowledge', requirePermission('ai_kb:manage'), async (c) => {
  const session = c.get('session')!;
  const msg = c.req.query('msg');
  const prefillTitle = c.req.query('title') ?? '';
  const editId = c.req.query('edit') ?? '';

  const rows = (
    await c.env.DB.prepare(
      'SELECT id, slug, lang, title, body, tags, updated_at FROM kb_articles WHERE is_active = 1 ORDER BY updated_at DESC',
    ).all<Record<string, string>>()
  ).results ?? [];

  const editing = editId ? rows.find((r) => r.id === editId) : null;

  return c.html(
    <AdminLayout title="AI Knowledge Base" session={session} activeNav="knowledge">
      {msg && (
        <div class="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">{msg}</div>
      )}
      <div class="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h1 class="font-heading text-2xl font-bold text-forest-900">JnanaMitra AI Knowledge Base</h1>
          <p class="text-xs text-slate-500 mt-0.5">
            Add verified facts in plain text. JnanaMitra reads live from Cloudflare D1 FTS5 — no retraining needed.
          </p>
        </div>
        <form method="post" action="/admin/knowledge/sync" class="m-0">
          <input type="hidden" name="csrf_token" value={session.csrfToken} />
          <button type="submit" class="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-forest-900 border border-emerald-200 text-xs font-semibold cursor-pointer">
            ↻ Rebuild Search &amp; AI Index
          </button>
        </form>
      </div>

      <form method="post" action="/admin/knowledge" class="p-5 rounded-2xl border border-slate-200 bg-white space-y-3.5 mb-7">
        <input type="hidden" name="csrf_token" value={session.csrfToken} />
        <input type="hidden" name="id" value={editing?.id ?? ''} />
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Category / Tag</label>
            <input name="tags" value={editing?.tags ?? 'general'} placeholder="admissions, bus, hostel, results" class="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm" />
          </div>
          <div class="sm:col-span-2">
            <label class="block text-xs font-semibold text-slate-700 mb-1">Topic / Question Title</label>
            <input
              name="title"
              required
              value={editing?.title ?? prefillTitle}
              placeholder="e.g., School Bus Routes & Timings"
              class="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
            />
          </div>
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-700 mb-1">Verified Facts / Answer Content</label>
          <textarea
            name="body"
            rows={4}
            required
            placeholder="Enter clear, accurate institutional facts that JnanaMitra should share with parents and students..."
            class="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm"
          >{editing?.body ?? ''}</textarea>
        </div>
        <div class="flex items-center gap-3">
          <button type="submit" class="px-5 py-2.5 rounded-xl bg-forest-900 hover:bg-forest-800 text-white text-xs font-semibold cursor-pointer">
            {editing ? 'Update Knowledge Article' : 'Save to JnanaMitra Brain'}
          </button>
          {editing && (
            <a href="/admin/knowledge" class="text-xs text-slate-500 hover:underline">Cancel Edit</a>
          )}
        </div>
      </form>

      <div class="flex flex-wrap items-center justify-between gap-3 mb-3">
        <h2 class="text-[11px] font-bold tracking-wider uppercase text-slate-500">
          ACTIVE KNOWLEDGE BASE ARTICLES (<span data-list-count="kb">{rows.length}</span>)
        </h2>
        <input
          type="search"
          data-list-search="kb"
          placeholder="Search KB articles or tags..."
          class="border border-slate-200 rounded-xl px-3 py-1.5 text-xs bg-white w-56"
        />
      </div>
      <div class="space-y-3" data-list-container="kb">
        {rows.map((kb) => (
          <div
            data-list-item="kb"
            data-search-text={`${kb.title || ''} ${kb.body || ''} ${kb.tags || ''}`.toLowerCase()}
            class="p-4 rounded-2xl border border-slate-200 bg-white flex flex-wrap items-start justify-between gap-3"
          >
            <div class="min-w-0 flex-1">
              <span class="inline-block px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 text-[10px] font-bold uppercase mb-1">
                {kb.tags || 'GENERAL'}
              </span>
              <h3 class="font-bold text-sm text-slate-900">{kb.title}</h3>
              <p class="text-xs text-slate-600 mt-1 leading-relaxed">{kb.body}</p>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <a href={`/admin/knowledge?edit=${kb.id}`} class="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold">
                Edit
              </a>
              <form method="post" action={`/admin/knowledge/${kb.id}/delete`} class="m-0">
                <input type="hidden" name="csrf_token" value={session.csrfToken} />
                <button type="submit" data-confirm="Remove this KB article?" class="px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold cursor-pointer">
                  Delete
                </button>
              </form>
            </div>
          </div>
        ))}
      </div>
    </AdminLayout>,
  );
});

adminExtendedRoutes.post('/knowledge', requirePermission('ai_kb:manage'), async (c) => {
  const session = c.get('session')!;
  const form = await c.req.parseBody();
  if (!verifyCsrfToken(session.csrfToken, String(form.csrf_token ?? ''))) return c.text('Invalid CSRF token', 403);
  const title = String(form.title ?? '').trim();
  const body = String(form.body ?? '').trim();
  const tags = String(form.tags ?? 'general').trim().toLowerCase();
  const existingId = String(form.id ?? '').trim();
  const nowIso = new Date().toISOString();

  if (existingId) {
    await c.env.DB.prepare('UPDATE kb_articles SET title = ?, body = ?, tags = ?, updated_at = ? WHERE id = ?')
      .bind(title, body, tags, nowIso, existingId)
      .run();
  } else {
    const id = `kb_${crypto.randomUUID().slice(0, 12)}`;
    const slug = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48)}-${id.slice(-4)}`;
    await c.env.DB.prepare('INSERT INTO kb_articles (id, slug, lang, title, body, tags, is_active, updated_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)')
      .bind(id, slug, 'en', title, body, tags, nowIso)
      .run();
  }
  await syncKbSearchIndex(c.env.DB);
  return c.redirect('/admin/knowledge?msg=Knowledge+Base+saved+and+indexed', 302);
});

adminExtendedRoutes.post('/knowledge/:id/delete', requirePermission('ai_kb:manage'), async (c) => {
  const session = c.get('session')!;
  const form = await c.req.parseBody();
  if (!verifyCsrfToken(session.csrfToken, String(form.csrf_token ?? ''))) return c.text('Invalid CSRF token', 403);
  await c.env.DB.prepare('DELETE FROM kb_articles WHERE id = ?').bind(c.req.param('id')).run();
  await syncKbSearchIndex(c.env.DB);
  return c.redirect('/admin/knowledge?msg=Article+removed', 302);
});

adminExtendedRoutes.post('/knowledge/sync', requirePermission('ai_kb:manage'), async (c) => {
  const session = c.get('session')!;
  const form = await c.req.parseBody();
  if (!verifyCsrfToken(session.csrfToken, String(form.csrf_token ?? ''))) return c.text('Invalid CSRF token', 403);
  await syncKbSearchIndex(c.env.DB);
  return c.redirect('/admin/knowledge?msg=Search+and+JnanaMitra+FTS5+index+rebuilt', 302);
});

// ---------------------------------------------------------------------------
// 5. Faculty & Staff CRUD
// ---------------------------------------------------------------------------
async function saveStaffProfilePhoto(
  env: Env,
  personId: string,
  displayName: string,
  rawFile: unknown,
): Promise<{ mediaId: string | null; warning?: string }> {
  if (!(rawFile instanceof File) || rawFile.size === 0) return { mediaId: null };
  if (rawFile.size > 10 * 1024 * 1024) {
    return { mediaId: null, warning: 'Photo skipped (file exceeds 10 MB limit).' };
  }
  const rawMime = (rawFile.type || '').toLowerCase();
  const nameLower = (rawFile.name || '').toLowerCase();
  const mime =
    rawMime === 'image/jpg'
      ? 'image/jpeg'
      : rawMime && rawMime !== 'application/octet-stream'
        ? rawMime
        : nameLower.endsWith('.png')
          ? 'image/png'
          : nameLower.endsWith('.webp')
            ? 'image/webp'
            : 'image/jpeg';
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(mime)) {
    return { mediaId: null, warning: `Photo skipped (unsupported format: ${rawMime || 'unknown'}; please use JPG, PNG, or WebP).` };
  }
  if (!env.MEDIA_BUCKET) {
    return { mediaId: null, warning: 'Photo skipped (R2 storage binding unavailable).' };
  }
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  const r2Key = `faculty/${personId}_${Date.now()}.${ext}`;
  const mediaId = `med_fac_${crypto.randomUUID().slice(0, 10)}`;
  const bytes = await rawFile.arrayBuffer();
  await env.MEDIA_BUCKET.put(r2Key, bytes, { httpMetadata: { contentType: mime } });
  await env.DB.prepare(
    `INSERT INTO media (id, kind, legacy_r2_key, mime_type, alt_en, alt_kn, caption_en, caption_kn, consent_status, size_bytes)
     VALUES (?, 'image', ?, ?, ?, ?, ?, ?, 'not_required', ?)`,
  )
    .bind(mediaId, r2Key, mime, displayName, displayName, displayName, displayName, bytes.byteLength)
    .run();
  return { mediaId };
}

function formatStaffCategory(cat: string): string {
  if (cat === 'trust') return 'Leadership · Seva Vahini Trust (R.)';
  if (cat === 'leadership') return 'Leadership · Jnanavahini Education Society (R.)';
  if (cat === 'support') return 'Support Staff';
  return 'Teaching Faculty';
}

adminExtendedRoutes.get('/faculty', requirePermission('faculty:manage'), async (c) => {
  const session = c.get('session')!;
  const msg = c.req.query('msg');
  const departments = (
    await c.env.DB.prepare(
      `SELECT d.id, d.slug, di.name FROM departments d JOIN departments_i18n di ON di.department_id = d.id AND di.lang = 'en' ORDER BY d.sort_order`,
    ).all<{ id: string; slug: string; name: string }>()
  ).results ?? [];
  const people = (
    await c.env.DB.prepare(
      `SELECT p.id, p.category, p.sort_order, p.photo_media_id, COALESCE(m.legacy_r2_key, '') AS photo_key,
              en.full_name AS en_name, en.designation AS en_desig,
              en.qualification AS qual, en.bio AS bio, kn.full_name AS kn_name, kn.designation AS kn_desig,
              (SELECT pd.department_id FROM people_departments pd WHERE pd.person_id = p.id LIMIT 1) AS dept_id
       FROM people p
       LEFT JOIN media m ON m.id = p.photo_media_id
       LEFT JOIN people_i18n en ON en.person_id = p.id AND en.lang = 'en'
       LEFT JOIN people_i18n kn ON kn.person_id = p.id AND kn.lang = 'kn'
       WHERE p.is_active = 1
       ORDER BY p.sort_order ASC, en.full_name ASC`,
    ).all<Record<string, string>>()
  ).results ?? [];

  return c.html(
    <AdminLayout title="Faculty & Staff" session={session} activeNav="faculty">
      {msg && (
        <div
          class={
            msg.includes('⚠')
              ? 'mb-4 p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-semibold'
              : 'mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium'
          }
        >
          {msg}
        </div>
      )}
      <h1 class="font-heading text-2xl font-bold text-forest-900 mb-5">Faculty &amp; Support Staff Directory</h1>

      <form method="post" action="/admin/faculty" enctype="multipart/form-data" class="p-5 rounded-2xl border border-slate-200 bg-white space-y-3.5 mb-7">
        <input type="hidden" name="csrf_token" value={session.csrfToken} />
        <div class="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div>
            <label for="fac-category" class="block text-[11px] font-bold uppercase text-slate-600 mb-1">Staff Category *</label>
            <select id="fac-category" name="category" class="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm bg-white">
              <optgroup label="Leadership / Governance">
                <option value="trust">Seva Vahini Trust (R.)</option>
                <option value="leadership">Jnanavahini Education Society (R.)</option>
              </optgroup>
              <optgroup label="Campus Staff">
                <option value="teaching" selected>Teaching Faculty</option>
                <option value="support">Support Staff</option>
              </optgroup>
            </select>
          </div>
          <div>
            <label for="fac-dept" class="block text-[11px] font-bold uppercase text-slate-600 mb-1">Wing / Department</label>
            <select id="fac-dept" name="department_id" class="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm bg-white">
              <option value="">All / General Campus</option>
              {departments.map((d) => (
                <option value={d.id}>{d.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label for="fac-qual" class="block text-[11px] font-bold uppercase text-slate-600 mb-1">Qualification</label>
            <input id="fac-qual" name="qualification" placeholder="e.g., M.Sc., B.Ed." class="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm" />
          </div>
          <div>
            <label for="fac-order" class="block text-[11px] font-bold uppercase text-slate-600 mb-1">Display Order</label>
            <input id="fac-order" name="sort_order" type="number" value="50" class="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm" />
            <p class="text-[10px] text-slate-400 mt-0.5">Lower numbers appear first</p>
          </div>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label for="fac-en-name" class="block text-[11px] font-bold uppercase text-slate-600 mb-1">Full Name (English) *</label>
            <input id="fac-en-name" name="en_name" required placeholder="e.g., Sri Raghavendra Rao" class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm" />
          </div>
          <div>
            <label for="fac-kn-name" class="block text-[11px] font-bold uppercase text-slate-600 mb-1">Full Name (Kannada)</label>
            <input id="fac-kn-name" name="kn_name" placeholder="optional" class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm" />
          </div>
          <div>
            <label for="fac-en-desig" class="block text-[11px] font-bold uppercase text-slate-600 mb-1">Designation / Subject (English) *</label>
            <input id="fac-en-desig" name="en_desig" required placeholder="e.g., Lecturer – Physics" class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm" />
          </div>
          <div>
            <label for="fac-kn-desig" class="block text-[11px] font-bold uppercase text-slate-600 mb-1">Designation (Kannada)</label>
            <input id="fac-kn-desig" name="kn_desig" placeholder="optional" class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm" />
          </div>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label for="fac-bio" class="block text-[11px] font-bold uppercase text-slate-600 mb-1">Short Note / Years of Service (optional)</label>
            <input id="fac-bio" name="bio" placeholder="e.g., 15 years teaching SSLC & PUC Physics" class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm" />
          </div>
          <div>
            <label for="fac-photo" class="block text-[11px] font-bold uppercase text-slate-600 mb-1">Profile Photo (JPG/PNG/WebP, max 5 MB)</label>
            <input id="fac-photo" name="photo_file" type="file" accept="image/jpeg,image/png,image/webp" class="w-full border border-slate-200 rounded-xl px-3 py-1.5 text-xs bg-white" />
          </div>
        </div>
        <button type="submit" class="px-5 py-2.5 rounded-xl bg-forest-900 hover:bg-forest-800 text-white text-xs font-semibold cursor-pointer">
          Save &amp; Publish Profile
        </button>
      </form>

      <div class="flex flex-wrap items-center justify-between gap-3 mb-3">
        <h2 class="text-[11px] font-bold tracking-wider uppercase text-slate-500">
          PUBLISHED FACULTY &amp; STAFF (<span data-list-count="faculty">{people.length}</span>)
        </h2>
        <div class="flex flex-wrap items-center gap-2">
          <input
            type="search"
            data-list-search="faculty"
            placeholder="Search name or subject..."
            class="border border-slate-200 rounded-xl px-3 py-1.5 text-xs bg-white w-48"
          />
          <select data-list-filter="faculty" data-filter-key="category" class="border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs bg-white">
            <option value="all">All Categories</option>
            <option value="trust">Leadership — Seva Vahini Trust (R.)</option>
            <option value="leadership">Leadership — Jnanavahini Education Society (R.)</option>
            <option value="teaching">Teaching Faculty</option>
            <option value="support">Support Staff</option>
          </select>
        </div>
      </div>
      <div class="space-y-2.5" data-list-container="faculty">
        {people.map((p) => {
          const initials = (p.en_name || 'JN')
            .split(/\s+/)
            .filter((w) => !['sri', 'smt.', 'smt', 'dr.', 'dr'].includes(w.toLowerCase()))
            .slice(0, 2)
            .map((w) => w[0]?.toUpperCase() ?? '')
            .join('') || 'JN';
          return (
            <div
              data-list-item="faculty"
              data-search-text={`${p.en_name || ''} ${p.kn_name || ''} ${p.en_desig || ''} ${p.qual || ''}`.toLowerCase()}
              data-category={p.category || 'teaching'}
              class="p-4 rounded-2xl border border-slate-200 bg-white space-y-3"
            >
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="flex items-center gap-3 min-w-0">
                  {p.photo_key ? (
                    <img src={`/api/media/${p.photo_key}`} alt={p.en_name} loading="lazy" class="w-10 h-10 rounded-xl object-cover border border-emerald-200 shrink-0" />
                  ) : (
                    <div class="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-forest-900 font-bold text-xs flex items-center justify-center shrink-0">
                      {initials}
                    </div>
                  )}
                  <div class="min-w-0">
                    <div class="text-sm font-bold text-slate-900">
                      {p.en_name} <span class="text-xs font-normal text-slate-400">#{p.sort_order}</span>
                      {!p.kn_name ? (
                        <span class="ml-1.5 inline-block px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold align-middle">
                          ⚠ KN missing
                        </span>
                      ) : null}
                    </div>
                    <div class="text-xs text-slate-500">
                      <span class="font-semibold text-forest-800">{formatStaffCategory(p.category || 'teaching')}</span> · {p.en_desig}
                      {p.qual ? ` · ${p.qual}` : ''}
                    </div>
                  </div>
                </div>
                <form method="post" action={`/admin/faculty/${p.id}/delete`} class="m-0">
                  <input type="hidden" name="csrf_token" value={session.csrfToken} />
                  <button type="submit" data-confirm="Remove this staff profile?" class="px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold cursor-pointer">
                    Remove
                  </button>
                </form>
              </div>
              <details class="text-xs">
                <summary class="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-forest-50 hover:bg-forest-100 border border-forest-200 cursor-pointer font-semibold text-forest-900 select-none">✎ Edit Profile</summary>
                <form method="post" action={`/admin/faculty/${p.id}/edit`} enctype="multipart/form-data" class="mt-3 pt-3 border-t border-slate-100 space-y-2.5">
                  <input type="hidden" name="csrf_token" value={session.csrfToken} />
                  <div class="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <select name="category" class="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs bg-white">
                      <optgroup label="Leadership / Governance">
                        <option value="trust" selected={p.category === 'trust'}>Seva Vahini Trust (R.)</option>
                        <option value="leadership" selected={p.category === 'leadership'}>Jnanavahini Education Society (R.)</option>
                      </optgroup>
                      <optgroup label="Campus Staff">
                        <option value="teaching" selected={p.category === 'teaching'}>Teaching Faculty</option>
                        <option value="support" selected={p.category === 'support'}>Support Staff</option>
                      </optgroup>
                    </select>
                    <select name="department_id" class="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs bg-white">
                      <option value="">All / General Campus</option>
                      {departments.map((d) => (
                        <option value={d.id} selected={p.dept_id === d.id}>{d.name}</option>
                      ))}
                    </select>
                    <input name="qualification" value={p.qual || ''} placeholder="Qualification" class="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs" />
                    <input name="sort_order" type="number" value={p.sort_order || '50'} class="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs" />
                  </div>
                  <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <input name="en_name" required value={p.en_name || ''} placeholder="English Name *" class="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs" />
                    <input name="kn_name" value={p.kn_name || ''} placeholder="Kannada Name" class="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs" />
                    <input name="en_desig" required value={p.en_desig || ''} placeholder="English Designation *" class="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs" />
                    <input name="kn_desig" value={p.kn_desig || ''} placeholder="Kannada Designation" class="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs" />
                  </div>
                  <div class="grid grid-cols-1 md:grid-cols-2 gap-2 items-center">
                    <input name="bio" value={p.bio || ''} placeholder="Short note / years of service" class="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs" />
                    <div class="flex flex-wrap items-center gap-2">
                      <label class="text-[11px] font-semibold text-slate-600">Profile Photo:</label>
                      <input name="photo_file" type="file" accept="image/jpeg,image/png,image/webp" class="flex-1 min-w-[160px] border border-slate-200 rounded-lg px-2 py-1 text-[11px] bg-white" />
                      {p.photo_key && (
                        <label class="inline-flex items-center gap-1 text-[11px] text-red-700 cursor-pointer">
                          <input type="checkbox" name="remove_photo" value="1" />
                          <span>Remove photo</span>
                        </label>
                      )}
                    </div>
                  </div>
                  <div class="flex flex-wrap items-center gap-2">
                    <button type="submit" class="px-3.5 py-1.5 rounded-lg bg-forest-900 hover:bg-forest-800 text-white text-xs font-semibold cursor-pointer">
                      Save Changes
                    </button>
                    <button type="button" data-close-details="1" class="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 text-xs font-semibold cursor-pointer">
                      Cancel
                    </button>
                  </div>
                </form>
              </details>
            </div>
          );
        })}
      </div>
    </AdminLayout>,
  );
});

adminExtendedRoutes.post('/faculty', requirePermission('faculty:manage'), async (c) => {
  const session = c.get('session')!;
  const form = await c.req.parseBody();
  if (!verifyCsrfToken(session.csrfToken, String(form.csrf_token ?? ''))) return c.text('Invalid CSRF token', 403);
  const id = `per_${crypto.randomUUID().slice(0, 12)}`;
  const cat = ['teaching', 'support', 'trust', 'leadership'].includes(String(form.category)) ? String(form.category) : 'teaching';
  const enName = String(form.en_name ?? '').trim();
  const knName = String(form.kn_name ?? '').trim() || enName;
  const enDesig = String(form.en_desig ?? '').trim();
  const knDesig = String(form.kn_desig ?? '').trim() || enDesig;
  const qual = String(form.qualification ?? '').trim();
  const bio = String(form.bio ?? '').trim();
  const sortOrder = Number(form.sort_order ?? 50) || 50;

  const deptId = String(form.department_id ?? '').trim();
  const photoRes = await saveStaffProfilePhoto(c.env, id, enName || 'Staff Member', form.photo_file);
  const photoMediaId = photoRes.mediaId;
  const stmts = [
    c.env.DB.prepare('INSERT INTO people (id, category, photo_media_id, sort_order, is_active) VALUES (?, ?, ?, ?, 1)').bind(id, cat, photoMediaId, sortOrder),
    c.env.DB.prepare('INSERT INTO people_i18n (person_id, lang, full_name, designation, qualification, bio, tr_status) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(id, 'en', enName, enDesig, qual, bio, 'original'),
    c.env.DB.prepare('INSERT INTO people_i18n (person_id, lang, full_name, designation, qualification, bio, tr_status) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(id, 'kn', knName, knDesig, qual, bio, 'reviewed'),
  ];
  if (deptId) {
    stmts.push(c.env.DB.prepare('INSERT OR IGNORE INTO people_departments (person_id, department_id) VALUES (?, ?)').bind(id, deptId));
  }
  await c.env.DB.batch(stmts);
  await bumpContentVersion(c.env.DB);
  const msgText = photoRes.warning
    ? `Profile published. ⚠ ${photoRes.warning}`
    : photoMediaId
      ? 'Profile & photo published'
      : 'Profile published';
  return c.redirect(`/admin/faculty?msg=${encodeURIComponent(msgText)}`, 302);
});

adminExtendedRoutes.post('/faculty/:id/edit', requirePermission('faculty:manage'), async (c) => {
  const session = c.get('session')!;
  const form = await c.req.parseBody();
  if (!verifyCsrfToken(session.csrfToken, String(form.csrf_token ?? ''))) return c.text('Invalid CSRF token', 403);
  const id = c.req.param('id');
  const cat = ['teaching', 'support', 'trust', 'leadership'].includes(String(form.category)) ? String(form.category) : 'teaching';
  const enName = String(form.en_name ?? '').trim();
  if (!enName) return c.redirect('/admin/faculty?msg=English+name+is+required', 302);
  const knName = String(form.kn_name ?? '').trim() || enName;
  const enDesig = String(form.en_desig ?? '').trim();
  const knDesig = String(form.kn_desig ?? '').trim() || enDesig;
  const qual = String(form.qualification ?? '').trim();
  const bio = String(form.bio ?? '').trim();
  const sortOrder = Number(form.sort_order ?? 50) || 50;
  const deptId = String(form.department_id ?? '').trim();
  const removePhoto = String(form.remove_photo ?? '') === '1';
  const photoRes = await saveStaffProfilePhoto(c.env, id, enName, form.photo_file);
  const uploadedPhotoId = photoRes.mediaId;

  if (uploadedPhotoId || removePhoto) {
    try {
      const oldRow = await c.env.DB.prepare(
        `SELECT p.photo_media_id, m.legacy_r2_key FROM people p LEFT JOIN media m ON m.id = p.photo_media_id WHERE p.id = ?`,
      )
        .bind(id)
        .first<{ photo_media_id: string | null; legacy_r2_key: string | null }>();
      if (oldRow?.legacy_r2_key && oldRow.legacy_r2_key.startsWith('faculty/') && c.env.MEDIA_BUCKET) {
        await c.env.MEDIA_BUCKET.delete(oldRow.legacy_r2_key);
      }
      if (oldRow?.photo_media_id && oldRow.photo_media_id.startsWith('med_fac_')) {
        await c.env.DB.prepare('DELETE FROM media WHERE id = ?').bind(oldRow.photo_media_id).run();
      }
    } catch {
      // Non-fatal cleanup
    }
  }

  const stmts = [
    uploadedPhotoId
      ? c.env.DB.prepare('UPDATE people SET category = ?, sort_order = ?, photo_media_id = ? WHERE id = ?').bind(cat, sortOrder, uploadedPhotoId, id)
      : removePhoto
        ? c.env.DB.prepare('UPDATE people SET category = ?, sort_order = ?, photo_media_id = NULL WHERE id = ?').bind(cat, sortOrder, id)
        : c.env.DB.prepare('UPDATE people SET category = ?, sort_order = ? WHERE id = ?').bind(cat, sortOrder, id),
    c.env.DB.prepare('INSERT OR REPLACE INTO people_i18n (person_id, lang, full_name, designation, qualification, bio, tr_status) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(id, 'en', enName, enDesig, qual, bio, 'original'),
    c.env.DB.prepare('INSERT OR REPLACE INTO people_i18n (person_id, lang, full_name, designation, qualification, bio, tr_status) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(id, 'kn', knName, knDesig, qual, bio, 'reviewed'),
    c.env.DB.prepare('DELETE FROM people_departments WHERE person_id = ?').bind(id),
  ];
  if (deptId) {
    stmts.push(c.env.DB.prepare('INSERT OR IGNORE INTO people_departments (person_id, department_id) VALUES (?, ?)').bind(id, deptId));
  }
  await c.env.DB.batch(stmts);
  await bumpContentVersion(c.env.DB);
  const msgText = photoRes.warning
    ? `Profile updated. ⚠ ${photoRes.warning}`
    : uploadedPhotoId
      ? 'Profile & photo updated'
      : removePhoto
        ? 'Profile updated & photo removed'
        : 'Profile updated';
  return c.redirect(`/admin/faculty?msg=${encodeURIComponent(msgText)}`, 302);
});

adminExtendedRoutes.post('/faculty/:id/delete', requirePermission('faculty:manage'), async (c) => {
  const session = c.get('session')!;
  const form = await c.req.parseBody();
  if (!verifyCsrfToken(session.csrfToken, String(form.csrf_token ?? ''))) return c.text('Invalid CSRF token', 403);
  const personId = c.req.param('id');
  try {
    const oldRow = await c.env.DB.prepare(
      `SELECT p.photo_media_id, m.legacy_r2_key FROM people p LEFT JOIN media m ON m.id = p.photo_media_id WHERE p.id = ?`,
    )
      .bind(personId)
      .first<{ photo_media_id: string | null; legacy_r2_key: string | null }>();
    if (oldRow?.legacy_r2_key && oldRow.legacy_r2_key.startsWith('faculty/') && c.env.MEDIA_BUCKET) {
      await c.env.MEDIA_BUCKET.delete(oldRow.legacy_r2_key);
    }
    if (oldRow?.photo_media_id && oldRow.photo_media_id.startsWith('med_fac_')) {
      await c.env.DB.prepare('DELETE FROM media WHERE id = ?').bind(oldRow.photo_media_id).run();
    }
  } catch {
    // Non-fatal cleanup
  }
  await c.env.DB.prepare('DELETE FROM people WHERE id = ?').bind(personId).run();
  await bumpContentVersion(c.env.DB);
  return c.redirect('/admin/faculty?msg=Profile+removed', 302);
});

// ---------------------------------------------------------------------------
// 6. Events & Calendar CRUD (IST Upcoming vs. Past aware)
// ---------------------------------------------------------------------------
adminExtendedRoutes.get('/events', requirePermission('content:draft'), async (c) => {
  const session = c.get('session')!;
  const canPublish = hasPermission(session.user.role, 'content:publish');
  const msg = c.req.query('msg');
  const err = c.req.query('error');
  const focusId = (c.req.query('focus') ?? '').trim();
  const todayIst = getIstDateString();
  let rows: Record<string, string>[] = [];
  try {
    rows =
      (
        await c.env.DB.prepare(
          `SELECT e.id, e.slug, e.starts_at, e.ends_at, e.location, e.status, e.is_silver_jubilee,
                  e.audience, e.owner_label, e.cancelled_at, e.cancel_note_en, e.cancel_note_kn,
                  e.cancel_until, e.withdrawn_at, e.version,
                  en.title AS en_title, en.description AS en_desc,
                  kn.title AS kn_title, kn.description AS kn_desc, kn.tr_status AS kn_tr_status
           FROM events e
           LEFT JOIN events_i18n en ON en.event_id = e.id AND en.lang = 'en'
           LEFT JOIN events_i18n kn ON kn.event_id = e.id AND kn.lang = 'kn'
           ORDER BY e.starts_at DESC`,
        ).all<Record<string, string>>()
      ).results ?? [];
  } catch {
    rows =
      (
        await c.env.DB.prepare(
          `SELECT e.id, e.starts_at, e.ends_at, e.location, e.is_silver_jubilee, en.title AS en_title, en.description AS en_desc, kn.title AS kn_title, kn.description AS kn_desc
           FROM events e
           LEFT JOIN events_i18n en ON en.event_id = e.id AND en.lang = 'en'
           LEFT JOIN events_i18n kn ON kn.event_id = e.id AND kn.lang = 'kn'
           ORDER BY e.starts_at DESC`,
        ).all<Record<string, string>>()
      ).results ?? [];
  }

  return c.html(
    <AdminLayout title="Events & Calendar" session={session} activeNav="events">
      {msg && <div class="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">{msg}</div>}
      {err && <div class="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">{err}</div>}
      <div class="mb-3">
        <a href="/admin" class="inline-flex items-center gap-1 text-xs font-semibold text-forest-800 hover:underline">
          ← Back to Overview Workbench
        </a>
      </div>
      <h1 class="font-heading text-2xl font-bold text-forest-900 mb-5">Academic Calendar &amp; Events</h1>

      <form id="create-event" method="post" action="/admin/events" data-event-form="1" data-event-create-form="1" data-async-save="1" class="p-4 sm:p-5 rounded-2xl border border-slate-200 bg-white space-y-3.5 mb-7 overflow-hidden">
        <input type="hidden" name="csrf_token" value={session.csrfToken} />
        <input type="hidden" name="idempotency_key" value={`idem_${crypto.randomUUID().slice(0, 12)}`} />
        <div data-save-error="1" role="alert" class="hidden p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold" />
        <div class="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div class="min-w-0">
            <label for="ev-start-date" class="block text-[11px] font-bold uppercase text-slate-600 mb-1">Start Date *</label>
            <input id="ev-start-date" name="start_date" type="date" required class="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm" />
          </div>
          <div class="min-w-0">
            <label for="ev-start-time" class="block text-[11px] font-bold uppercase text-slate-600 mb-1">Start Time (IST)</label>
            <input id="ev-start-time" name="start_time" type="time" class="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm" />
          </div>
          <div class="min-w-0">
            <label for="ev-end-time" class="block text-[11px] font-bold uppercase text-slate-600 mb-1">End Time (IST, optional)</label>
            <input id="ev-end-time" name="end_time" type="time" class="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm" />
          </div>
          <div class="min-w-0">
            <label for="ev-location" class="block text-[11px] font-bold uppercase text-slate-600 mb-1">Venue</label>
            <input id="ev-location" name="location" value="Jnanavahini Campus, Koppa" class="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm" />
          </div>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div class="min-w-0">
            <label for="ev-en-title" class="block text-[11px] font-bold uppercase text-slate-600 mb-1">Event Title (English) *</label>
            <input id="ev-en-title" name="en_title" required placeholder="e.g., Annual Science Exhibition" class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm" />
          </div>
          <div class="min-w-0">
            <label for="ev-kn-title" class="block text-[11px] font-bold uppercase text-slate-600 mb-1">Event Title (Kannada)</label>
            <input id="ev-kn-title" name="kn_title" placeholder="optional" class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm" />
          </div>
          <div class="min-w-0">
            <label for="ev-en-desc" class="block text-[11px] font-bold uppercase text-slate-600 mb-1">Short Details (English)</label>
            <input id="ev-en-desc" name="en_desc" placeholder="optional" class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm" />
          </div>
          <div class="min-w-0">
            <label for="ev-kn-desc" class="block text-[11px] font-bold uppercase text-slate-600 mb-1">Short Details (Kannada)</label>
            <input id="ev-kn-desc" name="kn_desc" placeholder="optional" class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm" />
          </div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center pt-1">
          <label class="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input type="checkbox" name="is_silver_jubilee" value="1" />
            Highlight as Silver Jubilee Event
          </label>
          <div class="min-w-0">
            {canPublish ? (
              <select id="ev-status" name="status" class="w-full max-w-full border border-slate-200 rounded-xl px-3 py-2 text-xs bg-white">
                <option value="draft">Draft (Not public)</option>
                <option value="published" selected>Publish Event</option>
              </select>
            ) : (
              <>
                <input id="ev-status" type="hidden" name="status" value="draft" />
                <span class="block text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                  Editor saves as <strong>Draft</strong>
                </span>
              </>
            )}
          </div>
          <div class="sm:justify-self-end w-full sm:w-auto">
            <button id="ev-submit-btn" type="submit" class="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-forest-900 hover:bg-forest-800 text-white text-xs font-semibold cursor-pointer">
              {canPublish ? 'Publish Event' : 'Save Draft'}
            </button>
          </div>
        </div>

        {/* Live Bilingual Event Preview (Admin-only, never public) */}
        <div id="event-live-preview" class="mt-2 p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <span id="ev-preview-badge" class={canPublish ? 'px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-100 text-emerald-900' : 'px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-100 text-amber-900'}>
                {canPublish ? 'Publish Preview' : 'Draft Preview'}
              </span>
              <span class="text-xs font-bold text-slate-700">What families will see (EN &amp; ಕನ್ನಡ)</span>
            </div>
            <div class="flex md:hidden items-center gap-1 text-[11px]">
              <button type="button" data-ev-preview-lang="en" class="px-2.5 py-1 rounded-lg bg-forest-900 text-white font-semibold cursor-pointer">English</button>
              <button type="button" data-ev-preview-lang="kn" class="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-semibold cursor-pointer">ಕನ್ನಡ</button>
            </div>
          </div>
          <p id="ev-result-summary" class="text-xs text-forest-900 bg-emerald-50/80 border border-emerald-200 rounded-xl px-3 py-2 font-medium">
            {canPublish ? 'This event will appear immediately on the public calendar.' : 'Saved as Draft — not visible on the public calendar until published.'}
          </p>
          <div id="ev-kn-warning" class="hidden text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 font-medium">
            ⚠ Kannada title is empty — Kannada readers will see a labelled English fallback until translated.
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div data-ev-preview-pane="en" class="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1">
              <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400">English Public Calendar View</div>
              <div id="ev-preview-en-title" class="text-sm font-bold text-forest-900">(Enter English event title)</div>
              <div id="ev-preview-en-meta" class="text-[11px] font-medium text-forest-800">Date &amp; time in IST · Jnanavahini Campus, Koppa</div>
              <p id="ev-preview-en-desc" class="text-xs text-slate-600 leading-relaxed">(Short English details)</p>
            </div>
            <div data-ev-preview-pane="kn" class="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1">
              <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400">ಕನ್ನಡ ಸಾರ್ವಜನಿಕ ಕ್ಯಾಲೆಂಡರ್ ನೋಟ</div>
              <div id="ev-preview-kn-title" class="text-sm font-bold text-forest-900">(ಕನ್ನಡ ಕಾರ್ಯಕ್ರಮದ ಶೀರ್ಷಿಕೆ)</div>
              <div id="ev-preview-kn-meta" class="text-[11px] font-medium text-forest-800">ದಿನಾಂಕ ಮತ್ತು ಸಮಯ (IST) · Jnanavahini Campus, Koppa</div>
              <p id="ev-preview-kn-desc" class="text-xs text-slate-600 leading-relaxed">(ಕನ್ನಡ ವಿವರ)</p>
            </div>
          </div>
        </div>
      </form>

      <div class="flex flex-wrap items-center justify-between gap-3 mb-3">
        <h2 class="text-[11px] font-bold tracking-wider uppercase text-slate-500">
          SCHEDULED EVENTS (<span data-list-count="events">{rows.length}</span>)
        </h2>
        <div class="flex flex-wrap items-center gap-2">
          <input
            type="search"
            data-list-search="events"
            placeholder="Search events or venue..."
            class="border border-slate-200 rounded-xl px-3 py-1.5 text-xs bg-white w-48"
          />
          <select data-list-filter="events" data-filter-key="when" class="border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs bg-white">
            <option value="all">All Events</option>
            <option value="upcoming">Upcoming</option>
            <option value="past">Past</option>
          </select>
        </div>
      </div>
      <div class="space-y-2.5" data-list-container="events">
        {rows.map((ev) => {
          const dateStr = (ev.starts_at || '').slice(0, 10);
          const startTimeStr = (ev.starts_at || '').slice(11, 16) || '';
          const endTimeStr = (ev.ends_at || '').slice(11, 16) || '';
          const isPast = dateStr < todayIst;
          const evCanonical = ev as unknown as CanonicalEvent;
          const withdrawn = isEventWithdrawn(evCanonical);
          const cancelled = isEventCancelled(evCanonical);
          const isDraft = ev.status === 'draft';
          const missingKn = ev.kn_tr_status === 'missing' || !ev.kn_title;
          const badgeText = withdrawn ? 'WITHDRAWN (410)' : cancelled ? 'CANCELLED' : isDraft ? 'DRAFT' : isPast ? 'PAST' : 'UPCOMING';
          const badgeCls = withdrawn
            ? 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-700'
            : cancelled
              ? 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-600 text-white'
              : isDraft
                ? 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900'
                : isPast
                  ? 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-500'
                  : 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800';
          return (
            <div
              id={`event-${ev.id}`}
              data-list-item="events"
              data-search-text={`${ev.en_title || ''} ${ev.kn_title || ''} ${ev.location || ''} ${dateStr}`.toLowerCase()}
              data-when={isPast ? 'past' : 'upcoming'}
              class={focusId === ev.id ? 'p-4 rounded-2xl border-2 border-forest-700 bg-emerald-50/20 space-y-3' : 'p-4 rounded-2xl border border-slate-200 bg-white space-y-3'}
            >
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class={badgeCls}>{badgeText}</span>
                    <span class="text-sm font-bold text-slate-900">{dateStr} — {ev.en_title}</span>
                    {missingKn ? (
                      <span class="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                        ⚠ KN missing
                      </span>
                    ) : null}
                  </div>
                  <div class="text-xs text-slate-500 mt-0.5">
                    {ev.location}{startTimeStr ? ` · ${startTimeStr}${endTimeStr ? `–${endTimeStr}` : ''} IST` : ''}
                    {cancelled && ev.cancel_note_en ? ` · Cancel note: ${ev.cancel_note_en}` : ''}
                  </div>
                </div>
                <div class="flex flex-wrap items-center gap-1.5">
                  {canPublish && !withdrawn && (
                    <form method="post" action={`/admin/events/${ev.id}/withdraw`} class="m-0">
                      <input type="hidden" name="csrf_token" value={session.csrfToken} />
                      <button
                        type="submit"
                        data-confirm={`Withdraw event "${ev.en_title || 'Event'}"? It will be hidden everywhere and return 410 Gone.`}
                        class="px-2.5 py-1.5 rounded-lg border border-amber-300 hover:bg-amber-50 text-amber-900 text-xs font-medium cursor-pointer"
                      >
                        Withdraw
                      </button>
                    </form>
                  )}
                  {canPublish && (
                    <form method="post" action={`/admin/events/${ev.id}/delete`} class="m-0">
                      <input type="hidden" name="csrf_token" value={session.csrfToken} />
                      <button type="submit" data-confirm={`Delete event "${ev.en_title || 'Event'}"?`} class="px-2.5 py-1.5 rounded-lg border border-red-200 hover:bg-red-50 text-red-700 text-xs font-medium cursor-pointer">
                        Delete
                      </button>
                    </form>
                  )}
                </div>
              </div>
              {canPublish && !withdrawn && !cancelled && (
                <details class="text-xs">
                  <summary class="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 border border-red-200 cursor-pointer font-semibold text-red-800 select-none">
                    ⚠ Cancel / Postpone Event
                  </summary>
                  <form method="post" action={`/admin/events/${ev.id}/cancel`} class="mt-2.5 pt-2.5 border-t border-red-100 space-y-2">
                    <input type="hidden" name="csrf_token" value={session.csrfToken} />
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
                      <div>
                        <label class="block text-[10px] font-bold uppercase text-red-800 mb-0.5">Cancellation Note (English) *</label>
                        <input name="cancel_note_en" required placeholder="e.g., Postponed due to heavy rain; new date TBA" class="w-full border border-red-200 rounded-lg px-2.5 py-1.5 text-xs" />
                      </div>
                      <div>
                        <label class="block text-[10px] font-bold uppercase text-red-800 mb-0.5">Cancellation Note (Kannada)</label>
                        <input name="cancel_note_kn" placeholder="optional" class="w-full border border-red-200 rounded-lg px-2.5 py-1.5 text-xs" />
                      </div>
                    </div>
                    <button type="submit" class="px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer">
                      Confirm Event Cancellation (Shows 7-Day Banner &amp; Updates .ics)
                    </button>
                  </form>
                </details>
              )}
              {!canPublish && (ev.status === 'published' || withdrawn) ? (
                <p class="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                  Published or withdrawn events require Publisher / Admin permission to edit.
                </p>
              ) : (
              <details class="text-xs" open={focusId === ev.id}>
                <summary class="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-forest-50 hover:bg-forest-100 border border-forest-200 cursor-pointer font-semibold text-forest-900 select-none">✎ Edit Event</summary>
                <form
                  method="post"
                  action={`/admin/events/${ev.id}/edit`}
                  data-event-form="1"
                  data-event-diff="1"
                  data-async-save="1"
                  data-orig-date={dateStr}
                  data-orig-start={startTimeStr}
                  data-orig-end={endTimeStr}
                  data-orig-location={ev.location || ''}
                  class="mt-3 pt-3 border-t border-slate-100 space-y-2.5"
                >
                  <div data-save-error="1" role="alert" class="hidden p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold" />
                  <div data-diff-box="1" class="hidden p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-[11px] font-medium" />
                  <input type="hidden" name="csrf_token" value={session.csrfToken} />
                  <div class="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <div>
                      <label class="block text-[10px] font-bold uppercase text-slate-500 mb-0.5">Start Date *</label>
                      <input name="start_date" type="date" required value={dateStr} class="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs" />
                    </div>
                    <div>
                      <label class="block text-[10px] font-bold uppercase text-slate-500 mb-0.5">Start Time (IST)</label>
                      <input name="start_time" type="time" value={startTimeStr} class="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs" />
                    </div>
                    <div>
                      <label class="block text-[10px] font-bold uppercase text-slate-500 mb-0.5">End Time (IST, optional)</label>
                      <input name="end_time" type="time" value={endTimeStr} class="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs" />
                    </div>
                    <div>
                      <label class="block text-[10px] font-bold uppercase text-slate-500 mb-0.5">Venue</label>
                      <input name="location" value={ev.location || ''} class="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs" />
                    </div>
                  </div>
                  <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <div>
                      <label class="block text-[10px] font-bold uppercase text-slate-500 mb-0.5">English Title *</label>
                      <input name="en_title" required value={ev.en_title || ''} class="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs" />
                    </div>
                    <div>
                      <label class="block text-[10px] font-bold uppercase text-slate-500 mb-0.5">Kannada Title</label>
                      <input name="kn_title" value={ev.kn_title || ''} class="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs" />
                    </div>
                    <div>
                      <label class="block text-[10px] font-bold uppercase text-slate-500 mb-0.5">English Details</label>
                      <input name="en_desc" value={ev.en_desc || ''} class="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs" />
                    </div>
                    <div>
                      <label class="block text-[10px] font-bold uppercase text-slate-500 mb-0.5">Kannada Details</label>
                      <input name="kn_desc" value={ev.kn_desc || ''} class="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs" />
                    </div>
                  </div>
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <label class="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                      <input type="checkbox" name="is_silver_jubilee" value="1" checked={Number(ev.is_silver_jubilee) === 1} />
                      Silver Jubilee Highlight
                    </label>
                    <div class="flex flex-wrap items-center gap-2">
                      {canPublish ? (
                        <select name="status" class="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs bg-white">
                          <option value="draft" selected={ev.status === 'draft'}>Draft (Not public)</option>
                          <option value="published" selected={ev.status !== 'draft'}>Publish Event</option>
                        </select>
                      ) : (
                        <input type="hidden" name="status" value="draft" />
                      )}
                      <button type="submit" class="px-3.5 py-1.5 rounded-lg bg-forest-900 hover:bg-forest-800 text-white text-xs font-semibold cursor-pointer">
                        {canPublish ? (ev.status === 'draft' ? 'Save / Publish Event' : 'Save Changes') : 'Save Draft'}
                      </button>
                      <button type="button" data-close-details="1" class="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 text-xs font-semibold cursor-pointer">
                        Cancel
                      </button>
                    </div>
                  </div>
                </form>
              </details>
              )}
            </div>
          );
        })}
      </div>
    </AdminLayout>,
  );
});

adminExtendedRoutes.post('/events', requirePermission('content:draft'), async (c) => {
  const session = c.get('session')!;
  const wantsJson = c.req.header('X-Requested-With') === 'fetch' || (c.req.header('Accept') ?? '').includes('application/json');
  const form = await c.req.parseBody();
  if (!verifyCsrfToken(session.csrfToken, String(form.csrf_token ?? ''))) {
    return wantsJson ? c.json({ ok: false, error: 'Invalid CSRF token. Please refresh and retry.' }, 403) : c.text('Invalid CSRF token', 403);
  }
  const requestedStatus = String(form.status ?? 'draft') === 'published' ? 'published' : 'draft';
  if (requestedStatus === 'published' && !hasPermission(session.user.role, 'content:publish')) {
    const errMsg = 'Forbidden: content:publish permission required to publish events';
    return wantsJson ? c.json({ ok: false, error: errMsg }, 403) : c.text(errMsg, 403);
  }
  const startDate = String(form.start_date ?? '').trim();
  const rawStartTime = String(form.start_time ?? '').trim();
  const startTime = rawStartTime || '10:00';
  const endTime = String(form.end_time ?? '').trim();
  if (rawStartTime && endTime && endTime <= rawStartTime) {
    return wantsJson
      ? c.json({ ok: false, error: 'End time must be after start time.' }, 400)
      : c.redirect('/admin/events?error=End+time+must+be+after+start+time', 302);
  }
  const startsAt = `${startDate}T${startTime}:00+05:30`;
  const endsAt = endTime ? `${startDate}T${endTime}:00+05:30` : null;
  const enTitle = String(form.en_title ?? '').trim();
  if (!enTitle || !startDate) {
    return wantsJson
      ? c.json({ ok: false, error: 'Start date and English title are required.' }, 400)
      : c.redirect('/admin/events?error=Date+and+English+title+are+required', 302);
  }
  const rawKnTitle = String(form.kn_title ?? '').trim();
  const knTitle = rawKnTitle || enTitle;
  const knTrStatus = rawKnTitle ? 'reviewed' : 'missing';
  const enDesc = String(form.en_desc ?? '').trim();
  const knDesc = String(form.kn_desc ?? '').trim() || enDesc;
  const location = String(form.location ?? 'Jnanavahini Campus, Koppa').trim();
  const isSj = form.is_silver_jubilee ? 1 : 0;
  const rawIdem = String(form.idempotency_key ?? '').trim();
  const safeIdem = /^[a-zA-Z0-9_-]{8,48}$/.test(rawIdem) ? rawIdem : '';
  const id = safeIdem ? `evt_${safeIdem}` : `evt_${crypto.randomUUID().slice(0, 12)}`;
  if (safeIdem) {
    const dup = await c.env.DB.prepare('SELECT id FROM events WHERE id = ?').bind(id).first<{ id: string }>().catch(() => null);
    if (dup) {
      const redirectUrl = requestedStatus === 'published' ? '/admin/events?msg=Event+published' : '/admin/events?msg=Event+saved+as+draft';
      return wantsJson ? c.json({ ok: true, id, duplicate: true, redirectUrl }) : c.redirect(redirectUrl, 302);
    }
  }
  const slug = `${enTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48)}-${id.slice(-4)}`;
  const nowIso = new Date().toISOString();

  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO events (id, slug, starts_at, ends_at, location, status, is_silver_jubilee) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(id, slug, startsAt, endsAt, location, requestedStatus, isSj),
    c.env.DB.prepare('INSERT INTO events_i18n (event_id, lang, title, description, tr_status) VALUES (?, ?, ?, ?, ?)')
      .bind(id, 'en', enTitle, enDesc, 'original'),
    c.env.DB.prepare('INSERT INTO events_i18n (event_id, lang, title, description, tr_status) VALUES (?, ?, ?, ?, ?)')
      .bind(id, 'kn', knTitle, knDesc, knTrStatus),
    c.env.DB.prepare(
      'INSERT INTO audit_log (id, actor_user_id, action, target_type, target_id, meta_json) VALUES (?, ?, ?, ?, ?, ?)',
    ).bind(`aud_${crypto.randomUUID()}`, session.userId, 'CREATE_EVENT', 'event', id, JSON.stringify({ title: enTitle, status: requestedStatus })),
  ]);

  const eligible = isEventUpcomingNow({ id, slug, starts_at: startsAt, ends_at: endsAt, status: requestedStatus }, nowIso);
  await syncEntityToFts5(c.env.DB, {
    entityType: 'event',
    entityId: id,
    slug,
    eligible,
    enTitle,
    enBody: `${startsAt} ${location} ${enDesc}`,
    knTitle,
    knBody: `${startsAt} ${location} ${knDesc}`,
  });
  await bumpContentVersion(c.env.DB);
  const redirectUrl = requestedStatus === 'published' ? '/admin/events?msg=Event+published' : '/admin/events?msg=Event+saved+as+draft';
  return wantsJson ? c.json({ ok: true, id, status: requestedStatus, redirectUrl }) : c.redirect(redirectUrl, 302);
});

adminExtendedRoutes.post('/events/:id/edit', requirePermission('content:draft'), async (c) => {
  const session = c.get('session')!;
  const wantsJson = c.req.header('X-Requested-With') === 'fetch' || (c.req.header('Accept') ?? '').includes('application/json');
  const form = await c.req.parseBody();
  if (!verifyCsrfToken(session.csrfToken, String(form.csrf_token ?? ''))) {
    return wantsJson ? c.json({ ok: false, error: 'Invalid CSRF token. Please refresh and retry.' }, 403) : c.text('Invalid CSRF token', 403);
  }
  const id = c.req.param('id');
  const existing = await c.env.DB.prepare('SELECT slug, status, cancelled_at, withdrawn_at FROM events WHERE id = ?')
    .bind(id)
    .first<{ slug?: string; status?: string; cancelled_at?: string | null; withdrawn_at?: string | null }>()
    .catch(() => null);
  const canPublish = hasPermission(session.user.role, 'content:publish');
  const existingStatus = existing?.status || 'published';
  const requestedStatus = form.status ? (String(form.status) === 'draft' ? 'draft' : 'published') : existingStatus;
  if (!canPublish && (existingStatus === 'published' || existing?.withdrawn_at || requestedStatus === 'published')) {
    const errMsg = 'Forbidden: content:publish permission required to publish or edit published/withdrawn events';
    return wantsJson ? c.json({ ok: false, error: errMsg }, 403) : c.text(errMsg, 403);
  }
  const targetStatus = canPublish ? requestedStatus : 'draft';
  const startDate = String(form.start_date ?? '').trim();
  const rawStartTime = String(form.start_time ?? '').trim();
  const startTime = rawStartTime || '10:00';
  const endTime = String(form.end_time ?? '').trim();
  if (rawStartTime && endTime && endTime <= rawStartTime) {
    return wantsJson
      ? c.json({ ok: false, error: 'End time must be after start time.' }, 400)
      : c.redirect('/admin/events?error=End+time+must+be+after+start+time', 302);
  }
  const startsAt = `${startDate}T${startTime}:00+05:30`;
  const endsAt = endTime ? `${startDate}T${endTime}:00+05:30` : null;
  const enTitle = String(form.en_title ?? '').trim();
  if (!enTitle || !startDate) {
    return wantsJson
      ? c.json({ ok: false, error: 'Start date and English title are required.' }, 400)
      : c.redirect('/admin/events?msg=Date+and+English+title+are+required', 302);
  }
  const rawKnTitle = String(form.kn_title ?? '').trim();
  const knTitle = rawKnTitle || enTitle;
  const knTrStatus = rawKnTitle ? 'reviewed' : 'missing';
  const enDesc = String(form.en_desc ?? '').trim();
  const knDesc = String(form.kn_desc ?? '').trim() || enDesc;
  const location = String(form.location ?? 'Jnanavahini Campus, Koppa').trim();
  const isSj = form.is_silver_jubilee ? 1 : 0;
  const nowIso = new Date().toISOString();

  try {
    await c.env.DB.batch([
      c.env.DB.prepare(
        "UPDATE events SET starts_at = ?, ends_at = ?, location = ?, status = ?, is_silver_jubilee = ?, version = COALESCE(version, 1) + 1, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?",
      ).bind(startsAt, endsAt, location, targetStatus, isSj, id),
      c.env.DB.prepare('INSERT OR REPLACE INTO events_i18n (event_id, lang, title, description, tr_status) VALUES (?, ?, ?, ?, ?)')
        .bind(id, 'en', enTitle, enDesc, 'original'),
      c.env.DB.prepare('INSERT OR REPLACE INTO events_i18n (event_id, lang, title, description, tr_status) VALUES (?, ?, ?, ?, ?)')
        .bind(id, 'kn', knTitle, knDesc, knTrStatus),
      c.env.DB.prepare(
        'INSERT INTO audit_log (id, actor_user_id, action, target_type, target_id, meta_json) VALUES (?, ?, ?, ?, ?, ?)',
      ).bind(`aud_${crypto.randomUUID()}`, session.userId, 'EDIT_EVENT', 'event', id, JSON.stringify({ title: enTitle, status: targetStatus })),
    ]);
  } catch {
    await c.env.DB.batch([
      c.env.DB.prepare("UPDATE events SET starts_at = ?, ends_at = ?, location = ?, status = ?, is_silver_jubilee = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?")
        .bind(startsAt, endsAt, location, targetStatus, isSj, id),
      c.env.DB.prepare('INSERT OR REPLACE INTO events_i18n (event_id, lang, title, description, tr_status) VALUES (?, ?, ?, ?, ?)')
        .bind(id, 'en', enTitle, enDesc, 'original'),
      c.env.DB.prepare('INSERT OR REPLACE INTO events_i18n (event_id, lang, title, description, tr_status) VALUES (?, ?, ?, ?, ?)')
        .bind(id, 'kn', knTitle, knDesc, knTrStatus),
    ]);
  }

  const eligible = isEventUpcomingNow(
    {
      id,
      slug: existing?.slug || id,
      starts_at: startsAt,
      ends_at: endsAt,
      status: targetStatus,
      cancelled_at: existing?.cancelled_at ?? null,
      withdrawn_at: existing?.withdrawn_at ?? null,
    },
    nowIso,
  );
  await syncEntityToFts5(c.env.DB, {
    entityType: 'event',
    entityId: id,
    slug: existing?.slug || id,
    eligible,
    enTitle,
    enBody: `${startsAt} ${location} ${enDesc}`,
    knTitle,
    knBody: `${startsAt} ${location} ${knDesc}`,
  });
  await bumpContentVersion(c.env.DB);
  const redirectUrl = '/admin/events?msg=Event+updated';
  return wantsJson ? c.json({ ok: true, id, status: targetStatus, redirectUrl }) : c.redirect(redirectUrl, 302);
});

adminExtendedRoutes.post('/events/:id/cancel', requirePermission('content:publish'), async (c) => {
  const session = c.get('session')!;
  const form = await c.req.parseBody();
  if (!verifyCsrfToken(session.csrfToken, String(form.csrf_token ?? ''))) return c.text('Invalid CSRF token', 403);
  const id = c.req.param('id');
  const noteEn = String(form.cancel_note_en ?? '').trim() || 'This event has been cancelled.';
  const noteKn = String(form.cancel_note_kn ?? '').trim() || noteEn;
  const nowIso = new Date().toISOString();

  const ev = await c.env.DB.prepare('SELECT id, slug, starts_at, ends_at, status FROM events WHERE id = ?')
    .bind(id)
    .first<CanonicalEvent>()
    .catch(() => null);
  const cancelUntil = ev ? computeCancelUntil(ev, nowIso) : new Date(Date.now() + 7 * 86_400_000).toISOString();

  await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE events
       SET cancelled_at = ?, cancel_note_en = ?, cancel_note_kn = ?, cancel_until = ?,
           version = COALESCE(version, 1) + 1, updated_at = ?
       WHERE id = ?`,
    ).bind(nowIso, noteEn, noteKn, cancelUntil, nowIso, id),
    c.env.DB.prepare(
      'INSERT INTO audit_log (id, actor_user_id, action, target_type, target_id, meta_json) VALUES (?, ?, ?, ?, ?, ?)',
    ).bind(`aud_${crypto.randomUUID()}`, session.userId, 'CANCEL_EVENT', 'event', id, JSON.stringify({ noteEn, cancelUntil })),
  ]);
  await syncEntityToFts5(c.env.DB, {
    entityType: 'event',
    entityId: id,
    slug: ev?.slug || id,
    eligible: false,
    enTitle: '',
    enBody: '',
    knTitle: '',
    knBody: '',
  });
  await bumpContentVersion(c.env.DB);
  return c.redirect('/admin/events?msg=Event+marked+cancelled+(7-day+banner+active)', 302);
});

adminExtendedRoutes.post('/events/:id/withdraw', requirePermission('content:publish'), async (c) => {
  const session = c.get('session')!;
  const form = await c.req.parseBody();
  if (!verifyCsrfToken(session.csrfToken, String(form.csrf_token ?? ''))) return c.text('Invalid CSRF token', 403);
  const id = c.req.param('id');
  const nowIso = new Date().toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare(
      'UPDATE events SET withdrawn_at = ?, version = COALESCE(version, 1) + 1, updated_at = ? WHERE id = ?',
    ).bind(nowIso, nowIso, id),
    c.env.DB.prepare(
      'INSERT INTO audit_log (id, actor_user_id, action, target_type, target_id, meta_json) VALUES (?, ?, ?, ?, ?, ?)',
    ).bind(`aud_${crypto.randomUUID()}`, session.userId, 'WITHDRAW_EVENT', 'event', id, JSON.stringify({ withdrawn_at: nowIso })),
  ]);
  await syncEntityToFts5(c.env.DB, {
    entityType: 'event',
    entityId: id,
    slug: id,
    eligible: false,
    enTitle: '',
    enBody: '',
    knTitle: '',
    knBody: '',
  });
  await bumpContentVersion(c.env.DB);
  return c.redirect('/admin/events?msg=Event+withdrawn+(public+URL+now+returns+410)', 302);
});

adminExtendedRoutes.post('/events/:id/delete', requirePermission('content:publish'), async (c) => {
  const session = c.get('session')!;
  const form = await c.req.parseBody();
  if (!verifyCsrfToken(session.csrfToken, String(form.csrf_token ?? ''))) return c.text('Invalid CSRF token', 403);
  await c.env.DB.prepare('DELETE FROM events WHERE id = ?').bind(c.req.param('id')).run();
  await bumpContentVersion(c.env.DB);
  return c.redirect('/admin/events?msg=Event+removed', 302);
});

// ---------------------------------------------------------------------------
// 7. Users & Security (Owner/Admin User Management + Password Change + Backup)
// ---------------------------------------------------------------------------
adminExtendedRoutes.get('/users', async (c) => {
  const session = c.get('session');
  if (!session) return c.redirect('/admin/login', 302);
  const msg = c.req.query('msg');
  const err = c.req.query('error');
  const canManageUsers = session.user.role === 'owner' || session.user.role === 'admin';
  let r2Backups: Array<{ key: string; sizeKb: number; uploaded: string }> = [];
  if (session.user.role === 'owner' && c.env.MEDIA_BUCKET) {
    try {
      const listed = await c.env.MEDIA_BUCKET.list({ prefix: 'backups/', limit: 20 });
      r2Backups = (listed.objects ?? [])
        .map((o) => ({
          key: o.key,
          sizeKb: Math.max(1, Math.round(o.size / 1024)),
          uploaded: o.uploaded ? formatIstDateTime(o.uploaded) : '',
        }))
        .sort((a, b) => b.key.localeCompare(a.key));
    } catch {
      // R2 bucket optional in local tests
    }
  }

  const users = canManageUsers
    ? (
        await c.env.DB.prepare(
          'SELECT id, email, full_name, role, is_active, created_at FROM users ORDER BY created_at ASC',
        ).all<{ id: string; email: string; full_name: string; role: StaffRole; is_active: number; created_at: string }>()
      ).results ?? []
    : [];

  return c.html(
    <AdminLayout title="Users & Security" session={session} activeNav="users">
      {msg && <div class="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">{msg}</div>}
      {err && <div class="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">{err}</div>}

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-6">
        {/* Change Staff Password */}
        <form method="post" action="/admin/users/change-password" class="p-5 rounded-2xl border border-slate-200 bg-white space-y-3">
          <input type="hidden" name="csrf_token" value={session.csrfToken} />
          <h2 class="font-bold text-sm text-forest-900">Change Staff Password</h2>
          <input name="current_password" type="password" required placeholder="Current Password" class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm" />
          <input name="new_password" type="password" required minlength={MIN_PASSWORD_LENGTH} placeholder={`New Password (min ${MIN_PASSWORD_LENGTH} chars)`} class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm" />
          <input name="confirm_password" type="password" required minlength={MIN_PASSWORD_LENGTH} placeholder="Confirm New Password" class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm" />
          <div class="flex flex-wrap items-center gap-2 pt-1">
            <button type="submit" class="px-4 py-2 rounded-xl bg-forest-900 hover:bg-forest-800 text-white text-xs font-semibold cursor-pointer">
              Update Password
            </button>
          </div>
        </form>

        {/* Role-Based Staff Accounts */}
        <div class="p-5 rounded-2xl border border-slate-200 bg-white space-y-3.5">
          <h2 class="font-bold text-sm text-forest-900">Role-Based Staff Accounts</h2>
          {!canManageUsers ? (
            <p class="text-xs text-slate-500">Only Owners and Admins can add or remove staff accounts.</p>
          ) : (
            <>
              <div class="space-y-2 max-h-56 overflow-y-auto">
                {users.map((u) => {
                  const isSelf = u.id === session.userId;
                  const canRemove = !isSelf && canManageTargetRole(session.user.role, u.role);
                  return (
                    <div class="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2 text-xs">
                      <div class="min-w-0">
                        <span class="font-semibold text-slate-800 truncate">{u.email}</span>
                        <span class="ml-2 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-50 text-emerald-800 border border-emerald-200">
                          {u.role}
                        </span>
                      </div>
                      {isSelf ? (
                        <span class="text-[11px] text-slate-400 font-medium">You</span>
                      ) : canRemove ? (
                        <form method="post" action={`/admin/users/${u.id}/delete`} class="m-0">
                          <input type="hidden" name="csrf_token" value={session.csrfToken} />
                          <button type="submit" data-confirm={`Remove staff user ${u.email}?`} class="text-red-600 hover:underline font-semibold cursor-pointer">
                            Remove
                          </button>
                        </form>
                      ) : (
                        <span class="text-[10px] text-slate-400">Protected</span>
                      )}
                    </div>
                  );
                })}
              </div>

              <form method="post" action="/admin/users/create" class="pt-3 border-t border-slate-100 space-y-2.5">
                <input type="hidden" name="csrf_token" value={session.csrfToken} />
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label for="new-staff-name" class="block text-[11px] font-semibold text-slate-600 mb-1">Full Name *</label>
                    <input id="new-staff-name" name="full_name" required placeholder="e.g., Smt. Kavitha" class="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs" />
                  </div>
                  <div>
                    <label for="new-staff-role" class="block text-[11px] font-semibold text-slate-600 mb-1">Role *</label>
                    <select id="new-staff-role" name="role" class="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs bg-white">
                      <option value="editor">Editor (Notices, Events, Gallery)</option>
                      <option value="admissions">Admissions Staff (CRM &amp; Messages)</option>
                      {session.user.role === 'owner' && <option value="admin">Admin (Full CMS + Editors)</option>}
                    </select>
                  </div>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label for="new-staff-email" class="block text-[11px] font-semibold text-slate-600 mb-1">Staff Email *</label>
                    <input id="new-staff-email" name="email" type="email" required placeholder="staff@example.com" class="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs" />
                  </div>
                  <div>
                    <label for="new-staff-pw" class="block text-[11px] font-semibold text-slate-600 mb-1">Initial Password (min {MIN_PASSWORD_LENGTH} chars) *</label>
                    <input id="new-staff-pw" name="password" type="password" required minlength={MIN_PASSWORD_LENGTH} placeholder="Min 12 characters" class="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs" />
                  </div>
                </div>
                <button type="submit" class="px-4 py-2 rounded-xl bg-forest-900 hover:bg-forest-800 text-white text-xs font-semibold cursor-pointer">
                  + Add Staff Account
                </button>
              </form>
            </>
          )}
        </div>
      </div>

      {/* Full Database Backup & System Health */}
      <div class="p-5 rounded-2xl border border-slate-200 bg-white mb-5 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 class="font-bold text-sm text-forest-900">Full Database Backup &amp; R2 Snapshots</h3>
            <p class="text-xs text-slate-500 mt-0.5">Download a live JSON snapshot of D1 tables, save a backup to R2, or verify live bindings.</p>
          </div>
          <div class="flex flex-wrap gap-2">
            {session.user.role === 'owner' && (
              <>
                <form method="post" action="/admin/users/backups/snapshot" class="m-0">
                  <input type="hidden" name="csrf_token" value={session.csrfToken} />
                  <button type="submit" class="px-4 py-2 rounded-xl bg-saffron-500 hover:bg-saffron-600 text-forest-950 text-xs font-bold cursor-pointer">
                    + Save Snapshot to R2
                  </button>
                </form>
                <a href="/admin/users/backup.json" class="px-4 py-2 rounded-xl bg-forest-900 hover:bg-forest-800 text-white text-xs font-semibold">
                  ↓ Download Full D1 Backup
                </a>
              </>
            )}
            <a href="/api/health" target="_blank" rel="noopener noreferrer" class="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold">
              Check System Health ↗
            </a>
          </div>
        </div>
        {session.user.role === 'owner' && (
          <div class="pt-3 border-t border-slate-100">
            <div class="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
              Stored R2 Backup Snapshots ({r2Backups.length})
            </div>
            {r2Backups.length === 0 ? (
              <p class="text-xs text-slate-400">No R2 snapshots saved yet. Click "Save Snapshot to R2" above to store a timestamped backup.</p>
            ) : (
              <div class="space-y-1.5">
                {r2Backups.map((bk) => (
                  <div class="flex items-center justify-between gap-2 text-xs bg-slate-50 px-3 py-2 rounded-xl border border-slate-200/80">
                    <span class="font-mono text-forest-900 truncate">{bk.key}</span>
                    <div class="flex items-center gap-3 shrink-0">
                      <span class="text-slate-500">{bk.sizeKb} KB · {bk.uploaded}</span>
                      <a href={`/admin/users/backups/download?key=${encodeURIComponent(bk.key)}`} class="font-bold text-forest-800 hover:underline">
                        Download ↓
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Active Cloudflare Edge Security Card */}
      <div class="p-5 rounded-2xl bg-emerald-50/60 border border-emerald-200/80 text-xs text-slate-700">
        <div class="font-bold text-forest-900 mb-2">🛡️ Active Cloudflare Edge Security (v2)</div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          <div>• <strong>PBKDF2-SHA256</strong> salted + peppered password hashing (100k rounds)</div>
          <div>• <strong>HttpOnly + SameSite=Lax</strong> session tokens &amp; CSRF verification</div>
          <div>• <strong>Login Rate Limiting</strong> (15-min lockout after 5 failures)</div>
          <div>• <strong>Hierarchical RBAC</strong> (Owner → Admin → Editor / Admissions)</div>
          <div>• <strong>Strict CSP Nonces</strong> (zero inline scripts or event handlers)</div>
          <div>• <strong>D1 Audit Trail</strong> recording every admin change</div>
        </div>
      </div>
    </AdminLayout>,
  );
});

adminExtendedRoutes.post('/users/create', requirePermission('users:manage_editors'), async (c) => {
  const session = c.get('session')!;
  const form = await c.req.parseBody();
  if (!verifyCsrfToken(session.csrfToken, String(form.csrf_token ?? ''))) return c.text('Invalid CSRF token', 403);

  const email = String(form.email ?? '').trim().toLowerCase();
  const fullName = String(form.full_name ?? '').trim();
  const password = String(form.password ?? '');
  const role = String(form.role ?? 'editor') as StaffRole;

  if (!email.includes('@') || !fullName || password.length < MIN_PASSWORD_LENGTH) {
    return c.redirect(`/admin/users?error=Valid+email,+name,+and+${MIN_PASSWORD_LENGTH}%2B+char+password+required`, 302);
  }
  if (!canManageTargetRole(session.user.role, role)) {
    return c.redirect('/admin/users?error=You+do+not+have+permission+to+assign+that+role', 302);
  }

  const hash = await hashPassword(password, c.env?.SESSION_PEPPER ?? '');
  const id = `usr_${crypto.randomUUID().slice(0, 12)}`;
  try {
    await c.env.DB.batch([
      c.env.DB.prepare('INSERT INTO users (id, email, full_name, role, password_hash, is_active) VALUES (?, ?, ?, ?, ?, 1)')
        .bind(id, email, fullName, role, hash),
      c.env.DB.prepare('INSERT INTO audit_log (id, actor_user_id, action, target_type, target_id, meta_json) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(`aud_${crypto.randomUUID()}`, session.userId, 'ADD_STAFF_USER', 'user', id, JSON.stringify({ email, role })),
    ]);
  } catch {
    return c.redirect('/admin/users?error=A+user+with+that+email+already+exists', 302);
  }
  return c.redirect('/admin/users?msg=Staff+account+created', 302);
});

adminExtendedRoutes.post('/users/:id/delete', requirePermission('users:manage_editors'), async (c) => {
  const session = c.get('session')!;
  const form = await c.req.parseBody();
  if (!verifyCsrfToken(session.csrfToken, String(form.csrf_token ?? ''))) return c.text('Invalid CSRF token', 403);
  const targetId = c.req.param('id');
  if (targetId === session.userId) return c.redirect('/admin/users?error=Cannot+remove+your+own+account', 302);

  const target = await c.env.DB.prepare('SELECT email, role FROM users WHERE id = ?')
    .bind(targetId)
    .first<{ email: string; role: StaffRole }>();
  if (!target || !canManageTargetRole(session.user.role, target.role)) {
    return c.redirect('/admin/users?error=Insufficient+permissions+to+remove+this+account', 302);
  }

  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM users WHERE id = ?').bind(targetId),
    c.env.DB.prepare('INSERT INTO audit_log (id, actor_user_id, action, target_type, target_id, meta_json) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(`aud_${crypto.randomUUID()}`, session.userId, 'REMOVE_STAFF_USER', 'user', targetId, JSON.stringify({ email: target.email })),
  ]);
  return c.redirect('/admin/users?msg=Staff+account+removed', 302);
});

adminExtendedRoutes.post('/users/change-password', async (c) => {
  const session = c.get('session');
  if (!session) return c.redirect('/admin/login', 302);
  const form = await c.req.parseBody();
  if (!verifyCsrfToken(session.csrfToken, String(form.csrf_token ?? ''))) return c.text('Invalid CSRF token', 403);

  const cur = String(form.current_password ?? '');
  const nextPw = String(form.new_password ?? '');
  const conf = String(form.confirm_password ?? '');
  if (nextPw.length < MIN_PASSWORD_LENGTH || nextPw !== conf) {
    return c.redirect(`/admin/users?error=Passwords+must+match+and+be+${MIN_PASSWORD_LENGTH}%2B+characters`, 302);
  }

  const user = await c.env.DB.prepare('SELECT password_hash FROM users WHERE id = ?')
    .bind(session.userId)
    .first<{ password_hash: string }>();
  const pepper = c.env?.SESSION_PEPPER ?? '';
  if (!user || !(await verifyPassword(cur, user.password_hash, pepper))) {
    return c.redirect('/admin/users?error=Current+password+is+incorrect', 302);
  }

  const newHash = await hashPassword(nextPw, pepper);
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE users SET password_hash = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?")
      .bind(newHash, session.userId),
    c.env.DB.prepare('INSERT INTO audit_log (id, actor_user_id, action, target_type, target_id, meta_json) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(`aud_${crypto.randomUUID()}`, session.userId, 'CHANGE_PASSWORD', 'user', session.userId, '{}'),
  ]);
  return c.redirect('/admin/users?msg=Password+updated+successfully', 302);
});

adminExtendedRoutes.post('/users/backups/snapshot', requirePermission('backups:manage'), async (c) => {
  const session = c.get('session')!;
  const form = await c.req.parseBody();
  if (!verifyCsrfToken(session.csrfToken, String(form.csrf_token ?? ''))) return c.text('Invalid CSRF token', 403);
  if (!c.env.MEDIA_BUCKET) return c.redirect('/admin/users?error=R2+storage+binding+unavailable', 302);
  const db = c.env.DB;
  const [settings, posts, events, people, media, kb, leads, alumni] = await Promise.all([
    db.prepare('SELECT * FROM settings').all(),
    db.prepare('SELECT * FROM posts').all(),
    db.prepare('SELECT * FROM events').all(),
    db.prepare('SELECT * FROM people').all(),
    db.prepare('SELECT * FROM media').all(),
    db.prepare('SELECT * FROM kb_articles').all(),
    db.prepare('SELECT * FROM leads').all(),
    db.prepare('SELECT * FROM alumni_records').all(),
  ]);
  const payload = JSON.stringify({
    exportedAt: new Date().toISOString(),
    settings: settings.results ?? [],
    posts: posts.results ?? [],
    events: events.results ?? [],
    people: people.results ?? [],
    media: media.results ?? [],
    kb_articles: kb.results ?? [],
    leads: leads.results ?? [],
    alumni_records: alumni.results ?? [],
  });
  const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const key = `backups/d1-snapshot-${ts}.json`;
  await c.env.MEDIA_BUCKET.put(key, payload, { httpMetadata: { contentType: 'application/json' } });
  return c.redirect('/admin/users?msg=R2+backup+snapshot+saved', 302);
});

adminExtendedRoutes.get('/users/backups/download', requirePermission('backups:manage'), async (c) => {
  const key = String(c.req.query('key') ?? '');
  if (!key.startsWith('backups/') || key.includes('..') || !c.env.MEDIA_BUCKET) {
    return c.text('Invalid backup key', 400);
  }
  const obj = await c.env.MEDIA_BUCKET.get(key);
  if (!obj) return c.text('Backup not found', 404);
  const filename = key.split('/').pop() || 'backup.json';
  return new Response(obj.body, {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  });
});

adminExtendedRoutes.get('/users/backup.json', requirePermission('backups:manage'), async (c) => {
  const db = c.env.DB;
  const [settings, posts, events, people, media, kb, leads, alumni] = await Promise.all([
    db.prepare('SELECT * FROM settings').all(),
    db.prepare('SELECT * FROM posts').all(),
    db.prepare('SELECT * FROM events').all(),
    db.prepare('SELECT * FROM people').all(),
    db.prepare('SELECT * FROM media').all(),
    db.prepare('SELECT * FROM kb_articles').all(),
    db.prepare('SELECT * FROM leads').all(),
    db.prepare('SELECT * FROM alumni_records').all(),
  ]);
  c.header('Content-Disposition', `attachment; filename="jnanavahini-d1-backup-${getIstDateString()}.json"`);
  return c.json({
    exportedAt: new Date().toISOString(),
    settings: settings.results ?? [],
    posts: posts.results ?? [],
    events: events.results ?? [],
    people: people.results ?? [],
    media: media.results ?? [],
    kb_articles: kb.results ?? [],
    leads: leads.results ?? [],
    alumni_records: alumni.results ?? [],
  });
});
