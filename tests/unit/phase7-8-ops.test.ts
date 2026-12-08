import { describe, expect, it } from 'vitest';
import { app } from '../../src/index';
import { rowsToJsonl } from '../../src/jobs/backup-r2';

const mockEnv = { ENVIRONMENT: 'staging', SITE_URL: 'https://staging.jnanavahinikoppa.in' } as never;

describe('Phases 7 & 8: Privacy Tool, Health Monitor & Nightly Backups', () => {
  it('returns structured health checks on /api/health', async () => {
    const res = await app.request('/api/health', {}, mockEnv);
    expect(res.status).toBe(200);
    const data = (await res.json()) as { status: string; checks: { d1: boolean; r2: boolean; ai: boolean } };
    expect(data.status).toBe('ok');
    expect(data.checks).toHaveProperty('d1');
    expect(data.checks).toHaveProperty('r2');
    expect(data.checks).toHaveProperty('ai');
  });

  it('protects /admin/privacy and /admin/backups from unauthenticated access', async () => {
    expect((await app.request('/admin/privacy', {}, mockEnv)).status).toBe(401);
    expect((await app.request('/admin/backups', {}, mockEnv)).status).toBe(401);
  });

  it('serializes D1 backup rows to valid JSONL', () => {
    const jsonl = rowsToJsonl([{ id: '1', name: 'Koppa' }, { id: '2', name: 'ಕೊಪ್ಪ' }]);
    const lines = jsonl.trim().split('\n');
    expect(lines).toHaveLength(2);
    expect(JSON.parse(lines[1]!).name).toBe('ಕೊಪ್ಪ');
  });

  it('includes lazy-loaded JnanaMitra island on public pages with zero inline onclick', async () => {
    const html = await (await app.request('/en/', {}, mockEnv)).text();
    expect(html).toContain('id="jnanamitra-root"');
    expect(html).toContain('/assets/js/jnanamitra.js');
    expect(html).not.toContain('onclick=');
  });
});
