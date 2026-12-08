import { Hono } from 'hono';
import type { Env } from '../env';
import type { AuthVariables } from '../middleware/session';
import { requirePermission } from '../middleware/require-role';
import { verifyCsrfToken } from '../middleware/csrf';
import { AdminLayout } from '../views/AdminLayout';

export const adminOpsRoutes = new Hono<{ Bindings: Env; Variables: AuthVariables }>();

adminOpsRoutes.get('/privacy', requirePermission('crm:export'), (c) => {
  const session = c.get('session')!;
  const msg = c.req.query('msg') ?? '';
  return c.html(
    <AdminLayout title="DPDP Privacy Tool" session={session}>
      <h1 class="text-2xl font-bold text-forest-900 mb-3">DPDP Act 2023 — Data Export &amp; Erasure Tool</h1>
      <p class="text-sm text-slate-700 mb-6">
        Export or erase all Admission Enquiry and Alumni records matching a phone number or email. Every action is recorded in <code>audit_log</code>.
      </p>
      {msg ? <p class="bg-forest-50 text-forest-900 p-3 rounded mb-4 text-sm font-medium">{msg}</p> : null}

      <div class="grid md:grid-cols-2 gap-6 max-w-3xl">
        <form method="post" action="/admin/privacy/export" class="bg-white p-5 rounded-xl border border-slate-200 space-y-3">
          <input type="hidden" name="_csrf" value={session.csrfToken} />
          <h2 class="font-bold text-forest-900">1-Click Data Export (JSON)</h2>
          <input name="identifier" required placeholder="Phone number or email" class="w-full border rounded px-3 py-2 text-sm" />
          <button type="submit" class="bg-forest-900 text-white px-4 py-2 rounded text-sm font-semibold">Export Records</button>
        </form>

        <form method="post" action="/admin/privacy/erase" class="bg-white p-5 rounded-xl border border-red-200 space-y-3">
          <input type="hidden" name="_csrf" value={session.csrfToken} />
          <h2 class="font-bold text-red-800">1-Click Data Erasure</h2>
          <input name="identifier" required placeholder="Phone number or email" class="w-full border rounded px-3 py-2 text-sm" />
          <button type="submit" class="bg-red-700 text-white px-4 py-2 rounded text-sm font-semibold">Erase / Anonymize Records</button>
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
  if (!identifier) return c.text('Identifier required', 400);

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
      JSON.stringify({ erasedAt: new Date().toISOString() }),
    ),
  ]);

  return c.redirect('/admin/privacy?msg=Matching+records+erased+and+logged+to+audit_log', 302);
});

adminOpsRoutes.get('/backups', requirePermission('backups:manage'), async (c) => {
  const session = c.get('session')!;
  const listed = c.env.MEDIA_BUCKET ? await c.env.MEDIA_BUCKET.list({ prefix: 'backups/d1/', limit: 50 }) : null;
  const objects = listed?.objects ?? [];

  return c.html(
    <AdminLayout title="D1 Backups (R2)" session={session}>
      <h1 class="text-2xl font-bold text-forest-900 mb-3">Nightly D1 Backups in R2</h1>
      <p class="text-sm text-slate-700 mb-6">
        Automatic 00:00 IST nightly exports stored under <code>backups/d1/</code>. Primary point-in-time recovery: Cloudflare D1 Time Travel.
      </p>
      <ul class="space-y-2 text-sm">
        {objects.map((o) => (
          <li class="bg-white p-3 rounded border border-slate-200 flex justify-between">
            <span>{o.key}</span>
            <span class="text-slate-600">{o.size} bytes</span>
          </li>
        ))}
      </ul>
    </AdminLayout>,
  );
});
