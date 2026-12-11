export const SITE_CONFIG = {
  institution: {
    nameEn: 'Jnanavahini Institutions & Seva Vahini Trust (R.), Koppa',
    nameKn: 'ಜ್ಞಾನವಾಹಿನೀ ಶಿಕ್ಷಣ ಸಂಸ್ಥೆ ಕೊಪ್ಪ (ಸೇವಾವಾಹಿನೀ ಟ್ರಸ್ಟ್ (ರಿ.) ಆಡಳಿತ • ವಿದ್ಯಾಭಾರತಿ ಮಾರ್ಗದರ್ಶನ)',
    motto: '|| ವಿದ್ಯಾ ಹೃದ್ಯಾ ಸದಾ ಭವೇತ್ ||',
    address: 'Kalidasa Road, Koppa – 577126, Chikkamagaluru District, Karnataka, India',
    founded: '2002-05-23',
    timezone: 'Asia/Kolkata',
    boards: ['Karnataka State Board (SSLC)', 'Karnataka Pre-University Board (II PUC)'],
    guidance: 'Vidya Bharati (Panchamukhi Shikshana)',
  },
  contacts: {
    school: {
      email: 'jnanavahinihighschool@gmail.com',
    },
    puc: {
      email: 'jnanavahinipu@gmail.com',
      whatsappNumber: '918762564754',
      staff: [
        { name: 'Pradeep K R', phone: '8762564754' },
        { name: 'Swathi S', phone: '9481425791' },
        { name: 'Manasa A', phone: '9611045212' },
      ],
    },
    trust: {
      email: 'sevavahinitrust@gmail.com',
    },
  },
  wings: ['shishu', 'primary', 'highschool', 'puc', 'navachetana'] as const,
  roles: ['owner', 'admin', 'editor', 'admissions'] as const,
  mfaMandatoryRoles: ['owner', 'admin'] as const,
  workflow: {
    simple_workflow: false,
  },
  modules: {
    wings: true,
    programs: true,
    admissions: true,
    alumni: true,
    donate: true,
    people: true,
    posts: true,
    events: true,
    results: true,
    gallery: true,
    facilities: true,
    documents: true,
    faqs: true,
    chat: true,
    poster_studio: true,
    // Deferred / feature-flagged off
    fees_detailed_tables: false,
    visit_slot_booking: false,
    careers_vacancies: false,
    statutory_disclosure: false,
    committees: false,
  },
} as const;

export type WingSlug = (typeof SITE_CONFIG.wings)[number];
export type StaffRole = (typeof SITE_CONFIG.roles)[number];
