import { Hono } from 'hono';
import { bumpContentVersion } from '../lib/content';
import type { Env } from '../env';
import type { AuthVariables } from '../middleware/session';
import { requirePermission } from '../middleware/require-role';
import { verifyCsrfToken } from '../middleware/csrf';
import { buildCsv, LEAD_STAGES } from '../lib/crm';
import { AdminLayout } from '../views/AdminLayout';

export const adminCrmRoutes = new Hono<{ Bindings: Env; Variables: AuthVariables }>();

adminCrmRoutes.get('/leads', requirePermission('crm:read'), async (c) => {
  const session = c.get('session')!;
  const stageFilter = c.req.query('stage') ?? '';
  const rows = stageFilter
    ? (
        await c.env.DB.prepare(
          "SELECT id, ref_code, student_name, parent_name, phone, wing_slug, village, bus_needed, hostel_needed, stage, staff_notes, created_at FROM leads WHERE (kind IS NULL OR kind != 'contact') AND stage = ? ORDER BY created_at DESC LIMIT 100",
        )
          .bind(stageFilter)
          .all<Record<string, string>>()
      ).results ?? []
    : (
        await c.env.DB.prepare(
          "SELECT id, ref_code, student_name, parent_name, phone, wing_slug, village, bus_needed, hostel_needed, stage, staff_notes, created_at FROM leads WHERE (kind IS NULL OR kind != 'contact') ORDER BY created_at DESC LIMIT 100",
        ).all<Record<string, string>>()
      ).results ?? [];

  return c.html(
    <AdminLayout title="Admissions CRM" session={session} activeNav="leads">
      <div class="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h1 class="font-heading text-2xl font-bold text-forest-900">Admission Inquiries ({rows.length})</h1>
          <p class="text-xs text-slate-500 mt-0.5">Track enquiries, rural bus/hostel requests, and generate AI Trust summaries &amp; replies.</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button
            id="ai-leads-summary-btn"
            type="button"
            class="px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-semibold cursor-pointer"
          >
            ✨ AI Trust Summary
          </button>
          <a
            href="/admin/leads/export.csv"
            class="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-forest-900 text-xs font-semibold"
          >
            Export CSV
          </a>
        </div>
      </div>

      <div id="ai-leads-summary-box" class="hidden mb-5 p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-xs text-slate-800 whitespace-pre-wrap leading-relaxed" />

      {rows.length > 0 && (
        <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div class="text-xs font-semibold text-slate-600">
            Showing <span data-list-count="leads">{rows.length}</span> inquiries
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <input
              type="search"
              data-list-search="leads"
              placeholder="Search student, parent, phone, village..."
              class="border border-slate-200 rounded-xl px-3 py-1.5 text-xs bg-white w-60"
            />
            <select data-list-filter="leads" data-filter-key="stage" class="border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs bg-white">
              <option value="all">All Stages</option>
              {LEAD_STAGES.map((st) => (
                <option value={st}>{st}</option>
              ))}
            </select>
          </div>
        </div>
      )}

      {rows.length === 0 ? (
        <div class="p-8 rounded-2xl border border-dashed border-slate-300 text-center text-xs text-slate-500">
          No admission inquiries submitted yet.
        </div>
      ) : (
        <div class="space-y-3.5" data-list-container="leads">
          {rows.map((l) => {
            const cleanPhone = (l.phone ?? '').replace(/\D/g, '').slice(-10);
            return (
              <div
                data-list-item="leads"
                data-search-text={`${l.ref_code || ''} ${l.student_name || ''} ${l.parent_name || ''} ${l.phone || ''} ${l.village || ''} ${l.wing_slug || ''}`.toLowerCase()}
                data-stage={l.stage || 'new'}
                class="bg-white p-4 rounded-2xl border border-slate-200 text-sm"
              >
                <div class="flex flex-wrap justify-between gap-2 mb-1.5">
                  <strong class="text-forest-900">{l.ref_code} · {l.student_name} ({l.wing_slug || 'General'})</strong>
                  <span class="text-[11px] font-bold uppercase bg-emerald-50 text-forest-900 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                    {l.stage}
                  </span>
                </div>
                <p class="text-xs text-slate-600">
                  Parent: <strong>{l.parent_name}</strong> · Village: {l.village || '—'} · Bus: {l.bus_needed} · Hostel: {l.hostel_needed}
                </p>
                <div class="mt-3 flex flex-wrap items-center gap-3 text-xs">
                  <a href={`tel:${l.phone}`} class="font-semibold text-forest-800 hover:underline">📞 Call {l.phone}</a>
                  <a href={`https://wa.me/91${cleanPhone}`} target="_blank" rel="noopener noreferrer" class="font-semibold text-emerald-700 hover:underline">
                    💬 WhatsApp
                  </a>
                  <button
                    type="button"
                    data-ai-lead-reply={l.id}
                    data-lead-phone={cleanPhone}
                    class="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 font-semibold cursor-pointer"
                  >
                    ✨ AI Draft Reply
                  </button>
                </div>
                <div id={`ai-reply-${l.id}`} class="hidden mt-3 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 whitespace-pre-wrap" />
                <form method="post" action={`/admin/leads/${l.id}/stage`} class="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                  <input type="hidden" name="csrf_token" value={session.csrfToken} />
                  <select name="stage" class="border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs bg-white">
                    {LEAD_STAGES.map((st) => (
                      <option value={st} selected={l.stage === st}>{st}</option>
                    ))}
                  </select>
                  <input
                    name="staff_notes"
                    value={l.staff_notes ?? ''}
                    placeholder="Staff follow-up note..."
                    class="flex-1 min-w-[160px] border border-slate-200 rounded-xl px-3 py-1.5 text-xs"
                  />
                  <button type="submit" class="px-3.5 py-1.5 rounded-xl bg-forest-900 hover:bg-forest-800 text-white text-xs font-semibold cursor-pointer">
                    Update
                  </button>
                </form>
              </div>
            );
          })}
        </div>
      )}
    </AdminLayout>,
  );
});

adminCrmRoutes.post('/leads/:id/stage', requirePermission('crm:write'), async (c) => {
  const session = c.get('session')!;
  const form = await c.req.parseBody();
  if (!verifyCsrfToken(session.csrfToken, String(form.csrf_token ?? ''))) {
    return c.text('Invalid CSRF token', 403);
  }
  const id = c.req.param('id');
  const stage = String(form.stage ?? 'new');
  const notes = String(form.staff_notes ?? '').slice(0, 500);
  if (!LEAD_STAGES.includes(stage as (typeof LEAD_STAGES)[number])) {
    return c.text('Invalid stage', 400);
  }
  await c.env.DB.prepare("UPDATE leads SET stage = ?, staff_notes = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?")
    .bind(stage, notes, id)
    .run();
  return c.redirect('/admin/leads', 302);
});

adminCrmRoutes.get('/leads/export.csv', requirePermission('crm:export'), async (c) => {
  const rows = (
    await c.env.DB.prepare(
      "SELECT ref_code, student_name, parent_name, phone, wing_slug, village, bus_needed, hostel_needed, stage, created_at FROM leads WHERE (kind IS NULL OR kind != 'contact') ORDER BY created_at DESC",
    ).all<Record<string, unknown>>()
  ).results ?? [];
  const headers = ['ref_code', 'student_name', 'parent_name', 'phone', 'wing_slug', 'village', 'bus_needed', 'hostel_needed', 'stage', 'created_at'];
  const csv = buildCsv(
    headers,
    rows.map((r) => headers.map((h) => r[h] ?? '')),
  );
  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="jnanavahini-leads.csv"',
    },
  });
});

interface CommitteeMember {
  id: string;
  name: string;
  role: string;
  batch: string;
  city: string;
}

async function getAlumniCommittee(db: D1Database): Promise<CommitteeMember[]> {
  try {
    const row = await db.prepare("SELECT value FROM settings WHERE key = 'alumni_committee_json'").first<{ value: string }>();
    if (!row?.value) return [];
    const parsed = JSON.parse(row.value);
    return Array.isArray(parsed) ? (parsed as CommitteeMember[]) : [];
  } catch {
    return [];
  }
}

adminCrmRoutes.get('/alumni', requirePermission('crm:read'), async (c) => {
  const session = c.get('session')!;
  const msg = c.req.query('msg');
  const [alumniRes, committee] = await Promise.all([
    c.env.DB.prepare(
      'SELECT id, full_name, father_name, batch_year, wing_studied, education, occupation, organization, city, phone, email, whatsapp_opt_in, created_at FROM alumni_records ORDER BY created_at DESC LIMIT 200',
    ).all<Record<string, unknown>>(),
    getAlumniCommittee(c.env.DB),
  ]);
  const rows = alumniRes.results ?? [];

  return c.html(
    <AdminLayout title="Alumni Directory" session={session} activeNav="alumni">
      {msg && (
        <div class="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">{msg}</div>
      )}
      <div class="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h1 class="font-heading text-2xl font-bold text-forest-900">Alumni Registrations ({rows.length})</h1>
          <p class="text-xs text-slate-500 mt-0.5">Poorvachatra Parishat directory &amp; Core Committee office bearers.</p>
        </div>
        <a
          href="/admin/alumni/export.csv"
          class="px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-semibold"
        >
          Export CSV
        </a>
      </div>

      {rows.length === 0 ? (
        <div class="p-8 rounded-2xl border border-dashed border-slate-300 text-center text-xs text-slate-500">
          No alumni registered yet.
        </div>
      ) : (
        <div class="overflow-x-auto rounded-2xl border border-slate-200">
          <table class="w-full text-xs text-left">
            <thead class="bg-slate-50 text-slate-600 uppercase text-[10px]">
              <tr>
                <th class="p-3">Name &amp; Father</th>
                <th class="p-3">Batch / Wing</th>
                <th class="p-3">Education &amp; Role</th>
                <th class="p-3">City &amp; Contact</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              {rows.map((a) => (
                <tr class="hover:bg-slate-50/70">
                  <td class="p-3">
                    <div class="font-semibold text-slate-900">{String(a.full_name)}</div>
                    <div class="text-slate-500">S/o / D/o {String(a.father_name || '—')}</div>
                  </td>
                  <td class="p-3">
                    <span class="font-semibold text-forest-900">{String(a.batch_year)}</span> · {String(a.wing_studied)}
                  </td>
                  <td class="p-3">
                    <div>{String(a.education || '—')}</div>
                    <div class="text-slate-500">{String(a.occupation || '')} {a.organization ? `@ ${String(a.organization)}` : ''}</div>
                  </td>
                  <td class="p-3">
                    <div>{String(a.city || '—')}</div>
                    <div class="text-slate-500">{String(a.phone)}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Poorvachatra Parishat Core Committee Manager */}
      <div class="mt-8 p-5 rounded-2xl border border-slate-200 bg-white space-y-4">
        <div>
          <h2 class="font-heading text-lg font-bold text-forest-900">Poorvachatra Parishat — Core Committee</h2>
          <p class="text-xs text-slate-500">Add President, Vice President, Secretary, Treasurer &amp; Core Committee members shown on the public Alumni page.</p>
        </div>
        <form method="post" action="/admin/alumni/committee" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <input type="hidden" name="csrf_token" value={session.csrfToken} />
          <div>
            <label class="block text-[11px] font-semibold text-slate-600 mb-1">Full Name</label>
            <input name="name" required placeholder="e.g. Sri Ramesh Hegde" class="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs" />
          </div>
          <div>
            <label class="block text-[11px] font-semibold text-slate-600 mb-1">Committee Role</label>
            <select name="role" class="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs bg-white">
              <option value="President">President</option>
              <option value="Vice President">Vice President</option>
              <option value="Secretary">Secretary</option>
              <option value="Joint Secretary">Joint Secretary</option>
              <option value="Treasurer">Treasurer</option>
              <option value="Core Committee Member">Core Committee Member</option>
            </select>
          </div>
          <div>
            <label class="block text-[11px] font-semibold text-slate-600 mb-1">Batch Year</label>
            <input name="batch" placeholder="e.g. 2015 SSLC" class="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs" />
          </div>
          <div>
            <label class="block text-[11px] font-semibold text-slate-600 mb-1">City / Profession</label>
            <input name="city" placeholder="e.g. Bengaluru" class="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs" />
          </div>
          <button type="submit" class="px-4 py-2 rounded-xl bg-forest-900 hover:bg-forest-800 text-white text-xs font-semibold cursor-pointer">
            + Add Member
          </button>
        </form>

        {committee.length > 0 ? (
          <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2">
            {committee.map((m) => (
              <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div class="flex items-center justify-between gap-2">
                  <div class="min-w-0">
                    <div class="text-[11px] font-bold uppercase tracking-wider text-saffron-700">{m.role}</div>
                    <div class="font-bold text-sm text-forest-900 truncate">{m.name}</div>
                    <div class="text-[11px] text-slate-500 truncate">{[m.batch, m.city].filter(Boolean).join(' · ') || 'Poorvachatra Parishat'}</div>
                  </div>
                  <form method="post" action={`/admin/alumni/committee/${m.id}/delete`} class="m-0 shrink-0">
                    <input type="hidden" name="csrf_token" value={session.csrfToken} />
                    <button
                      type="submit"
                      data-confirm="Remove this Poorvachatra Parishat committee member?"
                      class="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-[11px] font-semibold cursor-pointer"
                    >
                      Remove
                    </button>
                  </form>
                </div>
                <details class="text-[11px]">
                  <summary class="cursor-pointer font-semibold text-forest-800 hover:text-saffron-700 select-none">✎ Edit Member</summary>
                  <form method="post" action={`/admin/alumni/committee/${m.id}/edit`} class="mt-2 pt-2 border-t border-slate-200 space-y-1.5">
                    <input type="hidden" name="csrf_token" value={session.csrfToken} />
                    <input name="name" required value={m.name} placeholder="Full Name" class="w-full border border-slate-200 rounded-lg px-2.5 py-1 text-[11px] bg-white" />
                    <select name="role" class="w-full border border-slate-200 rounded-lg px-2.5 py-1 text-[11px] bg-white">
                      {['President', 'Vice President', 'Secretary', 'Joint Secretary', 'Treasurer', 'Core Committee Member'].map((rOpt) => (
                        <option value={rOpt} selected={m.role === rOpt}>{rOpt}</option>
                      ))}
                    </select>
                    <div class="grid grid-cols-2 gap-1.5">
                      <input name="batch" value={m.batch || ''} placeholder="Batch Year" class="border border-slate-200 rounded-lg px-2 py-1 text-[11px] bg-white" />
                      <input name="city" value={m.city || ''} placeholder="City / Profession" class="border border-slate-200 rounded-lg px-2 py-1 text-[11px] bg-white" />
                    </div>
                    <button type="submit" class="px-3 py-1 rounded-lg bg-forest-900 hover:bg-forest-800 text-white text-[11px] font-semibold cursor-pointer">
                      Save
                    </button>
                  </form>
                </details>
              </div>
            ))}
          </div>
        ) : (
          <p class="text-xs text-slate-400">No committee members added yet. Add office bearers above to publish them on the Alumni page.</p>
        )}
      </div>
    </AdminLayout>,
  );
});

adminCrmRoutes.post('/alumni/committee', requirePermission('crm:write'), async (c) => {
  const session = c.get('session')!;
  const form = await c.req.parseBody();
  if (!verifyCsrfToken(session.csrfToken, String(form.csrf_token ?? ''))) return c.text('Invalid CSRF token', 403);
  const name = String(form.name ?? '').trim();
  const role = String(form.role ?? 'Core Committee Member').trim();
  const batch = String(form.batch ?? '').trim();
  const city = String(form.city ?? '').trim();
  if (!name) return c.redirect('/admin/alumni?msg=Name+is+required', 302);
  const list = await getAlumniCommittee(c.env.DB);
  list.push({ id: `cm_${crypto.randomUUID().slice(0, 8)}`, name, role, batch, city });
  await c.env.DB.prepare(
    "INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES ('alumni_committee_json', ?, strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))",
  )
    .bind(JSON.stringify(list))
    .run();
  await bumpContentVersion(c.env.DB);
  return c.redirect('/admin/alumni?msg=Committee+member+added', 302);
});

adminCrmRoutes.post('/alumni/committee/:id/edit', requirePermission('crm:write'), async (c) => {
  const session = c.get('session')!;
  const form = await c.req.parseBody();
  if (!verifyCsrfToken(session.csrfToken, String(form.csrf_token ?? ''))) return c.text('Invalid CSRF token', 403);
  const id = c.req.param('id');
  const name = String(form.name ?? '').trim();
  const role = String(form.role ?? 'Core Committee Member').trim();
  const batch = String(form.batch ?? '').trim();
  const city = String(form.city ?? '').trim();
  if (!name) return c.redirect('/admin/alumni?msg=Name+is+required', 302);
  const list = (await getAlumniCommittee(c.env.DB)).map((m) =>
    m.id === id ? { ...m, name, role, batch, city } : m,
  );
  await c.env.DB.prepare(
    "INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES ('alumni_committee_json', ?, strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))",
  )
    .bind(JSON.stringify(list))
    .run();
  await bumpContentVersion(c.env.DB);
  return c.redirect('/admin/alumni?msg=Committee+member+updated', 302);
});

adminCrmRoutes.post('/alumni/committee/:id/delete', requirePermission('crm:write'), async (c) => {
  const session = c.get('session')!;
  const form = await c.req.parseBody();
  if (!verifyCsrfToken(session.csrfToken, String(form.csrf_token ?? ''))) return c.text('Invalid CSRF token', 403);
  const id = c.req.param('id');
  const list = (await getAlumniCommittee(c.env.DB)).filter((m) => m.id !== id);
  await c.env.DB.prepare(
    "INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES ('alumni_committee_json', ?, strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))",
  )
    .bind(JSON.stringify(list))
    .run();
  await bumpContentVersion(c.env.DB);
  return c.redirect('/admin/alumni?msg=Committee+member+removed', 302);
});

adminCrmRoutes.get('/alumni/export.csv', requirePermission('crm:export'), async (c) => {
  const rows = (
    await c.env.DB.prepare(
      'SELECT full_name, father_name, batch_year, wing_studied, education, occupation, organization, city, phone, email, whatsapp_opt_in, created_at FROM alumni_records ORDER BY created_at DESC',
    ).all<Record<string, unknown>>()
  ).results ?? [];
  const headers = ['full_name', 'father_name', 'batch_year', 'wing_studied', 'education', 'occupation', 'organization', 'city', 'phone', 'email', 'whatsapp_opt_in', 'created_at'];
  const csv = buildCsv(
    headers,
    rows.map((r) => headers.map((h) => r[h] ?? '')),
  );
  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="jnanavahini-alumni.csv"',
    },
  });
});


// ---------------------------------------------------------------------------
// Messages & DPDP Photo-Removal Inbox (reads leads WHERE kind = 'contact')
// ---------------------------------------------------------------------------
adminCrmRoutes.get('/messages', requirePermission('crm:read'), async (c) => {
  const session = c.get('session')!;
  const msg = c.req.query('msg') ?? '';
  const rows =
    (
      await c.env.DB.prepare(
        `SELECT id, ref_code, parent_name, phone, email, source, message, stage, staff_notes, created_at
         FROM leads
         WHERE kind = 'contact'
         ORDER BY CASE WHEN source = 'contact:photo-removal' AND stage != 'closed' THEN 0 ELSE 1 END, created_at DESC
         LIMIT 150`,
      ).all<Record<string, string>>()
    ).results ?? [];

  const photoRemovalOpen = rows.filter((r) => r.source === 'contact:photo-removal' && r.stage !== 'closed').length;

  function topicLabel(src: string | undefined): string {
    const t = (src || '').replace(/^contact:/, '');
    if (t === 'photo-removal') return 'DPDP Photo / Data Removal';
    if (t === 'csr-80g') return '80G Receipt / CSR';
    if (t === 'alumni') return 'Poorvachatra Parishat (Alumni)';
    return 'General Enquiry';
  }

  return c.html(
    <AdminLayout title="Messages & Privacy Inbox" session={session} activeNav="messages">
      <div class="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h1 class="font-heading text-2xl font-bold text-forest-900">
            Messages &amp; Privacy Inbox (<span data-list-count="messages">{rows.length}</span>)
          </h1>
          <p class="text-xs text-slate-500 mt-0.5">
            Public Contact Form messages, 80G/CSR inquiries, and DPDP 2023 photo-removal requests.
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <input
            type="search"
            data-list-search="messages"
            placeholder="Search name, phone, message..."
            class="border border-slate-200 rounded-xl px-3 py-1.5 text-xs bg-white w-56"
          />
          <select data-list-filter="messages" data-filter-key="topic" class="border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs bg-white">
            <option value="all">All Topics</option>
            <option value="photo-removal">Photo Removal (DPDP)</option>
            <option value="csr-80g">80G / CSR</option>
            <option value="alumni">Alumni</option>
            <option value="general">General</option>
          </select>
          <select data-list-filter="messages" data-filter-key="status" class="border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs bg-white">
            <option value="all">All Statuses</option>
            <option value="new">New</option>
            <option value="in_progress">In Progress</option>
            <option value="closed">Closed</option>
          </select>
        </div>
      </div>

      {msg && <div class="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">{msg}</div>}

      {photoRemovalOpen > 0 && (
        <div class="mb-5 p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-900 flex flex-wrap items-center justify-between gap-2">
          <div>
            <strong>⚠ {photoRemovalOpen} open DPDP Photo-Removal request{photoRemovalOpen === 1 ? '' : 's'}</strong> — respond promptly and remove or set matching photos to Pending Consent in{' '}
            <a href="/admin/media" class="underline font-bold">Photos &amp; Videos</a>.
          </div>
        </div>
      )}

      {rows.length === 0 ? (
        <div class="p-8 rounded-2xl border border-dashed border-slate-300 text-center text-xs text-slate-500">
          No contact or photo-removal messages received yet.
        </div>
      ) : (
        <div class="space-y-3.5" data-list-container="messages">
          {rows.map((m) => {
            const topic = (m.source || 'contact:general').replace(/^contact:/, '');
            const isPhotoRemoval = topic === 'photo-removal';
            const cleanPhone = (m.phone ?? '').replace(/\D/g, '').slice(-10);
            const status = m.stage || 'new';
            return (
              <div
                data-list-item="messages"
                data-search-text={`${m.ref_code || ''} ${m.parent_name || ''} ${m.phone || ''} ${m.email || ''} ${m.message || ''}`.toLowerCase()}
                data-topic={topic}
                data-status={status}
                class={
                  isPhotoRemoval && status !== 'closed'
                    ? 'bg-red-50/40 p-4 rounded-2xl border-2 border-red-300 space-y-3'
                    : 'bg-white p-4 rounded-2xl border border-slate-200 space-y-3'
                }
              >
                <div class="flex flex-wrap items-start justify-between gap-2">
                  <div class="min-w-0">
                    <div class="flex flex-wrap items-center gap-2">
                      <span
                        class={
                          isPhotoRemoval
                            ? 'px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-red-600 text-white'
                            : 'px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-forest-50 text-forest-900 border border-forest-200'
                        }
                      >
                        {topicLabel(m.source)}
                      </span>
                      <span class="font-mono text-xs font-bold text-slate-500">{m.ref_code}</span>
                      <span class="text-sm font-bold text-slate-900">{m.parent_name || 'Visitor'}</span>
                    </div>
                    <div class="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-3">
                      <a href={`tel:${m.phone}`} class="font-semibold text-forest-800 hover:underline">📞 {m.phone}</a>
                      {cleanPhone.length === 10 && (
                        <a href={`https://wa.me/91${cleanPhone}`} target="_blank" rel="noopener noreferrer" class="font-semibold text-emerald-700 hover:underline">
                          💬 WhatsApp
                        </a>
                      )}
                      {m.email && <a href={`mailto:${m.email}`} class="underline">{m.email}</a>}
                      <span>· {(m.created_at || '').slice(0, 16).replace('T', ' ')}</span>
                    </div>
                  </div>
                  <span
                    class={
                      status === 'closed'
                        ? 'px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-100 text-slate-600'
                        : status === 'in_progress'
                          ? 'px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-50 text-amber-800 border border-amber-200'
                          : 'px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-50 text-emerald-800 border border-emerald-200'
                    }
                  >
                    {status.replace('_', ' ')}
                  </span>
                </div>

                <div class="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
                  {m.message || '(No message text)'}
                </div>

                <form method="post" action={`/admin/messages/${m.id}/update`} class="flex flex-wrap items-center gap-2 pt-1">
                  <input type="hidden" name="csrf_token" value={session.csrfToken} />
                  <select name="stage" aria-label="Message status" class="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs bg-white">
                    <option value="new" selected={status === 'new'}>New</option>
                    <option value="in_progress" selected={status === 'in_progress'}>In Progress</option>
                    <option value="closed" selected={status === 'closed'}>Closed / Resolved</option>
                  </select>
                  <input
                    name="staff_notes"
                    aria-label="Resolution notes"
                    value={m.staff_notes || ''}
                    placeholder="Add office response / resolution note..."
                    class="flex-1 min-w-[200px] border border-slate-200 rounded-lg px-3 py-1.5 text-xs"
                  />
                  <button type="submit" class="px-3.5 py-1.5 rounded-lg bg-forest-900 hover:bg-forest-800 text-white text-xs font-semibold cursor-pointer">
                    Update
                  </button>
                </form>
              </div>
            );
          })}
        </div>
      )}
    </AdminLayout>,
  );
});

adminCrmRoutes.post('/messages/:id/update', requirePermission('crm:write'), async (c) => {
  const session = c.get('session')!;
  const form = await c.req.parseBody();
  if (!verifyCsrfToken(session.csrfToken, String(form.csrf_token ?? ''))) return c.text('Invalid CSRF token', 403);
  const id = c.req.param('id');
  const stage = ['new', 'in_progress', 'closed'].includes(String(form.stage ?? '')) ? String(form.stage) : 'new';
  const notes = String(form.staff_notes ?? '').trim().slice(0, 1000);

  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE leads SET stage = ?, staff_notes = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ? AND kind = 'contact'")
      .bind(stage, notes || null, id),
    c.env.DB.prepare('INSERT INTO audit_log (id, actor_user_id, action, target_type, target_id, meta_json) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(`aud_${crypto.randomUUID().slice(0, 12)}`, session.userId, 'MESSAGE_UPDATED', 'lead', id, JSON.stringify({ stage })),
  ]);
  return c.redirect('/admin/messages?msg=Message+status+updated', 302);
});
