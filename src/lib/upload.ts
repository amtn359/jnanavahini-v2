export type AllowedUploadType = 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB

export interface UploadValidationResult {
  ok: boolean;
  mime?: AllowedUploadType;
  reason?: string;
}

export function detectMagicMime(bytes: Uint8Array): AllowedUploadType | null {
  if (bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }

  // PDF: %PDF-
  if (
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return 'application/pdf';
  }

  return null;
}

export function validateUploadBytes(bytes: Uint8Array, filename: string): UploadValidationResult {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.svg') || lower.endsWith('.html') || lower.endsWith('.htm') || lower.endsWith('.js')) {
    return { ok: false, reason: 'Blocked file extension (SVG/HTML/JS not permitted).' };
  }

  const detected = detectMagicMime(bytes);
  if (!detected) {
    return { ok: false, reason: 'Unsupported or spoofed file signature. Allowed: JPEG, PNG, WebP, PDF.' };
  }

  const maxBytes = detected === 'application/pdf' ? MAX_PDF_BYTES : MAX_IMAGE_BYTES;
  if (bytes.byteLength > maxBytes) {
    return { ok: false, reason: `File exceeds maximum allowed size (${maxBytes / (1024 * 1024)} MB).` };
  }

  return { ok: true, mime: detected };
}
