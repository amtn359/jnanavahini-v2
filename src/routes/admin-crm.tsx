import { Hono } from 'hono';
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
          'SELECT id, ref_code, student_name, parent_name, phone, wing_slug, village, bus_needed, hostel_needed, stage, staff_notes, created_at FROM leads WHERE stage = ? ORDER BY created_at DESC LIMIT 100',
        )
          .bind(stageFilter)
          .all<Record<string, string>>()
      ).results ?? []
    : (
        await c.env.DB.prepare(
          'SELECT id, ref_code, student_name, parent_name, phone, wing_slug, village, bus_needed, hostel_needed, stage, staff_notes, created_at FROM leads ORDER BY created_at DESC LIMIT 100',
        ).all<Record<string, string>>()
      ).results ?? [];

  return c.html(
    <AdminLayout title="Admissions CRM" session={session}>
      <div class="flex flex-wrap items-center justify-between gap-3 mb-6">
        <h1 class="text-2xl font-bold text-forest-900">Admissions Enquiries CRM</h1>
        <a href="/admin/leads/export.csv" class="bg-forest-900 text-white px-4 py-2 rounded text-sm font-semibold">
          Export CSV
        </a>
      </div>
      <div class="space-y-4">
        {rows.map((l) => (
          <div class="bg-white p-4 rounded-xl border border-slate-200 text-sm">
            <div class="flex flex-wrap justify-between gap-2 mb-2">
              <strong>{l.ref_code} · {l.student_name} ({l.wing_slug})</strong>
              <span class="text-xs font-semibold bg-forest-50 text-forest-900 px-2 py-0.5 rounded">{l.stage}</span>
            </div>
            <p class="text-slate-700">
              Parent: {l.parent_name} · Village: {l.village} · Bus: {l.bus_needed} · Hostel: {l.hostel_needed}
            </p>
            <div class="mt-2 flex gap-4">
              <a href={`tel:${l.phone}`} class="underline text-forest-800">Call {l.phone}</a>
              <a href={`https://wa.me/91${(l.phone ?? '').replace(/\D/g, '').slice(-10)}`} rel="noopener noreferrer" class="underline text-forest-800">
                WhatsApp
              </a>
            </div>
            <form method="post" action={`/admin/leads/${l.id}/stage`} class="mt-3 flex flex-wrap gap-2 items-center">
              <input type="hidden" name="_csrf" value={session.csrfToken} />
              <select name="stage" class="border rounded px-2 py-1">
                {LEAD_STAGES.map((st) => (
                  <option value={st} selected={st === l.stage}>{st}</option>
                ))}
              </select>
              <input name="staff_notes" value={l.staff_notes ?? ''} placeholder="Staff notes" class="border rounded px-2 py-1 flex-1" />
              <button type="submit" class="bg-forest-800 text-white px-3 py-1 rounded text-xs font-semibold">Update</button>
            </form>
          </div>
        ))}
      </div>
    </AdminLayout>,
  );
});

adminCrmRoutes.post('/leads/:id/stage', requirePermission('crm:write'), async (c) => {
  const session = c.get('session')!;
  const id = c.req.param('id');
  const form = await c.req.parseBody();
  if (!verifyCsrfToken(session.csrfToken, String(form._csrf ?? ''))) return c.text('Invalid CSRF', 403);
  const stage = String(form.stage ?? 'new');
  const notes = String(form.staff_notes ?? '');
  if (!(LEAD_STAGES as readonly string[]).includes(stage)) return c.text('Invalid stage', 400);

  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE leads SET stage = ?, staff_notes = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?")
      .bind(stage, notes, id),
    c.env.DB.prepare('INSERT INTO audit_log (id, actor_user_id, action, target_type, target_id, meta_json) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(`aud_${crypto.randomUUID().slice(0, 12)}`, session.userId, 'lead.stage_updated', 'lead', id, JSON.stringify({ stage })),
  ]);
  return c.redirect('/admin/leads', 302);
});

adminCrmRoutes.get('/leads/export.csv', requirePermission('crm:export'), async (c) => {
  const session = c.get('session')!;
  const { results } = await c.env.DB.prepare(
    'SELECT ref_code, student_name, parent_name, phone, wing_slug, village, bus_needed, hostel_needed, stage, staff_notes, created_at FROM leads ORDER BY created_at DESC',
  ).all<Record<string, unknown>>();

  await c.env.DB.prepare('INSERT INTO audit_log (id, actor_user_id, action, target_type, meta_json) VALUES (?, ?, ?, ?, ?)')
    .bind(`aud_${crypto.randomUUID().slice(0, 12)}`, session.userId, 'leads.csv_exported', 'lead', JSON.stringify({ count: results?.length ?? 0 }))
    .run();

  const csv = buildCsv(
    ['Ref Code', 'Student', 'Parent', 'Phone', 'Wing', 'Village', 'Bus', 'Hostel', 'Stage', 'Notes', 'Created At'],
    (results ?? []).map((r) => [
      r.ref_code, r.student_name, r.parent_name, r.phone, r.wing_slug, r.village, r.bus_needed, r.hostel_needed, r.stage, r.staff_notes, r.created_at,
    ]),
  );
  return c.body(csv, 200, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename="jnanavahini-leads.csv"',
  });
});

adminCrmRoutes.get('/alumni', requirePermission('crm:read'), async (c) => {
  const session = c.get('session')!;
  const { results } = await c.env.DB.prepare(
    'SELECT full_name, father_name, batch_year, wing_studied, education, occupation, organization, city, phone, email, whatsapp_opt_in FROM alumni_records ORDER BY batch_year DESC LIMIT 100',
  ).all<Record<string, unknown>>();

  return c.html(
    <AdminLayout title="Alumni Directory" session={session}>
      <div class="flex flex-wrap items-center justify-between gap-3 mb-6">
        <h1 class="text-2xl font-bold text-forest-900">Alumni Directory</h1>
        <a href="/admin/alumni/export.csv" class="bg-forest-900 text-white px-4 py-2 rounded text-sm font-semibold">
          Export CSV
        </a>
      </div>
      <div class="space-y-3">
        {(results ?? []).map((a) => (
          <div class="bg-white p-4 rounded-xl border border-slate-200 text-sm">
            <strong>{String(a.full_name)}</strong> (S/o or D/o {String(a.father_name)}) · Batch {String(a.batch_year)} · {String(a.wing_studied)}
            <p class="text-slate-700">{String(a.occupation)} at {String(a.organization)} ({String(a.city)}) · {String(a.phone)}</p>
          </div>
        ))}
      </div>
    </AdminLayout>,
  );
});

adminCrmRoutes.get('/alumni/export.csv', requirePermission('crm:export'), async (c) => {
  const session = c.get('session')!;
  const { results } = await c.env.DB.prepare(
    'SELECT full_name, father_name, batch_year, wing_studied, education, occupation, organization, city, phone, email, whatsapp_opt_in, created_at FROM alumni_records ORDER BY batch_year DESC',
  ).all<Record<string, unknown>>();

  await c.env.DB.prepare('INSERT INTO audit_log (id, actor_user_id, action, target_type, meta_json) VALUES (?, ?, ?, ?, ?)')
    .bind(`aud_${crypto.randomUUID().slice(0, 12)}`, session.userId, 'alumni.csv_exported', 'alumni', JSON.stringify({ count: results?.length ?? 0 }))
    .run();

  const csv = buildCsv(
    ['Full Name', 'Father Name', 'Batch', 'Wing Studied', 'Education', 'Occupation', 'Organization', 'City', 'Phone', 'Email', 'WhatsApp Opt-In', 'Registered At'],
    (results ?? []).map((r) => [
      r.full_name, r.father_name, r.batch_year, r.wing_studied, r.education, r.occupation, r.organization, r.city, r.phone, r.email, r.whatsapp_opt_in, r.created_at,
    ]),
  );
  return c.body(csv, 200, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename="jnanavahini-alumni.csv"',
  });
});
