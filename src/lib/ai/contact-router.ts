import type { Lang } from '../../config/languages';
import { SITE_CONFIG } from '../../config/site';

export interface ShortcutAnswer {
  intent: string;
  answer: string;
  links: Array<{ label: string; url: string }>;
}

export function matchZeroNeuronShortcut(query: string, lang: Lang): ShortcutAnswer | null {
  const q = query.toLowerCase();

  // 1. PU College phone / contacts
  if (/(pu|puc|college|\+2|ಪಿಯು).*(phone|number|contact|call|whatsapp|ಫೋನ್|ಸಂಪರ್ಕ)|(phone|number|contact|ಫೋನ್).*(pu|puc|college|\+2|ಪಿಯು)/i.test(q)) {
    const staff = SITE_CONFIG.contacts.puc.staff.map((s) => `${s.name}: ${s.phone}`).join(' · ');
    return {
      intent: 'puc_contact',
      answer:
        lang === 'kn'
          ? `ಜ್ಞಾನವಾಹಿನೀ ಪಿಯು ಕಾಲೇಜು ಸಂಪರ್ಕ: ${staff}. ಇಮೇಲ್: ${SITE_CONFIG.contacts.puc.email}.`
          : `Jnanavahini PU College Contacts: ${staff}. Email: ${SITE_CONFIG.contacts.puc.email}.`,
      links: [
        { label: lang === 'kn' ? 'ಪಿಯು ಕಾಲೇಜು ವಿವರ' : 'PU College Details', url: `/${lang}/wings/puc` },
        { label: 'WhatsApp Admissions', url: `https://wa.me/${SITE_CONFIG.contacts.puc.whatsappNumber}` },
      ],
    };
  }

  // 2. Navachetana Special Education
  if (/(navachetana|special\s+education|speech\s+therapy|physiotherapy|ನವಚೇತನ|ವಿಶೇಷ\s+ಶಿಕ್ಷಣ)/i.test(q)) {
    return {
      intent: 'navachetana',
      answer:
        lang === 'kn'
          ? `ನವಚೇತನ ವಿಶೇಷ ಶಿಕ್ಷಣ ಕೇಂದ್ರವು ಸೇವಾವಾಹಿನೀ ಟ್ರಸ್ಟ್ (80G) ಆಶ್ರಯದಲ್ಲಿ 100% ಉಚಿತ IEP, ವಾಕ್ ಚಿಕಿತ್ಸೆ, ಫಿಸಿಯೋಥೆರಪಿ ಮತ್ತು ಪೋಷಕರ ಮಾರ್ಗದರ್ಶನ ನೀಡುತ್ತದೆ. ಸಂಪರ್ಕ: ${SITE_CONFIG.contacts.trust.email}.`
          : `Navachetana Special Education & Therapy Centre is a 100% Free Seva by Seva Vahini Trust (80G), offering IEP, Speech Therapy, Physiotherapy, Occupational Guidance, and Parent Counseling. Contact: ${SITE_CONFIG.contacts.trust.email}.`,
      links: [{ label: 'Navachetana Centre', url: `/${lang}/wings/navachetana` }],
    };
  }

  // 3. PU Combinations (PCMB / PCMC / EBCA)
  if (/(pcmb|pcmc|ebca|combination|stream|course|ವಿಭಾಗ|ಕೋರ್ಸ್)/i.test(q)) {
    return {
      intent: 'puc_streams',
      answer:
        lang === 'kn'
          ? 'ಜ್ಞಾನವಾಹಿನೀ ಪಿಯು ಕಾಲೇಜಿನಲ್ಲಿ ವಿಜ್ಞಾನ (PCMB, PCMC) ಮತ್ತು ವಾಣಿಜ್ಯ (EBCA) ವಿಭಾಗಗಳಿವೆ. ಆಂಗ್ಲ ಭಾಷೆ (ಕಡ್ಡಾಯ) + ಕನ್ನಡ ಅಥವಾ ಸಂಸ್ಕೃತ ಹಾಗೂ ಮೊದಲ ದಿನದಿಂದಲೇ KCET/NEET/JEE/CA ತರಬೇತಿ ಲಭ್ಯ.'
          : 'Jnanavahini PU College offers Science (PCMB, PCMC) and Commerce (EBCA) with English (mandatory) + Kannada or Sanskrit, plus Day-1 KCET/NEET/JEE, CA/CS & Banking coaching.',
      links: [{ label: 'PU College Programs', url: `/${lang}/wings/puc` }],
    };
  }

  // 4. >95% SSLC Merit Fee Concession
  if (/(95%|concession|scholarship|merit|ರಿಯಾಯಿತಿ|ವಿದ್ಯಾರ್ಥಿವೇತನ)/i.test(q)) {
    return {
      intent: 'puc_concession',
      answer:
        lang === 'kn'
          ? 'SSLC ಯಲ್ಲಿ 95% ಕ್ಕಿಂತ ಹೆಚ್ಚು ಅಂಕ ಪಡೆದ ವಿದ್ಯಾರ್ಥಿಗಳಿಗೆ ಜ್ಞಾನವಾಹಿನೀ ಪಿಯು ಕಾಲೇಜಿನಲ್ಲಿ ವಿಶೇಷ ಶುಲ್ಕ ರಿಯಾಯಿತಿ ಲಭ್ಯವಿದೆ. ವಿವರಗಳಿಗೆ ಪಿಯು ಕಚೇರಿ (8762564754) ಸಂಪರ್ಕಿಸಿ.'
          : 'Students scoring above 95% in SSLC are eligible for the Jnanavahini PU College merit fee concession. For exact details, contact the PU office at 8762564754 or jnanavahinipu@gmail.com.',
      links: [{ label: 'Admissions Enquiry', url: `/${lang}/admissions` }],
    };
  }

  // 5. Hostels
  if (/(hostel|boarding|ವಸತಿ\s*ನಿಲಯ|ಹಾಸ್ಟೆಲ್)/i.test(q)) {
    return {
      intent: 'hostels',
      answer:
        lang === 'kn'
          ? 'ಜ್ಞಾನವಾಹಿನೀ ಪಿಯು ಕಾಲೇಜು ವಿದ್ಯಾರ್ಥಿಗಳಿಗೆ ಪ್ರತ್ಯೇಕ ಬಾಲಕರ ಮತ್ತು ಬಾಲಕಿಯರ ವಸತಿ ನಿಲಯ (ಹಾಸ್ಟೆಲ್) ಸೌಲಭ್ಯವಿದೆ.'
          : 'Jnanavahini PU College provides separate, well-supervised Boys and Girls Hostels. Contact the PU office (8762564754) or mark "PU Hostel Needed" on the Admissions form.',
      links: [{ label: 'Admissions Form', url: `/${lang}/admissions` }],
    };
  }

  // 6. Donations / Seva Vahini Trust / 80G / CSR
  if (/(donate|donation|80g|12a|csr|seva\s*nidhi|trust|ದೇಣಿಗೆ|ಸೇವಾ\s*ನಿಧಿ|ಟ್ರಸ್ಟ್)/i.test(q)) {
    return {
      intent: 'donate_trust',
      answer:
        lang === 'kn'
          ? `ಸೇವಾವಾಹಿನೀ ಟ್ರಸ್ಟ್ (ರಿ.) ಗೆ ನೀಡುವ ದೇಣಿಗೆಗಳಿಗೆ 80G ಮತ್ತು 12A ತೆರಿಗೆ ವಿನಾಯಿತಿ ಹಾಗೂ CSR ಪಾಲುದಾರಿಕೆ ಲಭ್ಯವಿದೆ. ಸಂಪರ್ಕ: ${SITE_CONFIG.contacts.trust.email}.`
          : `Donations to Seva Vahini Trust (R.) support Navachetana Free Special Education, Sharada Prasada Free Mid-Day Meals, and Rajatha Nidhi, and are eligible for 80G/12A tax exemption & CSR. Contact: ${SITE_CONFIG.contacts.trust.email}.`,
      links: [{ label: 'Seva Nidhi (Donate)', url: `/${lang}/donate` }],
    };
  }

  // 7. Address / Location / Timings / School Office
  if (/(address|where|location|koppa|school\s*email|school\s*office|ವಿಳಾಸ|ಎಲ್ಲಿದೆ)/i.test(q)) {
    return {
      intent: 'address_school',
      answer:
        lang === 'kn'
          ? `ವಿಳಾಸ: ${SITE_CONFIG.institution.address}. ಶಾಲಾ ಕಚೇರಿ ಇಮೇಲ್: ${SITE_CONFIG.contacts.school.email}.`
          : `Address: ${SITE_CONFIG.institution.address}. School Office Email: ${SITE_CONFIG.contacts.school.email}.`,
      links: [{ label: 'Contact & Directions', url: `/${lang}/contact` }],
    };
  }

  // 8. SSLC Results / 100% streak
  if (/(sslc|result|100%|pass\s*rate|ಫಲಿತಾಂಶ)/i.test(q)) {
    return {
      intent: 'sslc_results',
      answer:
        lang === 'kn'
          ? 'ನಚಿಕೇತ ಪ್ರೌಢಶಾಲೆಯು ಸತತ 12 ವರ್ಷಗಳಿಂದ 100% SSLC ಫಲಿತಾಂಶವನ್ನು ದಾಖಲಿಸಿದೆ.'
          : 'Nachiketha High School has achieved 12 consecutive years of 100% SSLC pass rate.',
      links: [{ label: 'Academic Results', url: `/${lang}/results` }],
    };
  }

  // 9. Fee amount trap (never invent fees!)
  if (/(fee|fees|tuition|cost|price|ಶುಲ್ಕ)/i.test(q)) {
    return {
      intent: 'fees_official',
      answer:
        lang === 'kn'
          ? 'ನಿಖರವಾದ ಶುಲ್ಕ ವಿವರಗಳಿಗಾಗಿ ದಯವಿಟ್ಟು ಶಾಲಾ ಕಚೇರಿ (jnanavahinihighschool@gmail.com) ಅಥವಾ ಪಿಯು ಕಾಲೇಜು ಕಚೇರಿ (8762564754 / jnanavahinipu@gmail.com) ಸಂಪರ್ಕಿಸಿ. ನವಚೇತನ ವಿಶೇಷ ಶಿಕ್ಷಣವು 100% ಉಚಿತವಾಗಿದೆ.'
          : 'For exact fee schedules, please contact the School Office (jnanavahinihighschool@gmail.com) or PU College Office (8762564754 / jnanavahinipu@gmail.com). Note: Navachetana Special Education is 100% free and >95% SSLC scorers receive PU merit fee concession.',
      links: [{ label: 'Contact Office', url: `/${lang}/contact` }],
    };
  }

  return null;
}
