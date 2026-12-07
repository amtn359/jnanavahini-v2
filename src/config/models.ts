/**
 * Verified Cloudflare Workers AI model registry & limits (checked 2026-12-07).
 *
 * Pre-build verification notes:
 * - Nov 20, 2026 deprecations (HTTP 410 / code 5028):
 *   @cf/meta/llama-3.1-8b-instruct-fp8, @cf/meta/llama-3.2-1b-instruct,
 *   @cf/meta/llama-3.2-3b-instruct are DEPRECATED and must not be used.
 * - Primary chat model @cf/meta/llama-3.3-70b-instruct-fp8-fast is active
 *   (24,000-token context; 26,668 neurons / 1M input tokens, 204,805 neurons / 1M output tokens).
 * - Translation model @cf/ai4bharat/indictrans2-en-indic-1B is active.
 * - D1 hard limits (Dec 2026): 50 MB max query result size (use keyset pagination
 *   for exports/backups) and 50-byte max LIKE/GLOB pattern (~16 Kannada UTF-8 chars).
 */

export const AI_MODELS = {
  chatPrimary: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  chatFallbacks: [
    '@cf/google/gemma-4-26b-a4b-it',
    '@cf/qwen/qwen3.8-27b',
    '@cf/meta/llama-3.1-8b-instruct-fp8-fast',
  ] as const,
  translation: '@cf/ai4bharat/indictrans2-en-indic-1B',
} as const;

export const AI_LIMITS = {
  gatewayId: 'jnanavahini-ai-gw',
  cacheTtlSeconds: 3600,
  maxChatOutputTokens: 512,
  maxCopilotOutputTokens: 1024,
  maxRetrievalContextTokens: 1500,
  dailyFreeNeuronCap: 10_000,
  /** Above 90% of daily cap, JnanaMitra switches to zero-neuron FTS5 FAQ-only mode. */
  faqFallbackThresholdRatio: 0.9,
} as const;
