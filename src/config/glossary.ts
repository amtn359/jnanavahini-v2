/**
 * Jnanavahini Kannada glossary normalizer applied after IndicTrans2 machine translation.
 */
export const KANNADA_GLOSSARY: ReadonlyArray<readonly [RegExp, string]> = [
  [/ಜ್ಞಾನವಾಹಿನಿ/g, 'ಜ್ಞಾನವಾಹಿನೀ'],
  [/ಸೇವಾವಾಹಿನಿ/g, 'ಸೇವಾವಾಹಿನೀ'],
  [/ನವಚೇತನ/g, 'ನವಚೇತನ'],
  [/ಶಾರದಾ ಪ್ರಸಾದ/g, 'ಶಾರದಾ ಪ್ರಸಾದ'],
  [/ರಜತ ಜ್ಞಾನ ಸಂಭ್ರಮ/g, 'ರಜತ ಜ್ಞಾನ ಸಂಭ್ರಮ'],
  [/ವಿದ್ಯಾಭಾರತಿ/g, 'ವಿದ್ಯಾಭಾರತಿ'],
];

export function normalizeKannadaGlossary(input: string): string {
  return KANNADA_GLOSSARY.reduce((acc, [pattern, replacement]) => acc.replace(pattern, replacement), input);
}
