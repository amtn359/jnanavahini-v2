import en from './locales/en.json';
import kn from './locales/kn.json';
import type { Lang } from '../../config/languages';

export type TranslationKey = keyof typeof en;

const DICTS: Record<Lang, Record<string, string>> = { en, kn };

export function t(lang: Lang, key: TranslationKey): string {
  return DICTS[lang]?.[key] ?? DICTS.en[key] ?? key;
}

export function parseLang(raw: string | undefined): Lang {
  return raw === 'kn' ? 'kn' : 'en';
}
