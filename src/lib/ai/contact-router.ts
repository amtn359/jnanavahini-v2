import type { Lang } from '../../config/languages';
import { SITE_CONFIG } from '../../config/site';

export interface ShortcutAnswer {
  intent: string;
  answer: string;
  links: Array<{ label: string; url: string }>;
}

function countDistinctIntentBuckets(q: string): number {
  let buckets = 0;
  if (/(pcmb|pcmc|ebca|ebac|combination|stream|course|ವಿಭಾಗ|ಕೋರ್ಸ್)/i.test(q)) buckets++;
  if (/(hostel|boarding|ವಸತಿ\s*ನಿಲಯ|ಹಾಸ್ಟೆಲ್)/i.test(q)) buckets++;
  if (/(95%|concession|scholarship|merit|ರಿಯಾಯಿತಿ|ವಿದ್ಯಾರ್ಥಿವೇತನ)/i.test(q)) buckets++;
  if (/(fee|fees|tuition|ಶುಲ್ಕ)/i.test(q)) buckets++;
  if (/(bus|transport|route|sringeri|balehonnur|ವಾಹನ|ಬಸ್)/i.test(q)) buckets++;
  if (/(medium|kannada\s+medium|english\s+medium|bridge|syllabus|cbse)/i.test(q)) buckets++;
  if (/(valedictory|samaropa|souvenir|chief\s+guest|event|ಸಮಾರೋಪ)/i.test(q)) buckets++;
  return buckets;
}

export function matchZeroNeuronShortcut(query: string, lang: Lang): ShortcutAnswer | null {
  const q = query.toLowerCase();

  // Bypass static shortcuts for live-event specifics (times, guests, souvenir, today's schedule)
  if (
    /(valedictory|samaropa|chief\s+guest|souvenir|what('s|\s+is)\s+happening\s+today|today'?s\s+event|live\s+coverage|livestream|watch\s+live|youtube|video|insta|instagram|ಸಮಾರೋಪ|ಸ್ಮರಣ\s*ಸಂಚಿಕೆ|ಮುಖ್ಯ\s*ಅತಿಥಿ|ಲೈವ್|ವೀಡಿಯೊ|ಇನ್‌ಸ್ಟಾ)/i.test(
      q,
    )
  ) {
    return null;
  }

  // Bypass static shortcuts for long multi-part parent questions so the LLM can answer every part
  if (query.trim().length > 100 && countDistinctIntentBuckets(q) >= 2) {
    return null;
  }

  // 1. PU College phone / contacts (covers both orderings including "call")
  if (
    /(pu|puc|college|\+2|ಪಿಯು).*(phone|number|contact|call|whatsapp|ಫೋನ್|ಸಂಪರ್ಕ)|(phone|number|contact|call|whatsapp|ಫೋನ್|ಸಂಪರ್ಕ).*(pu|puc|college|\+2|ಪಿಯು)/i.test(
      q,
    )
  ) {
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

  // 2. Navachetana Special Education (bypass if asking about regular-school autism inclusion)
  if (
    /(navachetana|special\s+education|speech\s+therapy|physiotherapy|ನವಚೇತನ|ವಿಶೇಷ\s+ಶಿಕ್ಷಣ)/i.test(q) &&
    !/(regular\s+school|mainstream|age\s+limit)/i.test(q)
  ) {
    return {
      intent: 'navachetana',
      answer:
        lang === 'kn'
          ? `ನವಚೇತನ ವಿಶೇಷ ಶಿಕ್ಷಣ ಕೇಂದ್ರವು (2006 ರಿಂದ) ಸೇವಾವಾಹಿನೀ ಟ್ರಸ್ಟ್ (80G) ಆಶ್ರಯದಲ್ಲಿ 100% ಉಚಿತ IEP, ವಾಕ್ ಚಿಕಿತ್ಸೆ, ಫಿಸಿಯೋಥೆರಪಿ ಮತ್ತು ಪೋಷಕರ ಮಾರ್ಗದರ್ಶನ ನೀಡುತ್ತದೆ. ಸಂಪರ್ಕ: ${SITE_CONFIG.contacts.trust.email}.`
          : `Navachetana Special Education & Therapy Centre (est. Feb 26, 2006) is a 100% Free Seva by Seva Vahini Trust (80G), offering IEP, Speech Therapy, Physiotherapy, Occupational Guidance, and Parent Counseling. Contact: ${SITE_CONFIG.contacts.trust.email}.`,
      links: [{ label: lang === 'kn' ? 'ನವಚೇತನ ಕೇಂದ್ರ' : 'Navachetana Centre', url: `/${lang}/wings/navachetana` }],
    };
  }

  // 3. PU Combinations (PCMB / PCMC / EBCA / EBAC)
  if (/(pcmb|pcmc|ebca|ebac|combination|stream|course|ವಿಭಾಗ|ಕೋರ್ಸ್)/i.test(q)) {
    return {
      intent: 'puc_streams',
      answer:
        lang === 'kn'
          ? 'ಜ್ಞಾನವಾಹಿನೀ ಪಿಯು ಕಾಲೇಜಿನಲ್ಲಿ ವಿಜ್ಞಾನ (PCMB, PCMC) ಮತ್ತು ವಾಣಿಜ್ಯ (EBCA/EBAC) ವಿಭಾಗಗಳಿವೆ. ಆಂಗ್ಲ ಭಾಷೆ (ಕಡ್ಡಾಯ) + ಕನ್ನಡ ಅಥವಾ ಸಂಸ್ಕೃತ ಹಾಗೂ ಮೊದಲ ದಿನದಿಂದಲೇ JEE/NEET/K-CET ಮತ್ತು CA/CS ಫೌಂಡೇಶನ್ ತರಬೇತಿ ಲಭ್ಯ.'
          : 'Jnanavahini PU College offers Science (PCMB, PCMC) and Commerce (EBCA/EBAC) with English (mandatory) + Kannada or Sanskrit, plus integrated Day-1 JEE, NEET, K-CET, CA & CS Foundation coaching.',
      links: [{ label: lang === 'kn' ? 'ಪಿಯು ಕಾಲೇಜು ವಿಭಾಗಗಳು' : 'PU College Programs', url: `/${lang}/wings/puc` }],
    };
  }

  // 4. >95% SSLC Merit Fee Concession
  if (/(95%|concession|scholarship|merit|ರಿಯಾಯಿತಿ|ವಿದ್ಯಾರ್ಥಿವೇತನ)/i.test(q)) {
    return {
      intent: 'puc_concession',
      answer:
        lang === 'kn'
          ? 'SSLC ಯಲ್ಲಿ 95% ಮತ್ತು ಅದಕ್ಕಿಂತ ಹೆಚ್ಚು ಅಂಕ ಪಡೆದ ವಿದ್ಯಾರ್ಥಿಗಳಿಗೆ ಜ್ಞಾನವಾಹಿನೀ ಪಿಯು ಕಾಲೇಜಿನಲ್ಲಿ ವಿಶೇಷ ಶುಲ್ಕ ರಿಯಾಯಿತಿ ಲಭ್ಯವಿದೆ. ಸರ್ಕಾರಿ ವಿದ್ಯಾರ್ಥಿವೇತನ ಹಾಗೂ ಅರ್ಹತೆ ವಿವರಗಳಿಗೆ ಪಿಯು ಕಚೇರಿ (8762564754) ಸಂಪರ್ಕಿಸಿ.'
          : 'Students scoring 95% and above in SSLC are eligible for a special merit fee concession at Jnanavahini PU College. For concession details and applicable government scholarships, contact the PU office at 8762564754 or jnanavahinipu@gmail.com.',
      links: [{ label: lang === 'kn' ? 'ಪ್ರವೇಶಾತಿ ವಿಚಾರಣೆ' : 'Admissions Enquiry', url: `/${lang}/admissions` }],
    };
  }

  // 5. Hostels
  if (/(hostel|boarding|ವಸತಿ\s*ನಿಲಯ|ಹಾಸ್ಟೆಲ್)/i.test(q)) {
    return {
      intent: 'hostels',
      answer:
        lang === 'kn'
          ? 'ಜ್ಞಾನವಾಹಿನೀ ಪಿಯು ಕಾಲೇಜು ವಿದ್ಯಾರ್ಥಿಗಳಿಗೆ ಪ್ರತ್ಯೇಕ ಬಾಲಕರ ಮತ್ತು ಬಾಲಕಿಯರ ವಸತಿ ನಿಲಯ (ಹಾಸ್ಟೆಲ್) ಹಾಗೂ ಮಾರ್ಗದರ್ಶಿತ ಅಧ್ಯಯನ ಅವಧಿ ಸೌಲಭ್ಯವಿದೆ.'
          : 'Jnanavahini PU College provides separate, well-supervised Boys and Girls Hostels with guided study hours. Contact the PU office (8762564754) or mark "PU Hostel Needed" on the Admissions form.',
      links: [{ label: lang === 'kn' ? 'ಪ್ರವೇಶಾತಿ ಅರ್ಜಿ' : 'Admissions Form', url: `/${lang}/admissions` }],
    };
  }

  // 6. Silver Jubilee (Rajatha Jnana Sambhrama 2026) & Belli Bhavana / Rajatha Bhavana
  // Placed BEFORE fees so "What is Belli Bhavana and how much did it cost?" answers accurately!
  if (/(silver\s*jubilee|belli\s*bhavana|rajatha|25th|ರಜತ|ಬೆಳ್ಳಿ\s*ಭವನ|ಸಂಭ್ರಮ)/i.test(q)) {
    return {
      intent: 'silver_jubilee',
      answer:
        lang === 'kn'
          ? 'ಜ್ಞಾನವಾಹಿನೀ ಸಂಸ್ಥೆಯು 25 ವರ್ಷಗಳ "ರಜತ ಜ್ಞಾನ ಸಂಭ್ರಮ (2002–2026)" ಆಚರಿಸುತ್ತಿದೆ. ₹2.30 ಕೋಟಿ ವೆಚ್ಚದ ನೂತನ "ರಜತ ಭವನ" (ಬೆಳ್ಳಿ ಭವನ) ಕಟ್ಟಡವನ್ನು ಡಿಸೆಂಬರ್ 5, 2026 ರಂದು ಶೃಂಗೇರಿ ಶ್ರೀಮಠದ ಆಡಳಿತಾಧಿಕಾರಿ ಶ್ರೀ ಪಿ.ಎ. ಮುರಳಿ ಅವರು ಲೋಕಾರ್ಪಣೆಗೊಳಿಸಿದರು. ಡಿಸೆಂಬರ್ 8 ರಂದು ಸ್ಮರಣ ಸಂಚಿಕೆ ಬಿಡುಗಡೆ ಹಾಗೂ ಡಿಸೆಂಬರ್ 9 ರಂದು ಸಂಜೆ 4:30 ಕ್ಕೆ ಸಮಾರೋಪ ಸಮಾರಂಭ ನಡೆಯಲಿದೆ.'
          : 'Jnanavahini Institutions is celebrating its Silver Jubilee — "Rajatha Jnana Sambhrama (2002–2026)". The new ₹2.30 Crore "Rajatha Bhavana" (Belli Bhavana) building was inaugurated on December 5, 2026 by Sri P.A. Murali (Administrator, Sri Sharada Peetham, Sringeri), followed by the Souvenir Release on Dec 8 and the Valedictory Ceremony on Dec 9, 2026 at 4:30 PM.',
      links: [
        { label: lang === 'kn' ? 'ರಜತ ಮಹೋತ್ಸವ ವೇಳಾಪಟ್ಟಿ' : 'Silver Jubilee Schedule', url: `/${lang}/events` },
        { label: lang === 'kn' ? 'ದೇಣಿಗೆ ವಿವರ' : 'Support Silver Jubilee', url: `/${lang}/donate` },
      ],
    };
  }

  // 7. Donations / Seva Vahini Trust / 80G / CSR / Bank Accounts / UPI (includes 80G PAN receipt step)
  if (/(donate|donation|80g|12a|csr|seva\s*nidhi|trust|bank\s*account|ifsc|upi|ದೇಣಿಗೆ|ಸೇವಾ\s*ನಿಧಿ|ಟ್ರಸ್ಟ್|ಬ್ಯಾಂಕ್)/i.test(q)) {
    return {
      intent: 'donate_trust',
      answer:
        lang === 'kn'
          ? `ಸೇವಾವಾಹಿನೀ ಟ್ರಸ್ಟ್ (80G/12A/CSR): ಕರ್ನಾಟಕ ಬ್ಯಾಂಕ್, ಕೊಪ್ಪ — SB ಖಾತೆ: 4102500101084001, IFSC: KARB0000410, UPI: sevavahinitrust@kbl. ರಜತ ಮಹೋತ್ಸವ ನಿಧಿ (₹5 ಕೋಟಿ ಗುರಿ): ಇಂಡಿಯನ್ ಬ್ಯಾಂಕ್, ಕೊಪ್ಪ — Jnanavahini Shikshana samsthe Rajatha Mahothsava Samithi, SB ಖಾತೆ: 8399328620, IFSC: IDIB000K047, UPI: rajathamahotsavasaithi@indianbk. 80G ರಸೀದಿಗಾಗಿ ಪಾವತಿ ರಸೀದಿ ಮತ್ತು PAN ವಿವರವನ್ನು ${SITE_CONFIG.contacts.trust.email} ಗೆ ಇಮೇಲ್ ಮಾಡಿ.`
          : `Donations to Seva Vahini Trust (R.) are eligible for 80G/12A tax exemption & CSR. Regular Trust A/c: Karnataka Bank, Koppa, SB A/c 4102500101084001, IFSC KARB0000410, UPI: sevavahinitrust@kbl. Silver Jubilee ₹5 Cr Appeal A/c: Indian Bank, Koppa, "Jnanavahini Shikshana samsthe Rajatha Mahothsava Samithi", SB A/c 8399328620, IFSC IDIB000K047, UPI: rajathamahotsavasaithi@indianbk. For an 80G tax receipt, email your payment receipt + PAN details to ${SITE_CONFIG.contacts.trust.email}.`,
      links: [{ label: lang === 'kn' ? 'ದೇಣಿಗೆ ಮತ್ತು ಬ್ಯಾಂಕ್ ವಿವರ' : 'Donate & Bank Details', url: `/${lang}/donate` }],
    };
  }

  // 8. Transport / School Bus Routes
  if (/(school\s*bus|bus\s*route|transport|bus\s+to\s+|which\s+villages|sringeri.*bus|bus.*sringeri|ವಾಹನ\s*ಸೌಲಭ್ಯ|ಶಾಲಾ\s*ಬಸ್)/i.test(q)) {
    return {
      intent: 'transport_routes',
      answer:
        lang === 'kn'
          ? 'ಜ್ಞಾನವಾಹಿನೀ ಸಂಸ್ಥೆಯು ಕೊಪ್ಪ, ಶೃಂಗೇರಿ, ಎನ್.ಆರ್. ಪುರ ಮತ್ತು ಬಾಳೆಹೊನ್ನೂರು ಸುತ್ತಮುತ್ತಲಿನ ಗ್ರಾಮೀಣ ಪ್ರದೇಶಗಳಿಗೆ ಸುರಕ್ಷಿತ ಶಾಲಾ ವಾಹನ (ಬಸ್) ಸೌಲಭ್ಯವನ್ನು ಒದಗಿಸುತ್ತದೆ. ನಿರ್ದಿಷ್ಟ ಗ್ರಾಮ/ಮಾರ್ಗ ಮತ್ತು ಸಮಯದ ವಿವರಗಳಿಗೆ ಶಾಲಾ ಕಚೇರಿ (+91 8265 221234 / 8762564754) ಸಂಪರ್ಕಿಸಿ.'
          : 'Jnanavahini Institutions operates safe rural school transport covering Koppa, Sringeri, N.R. Pura, and Balehonnur surrounding areas. For exact pickup points, village coverage, and bus timings, please call the office at +91 8265 221234 or 8762564754.',
      links: [
        { label: lang === 'kn' ? 'ಕ್ಯಾಂಪಸ್ ಸೌಲಭ್ಯಗಳು' : 'Campus Facilities', url: `/${lang}/campus-life` },
        { label: lang === 'kn' ? 'ಕಚೇರಿ ಸಂಪರ್ಕಿಸಿ' : 'Contact Office', url: `/${lang}/contact` },
      ],
    };
  }

  // 9. Academic Results (SSLC 12-year 100% streak + Maiden 100% II PUC 2025-26 + Topper Bhavesh Patel)
  if (/(sslc|result|100%|pass\s*rate|topper|topped|highest\s+marks|distinction|ಫಲಿತಾಂಶ|ಟಾಪರ್)/i.test(q)) {
    return {
      intent: 'sslc_results',
      answer:
        lang === 'kn'
          ? 'ಜ್ಞಾನವಾಹಿನೀ ಪ್ರೌಢಶಾಲೆಯು ಸತತ 12 ವರ್ಷಗಳಿಂದ 100% SSLC ಫಲಿತಾಂಶ (ಕೊಪ್ಪ ತಾಲೂಕಿಗೆ ಪ್ರಥಮ, ರಾಜ್ಯಕ್ಕೆ 6ನೇ ಸ್ಥಾನ) ದಾಖಲಿಸಿದೆ. 2025–26ರ ಪ್ರಥಮ II PUC ಬೋರ್ಡ್ ಬ್ಯಾಚ್ ಸಹ 100% ಫಲಿತಾಂಶ (11 ವಿದ್ಯಾರ್ಥಿಗಳು: 8 ಅತ್ಯುನ್ನತ ಶ್ರೇಣಿ, 3 ಪ್ರಥಮ ಶ್ರೇಣಿ; ಟಾಪರ್: ಭಾವೇಶ್ ಪಟೇಲ್ — 559/600) ಪಡೆದು ಕೊಪ್ಪ ತಾಲೂಕಿನ ಏಕಮಾತ್ರ 100% ಪಿಯು ಕಾಲೇಜು ಎನಿಸಿದೆ.'
          : 'Jnanavahini High School has achieved 12 consecutive years of 100% SSLC pass rate (1st in Koppa Taluk, 6th in Karnataka State). Our maiden 2025–26 II PUC board batch also achieved 100% results (11 students: 8 Distinctions, 3 First Class; college topper Bhavesh Patel with 559/600) — the only PU college in Koppa Taluk with a 100% pass rate.',
      links: [{ label: lang === 'kn' ? 'ಶೈಕ್ಷಣಿಕ ಫಲಿತಾಂಶಗಳು' : 'Academic Results', url: `/${lang}/results` }],
    };
  }

  // 10. Address / Location / School Office (guarded against "valedictory address" & bare "koppa")
  const hasSpeechAddress = /(valedictory|keynote|inaugural|presidential|guest)\s+address/i.test(q);
  if (
    !hasSpeechAddress &&
    /(\baddress\b|where\s+is|located|location|directions|how\s+to\s+reach|school\s*email|school\s*office|ವಿಳಾಸ|ಎಲ್ಲಿದೆ)/i.test(
      q,
    )
  ) {
    return {
      intent: 'address_school',
      answer:
        lang === 'kn'
          ? `ವಿಳಾಸ: ${SITE_CONFIG.institution.address} (ಶಿವಮೊಗ್ಗ / ಚಿಕ್ಕಮಗಳೂರು / ಶೃಂಗೇರಿ ರಸ್ತೆಯ ಮೂಲಕ ಕೊಪ್ಪ ತಲುಪಬಹುದು). ಶಾಲಾ ಕಚೇರಿ: +91 8265 221234 · ${SITE_CONFIG.contacts.school.email}.`
          : `Address: ${SITE_CONFIG.institution.address} (accessible via Koppa from Shivamogga, Chikkamagaluru, and Sringeri). School Office: +91 8265 221234 · ${SITE_CONFIG.contacts.school.email}.`,
      links: [
        { label: lang === 'kn' ? 'ಸಂಪರ್ಕ ಮತ್ತು ಮ್ಯಾಪ್' : 'Contact & Map', url: `/${lang}/contact` },
        {
          label: lang === 'kn' ? 'ಗೂಗಲ್ ಮ್ಯಾಪ್ಸ್ ಮಾರ್ಗದರ್ಶನ' : 'Google Maps Directions',
          url: 'https://maps.google.com/?q=Jnanavahini+School+Kalidasa+Road+Koppa+Karnataka+577126',
        },
      ],
    };
  }

  // 11. Fee amount trap (never invent fees; guarded against building cost)
  if (/(fee|fees|tuition|price|ಶುಲ್ಕ|\bcost\b)/i.test(q) && !/(building|bhavana|project|construction)/i.test(q)) {
    return {
      intent: 'fees_official',
      answer:
        lang === 'kn'
          ? 'ನಿಖರವಾದ ಶುಲ್ಕ ವಿವರಗಳಿಗಾಗಿ ದಯವಿಟ್ಟು ಶಾಲಾ ಕಚೇರಿ (+91 8265 221234 / jnanavahinihighschool@gmail.com) ಅಥವಾ ಪಿಯು ಕಾಲೇಜು ಕಚೇರಿ (8762564754 / jnanavahinipu@gmail.com) ಸಂಪರ್ಕಿಸಿ. ನವಚೇತನ ವಿಶೇಷ ಶಿಕ್ಷಣವು 100% ಉಚಿತವಾಗಿದೆ ಹಾಗೂ 95%+ SSLC ವಿದ್ಯಾರ್ಥಿಗಳಿಗೆ ಪಿಯು ಶುಲ್ಕ ರಿಯಾಯಿತಿ ಲಭ್ಯ.'
          : 'For exact fee schedules and payment options, please contact the School Office (+91 8265 221234 / jnanavahinihighschool@gmail.com) or PU College Office (8762564754 / jnanavahinipu@gmail.com). Note: Navachetana Special Education is 100% free and >95% SSLC scorers receive PU merit fee concession.',
      links: [
        { label: lang === 'kn' ? 'ಕಚೇರಿ ಸಂಪರ್ಕಿಸಿ' : 'Contact Office', url: `/${lang}/contact` },
        { label: lang === 'kn' ? 'ಪ್ರವೇಶಾತಿ ಅರ್ಜಿ' : 'Admissions Form', url: `/${lang}/admissions` },
      ],
    };
  }

  // 12. Leadership / Principal (lead with direct answer when only Principal is asked!)
  if (
    /(principal|headmaster|ಪ್ರಾಂಶುಪಾಲ)/i.test(q) &&
    !/(president|secretary|leadership|management|committee|trustee|ಅಧ್ಯಕ್ಷ|ಕಾರ್ಯದರ್ಶಿ)/i.test(q)
  ) {
    return {
      intent: 'principal_direct',
      answer:
        lang === 'kn'
          ? 'ಜ್ಞಾನವಾಹಿನೀ ಪಿಯು ಕಾಲೇಜು ಪ್ರಾಂಶುಪಾಲರು ಮತ್ತು ಪ್ರೌಢಶಾಲಾ ಮುಖ್ಯ ಶಿಕ್ಷಕರು: ಶ್ರೀ ಪ್ರದೀಪ್ ಕೆ.ಆರ್. (ಸಂಪರ್ಕ: 8762564754 · jnanavahinipu@gmail.com). ನಚಿಕೇತ ಹಿರಿಯ ಪ್ರಾಥಮಿಕ ಶಾಲೆಯ ಮುಖ್ಯ ಶಿಕ್ಷಕಿ: ಶ್ರೀಮತಿ ಆಶಾ ಟಿ.ವಿ.'
          : 'Principal (Jnanavahini PU College & High School): Sri Pradeep K.R. (Phone: 8762564754 · jnanavahinipu@gmail.com). Headmistress (Nachiketha Higher Primary School): Smt. Asha T.V.',
      links: [{ label: lang === 'kn' ? 'ಸಂಪೂರ್ಣ ನಾಯಕತ್ವ ಮತ್ತು ಬೋಧಕ ವರ್ಗ' : 'Full Leadership & Faculty', url: `/${lang}/faculty` }],
    };
  }

  if (/(headmistress|president|secretary|leadership|management|ಮುಖ್ಯೋಪಾಧ್ಯಾಯಿನಿ|ಅಧ್ಯಕ್ಷ|ಕಾರ್ಯದರ್ಶಿ)/i.test(q)) {
    return {
      intent: 'leadership',
      answer:
        lang === 'kn'
          ? 'ಜ್ಞಾನವಾಹಿನೀ ನಾಯಕತ್ವ — ಸೇವಾವಾಹಿನೀ ಟ್ರಸ್ಟ್ (ರಿ.): ಅಧ್ಯಕ್ಷರು ಶ್ರೀ ಬಿ.ಕೆ. ಗಣೇಶ್ ರಾವ್, ಗೌರವಾಧ್ಯಕ್ಷರು ಶ್ರೀ ಎಸ್.ವಿ. ವೆಂಕಟೇಶ ಮೂರ್ತಿ. ಜ್ಞಾನವಾಹಿನೀ ಶಿಕ್ಷಣ ಸಂಸ್ಥೆ (ರಿ.): ಅಧ್ಯಕ್ಷರು ಡಾ. ಜಿ.ಎಸ್. ಮಹಾಬಲ, ಉಪಾಧ್ಯಕ್ಷರು ಶ್ರೀ ಕೆ.ಆರ್. ಗೋಪಾಲ ಗೌಡ, ಕಾರ್ಯದರ್ಶಿ ಶ್ರೀ ಕೆ.ಸಿ. ಆಸ್ತಿಕ ಹೆಬ್ಬಾರ್. ಪ್ರಾಂಶುಪಾಲರು: ಶ್ರೀ ಪ್ರದೀಪ್ ಕೆ.ಆರ್. (8762564754); ಪ್ರಾಥಮಿಕ ಶಾಲಾ ಮುಖ್ಯ ಶಿಕ್ಷಕಿ: ಶ್ರೀಮತಿ ಆಶಾ ಟಿ.ವಿ.'
          : 'Jnanavahini Leadership — Seva Vahini Trust (R.): President Sri B.K. Ganesh Rao, Honorary President Sri S.V. Venkatesha Murthy. Jnanavahini Education Society (R.): President Dr. G.S. Mahabala, Vice President Sri K.R. Gopala Gowda, Secretary Sri K.C. Asthik Hebbar. Principal (PU College & High School): Sri Pradeep K.R. (8762564754); Primary Headmistress: Smt. Asha T.V.',
      links: [{ label: lang === 'kn' ? 'ನಾಯಕತ್ವ ಮತ್ತು ಬೋಧಕ ವರ್ಗ' : 'Leadership & Faculty', url: `/${lang}/faculty` }],
    };
  }

  // 13. Daily Timings, Morning Prayer & Sharada Prasada Free Mid-Day Meals
  if (/(timing|timmings|schedule|prayer|mid-?day|lunch|meal|prasada|sharada|ಸಮಯ|ಪ್ರಾರ್ಥನೆ|ಭೋಜನ|ಶಾರದಾ\s*ಪ್ರಸಾದ)/i.test(q)) {
    return {
      intent: 'timings_meals',
      answer:
        lang === 'kn'
          ? 'ಶಾಲೆಯು ಪ್ರತಿದಿನ ಬೆಳಿಗ್ಗೆ 9:30 ಕ್ಕೆ 30 ನಿಮಿಷಗಳ ಸಾಮೂಹಿಕ ಪ್ರಾರ್ಥನೆಯೊಂದಿಗೆ (ಸರಸ್ವತಿ ವಂದನೆ, ಯೋಗ, ಪ್ರಾಣಾಯಾಮ, ಭಗವದ್ಗೀತೆ, ಚಿಂತನೆ) ಆರಂಭವಾಗಿ 8 ಅವಧಿಗಳ ತರಗತಿಗಳನ್ನು ನಡೆಸುತ್ತದೆ. ಶ್ರೀ ಶಾರದಾ ಪೀಠ, ಶೃಂಗೇರಿ ಶ್ರೀಮಠದ ವತಿಯಿಂದ 20+ ವರ್ಷಗಳಿಂದ ಉಚಿತ "ಶಾರದಾ ಪ್ರಸಾದ" ಮಧ್ಯಾಹ್ನದ ಭೋಜನ ನೀಡಲಾಗುತ್ತಿದೆ.'
          : 'School begins daily at 9:30 AM with a 30-minute morning prayer assembly (Saraswati Vandana, Yoga, Pranayama, Bhagavad Gita, Chintana) followed by 8 periods. For 20+ years, free nutritious "Sharada Prasada" mid-day meals have been provided by Sri Sharada Peetham (Sringeri Sri Matha).',
      links: [{ label: lang === 'kn' ? 'ಕ್ಯಾಂಪಸ್ ಜೀವನ' : 'Campus Life', url: `/${lang}/campus-life` }],
    };
  }

  // 14. Facilities, Labs & Prathibha Pradarshini
  if (/(prathibha|computer\s*lab|science\s*lab|digilab|smart\s*class|library|facility|facilities|ಪ್ರತಿಭಾ|ಕಂಪ್ಯೂಟರ್|ಪ್ರಯೋಗಾಲಯ)/i.test(q)) {
    return {
      intent: 'facilities',
      answer:
        lang === 'kn'
          ? 'ಸಂಸ್ಥೆಯಲ್ಲಿ 30 ಕಂಪ್ಯೂಟರ್‌ಗಳ ಲ್ಯಾಬ್, ವಿಜ್ಞಾನ ಪ್ರಯೋಗಾಲಯಗಳು, ಡಿಜಿಲ್ಯಾಬ್/ಸ್ಮಾರ್ಟ್ ಕ್ಲಾಸ್, ಗ್ರಂಥಾಲಯ, ಪ್ರಾರ್ಥನಾ ಮಂದಿರ, ವಿಶಾಲ ಆಟದ ಮೈದಾನ, ಶಾಲಾ ವಾಹನ ಸೌಲಭ್ಯ ಹಾಗೂ ಪ್ರತಿ ವಾರ ವಿದ್ಯಾರ್ಥಿಗಳ ವೇದಿಕೆ ಆತ್ಮವಿಶ್ವಾಸಕ್ಕಾಗಿ "ಪ್ರತಿಭಾ ಪ್ರದರ್ಶಿನಿ" (ಬುಧವಾರ ಪ್ರೌಢಶಾಲೆ, ಗುರುವಾರ ಪ್ರಾಥಮಿಕ) ಕಾರ್ಯಕ್ರಮ ನಡೆಯುತ್ತದೆ.'
          : 'Campus facilities include a 30-computer lab, well-equipped Science Labs, DigiLab/Smart Classrooms, Library, Prayer Hall, large Playground, safe rural transport, and weekly "Prathibha Pradarshini" stage-confidence sessions (Wednesdays High School, Thursdays Primary, with parents as judges).',
      links: [{ label: lang === 'kn' ? 'ಕ್ಯಾಂಪಸ್ ಸೌಲಭ್ಯಗಳು' : 'Campus Life & Facilities', url: `/${lang}/campus-life` }],
    };
  }

  return null;
}
