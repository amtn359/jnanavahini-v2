import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../env';
import { parseLang } from '../lib/i18n/t';
import { AI_LIMITS, AI_MODELS } from '../config/models';
import { SITE_CONFIG } from '../config/site';
import { redact } from '../lib/log';
import { searchContent } from '../lib/search';
import { isPromptInjection, stripUnverifiedContacts } from '../lib/ai/guardrails';
import { matchZeroNeuronShortcut } from '../lib/ai/contact-router';

export const chatRoutes = new Hono<{ Bindings: Env }>();

const ChatSchema = z.object({
  message: z.string().trim().min(1).max(600),
  lang: z.enum(['en', 'kn']).default('en'),
});

function todayIst(): string {
  const now = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  return now.toISOString().slice(0, 10);
}

async function logAiUsage(
  db: D1Database | undefined,
  opts: { modelId: string; neurons: number; wasShortcut: boolean; lang: string; query: string },
): Promise<string> {
  const id = `ai_${crypto.randomUUID().slice(0, 12)}`;
  if (!db) return id;
  try {
    await db
      .prepare(
        `INSERT INTO ai_usage (id, day_ist, model_id, neurons_est, was_shortcut, lang, redacted_query)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(id, todayIst(), opts.modelId, opts.neurons, opts.wasShortcut ? 1 : 0, opts.lang, redact(opts.query))
      .run();
  } catch {
    // Do not fail chat response if analytics insert fails
  }
  return id;
}

chatRoutes.post('/api/chat', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = ChatSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: 'Invalid message' }, 400);

  const { message } = parsed.data;
  const lang = parseLang(parsed.data.lang);

  // 1. Refuse prompt injection (0 neurons)
  if (isPromptInjection(message)) {
    const usageId = await logAiUsage(c.env?.DB, {
      modelId: 'guardrail-refusal',
      neurons: 0,
      wasShortcut: true,
      lang,
      query: message,
    });
    return c.json({
      id: usageId,
      answer:
        lang === 'kn'
          ? 'ಕ್ಷಮಿಸಿ, ನಾನು ಜ್ಞಾನವಾಹಿನೀ ಕೊಪ್ಪ ಶಾಲೆ, ಪಿಯು ಕಾಲೇಜು ಮತ್ತು ನವಚೇತನ ಕೇಂದ್ರದ ಅಧಿಕೃತ ಮಾಹಿತಿಯನ್ನು ಮಾತ್ರ ನೀಡಬಲ್ಲೆ.'
          : 'Sorry, I can only answer official questions about Jnanavahini Institutions, Nachiketha School, PU College, and Navachetana Centre in Koppa.',
      links: [{ label: lang === 'kn' ? 'ಕಚೇರಿ ಸಂಪರ್ಕಿಸಿ' : 'Contact Office', url: `/${lang}/contact` }],
      llmCalled: false,
      neuronsUsed: 0,
    });
  }

  // 2. Zero-neuron deterministic intent shortcut (0 LLM calls)
  const shortcut = matchZeroNeuronShortcut(message, lang);
  if (shortcut) {
    const usageId = await logAiUsage(c.env?.DB, {
      modelId: `shortcut:${shortcut.intent}`,
      neurons: 0,
      wasShortcut: true,
      lang,
      query: message,
    });
    return c.json({
      id: usageId,
      answer: stripUnverifiedContacts(shortcut.answer),
      links: shortcut.links,
      llmCalled: false,
      neuronsUsed: 0,
    });
  }

  // 3. Retrieve FTS5 context + check daily neuron cap (90% threshold)
  const hits = c.env?.DB ? await searchContent(c.env.DB, message, lang, 6) : [];
  let usedToday = 0;
  if (c.env?.DB) {
    const row = await c.env.DB.prepare('SELECT COALESCE(SUM(neurons_est), 0) AS total FROM ai_usage WHERE day_ist = ?')
      .bind(todayIst())
      .first<{ total: number }>();
    usedToday = Number(row?.total ?? 0);
  }

  const budgetExceeded = usedToday >= AI_LIMITS.dailyFreeNeuronCap * AI_LIMITS.faqFallbackThresholdRatio;
  if (!c.env?.AI || budgetExceeded) {
    const fallbackText =
      hits.length > 0
        ? hits.map((h) => `• ${h.title}: ${h.snippet}`).join('\n')
        : `Please contact School Office (${SITE_CONFIG.contacts.school.email}) or PU College (${SITE_CONFIG.contacts.puc.email} / 8762564754).`;
    const usageId = await logAiUsage(c.env?.DB, {
      modelId: 'fts5-fallback',
      neurons: 0,
      wasShortcut: true,
      lang,
      query: message,
    });
    return c.json({
      id: usageId,
      answer: stripUnverifiedContacts(fallbackText),
      links: hits.slice(0, 3).map((h) => ({ label: h.title, url: h.url })),
      llmCalled: false,
      neuronsUsed: 0,
    });
  }

  // 4. Workers AI via AI Gateway with model fallback chain + live upcoming events context
  let upcomingEventsText = '';
  if (c.env?.DB) {
    try {
      const evRows = (
        await c.env.DB.prepare(
          `SELECT e.starts_at, e.location, ei.title
           FROM events e
           JOIN events_i18n ei ON ei.event_id = e.id AND ei.lang = ?
           WHERE e.status = 'published' AND substr(e.starts_at, 1, 10) >= ?
           ORDER BY e.starts_at ASC LIMIT 5`,
        )
          .bind(lang, todayIst())
          .all<{ starts_at: string; location: string; title: string }>()
      ).results ?? [];
      if (evRows.length > 0) {
        upcomingEventsText =
          'Upcoming Campus Events:\n' +
          evRows.map((ev) => `- ${ev.starts_at.slice(0, 10)}: ${ev.title} (${ev.location})`).join('\n');
      }
    } catch {
      // Non-fatal fallback
    }
  }
  const contextText = [upcomingEventsText, hits.map((h) => `[${h.title}](${h.url}): ${h.snippet}`).join('\n')]
    .filter(Boolean)
    .join('\n\n');
  const systemPrompt = [
    `You are JnanaMitra, the official bilingual assistant for ${SITE_CONFIG.institution.nameEn} (Kalidasa Road, Koppa – 577126, Karnataka; founded May 23, 2002; Silver Jubilee 2002–2026).`,
    `Today (IST): ${todayIst()}. Reply concisely in ${lang === 'kn' ? 'Kannada' : 'English'}.`,
    'Never invent fee amounts, phone numbers, or emails. Only cite verified facts below. Always refer to PU admissions as "PUC" (not "II PUC").',
    'Key Verified Facts: 742+ students (Pre-KG to PUC + Navachetana) & 50 staff; 12 consecutive years 100% SSLC (1st in Koppa Taluk, 6th in State); maiden 2025–26 II PUC board batch 100% pass (11 students: 8 Distinctions, 3 First Class; only 100% PU college in Koppa Taluk); PU streams PCMB, PCMC, EBCA with JEE/NEET/K-CET/CA & CS coaching, >95% SSLC merit fee concession & separate Boys/Girls hostels; daily 9:30 AM start with 30-min morning prayer; 20+ yrs free Sharada Prasada mid-day meals by Sringeri Sri Matha; 30-computer lab, Science Labs, DigiLab, weekly Prathibha Pradarshini; Navachetana 100% Free Special Education since Feb 26, 2006; Silver Jubilee ₹2.30 Cr Rajatha Bhavana inaugurated Dec 5, 2026.',
    'Leadership: Hon. President Sri S.V. Venkateshmurthy, Society President Dr. G.S. Mahabala, Secretary Sri K.C. Asthik Hebbar, Trust President Sri B.K. Ganesh Rao, Principal Sri Pradeep K.R., Primary Headmistress Smt. Asha T.V.',
    `Verified Contacts: School=${SITE_CONFIG.contacts.school.email}, PU=${SITE_CONFIG.contacts.puc.email} (8762564754 / 9481425791 / 9611045212), Trust=${SITE_CONFIG.contacts.trust.email}.`,
    'Verified Bank Accounts: (1) Seva Vahini Trust (80G/12A/CSR): Karnataka Bank Koppa, SB A/c 4102500101084001, IFSC KARB0000410. (2) Silver Jubilee Appeal: Indian Bank Koppa, Jnanavahini Shikshana samsthe Rajatha Mahothsava Samithi, SB A/c 8399328620, IFSC IDIB000K047.',
    contextText ? `Context:\n${contextText}` : '',
  ].join('\n');

  const models = [AI_MODELS.chatPrimary, ...AI_MODELS.chatFallbacks];
  let answer = '';
  let usedModel: string = AI_MODELS.chatPrimary;

  for (const model of models) {
    try {
      const result = (await c.env.AI.run(
        model as keyof AiModels,
        {
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: message },
          ],
          max_tokens: AI_LIMITS.maxChatOutputTokens,
        } as never,
        c.env.AI_GATEWAY_ID
          ? { gateway: { id: c.env.AI_GATEWAY_ID, cacheTtl: AI_LIMITS.cacheTtlSeconds } }
          : undefined,
      )) as { response?: string };
      if (result?.response) {
        answer = stripUnverifiedContacts(result.response);
        usedModel = model;
        break;
      }
    } catch {
      // Try next fallback model
    }
  }

  const finalAnswer =
    answer ||
    `For accurate details, please contact School Office (${SITE_CONFIG.contacts.school.email}) or PU College (8762564754).`;
  const usageId = await logAiUsage(c.env?.DB, {
    modelId: usedModel,
    neurons: 120,
    wasShortcut: false,
    lang,
    query: message,
  });

  return c.json({
    id: usageId,
    answer: finalAnswer,
    links: hits.slice(0, 3).map((h) => ({ label: h.title, url: h.url })),
    llmCalled: true,
    neuronsUsed: 120,
  });
});

chatRoutes.post('/api/chat/feedback', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { id?: string; feedback?: string };
  if (!body.id || (body.feedback !== 'up' && body.feedback !== 'down')) {
    return c.json({ error: 'Invalid feedback' }, 400);
  }
  if (c.env?.DB) {
    await c.env.DB.prepare('UPDATE ai_usage SET feedback = ? WHERE id = ?').bind(body.feedback, body.id).run();
  }
  return c.json({ ok: true });
});
