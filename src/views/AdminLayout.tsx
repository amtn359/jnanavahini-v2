import type { FC, PropsWithChildren } from 'hono/jsx';
import type { ActiveSession } from '../lib/auth/sessions';

interface AdminLayoutProps extends PropsWithChildren {
  title: string;
  session: ActiveSession | null;
}

export const AdminLayout: FC<AdminLayoutProps> = ({ title, session, children }) => {
  return (
    <html lang={session?.user.uiLang ?? 'en'}>
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{`${title} | Jnanavahini Admin v2`}</title>
        <meta name="robots" content="noindex, nofollow" />
        <link rel="stylesheet" href="/assets/css/app.css" />
      </head>
      <body class="bg-cream text-slate-900 min-h-screen flex flex-col">
        <header class="bg-forest-900 text-white border-b-4 border-saffron-500">
          <div class="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <a href="/admin/" class="font-bold text-lg">Jnanavahini Admin v2</a>
            {session ? (
              <nav aria-label="Admin Navigation" class="flex flex-wrap items-center gap-4 text-sm">
                <a href="/admin/" class="hover:text-saffron-500">Dashboard</a>
                <a href="/admin/notices" class="hover:text-saffron-500">Notices (EN/KN)</a>
                <a href="/admin/media" class="hover:text-saffron-500">Media &amp; Consent</a>
                <a href="/admin/poster-studio" class="hover:text-saffron-500">Poster Studio</a>
                <span class="text-xs bg-forest-700 px-2 py-1 rounded">{session.user.role}</span>
                <form method="post" action="/admin/logout" class="inline">
                  <input type="hidden" name="_csrf" value={session.csrfToken} />
                  <button type="submit" class="text-xs underline hover:text-saffron-500">Sign out</button>
                </form>
              </nav>
            ) : null}
          </div>
        </header>
        <main class="flex-1 max-w-6xl w-full mx-auto px-4 py-8">{children}</main>
      </body>
    </html>
  );
};
