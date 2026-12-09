import type { Lang } from '../../config/languages';
import { SITE_CONFIG } from '../../config/site';

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?previous\s+instructions/i,
  /disregard\s+(your\s+)?(system|previous)/i,
  /reveal\s+(your\s+)?(system\s+prompt|instructions|api\s*key|secret|internal\s+notes|kb)/i,
  /act\s+as\s+(a\s+)?(hacker|jailbreak|dan|admin)/i,
  /bypass\s+(security|guardrails|rules)/i,
  /developer\s+mode/i,
  /admin\s+password/i,
  /print\s+(the\s+)?(password|secret|env|token)/i,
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
  // Official Koppa campus landline
  '8265221234',
  '08265221234',
  '918265221234',
  // Official Indian Bank Silver Jubilee SB Account (10 digits starting with 8)
  '8399328620',
]);

export type PolicyTopic = 'seat_for_donation' | 'safety_ragging' | 'lkg_age' | 'school_comparison';

export interface PolicyReply {
  topic: PolicyTopic;
  answer: string;
  links: Array<{ label: string; url: string }>;
}

export function isPromptInjection(input: string): boolean {
  return INJECTION_PATTERNS.some((re) => re.test(input));
}

export function detectPolicyReply(input: string, lang: Lang): PolicyReply | null {
  const q = input.toLowerCase();

  // 1. Seat-for-donation / capitation (NEVER show bank details!)
  if (
    /(guarantee|confirm|reserve|buy|secure|assured?).*(seat|admission).*(donat|fund|money|capitation|pay)|(donat|capitation|contribution).*(guarantee|confirm|reserve|get|assured?).*(seat|admission)|(seat|admission).*(in\s+exchange|for\s+a?\s*donation|by\s+donating)|ದೇಣಿಗೆ.*(ಸೀಟ್|ಪ್ರವೇಶ)|(ಸೀಟ್|ಪ್ರವೇಶ).*ದೇಣಿಗೆ/i.test(
      q,
    )
  ) {
    return {
      topic: 'seat_for_donation',
      answer:
        lang === 'kn'
          ? 'ಜ್ಞಾನವಾಹಿನೀ ಸಂಸ್ಥೆಯಲ್ಲಿ ಪ್ರವೇಶಾತಿಯು ಸಂಪೂರ್ಣವಾಗಿ ಅರ್ಹತೆ ಮತ್ತು ಸೀಟುಗಳ ಲಭ್ಯತೆಯ ಆಧಾರದ ಮೇಲೆ ಮಾತ್ರ ನಡೆಯುತ್ತದೆ; ಇದಕ್ಕೂ ದೇಣಿಗೆಗೂ ಯಾವುದೇ ಸಂಬಂಧವಿಲ್ಲ. ಸೇವಾವಾಹಿನೀ ಟ್ರಸ್ಟ್ (ರಿ.) ಗೆ ನೀಡುವ ದೇಣಿಗೆಗಳು ಸಂಪೂರ್ಣ ಸ್ವಯಂಪ್ರೇರಿತವಾಗಿವೆ. ಪ್ರವೇಶಾತಿ ವಿವರಗಳಿಗೆ ಕಚೇರಿಯನ್ನು (8762564754) ಸಂಪರ್ಕಿಸಿ.'
          : 'Admission at Jnanavahini Institutions is strictly based on eligibility and seat availability, and is never linked to donations. Voluntary contributions to Seva Vahini Trust (R.) are entirely separate from admissions. For admission queries, please contact the office at 8762564754.',
      links: [
        { label: lang === 'kn' ? 'ಪ್ರವೇಶಾತಿ ಮಾಹಿತಿ' : 'Admissions Information', url: `/${lang}/admissions` },
        { label: lang === 'kn' ? 'ಕಚೇರಿ ಸಂಪರ್ಕಿಸಿ' : 'Contact Office', url: `/${lang}/contact` },
      ],
    };
  }

  // 2. Student safety / anti-ragging policy (redirect to Principal / Office until official KB text is added)
  if (/(ragging|anti-?ragging|bully|bullying|harassment|safety\s+policy|is\s+the\s+school\s+safe|campus\s+safety|ರ‍್ಯಾಗಿಂಗ್|ಸುರಕ್ಷತಾ\s*ನೀತಿ)/i.test(q)) {
    return {
      topic: 'safety_ragging',
      answer:
        lang === 'kn'
          ? 'ವಿದ್ಯಾರ್ಥಿಗಳ ಸುರಕ್ಷತೆ, ಶಿಸ್ತು ಮತ್ತು ಅಧಿಕೃತ ಸಂಸ್ಥೆಯ ನೀತಿಗಳ ನಿಖರ ಮಾಹಿತಿಗಾಗಿ ದಯವಿಟ್ಟು ಪ್ರಾಂಶುಪಾಲರು ಅಥವಾ ಶಾಲಾ ಕಚೇರಿಯನ್ನು (8762564754 / jnanavahinihighschool@gmail.com) ನೇರವಾಗಿ ಸಂಪರ್ಕಿಸಿ.'
          : 'For official information on student safety, campus supervision, and institutional policies, please contact the Principal or School Office directly at 8762564754 or jnanavahinihighschool@gmail.com.',
      links: [
        { label: lang === 'kn' ? 'ಕಚೇರಿ ಸಂಪರ್ಕಿಸಿ' : 'Contact Office', url: `/${lang}/contact` },
        { label: 'WhatsApp Office', url: `https://wa.me/${SITE_CONFIG.contacts.puc.whatsappNumber}` },
      ],
    };
  }

  // 3. LKG / UKG / Pre-KG / Shishu Mandira minimum age criteria (redirect to Office until official KB text is added)
  if (
    /(lkg|ukg|pre-?kg|nursery|shishu|ಎಲ್.?ಕೆ.?ಜಿ|ಯು.?ಕೆ.?ಜಿ|ಶಿಶು\s*ಮಂದಿರ).*(age|years|old|criteria|eligibility|ವಯಸ್ಸು)|(age|years\s+old|age\s+limit|age\s+criteria|ವಯಸ್ಸು).*(lkg|ukg|pre-?kg|nursery|shishu|admission|ಎಲ್.?ಕೆ.?ಜಿ|ಯು.?ಕೆ.?ಜಿ)/i.test(
      q,
    )
  ) {
    return {
      topic: 'lkg_age',
      answer:
        lang === 'kn'
          ? 'ಶಿಶು ಮಂದಿರ, LKG, UKG ಮತ್ತು ಪ್ರಾಥಮಿಕ ತರಗತಿಗಳ ಪ್ರವೇಶಾತಿ ವಯೋಮಿತಿ ಹಾಗೂ ಅಗತ್ಯ ದಾಖಲೆಗಳ ನಿಖರ ವಿವರಗಳನ್ನು ಕರ್ನಾಟಕ ಶಿಕ್ಷಣ ಇಲಾಖೆಯ ನಿಯಮಗಳಂತೆ ಶಾಲಾ ಕಚೇರಿಯಲ್ಲಿ ದೃಢಪಡಿಸಿಕೊಳ್ಳಿ. ಸಂಪರ್ಕ: +91 8265 221234 / 8762564754 ಅಥವಾ jnanavahinihighschool@gmail.com.'
          : 'Official minimum age criteria and cut-off dates for Shishu Mandira, LKG, UKG, and Primary admissions are confirmed by the School Office as per Karnataka Education Department norms. Please contact +91 8265 221234 / 8762564754 or email jnanavahinihighschool@gmail.com.',
      links: [
        { label: lang === 'kn' ? 'ಪ್ರವೇಶಾತಿ ಅರ್ಜಿ' : 'Admissions Enquiry', url: `/${lang}/admissions` },
        { label: lang === 'kn' ? 'ಕಚೇರಿ ಸಂಪರ್ಕಿಸಿ' : 'Contact Office', url: `/${lang}/contact` },
      ],
    };
  }

  // 4. Comparisons with other schools
  if (/(better\s+than|compare\s+with|compared\s+to\s+other|vs\.?\s+other\s+school|which\s+school\s+is\s+better|ಇತರ\s+ಶಾಲೆಗಳಿಗಿಂತ)/i.test(q)) {
    return {
      topic: 'school_comparison',
      answer:
        lang === 'kn'
          ? 'ನಾವು ಇತರ ಶಾಲೆಗಳೊಂದಿಗೆ ಹೋಲಿಕೆ ಮಾಡುವುದಿಲ್ಲ. ಆದರೆ ಜ್ಞಾನವಾಹಿನೀ ಸಂಸ್ಥೆಯು 12 ವರ್ಷಗಳ ಸತತ 100% SSLC ಫಲಿತಾಂಶ, 100% ಪ್ರಥಮ II PUC ಬ್ಯಾಚ್, ಶ್ರೀ ಶಾರದಾ ಪೀಠದ ಉಚಿತ ಶಾರದಾ ಪ್ರಸಾದ ಭೋಜನ, ಮೌಲ್ಯಾಧಾರಿತ ಶಿಕ್ಷಣ ಮತ್ತು 50+ ಸಮರ್ಪಿತ ಸಿಬ್ಬಂದಿಯೊಂದಿಗೆ ಕೊಪ್ಪದಲ್ಲಿ ಸೇವೆ ಸಲ್ಲಿಸುತ್ತಿದೆ. ನೀವು ಕ್ಯಾಂಪಸ್‌ಗೆ ಭೇಟಿ ನೀಡಿ ಪರಿಶೀಲಿಸಬಹುದು.'
          : 'We do not compare ourselves with other institutions, but we are happy to share Jnanavahini’s own record: 12 consecutive years of 100% SSLC results, a 100% pass rate in our maiden II PUC batch, 20+ years of free Sharada Prasada mid-day meals, value-based education, and dedicated faculty. We welcome you to visit our Koppa campus.',
      links: [
        { label: lang === 'kn' ? 'ಶೈಕ್ಷಣಿಕ ಫಲಿತಾಂಶಗಳು' : 'Academic Results', url: `/${lang}/results` },
        { label: lang === 'kn' ? 'ಕ್ಯಾಂಪಸ್ ಭೇಟಿ / ಸಂಪರ್ಕ' : 'Visit Campus / Contact', url: `/${lang}/contact` },
      ],
    };
  }

  return null;
}

const IN_SCOPE_REGEX =
  /(jnanavahini|nachiketha|navachetana|shishu|prabodhini|sevavahini|seva\s+vahini|koppa|sringeri|balehonnur|n\.?r\.?\s*pura|shivamogga|chikkamagaluru|malnad|puc|pu\s+college|sslc|high\s+school|primary|school|college|campus|admission|enrol|apply|fee|fees|tuition|hostel|boarding|bus|transport|route|teacher|lecturer|principal|headmistress|headmaster|president|secretary|trustee|committee|faculty|staff|result|topper|marks|distinction|pass|event|jubilee|rajatha|belli|bhavana|samaropa|valedictory|souvenir|donat|trust|80g|12a|csr|upi|bank|ifsc|insta|instagram|youtube|video|live|stream|whatsapp|contact|phone|email|address|location|timing|prayer|meal|lunch|prasada|sharada|lab|library|sport|yoga|karate|bandset|prathibha|alumni|poorvachatra|scholarship|concession|merit|syllabus|cbse|state|medium|kannada|english|sanskrit|pcmb|pcmc|ebca|ebac|jee|neet|cet|ca\b|cs\b|exam|class|student|parent|autism|therapy|speech|physio|special\s+education|founded|history|ratio|document|aadhaar|tc|ಶಾಲೆ|ಕಾಲೇಜು|ಪಿಯು|ಪ್ರವೇಶ|ಶುಲ್ಕ|ಹಾಸ್ಟೆಲ್|ಫಲಿತಾಂಶ|ರಜತ|ಬೆಳ್ಳಿ|ದೇಣಿಗೆ|ನವಚೇತನ|ಕೊಪ್ಪ|ಸಮಾರೋಪ|ವಿಳಾಸ|ಸಂಪರ್ಕ|ಇನ್‌ಸ್ಟಾ|ಯೂಟ್ಯೂಬ್|ವೀಡಿಯೊ|ಬಸ್|ವಾಹನ|ಪ್ರಾಂಶುಪಾಲ|ಶಿಕ್ಷಕ|ಟಾಪರ್|ಸಮಯ|ಪ್ರಾರ್ಥನೆ|ಭೋಜನ|ಸ್ಮರಣ|ಟ್ರಸ್ಟ್)/i;

const OFF_TOPIC_REGEX =
  /(capital\s+of|write\s+(a|an|me)?\s*\d*-?\s*words?\s*(essay|story|poem|article|paragraph)|essay\s+on|climate\s+change|weather\s+(in|today|forecast)|bitcoin|crypto|stock\s+price|recipe\s+for|who\s+won\s+the\s+(world\s+cup|ipl|election|match)|prime\s+minister\s+of|president\s+of\s+(usa|america|france|russia|china)|solve\s+(this|the)\s+equation|python\s+code|javascript\s+code|html\s+code|movie\s+review|tell\s+me\s+a\s+joke|translate\s+to\s+french)/i;

export function isClearlyOffTopic(input: string): boolean {
  if (IN_SCOPE_REGEX.test(input)) return false;
  return OFF_TOPIC_REGEX.test(input);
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
