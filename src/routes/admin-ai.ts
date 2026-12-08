import { Hono } from 'hono';
import type { Env } from '../env';
import type { AuthVariables } from '../middleware/session';
import { requirePermission } from '../middleware/require-role';
import { verifyCsrfToken } from '../middleware/csrf';
import { recordAiUsage } from './analytics';

export const adminAiRoutes = new Hono<{ Bindings: Env; Variables: AuthVariables }>();

const TEXT_MODELS = [
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  '@cf/google/gemma-4-26b-a4b-it',
  '@cf/meta/llama-3.1-8b-instruct-fp8-fast',
] as const;

const VISION_MODEL = '@cf/meta/llama-4-scout-17b-16e-instruct';
const TRANSLATE_MODEL = '@cf/ai4bharat/indictrans2-en-indic-1B';

async function runTextModel(
  ai: Ai,
  system: string,
  user: string,
  maxTokens = 650,
): Promise<{ text: string; model: string; neuronsEst: number }> {
  for (const model of TEXT_MODELS) {
    try {
      const res = (await ai.run(model as keyof AiModels, {
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        max_tokens: maxTokens,
        temperature: 0.25,
      } as never)) as { response?: string; choices?: Array<{ message?: { content?: string } }> };
      const text = (res?.response ?? res?.choices?.[0]?.message?.content ?? '').trim();
      if (text) {
        const neuronsEst = model.includes('8b') ? 25 : model.includes('26b') ? 55 : 90;
        return { text, model, neuronsEst };
      }
    } catch {
      // Try next fallback model
    }
  }
  return { text: '', model: 'fallback', neuronsEst: 0 };
}

async function translateEnToKn(ai: Ai, text: string): Promise<{ translated: string; model: string; neuronsEst: number }> {
  const clean = text.trim();
  if (!clean) return { translated: '', model: 'none', neuronsEst: 0 };

  try {
    const out = (await ai.run(TRANSLATE_MODEL as keyof AiModels, {
      text: clean.slice(0, 1500),
      source_lang: 'eng_Latn',
      target_lang: 'kan_Knda',
    } as never)) as { translated_text?: string; response?: string };
    const tr = (out?.translated_text ?? out?.response ?? '').trim();
    if (tr) return { translated: tr, model: TRANSLATE_MODEL, neuronsEst: 20 };
  } catch {
    // Fall back to LLM translation
  }

  const llm = await runTextModel(
    ai,
    'You are an expert Karnataka Kannada institutional translator for Jnanavahini Institutions, Koppa. Translate the user text accurately into natural, formal Kannada (ಕನ್ನಡ). Output ONLY the Kannada translation with no extra commentary.',
    clean.slice(0, 1500),
    500,
  );
  return { translated: llm.text || clean, model: llm.model, neuronsEst: llm.neuronsEst };
}

function extractJsonObject(raw: string): Record<string, string> | null {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(raw.slice(start, end + 1)) as Record<string, string>;
  } catch {
    return null;
  }
}

adminAiRoutes.post('/api/copilot', requirePermission('content:draft'), async (c) => {
  const session = c.get('session')!;
  const body: Record<string, unknown> = await c.req.json<Record<string, unknown>>().catch(() => ({} as Record<string, unknown>));
  const csrf = String(body.csrf_token ?? c.req.header('X-CSRF-Token') ?? '');
  if (!verifyCsrfToken(session.csrfToken, csrf)) {
    return c.json({ error: 'Invalid CSRF token' }, 403);
  }

  const action = String(body.action ?? '').trim();
  const ai = c.env?.AI;
  if (!ai) {
    return c.json({ error: 'Workers AI binding is not configured in this environment.' }, 503);
  }

  // 1. Auto-translate single or batch EN -> KN
  if (action === 'translate') {
    const texts = Array.isArray(body.texts)
      ? (body.texts as unknown[]).map((t: unknown) => String(t ?? ''))
      : [String(body.text ?? '')];
    const results: string[] = [];
    let totalNeurons = 0;
    let lastModel = TRANSLATE_MODEL;
    for (const item of texts.slice(0, 8)) {
      const r = await translateEnToKn(ai, item);
      results.push(r.translated);
      totalNeurons += r.neuronsEst;
      lastModel = r.model;
    }
    await recordAiUsage(c.env.DB, {
      modelId: `copilot:translate:${lastModel}`,
      neuronsEst: totalNeurons,
      lang: 'kn',
      redactedQuery: `translate(${results.length})`,
    });
    return c.json({ ok: true, translated: results[0] ?? '', translations: results, model: lastModel });
  }

  // 2. AI Circular Drafter (1 rough line -> EN + KN notice + WhatsApp message)
  if (action === 'draft_notice') {
    const prompt = String(body.prompt ?? '').trim().slice(0, 400);
    if (!prompt) return c.json({ error: 'Please enter a short description for the circular.' }, 400);

    const sys = `You are the official communications assistant for Jnanavahini Institutions, Koppa (Nachiketha School & Jnanavahini PU College, Seva Vahini Trust).
Given a 1-line staff note, output STRICT JSON with keys:
- "en_title": concise English notice headline (<= 90 chars)
- "en_body": clear 2-3 sentence English notice body
- "kn_title": natural formal Kannada headline
- "kn_body": clear 2-3 sentence formal Kannada notice body
- "whatsapp_message": ready-to-send bilingual WhatsApp parent broadcast starting with "Namaskara Parents / ನಮಸ್ಕಾರ ಪೋಷಕರೇ,"
Never invent phone numbers or dates not in the prompt. Always refer to PU admissions as "PUC" (not "II PUC"). Output ONLY valid JSON.`;

    const res = await runTextModel(ai, sys, prompt, 750);
    const parsed = extractJsonObject(res.text);
    await recordAiUsage(c.env.DB, {
      modelId: `copilot:draft_notice:${res.model}`,
      neuronsEst: res.neuronsEst,
      lang: 'en',
      redactedQuery: prompt.slice(0, 120),
    });
    if (!parsed) {
      return c.json({ error: 'AI could not format the draft. Please try rephrasing.' }, 502);
    }
    return c.json({ ok: true, draft: parsed, model: res.model });
  }

  // 3. Vision AI Bilingual Photo Captioning
  if (action === 'caption_photo') {
    const dataUrl = String(body.image_data_url ?? '');
    const album = String(body.album ?? 'Campus Life').slice(0, 80);
    const match = dataUrl.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
    if (!match) {
      return c.json({ error: 'Please select a valid JPEG, PNG, or WebP photo first.' }, 400);
    }

    let captionEn = `Campus highlight from ${album} at Jnanavahini Institutions, Koppa`;
    let captionKn = `ಜ್ಞಾನವಾಹಿನೀ ಶಿಕ್ಷಣ ಸಂಸ್ಥೆ, ಕೊಪ್ಪ — ${album} ಕಾರ್ಯಕ್ರಮದ ಸುಂದರ ಕ್ಷಣ`;
    let neuronsEst = 45;
    let usedModel = VISION_MODEL;

    try {
      const visionRes = (await ai.run(VISION_MODEL as keyof AiModels, {
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: `Write a warm, respectful 1-sentence caption for this school/college photo from "${album}" at Jnanavahini Institutions, Koppa. Return STRICT JSON: {"caption_en":"...","caption_kn":"..."} (English and formal Kannada). Do not guess student names.`,
              },
              { type: 'image_url', image_url: { url: dataUrl } },
            ],
          },
        ],
        max_tokens: 220,
      } as never)) as { response?: string; choices?: Array<{ message?: { content?: string } }> };
      const raw = (visionRes?.response ?? visionRes?.choices?.[0]?.message?.content ?? '').trim();
      const parsed = extractJsonObject(raw);
      if (parsed?.caption_en) captionEn = parsed.caption_en;
      if (parsed?.caption_kn) captionKn = parsed.caption_kn;
      else if (parsed?.caption_en) {
        const tr = await translateEnToKn(ai, parsed.caption_en);
        captionKn = tr.translated;
        neuronsEst += tr.neuronsEst;
      }
    } catch {
      usedModel = 'fallback';
      neuronsEst = 0;
    }

    await recordAiUsage(c.env.DB, {
      modelId: `copilot:caption_photo:${usedModel}`,
      neuronsEst,
      lang: 'en',
      redactedQuery: `caption_photo:${album}`,
    });
    return c.json({ ok: true, caption_en: captionEn, caption_kn: captionKn, model: usedModel });
  }

  // 4. AI Admissions Trust Summary
  if (action === 'admissions_summary') {
    const leads = (
      await c.env.DB.prepare(
        `SELECT wing_slug, village, bus_needed, hostel_needed, stage, created_at
         FROM leads ORDER BY created_at DESC LIMIT 60`,
      ).all<Record<string, string>>()
    ).results ?? [];

    if (leads.length === 0) {
      return c.json({
        ok: true,
        summary: 'No admission inquiries recorded yet. Once parents submit inquiries, AI Trust Summary will highlight wing demand, rural villages, and bus/hostel trends.',
      });
    }

    const compact = leads.map((l) => `${l.wing_slug || 'general'}|${l.village || 'unknown'}|bus:${l.bus_needed}|hostel:${l.hostel_needed}|stage:${l.stage}`).join('\n');
    const res = await runTextModel(
      ai,
      'You are an academic admissions analyst for Seva Vahini Trust (R.), Koppa. Write a concise 4-bullet executive summary for Trust leadership covering: (1) top demanded wings, (2) rural village reach & bus/hostel demand, (3) funnel stages needing follow-up, and (4) one recommended action. Keep it crisp and factual.',
      `Total recent inquiries: ${leads.length}\nRows (wing|village|bus|hostel|stage):\n${compact}`,
      420,
    );
    await recordAiUsage(c.env.DB, {
      modelId: `copilot:admissions_summary:${res.model}`,
      neuronsEst: res.neuronsEst,
      lang: 'en',
      redactedQuery: `admissions_summary(${leads.length})`,
    });
    return c.json({ ok: true, summary: res.text, model: res.model });
  }

  // 5. AI Admissions Reply Drafter (per lead)
  if (action === 'admissions_reply') {
    const leadId = String(body.lead_id ?? '').trim();
    const lead = await c.env.DB.prepare(
      'SELECT ref_code, student_name, parent_name, wing_slug, village, bus_needed, hostel_needed, message FROM leads WHERE id = ?',
    )
      .bind(leadId)
      .first<Record<string, string>>();
    if (!lead) return c.json({ error: 'Lead not found.' }, 404);

    const res = await runTextModel(
      ai,
      `You are the Admissions Office at Jnanavahini Institutions, Koppa. Draft a warm, concise WhatsApp reply (English followed by Kannada) acknowledging the parent's inquiry.
Mention their Reference Code, student's wing, and briefly note school bus / PU hostel availability if requested.
For PU inquiries include Pradeep K R (8762564754) / jnanavahinipu@gmail.com; for school inquiries include School Office (jnanavahinihighschool@gmail.com). Never invent fee numbers.`,
      JSON.stringify(lead),
      450,
    );
    await recordAiUsage(c.env.DB, {
      modelId: `copilot:admissions_reply:${res.model}`,
      neuronsEst: res.neuronsEst,
      lang: 'en',
      redactedQuery: `admissions_reply:${lead.wing_slug || 'general'}`,
    });
    return c.json({ ok: true, reply: res.text, model: res.model });
  }

  return c.json({ error: `Unsupported copilot action: ${action}` }, 400);
});
