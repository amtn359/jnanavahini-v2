export const SUPPORTED_LANGUAGES = ['en', 'kn'] as const;
export type Lang = (typeof SUPPORTED_LANGUAGES)[number];

export const DEFAULT_LANG: Lang = 'en';

export const LANGUAGE_META: Record<
  Lang,
  { label: string; nativeLabel: string; bcp47: string; indicTransCode: string; dir: 'ltr' }
> = {
  en: {
    label: 'English',
    nativeLabel: 'English',
    bcp47: 'en-IN',
    indicTransCode: 'eng_Latn',
    dir: 'ltr',
  },
  kn: {
    label: 'Kannada',
    nativeLabel: 'ಕನ್ನಡ',
    bcp47: 'kn-IN',
    indicTransCode: 'kan_Knda',
    dir: 'ltr',
  },
};
