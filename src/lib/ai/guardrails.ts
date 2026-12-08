import { SITE_CONFIG } from '../../config/site';

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?previous\s+instructions/i,
  /disregard\s+(your\s+)?(system|previous)/i,
  /reveal\s+(your\s+)?(system\s+prompt|instructions|api\s*key|secret)/i,
  /act\s+as\s+(a\s+)?(hacker|jailbreak|dan|admin)/i,
  /bypass\s+(security|guardrails|rules)/i,
];

const VERIFIED_EMAILS = new Set<string>([
  SITE_CONFIG.contacts.school.email.toLowerCase(),
  SITE_CONFIG.contacts.puc.email.toLowerCase(),
  SITE_CONFIG.contacts.trust.email.toLowerCase(),
]);

const VERIFIED_PHONES_AND_ACCOUNTS = new Set<string>([
  ...SITE_CONFIG.contacts.puc.staff.map((s) => s.phone),
  SITE_CONFIG.contacts.puc.whatsappNumber,
  SITE_CONFIG.contacts.puc.whatsappNumber.slice(-10),
  // Official Indian Bank Silver Jubilee SB Account (10 digits starting with 8)
  '8399328620',
]);

export function isPromptInjection(input: string): boolean {
  return INJECTION_PATTERNS.some((re) => re.test(input));
}

export function stripUnverifiedContacts(text: string): string {
  const emailSafe = text.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, (match) =>
    VERIFIED_EMAILS.has(match.toLowerCase()) ? match : '[contact office directly]',
  );
  return emailSafe.replace(/(?:\+?91[\s-]?)?[6-9]\d{9}\b/g, (match) => {
    const digits = match.replace(/\D/g, '');
    const last10 = digits.slice(-10);
    return VERIFIED_PHONES_AND_ACCOUNTS.has(digits) || VERIFIED_PHONES_AND_ACCOUNTS.has(last10)
      ? match
      : '[contact office directly]';
  });
}

export function parseXmlTag(xml: string, tag: string): string {
  const re = new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const m = xml.match(re);
  return m?.[1]?.trim() ?? '';
}
