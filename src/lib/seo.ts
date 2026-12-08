import { SITE_CONFIG } from '../config/site';
import type { Lang } from '../config/languages';

export interface SeoMeta {
  title: string;
  description: string;
  pathWithoutLang: string;
  lang: Lang;
  siteUrl: string;
  ogImage?: string;
  jsonLd?: Record<string, unknown>[];
}

export function orgJsonLd(siteUrl: string): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'EducationalOrganization',
    name: SITE_CONFIG.institution.nameEn,
    alternateName: SITE_CONFIG.institution.nameKn,
    url: siteUrl,
    foundingDate: SITE_CONFIG.institution.founded,
    email: SITE_CONFIG.contacts.school.email,
    address: {
      '@type': 'PostalAddress',
      streetAddress: 'Kalidasa Road',
      addressLocality: 'Koppa',
      addressRegion: 'Karnataka',
      postalCode: '577126',
      addressCountry: 'IN',
    },
  };
}

export function pucCourseJsonLd(siteUrl: string): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'Course',
    name: 'Jnanavahini Pre-University College (PCMB, PCMC, EBCA)',
    description:
      'Karnataka PU Board Science (PCMB, PCMC) and Commerce (EBCA) with Day-1 KCET/NEET/JEE/CA coaching and separate hostels.',
    provider: {
      '@type': 'EducationalOrganization',
      name: SITE_CONFIG.institution.nameEn,
      sameAs: siteUrl,
    },
  };
}
