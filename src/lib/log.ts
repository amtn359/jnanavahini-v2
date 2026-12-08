const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE_RE = /(?:\+?91[\s-]?)?[6-9]\d{9}\b|\b\d{10,12}\b/g;

export function redact(input: string): string {
  return input
    .replace(EMAIL_RE, '[REDACTED_EMAIL]')
    .replace(PHONE_RE, '[REDACTED_PHONE]');
}

export function logInfo(event: string, meta?: Record<string, unknown>): void {
  const safeMeta = meta ? JSON.parse(redact(JSON.stringify(meta))) : undefined;
  console.log(JSON.stringify({ level: 'info', event, ts: new Date().toISOString(), ...safeMeta }));
}

export function logWarn(event: string, meta?: Record<string, unknown>): void {
  const safeMeta = meta ? JSON.parse(redact(JSON.stringify(meta))) : undefined;
  console.warn(JSON.stringify({ level: 'warn', event, ts: new Date().toISOString(), ...safeMeta }));
}
