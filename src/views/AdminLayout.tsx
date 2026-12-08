import type { FC, PropsWithChildren } from 'hono/jsx';
import type { ActiveSession } from '../lib/auth/sessions';

interface AdminLayoutProps extends PropsWithChildren {
  title: string;
  session: ActiveSession | null;
  activePath?: string;
}

const NAV_GROUPS = [
  {
    heading: 'DASHBOARD',
    items: [
      { href: '/admin/', label: 'Overview & Audit', key: 'overview' },
    ],
  },
  {
    heading: 'WEBSITE CONTENT',
    items: [
      { href: '/admin/notices', label: 'Notice Board (EN/KN)', key: 'notices' },
      { href: '/admin/poster-studio', label: 'Poster Studio v2', key: 'poster-studio' },
    ],
  },
  {
    heading: 'PEOPLE & MEDIA',
    items: [
      { href: '/admin/media', label: 'Photos & Consent', key: 'media' },
    ],
  },
  {
    heading: 'INBOX & SECURITY',
    items: [
      { href: '/admin/leads', label: 'Admission Enquiries', key: 'leads' },
      { href: '/admin/alumni', label: 'Alumni Directory', key: 'alumni' },
      { href: '/admin/privacy', label: 'DPDP Privacy & Export', key: 'privacy' },
      { href: '/admin/backups', label: 'Backups & Health', key: 'backups' },
    ],
  },
];

export const AdminLayout: FC<AdminLayoutProps> = ({ title, session, activePath = '', children }) => {
  return (
    <html lang={session?.user.uiLang ?? 'en'}>
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{`${title} | Staff Admin Workspace — Jnanavahini Koppa`}</title>
        <meta name="robots" content="noindex, nofollow" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Merriweather:wght@700;900&display=swap"
          rel="stylesheet"
        />
        <link rel="stylesheet" href="/assets/css/app.css" />
      </head>
      <body class="bg-slate-100 text-slate-900 antialiased min-h-screen flex flex-col">
        {/* Top Forest-Green Workspace Header matching v1 */}
        <header class="bg-forest-900 text-white border-b-2 border-saffron-500 shadow-sm">
          <div class="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
            <a href="/admin/" class="flex items-center gap-3">
              <span class="w-9 h-9 rounded-xl bg-forest-800 border border-saffron-400/40 text-saffron-400 flex items-center justify-center shrink-0">
                <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  <path d="m9 12 2 2 4-4" />
                </svg>
              </span>
              <div>
                <div class="font-heading font-bold text-sm sm:text-base leading-tight">Staff Admin Workspace — jnanavahinikoppa.in</div>
                <div class="text-[11px] text-forest-200/85">Manage notices, admissions CRM, alumni, consent-gated media, posters &amp; security</div>
              </div>
            </a>
            <div class="flex items-center gap-2">
              <a
                href="/en/"
                class="inline-flex items-center gap-1.5 text-xs font-semibold bg-forest-800 hover:bg-forest-700 text-forest-100 border border-forest-700 px-3 py-1.5 rounded-lg transition-colors"
              >
                <span>View Public Site ↗</span>
              </a>
            </div>
          </div>
        </header>

        {session ? (
          <div class="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
            <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden grid lg:grid-cols-[260px_1fr] min-h-[75vh]">
              {/* Left Sidebar matching v1 */}
              <aside class="bg-slate-50 border-b lg:border-b-0 lg:border-r border-slate-200 p-4 flex flex-col justify-between gap-6">
                <div class="space-y-5">
                  {/* Profile Header */}
                  <div class="bg-white rounded-xl p-3.5 border border-slate-200 flex items-start justify-between gap-2">
                    <div class="min-w-0">
                      <div class="text-xs font-bold text-slate-900 truncate">{session.user.email}</div>
                      <span class="inline-block mt-1.5 text-[10px] font-extrabold uppercase tracking-wider bg-forest-900 text-saffron-400 px-2.5 py-0.5 rounded-full">
                        {session.user.role.replace('_', ' ')}
                      </span>
                    </div>
                    <form method="post" action="/admin/logout" class="shrink-0">
                      <input type="hidden" name="_csrf" value={session.csrfToken} />
                      <button
                        type="submit"
                        title="Sign out"
                        class="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                      >
                        <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                          <polyline points="16 17 21 12 16 7" />
                          <line x1="21" y1="12" x2="9" y2="12" />
                        </svg>
                      </button>
                    </form>
                  </div>

                  {/* Grouped Navigation */}
                  <nav aria-label="Admin Navigation" class="space-y-4">
                    {NAV_GROUPS.map((grp) => (
                      <div>
                        <div class="px-2.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">
                          {grp.heading}
                        </div>
                        <ul class="space-y-1">
                          {grp.items.map((item) => {
                            const isActive = activePath === item.href || (item.href !== '/admin/' && activePath.startsWith(item.href));
                            return (
                              <li>
                                <a
                                  href={item.href}
                                  class={
                                    isActive
                                      ? 'block px-3 py-2 rounded-xl text-xs font-bold bg-forest-900 text-white shadow-xs'
                                      : 'block px-3 py-2 rounded-xl text-xs font-medium text-slate-700 hover:bg-forest-50 hover:text-forest-900 transition-colors'
                                  }
                                >
                                  {item.label}
                                </a>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    ))}
                  </nav>
                </div>

                <div class="pt-3 border-t border-slate-200 text-[11px] text-slate-500 px-1">
                  Platform v2 · Cloudflare D1 &amp; R2 · PBKDF2 + TOTP MFA
                </div>
              </aside>

              {/* Main Content Pane */}
              <main class="p-6 sm:p-8 bg-white overflow-x-auto">{children}</main>
            </div>
          </div>
        ) : (
          <main class="flex-1 flex items-center justify-center px-4 py-12">{children}</main>
        )}
      </body>
    </html>
  );
};
