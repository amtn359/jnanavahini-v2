#!/usr/bin/env node
/**
 * Safe, ONE-WAY media sync from live v1 (READ-ONLY) -> v2 Staging (D1 + R2).
 * NEVER writes to or modifies v1 (jnanavahini-db / jnanavahini-media).
 *
 * Usage (from C:\jnanavahini-v2):
 *   node scripts/sync-v1-media-to-staging.mjs
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const V1_D1_NAME = 'jnanavahini-db';
const V1_D1_ID = '30ffc398-8a44-4605-9bfe-f18530c22baf';
const V1_R2 = 'jnanavahini-media';
const STAGING_R2 = 'jnanavahini-media-staging';

const localWranglerBin = path.resolve(process.cwd(), 'node_modules/wrangler/bin/wrangler.js');

function runWrangler(args) {
  if (fs.existsSync(localWranglerBin)) {
    return execFileSync(process.execPath, [localWranglerBin, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  }
  return execFileSync('npx', ['wrangler', ...args], {
    encoding: 'utf8',
    shell: process.platform === 'win32',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function sqlStr(val) {
  if (val === null || val === undefined) return 'NULL';
  return `'${String(val).replace(/'/g, "''")}'`;
}

function guessMime(key) {
  const k = (key || '').toLowerCase();
  if (k.endsWith('.png')) return 'image/png';
  if (k.endsWith('.webp')) return 'image/webp';
  if (k.endsWith('.mp4')) return 'video/mp4';
  if (k.endsWith('.webm')) return 'video/webm';
  return 'image/jpeg';
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jv-v1-sync-'));
const v1ReadOnlyConfig = path.join(tmpDir, 'wrangler-v1-ro.json');
fs.writeFileSync(
  v1ReadOnlyConfig,
  JSON.stringify({
    name: 'v1-readonly-export',
    compatibility_date: '2026-12-01',
    d1_databases: [{ binding: 'DB', database_name: V1_D1_NAME, database_id: V1_D1_ID }],
  }),
  'utf8',
);

try {
  console.log('1) Reading gallery_items from v1 D1 (READ-ONLY)...');
  const rawJson = runWrangler([
    'd1',
    'execute',
    V1_D1_NAME,
    '--config',
    v1ReadOnlyConfig,
    '--remote',
    '--json',
    '--command',
    'SELECT id, type, src, youtube_id, r2_key, en_cap, kn_cap, created_at FROM gallery_items ORDER BY created_at DESC',
  ]);

  const parsed = JSON.parse(rawJson);
  const rows = parsed?.[0]?.results ?? [];
  console.log(`   Found ${rows.length} gallery item(s) in v1.`);

  if (!rows.length) {
    console.log('Nothing to sync.');
    process.exit(0);
  }

  const sqlLines = [
    "INSERT OR IGNORE INTO albums (id, slug, title_en, title_kn, created_at) VALUES ('alb_v1_dec5', 'rajatha-jnana-sambhrama-2026', 'Rajatha Jnana Sambhrama (Dec 2026)', 'ರಜತ ಜ್ಞಾನ ಸಂಭ್ರಮ (ಡಿಸೆಂಬರ್ 2026)', datetime('now'));",
  ];

  let copiedR2 = 0;
  let skippedR2 = 0;

  for (const row of rows) {
    const mediaId = `v1_${String(row.id).replace(/[^a-zA-Z0-9_-]/g, '')}`;
    const enCap = row.en_cap || 'Rajatha Jnana Sambhrama 2026';
    const knCap = row.kn_cap || enCap;
    const createdAt = row.created_at || new Date().toISOString();

    if (row.type === 'youtube' && row.youtube_id) {
      sqlLines.push(
        `INSERT OR IGNORE INTO media (id, album_id, kind, youtube_id, alt_en, alt_kn, caption_en, caption_kn, consent_status, academic_year, created_at) VALUES (${sqlStr(mediaId)}, 'alb_v1_dec5', 'youtube', ${sqlStr(row.youtube_id)}, ${sqlStr(enCap)}, ${sqlStr(knCap)}, ${sqlStr(enCap)}, ${sqlStr(knCap)}, 'not_required', '2026-27', ${sqlStr(createdAt)});`,
      );
      continue;
    }

    let r2Key = row.r2_key || '';
    if (!r2Key && typeof row.src === 'string' && row.src.startsWith('/api/media/')) {
      r2Key = row.src.replace(/^\/api\/media\//, '');
    }
    if (!r2Key) continue;

    const localFile = path.join(tmpDir, `${mediaId}_${path.basename(r2Key).replace(/[^a-zA-Z0-9._-]/g, '_')}`);
    let sizeBytes = 0;
    try {
      runWrangler(['r2', 'object', 'get', `${V1_R2}/${r2Key}`, '--remote', '--file', localFile]);
      sizeBytes = fs.statSync(localFile).size;
      runWrangler([
        'r2',
        'object',
        'put',
        `${STAGING_R2}/${r2Key}`,
        '--remote',
        '--file',
        localFile,
        '--content-type',
        guessMime(r2Key),
      ]);
      copiedR2++;
      console.log(`   [R2 OK] ${r2Key} (${Math.round(sizeBytes / 1024)} KB)`);
    } catch (err) {
      skippedR2++;
      const detail = err?.stderr ? String(err.stderr).trim().split('\n')[0] : String(err?.message ?? err).split('\n')[0];
      console.warn(`   [R2 SKIP] ${r2Key}: ${detail}`);
    }

    const kind = row.type === 'video' ? 'document' : 'image';
    sqlLines.push(
      `INSERT OR IGNORE INTO media (id, album_id, kind, legacy_r2_key, mime_type, alt_en, alt_kn, caption_en, caption_kn, consent_status, size_bytes, academic_year, created_at) VALUES (${sqlStr(mediaId)}, 'alb_v1_dec5', ${sqlStr(kind)}, ${sqlStr(r2Key)}, ${sqlStr(guessMime(r2Key))}, ${sqlStr(enCap)}, ${sqlStr(knCap)}, ${sqlStr(enCap)}, ${sqlStr(knCap)}, 'obtained', ${sizeBytes}, '2026-27', ${sqlStr(createdAt)});`,
    );
  }

  sqlLines.push(
    "INSERT INTO settings (key, value) VALUES ('content_version', strftime('%s', 'now')) ON CONFLICT(key) DO UPDATE SET value = excluded.value;",
  );

  const sqlFile = path.join(tmpDir, 'sync-v1-media.sql');
  fs.writeFileSync(sqlFile, sqlLines.join('\n'), 'utf8');

  console.log(`2) Importing ${rows.length} media rows into v2 Staging D1 (DB --env staging)...`);
  runWrangler(['d1', 'execute', 'DB', '--env', 'staging', '--remote', '--file', sqlFile]);

  console.log(`Done! Synced ${copiedR2} R2 object(s) (${skippedR2} skipped) and ${rows.length} D1 media record(s) into staging.`);
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
