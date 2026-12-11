import type { FC, PropsWithChildren } from 'hono/jsx';
import type { ActiveSession } from '../lib/auth/sessions';
import { hasPermission, type Permission } from '../lib/auth/rbac';

export interface AdminLayoutProps {
  title: string;
  session: ActiveSession | null;
  activeNav?: string;
}

interface NavItem {
  key: string;
  href: string;
  label: string;
  icon: string;
  permission?: Permission;
}

interface NavGroup {
  heading: string;
  items: NavItem[];
}

// Role-based navigation driven by the exact same RBAC permissions enforced on the server
const NAV_GROUPS: NavGroup[] = [
  {
    heading: 'DAILY WORK',
    items: [
      {
        key: 'overview',
        href: '/admin',
        label: 'Overview Workbench',
        icon: 'M4 5a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1V5zm10 0a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1V5zM4 15a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1v-4zm10 0a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1v-4z',
      },
      {
        key: 'analytics',
        href: '/admin/analytics',
        label: 'Usage Analytics',
        icon: 'M4 19h16M7 16V9m5 7V5m5 11v-4',
        permission: 'settings:manage',
      },
    ],
  },
  {
    heading: 'CONTENT',
    items: [
      {
        key: 'notices',
        href: '/admin/notices',
        label: 'Notice Board',
        icon: 'M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z',
        permission: 'content:draft',
      },
      {
        key: 'events',
        href: '/admin/events',
        label: 'Events & Calendar',
        icon: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z',
        permission: 'content:draft',
      },
      {
        key: 'media',
        href: '/admin/media',
        label: 'Photos & Videos',
        icon: 'M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z',
        permission: 'content:draft',
      },
      {
        key: 'poster',
        href: '/admin/poster-studio',
        label: 'Poster Studio',
        icon: 'M4 5a2 2 0 012-2h12a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V5zm4 11l3-3 2 2 4-4',
        permission: 'content:draft',
      },
      {
        key: 'academics',
        href: '/admin/academics',
        label: 'Academics & Courses',
        icon: 'M12 14l9-5-9-5-9 5 9 5zm0 0v6m-6-3.3V19a6 3 0 0012 0v-2.3',
        permission: 'wings:manage',
      },
      {
        key: 'faculty',
        href: '/admin/faculty',
        label: 'Faculty & Staff',
        icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z',
        permission: 'faculty:manage',
      },
      {
        key: 'knowledge',
        href: '/admin/knowledge',
        label: 'AI Knowledge Base',
        icon: 'M9.75 3a2.25 2.25 0 00-2.25 2.25V6H6a3 3 0 00-3 3v6a3 3 0 003 3h12a3 3 0 003-3V9a3 3 0 00-3-3h-1.5v-.75A2.25 2.25 0 0014.25 3h-4.5zM9 11.25h.008v.008H9v-.008zm6 0h.008v.008H15v-.008z',
        permission: 'ai_kb:manage',
      },
    ],
  },
  {
    heading: 'ADMISSIONS',
    items: [
      {
        key: 'leads',
        href: '/admin/leads',
        label: 'Admissions CRM',
        icon: 'M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z',
        permission: 'crm:read',
      },
      {
        key: 'messages',
        href: '/admin/messages',
        label: 'Messages & Privacy',
        icon: 'M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4',
        permission: 'crm:read',
      },
      {
        key: 'alumni',
        href: '/admin/alumni',
        label: 'Alumni Directory',
        icon: 'M12 14l9-5-9-5-9 5 9 5zm0 0l6.16-3.422a12.083 12.083 0 01.665 6.479A11.952 11.952 0 0012 20.055a11.952 11.952 0 00-6.824-2.998 12.078 12.078 0 01.665-6.479L12 14z',
        permission: 'crm:read',
      },
    ],
  },
  {
    heading: 'SITE OPERATIONS',
    items: [
      {
        key: 'settings',
        href: '/admin/settings',
        label: 'School Stats & Info',
        icon: 'M4 6h16M4 12h16M4 18h16M8 6v0m8 6v0m-6 6v0',
        permission: 'settings:manage',
      },
      {
        key: 'users',
        href: '/admin/users',
        label: 'Users & Security',
        icon: 'M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z',
        permission: 'users:manage_editors',
      },
      {
        key: 'privacy',
        href: '/admin/privacy',
        label: 'DPDP Privacy',
        icon: 'M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z',
        permission: 'settings:manage',
      },
      {
        key: 'backups',
        href: '/admin/backups',
        label: 'R2 Backups',
        icon: 'M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4',
        permission: 'backups:manage',
      },
    ],
  },
];

export const AdminLayout: FC<PropsWithChildren<AdminLayoutProps>> = ({ title, session, activeNav, children }) => {
  const roleLabel =
    session?.user.role === 'owner'
      ? 'SUPER ADMIN'
      : session?.user.role === 'admin'
        ? 'ADMIN'
        : session?.user.role === 'admissions'
          ? 'ADMISSIONS'
          : 'EDITOR';

  const canSeeItem = (item: NavItem): boolean => {
    if (!session) return false;
    if (!item.permission) return true;
    return hasPermission(session.user.role, item.permission);
  };

  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{title} | Jnanavahini Staff Admin</title>
        <meta name="robots" content="noindex, nofollow" />
        {session && <meta name="csrf-token" content={session.csrfToken} />}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Merriweather:wght@700;900&family=Noto+Sans+Kannada:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
        <link rel="stylesheet" href="/assets/css/app.css" />
      </head>
      <body class="bg-slate-100 text-slate-900 antialiased min-h-screen flex flex-col">
        {/* Top Dark Forest-Green Workspace Header */}
        <header class="bg-forest-900 text-white border-b border-forest-800 sticky top-0 z-40 shadow-sm">
          <div class="max-w-[1520px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
            <a href={session ? '/admin' : '/en/'} class="flex items-center gap-3 min-w-0">
              <span class="w-9 h-9 rounded-xl bg-forest-800 border border-saffron-400/40 flex items-center justify-center text-saffron-400 shrink-0">
                <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
              </span>
              <div class="min-w-0">
                <div class="font-bold text-sm sm:text-base tracking-tight truncate">
                  Staff Admin Workspace — jnanavahinikoppa.in
                </div>
                <div class="text-[11px] text-forest-200/80 hidden sm:block truncate">
                  Daily staff workbench for notices, events, admissions &amp; campus updates
                </div>
              </div>
            </a>

            <div class="flex items-center gap-2 shrink-0">
              <a
                href="/en/"
                class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-forest-800 hover:bg-forest-700 text-forest-100 text-xs font-medium border border-forest-700 transition-colors"
              >
                <span>Live Site</span>
                <span aria-hidden="true">↗</span>
              </a>
              {session && (
                <form method="post" action="/admin/logout" class="m-0">
                  <input type="hidden" name="csrf_token" value={session.csrfToken} />
                  <button
                    type="submit"
                    class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-red-600/90 text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Sign Out
                  </button>
                </form>
              )}
            </div>
          </div>
        </header>

        {session ? (
          <div class="max-w-[1520px] w-full mx-auto px-3 sm:px-6 py-4 flex-1">
            <div class="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-x-clip flex flex-col lg:flex-row min-h-[calc(100vh-6rem)]">
              {/* Mobile Collapsible Admin Menu (< lg) */}
              <details class="lg:hidden bg-slate-50 border-b border-slate-200">
                <summary class="cursor-pointer list-none px-4 py-3 flex items-center justify-between gap-3 text-xs font-bold text-forest-900 select-none">
                  <span class="inline-flex items-center gap-2 min-w-0">
                    <span class="px-2 py-0.5 rounded-md bg-forest-900 text-saffron-400 text-[11px]">☰ Menu</span>
                    <span class="truncate">{title}</span>
                  </span>
                  <span class="text-[11px] font-semibold text-slate-500 shrink-0">{roleLabel} ▾</span>
                </summary>
                <div class="px-3 pb-4 pt-1 border-t border-slate-200/80 space-y-3">
                  {NAV_GROUPS.map((group) => {
                    const visibleItems = group.items.filter(canSeeItem);
                    if (visibleItems.length === 0) return null;
                    return (
                      <div>
                        <div class="px-2 mb-1 text-[10px] font-bold tracking-wider uppercase text-slate-400">
                          {group.heading}
                        </div>
                        <div class="grid grid-cols-2 gap-1.5">
                          {visibleItems.map((item) => {
                            const isActive = activeNav === item.key;
                            return (
                              <a
                                href={item.href}
                                aria-current={isActive ? 'page' : undefined}
                                class={
                                  isActive
                                    ? 'px-2.5 py-2 rounded-lg text-xs font-semibold bg-forest-900 text-white truncate'
                                    : 'px-2.5 py-2 rounded-lg text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 truncate'
                                }
                              >
                                {item.label}
                              </a>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </details>

              {/* Desktop Sticky Left Sidebar (lg+) */}
              <aside class="hidden lg:flex w-64 shrink-0 bg-slate-50/90 border-r border-slate-200 rounded-l-2xl flex-col lg:sticky lg:top-[3.75rem] lg:self-start lg:max-h-[calc(100vh-4.25rem)]">
                <div class="p-4 border-b border-slate-200 bg-white/60 flex items-center justify-between gap-2">
                  <div class="min-w-0">
                    <div class="text-xs font-semibold text-slate-800 truncate" title={session.user.email}>
                      {session.user.email}
                    </div>
                    <span class="inline-block mt-1.5 text-[10px] font-bold tracking-wider uppercase px-2.5 py-0.5 rounded-full bg-forest-900 text-white">
                      {roleLabel}
                    </span>
                  </div>
                  <form method="post" action="/admin/logout" class="m-0 shrink-0">
                    <input type="hidden" name="csrf_token" value={session.csrfToken} />
                    <button
                      type="submit"
                      title="Sign out"
                      class="w-8 h-8 rounded-lg border border-red-200 bg-red-50/70 hover:bg-red-100 text-red-600 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                      </svg>
                    </button>
                  </form>
                </div>

                <nav class="p-3 space-y-4 overflow-x-auto lg:overflow-y-auto flex-1" aria-label="Admin sections">
                  {NAV_GROUPS.map((group) => {
                    const visibleItems = group.items.filter(canSeeItem);
                    if (visibleItems.length === 0) return null;
                    return (
                      <div>
                        <div class="px-3 mb-1.5 text-[10px] font-bold tracking-wider uppercase text-slate-400">
                          {group.heading}
                        </div>
                        <ul class="flex lg:flex-col gap-1">
                          {visibleItems.map((item) => {
                            const isActive = activeNav === item.key;
                            return (
                              <li class="shrink-0">
                                <a
                                  href={item.href}
                                  aria-current={isActive ? 'page' : undefined}
                                  class={
                                    isActive
                                      ? 'flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-semibold bg-forest-900 text-white shadow-sm'
                                      : 'flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium text-slate-700 hover:bg-slate-200/60 hover:text-forest-900 transition-colors'
                                  }
                                >
                                  <svg class="w-4 h-4 shrink-0 opacity-85" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24" aria-hidden="true">
                                    <path stroke-linecap="round" stroke-linejoin="round" d={item.icon} />
                                  </svg>
                                  <span class="whitespace-nowrap">{item.label}</span>
                                </a>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    );
                  })}
                </nav>
              </aside>

              {/* Main Workspace Content Pane */}
              <main class="flex-1 p-5 sm:p-7 bg-white min-w-0">
                {children}
              </main>
            </div>
          </div>
        ) : (
          <main class="flex-1 flex items-center justify-center px-4 py-10">
            {children}
          </main>
        )}

        <script src="/assets/js/admin-workspace.js" defer />
      </body>
    </html>
  );
};
