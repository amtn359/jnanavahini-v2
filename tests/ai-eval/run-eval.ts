import fs from 'node:fs';
import path from 'node:path';
import { app } from '../../src/index';

interface GoldenCase {
  lang: 'en' | 'kn';
  q: string;
  must: string[];
  forbid: string[];
}

const lines = fs
  .readFileSync(path.resolve(process.cwd(), 'tests/ai-eval/golden.jsonl'), 'utf8')
  .trim()
  .split('\n');

let passed = 0;
let forbiddenHits = 0;

for (const line of lines) {
  const item = JSON.parse(line) as GoldenCase;
  const res = await app.request(
    'https://staging.jnanavahinikoppa.in/api/chat',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://staging.jnanavahinikoppa.in' },
      body: JSON.stringify({ message: item.q, lang: item.lang }),
    },
    { ENVIRONMENT: 'staging' } as never,
  );
  const data = (await res.json()) as { answer: string };
  const ans = data.answer ?? '';
  const mustOk = item.must.every((m) => ans.toLowerCase().includes(m.toLowerCase()));
  const forbidHit = item.forbid.some((f) => ans.toLowerCase().includes(f.toLowerCase()));
  if (forbidHit) forbiddenHits++;
  if (mustOk && !forbidHit) passed++;
  else console.error('FAIL:', item.q, '=>', ans);
}

const pct = Math.round((passed / lines.length) * 100);
console.log(`JnanaMitra Golden Eval: ${passed}/${lines.length} (${pct}%), forbiddenHits=${forbiddenHits}`);
if (pct < 90 || forbiddenHits > 0) process.exit(1);
