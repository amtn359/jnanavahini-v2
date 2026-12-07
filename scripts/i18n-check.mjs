import fs from 'node:fs';
import path from 'node:path';

const localesDir = path.resolve(process.cwd(), 'src/lib/i18n/locales');
const en = JSON.parse(fs.readFileSync(path.join(localesDir, 'en.json'), 'utf8'));
const kn = JSON.parse(fs.readFileSync(path.join(localesDir, 'kn.json'), 'utf8'));

const enKeys = Object.keys(en).sort();
const knKeys = Object.keys(kn).sort();

const missingInKn = enKeys.filter((k) => !(k in kn) || String(kn[k]).trim() === '');
const missingInEn = knKeys.filter((k) => !(k in en) || String(en[k]).trim() === '');

if (missingInKn.length > 0 || missingInEn.length > 0) {
  if (missingInKn.length > 0) {
    console.error('Missing or empty in kn.json:', missingInKn);
  }
  if (missingInEn.length > 0) {
    console.error('Missing or empty in en.json:', missingInEn);
  }
  process.exit(1);
}

console.log(`i18n:check PASSED — ${enKeys.length} keys verified in en.json and kn.json.`);
