import { Hono } from 'hono';
import type { Env } from '../env';
import type { AuthVariables } from '../middleware/session';
import { requirePermission } from '../middleware/require-role';
import { verifyCsrfToken } from '../middleware/csrf';
import { AdminLayout } from '../views/AdminLayout';

export const adminOpsRoutes = new Hono<{ Bindings: Env; Variables: AuthVariables }>();

function formatIst(iso: Date | string | undefined): string {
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

adminOpsRoutes.get('/privacy', requirePermission('crm:export'), async (c) => {
  const session = c.get('session')!;
  const msg = c.req.query('msg') ?? '';
  const err = c.req.query('error') ?? '';
  const lookup = (c.req.query('lookup') ?? '').trim();

  let matchedLeads = 0;
  let matchedAlumni = 0;
  if (lookup && c.env.DB) {
    const [lRow, aRow] = await Promise.all([
      c.env.DB.prepare('SELECT COUNT(*) AS c FROM leads WHERE phone = ? OR email = ?').bind(lookup, lookup).first<{ c: number }>(),
      c.env.DB.prepare('SELECT COUNT(*) AS c FROM alumni_records WHERE phone = ? OR email = ?').bind(lookup, lookup).first<{ c: number }>(),
    ]);
    matchedLeads = lRow?.c ?? 0;
    matchedAlumni = aRow?.c ?? 0;
  }

  return c.html(
    <AdminLayout title="DPDP Privacy Tool" session={session} activeNav="privacy">
      <div class="mb-5">
        <h1 class="font-heading text-2xl font-bold text-forest-900">DPDP Act 2023 — Data Export &amp; Erasure Tool</h1>
        <p class="text-xs text-slate-600 mt-1">
          First look up matching Admission, Contact, and Alumni records by phone number or email. Every export and erasure is permanently recorded in <code>audit_log</code>.
        </p>
      </div>

      {msg ? <p class="bg-emerald-50 border border-emerald-200 text-emerald-900 p-3 rounded-xl mb-4 text-xs font-semibold">{msg}</p> : null}
      {err ? <p class="bg-red-50 border border-red-200 text-red-700 p-3 rounded-xl mb-4 text-xs font-semibold">{err}</p> : null}

      {/* Step 1: Find Matching Records */}
      <form method="get" action="/admin/privacy" class="bg-white p-5 rounded-2xl border border-slate-200 mb-6 max-w-3xl space-y-3">
        <h2 class="font-bold text-sm text-forest-900">Step 1 — Find Matching Records</h2>
        <div class="flex flex-wrap items-end gap-3">
          <div class="flex-1 min-w-[240px]">
            <label for="dpdp-lookup" class="block text-xs font-semibold text-slate-700 mb-1">Phone Number or Email Address *</label>
            <input
              id="dpdp-lookup"
              name="lookup"
              value={lookup}
              required
              placeholder="e.g., 9876543210 or parent@example.com"
              class="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-sm"
            />
          </div>
          <button type="submit" class="px-5 py-2 rounded-xl bg-forest-900 hover:bg-forest-800 text-white text-sm font-semibold cursor-pointer">
            Find Records
          </button>
        </div>

        {lookup && (
          <div class="mt-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800">
            <strong>Lookup Result for "{lookup}":</strong>{' '}
            {matchedLeads + matchedAlumni === 0 ? (
              <span class="text-slate-500">No matching records found in Enquiries, Messages, or Alumni.</span>
            ) : (
              <span>
                Found <strong>{matchedLeads}</strong> Enquiry / Contact record{matchedLeads === 1 ? '' : 's'} and{' '}
                <strong>{matchedAlumni}</strong> Alumni record{matchedAlumni === 1 ? '' : 's'}.
              </span>
            )}
          </div>
        )}
      </form>

      {/* Step 2: Export or Confirmed Erase */}
      <div class="grid md:grid-cols-2 gap-6 max-w-3xl">
        <form method="post" action="/admin/privacy/export" class="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
          <input type="hidden" name="_csrf" value={session.csrfToken} />
          <h2 class="font-bold text-sm text-forest-900">Step 2A — Data Export (JSON)</h2>
          <div>
            <label for="dpdp-export-id" class="block text-xs font-semibold text-slate-700 mb-1">Phone or Email *</label>
            <input
              id="dpdp-export-id"
              name="identifier"
              value={lookup}
              required
              placeholder="Phone number or email"
              class="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <button type="submit" class="bg-forest-900 hover:bg-forest-800 text-white px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer">
            Download JSON Export
          </button>
        </form>

        <form method="post" action="/admin/privacy/erase" class="bg-white p-5 rounded-2xl border-2 border-red-200 space-y-3">
          <input type="hidden" name="_csrf" value={session.csrfToken} />
          <h2 class="font-bold text-sm text-red-800">Step 2B — Permanent Data Erasure</h2>
          <div>
            <label for="dpdp-erase-id" class="block text-xs font-semibold text-slate-700 mb-1">Phone or Email *</label>
            <input
              id="dpdp-erase-id"
              name="identifier"
              value={lookup}
              required
              placeholder="Phone number or email"
              class="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label for="dpdp-erase-reason" class="block text-xs font-semibold text-slate-700 mb-1">Request Reference / Reason *</label>
            <input
              id="dpdp-erase-reason"
              name="reason"
              required
              placeholder="e.g., Parent email request / Ref JV-2026-..."
              class="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label for="dpdp-erase-confirm" class="block text-xs font-semibold text-red-800 mb-1">Type ERASE to confirm *</label>
            <input
              id="dpdp-erase-confirm"
              name="confirm_text"
              required
              pattern="ERASE"
              placeholder="Type ERASE in capital letters"
              class="w-full border border-red-300 rounded-xl px-3 py-2 text-sm font-mono"
            />
          </div>
          <button
            type="submit"
            data-confirm="Permanently anonymize/erase all matching records? This cannot be undone."
            class="bg-red-700 hover:bg-red-800 text-white px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
          >
            Confirm &amp; Erase Records
          </button>
        </form>
      </div>
    </AdminLayout>,
  );
});

adminOpsRoutes.post('/privacy/export', requirePermission('crm:export'), async (c) => {
  const session = c.get('session')!;
  const form = await c.req.parseBody();
  if (!verifyCsrfToken(session.csrfToken, String(form._csrf ?? ''))) return c.text('Invalid CSRF', 403);
  const identifier = String(form.identifier ?? '').trim();
  if (!identifier) return c.text('Identifier required', 400);

  const leads =
    (await c.env.DB.prepare('SELECT * FROM leads WHERE phone = ? OR email = ?').bind(identifier, identifier).all()).results ?? [];
  const alumni =
    (await c.env.DB.prepare('SELECT * FROM alumni_records WHERE phone = ? OR email = ?').bind(identifier, identifier).all()).results ?? [];

  await c.env.DB.prepare('INSERT INTO audit_log (id, actor_user_id, action, target_type, meta_json) VALUES (?, ?, ?, ?, ?)')
    .bind(`aud_${crypto.randomUUID().slice(0, 12)}`, session.userId, 'privacy.data_exported', 'person', JSON.stringify({ leads: leads.length, alumni: alumni.length }))
    .run();

  return c.body(JSON.stringify({ exportedAt: new Date().toISOString(), leads, alumni }, null, 2), 200, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Disposition': 'attachment; filename="jnanavahini-privacy-export.json"',
  });
});

adminOpsRoutes.post('/privacy/erase', requirePermission('crm:export'), async (c) => {
  const session = c.get('session')!;
  const form = await c.req.parseBody();
  if (!verifyCsrfToken(session.csrfToken, String(form._csrf ?? ''))) return c.text('Invalid CSRF', 403);
  const identifier = String(form.identifier ?? '').trim();
  const confirmText = String(form.confirm_text ?? '').trim();
  const reason = String(form.reason ?? '').trim().slice(0, 300);
  if (!identifier) return c.redirect('/admin/privacy?error=Phone+or+email+is+required', 302);
  if (confirmText !== 'ERASE') {
    return c.redirect(`/admin/privacy?lookup=${encodeURIComponent(identifier)}&error=Please+type+ERASE+in+capital+letters+to+confirm`, 302);
  }

  await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE leads SET student_name = '[ERASED]', parent_name = '[ERASED]', phone = '[ERASED]', email = NULL, village = NULL, message = NULL, anonymized_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
       WHERE phone = ? OR email = ?`,
    ).bind(identifier, identifier),
    c.env.DB.prepare('DELETE FROM alumni_records WHERE phone = ? OR email = ?').bind(identifier, identifier),
    c.env.DB.prepare('INSERT INTO audit_log (id, actor_user_id, action, target_type, meta_json) VALUES (?, ?, ?, ?, ?)').bind(
      `aud_${crypto.randomUUID().slice(0, 12)}`,
      session.userId,
      'privacy.data_erased',
      'person',
      JSON.stringify({ erasedAt: new Date().toISOString(), reason }),
    ),
  ]);

  return c.redirect('/admin/privacy?msg=Matching+records+erased+and+logged+to+audit_log', 302);
});

adminOpsRoutes.get('/backups', requirePermission('backups:manage'), async (c) => {
  const session = c.get('session')!;
  const listed = c.env.MEDIA_BUCKET ? await c.env.MEDIA_BUCKET.list({ prefix: 'backups/d1/', limit: 100 }) : null;
  const objects = (listed?.objects ?? []).slice().sort((a, b) => b.key.localeCompare(a.key));

  // Group per-table nightly exports by YYYY-MM-DD
  const groups = new Map<string, { date: string; totalBytes: number; uploaded: string; files: Array<{ key: string; name: string; sizeKb: number }> }>();
  for (const o of objects) {
    const parts = o.key.split('/');
    const dateKey = parts[2] || 'Other';
    const fileName = parts[parts.length - 1] || o.key;
    const entry = groups.get(dateKey) ?? { date: dateKey, totalBytes: 0, uploaded: formatIst(o.uploaded), files: [] };
    entry.totalBytes += o.size;
    entry.files.push({ key: o.key, name: fileName, sizeKb: Math.max(1, Math.round(o.size / 1024)) });
    groups.set(dateKey, entry);
  }
  const nightList = Array.from(groups.values());

  return c.html(
    <AdminLayout title="D1 Backups (R2)" session={session} activeNav="backups">
      <div class="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h1 class="font-heading text-2xl font-bold text-forest-900">Nightly D1 Backups in R2</h1>
          <p class="text-xs text-slate-600 mt-1">
            Automatic 00:00 IST nightly exports stored under <code>backups/d1/</code>. Primary point-in-time recovery: Cloudflare D1 Time Travel.
          </p>
        </div>
        <a href="/admin/users/backup.json" class="px-4 py-2 rounded-xl bg-forest-900 hover:bg-forest-800 text-white text-xs font-semibold">
          ↓ Download Full D1 Backup (JSON)
        </a>
      </div>

      {nightList.length === 0 ? (
        <div class="p-8 rounded-2xl border border-dashed border-slate-300 text-center text-xs text-slate-500">
          No nightly R2 backup snapshots found yet.
        </div>
      ) : (
        <div class="space-y-3">
          {nightList.map((g, idx) => (
            <details open={idx === 0} class="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <summary class="px-4 py-3.5 cursor-pointer flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50 select-none">
                <div class="flex items-center gap-2.5">
                  <span class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                    ✓ {g.files.length} tables
                  </span>
                  <span class="font-bold text-sm text-forest-900">{g.date}</span>
                  {g.uploaded && <span class="text-xs text-slate-500">· {g.uploaded}</span>}
                </div>
                <span class="text-xs font-semibold text-slate-600">{Math.max(1, Math.round(g.totalBytes / 1024))} KB total ▾</span>
              </summary>
              <ul class="divide-y divide-slate-100 border-t border-slate-100 text-xs">
                {g.files.map((f) => (
                  <li class="px-4 py-2.5 flex items-center justify-between gap-3">
                    <span class="font-mono text-slate-700 truncate">{f.name}</span>
                    <div class="flex items-center gap-3 shrink-0">
                      <span class="text-slate-500">{f.sizeKb} KB</span>
                      <a href={`/admin/users/backups/download?key=${encodeURIComponent(f.key)}`} class="font-bold text-forest-800 hover:underline">
                        Download ↓
                      </a>
                    </div>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      )}
    </AdminLayout>,
  );
});
