import type { Metadata } from 'next';
import { parseEnvironment, webEnvSchema } from '@kompri/shared/env';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { logoutAction } from './actions';
import { getCurrentUser } from '../lib/session';
import {
  ArrowRight,
  LayoutDashboard,
  LogIn,
  LogOut,
  Map,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { VerifyBanner } from '../components/account-forms';
import { LogoMark } from '../components/logo';
import { NavLink } from '../components/nav-link';
import { fr } from '../messages/fr';
import './globals.css';

const siteUrl = parseEnvironment(webEnvSchema, process.env).WEB_URL;

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  openGraph: {
    type: 'website',
    locale: 'fr_FR',
    siteName: fr.title,
    title: `${fr.title} — ${fr.tagline}`,
    description: fr.description,
  },
  title: {
    default: `${fr.title} — ${fr.tagline}`,
    template: `%s · ${fr.title}`,
  },
  description: fr.description,
};

async function Header() {
  let user = null;
  try {
    user = await getCurrentUser();
  } catch {
    /* The header stays usable when the API is down. */
  }
  const label = 'max-md:sr-only';
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-line/80 bg-raised/80 backdrop-blur-xl supports-[backdrop-filter]:bg-raised/70">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5">
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-lg font-display text-xl font-extrabold tracking-tight"
          >
            <LogoMark />
            <span>{fr.title}</span>
          </Link>
          <nav
            aria-label="Navigation principale"
            className="flex items-center gap-0.5 text-sm font-medium whitespace-nowrap sm:gap-1"
          >
            <NavLink href="/#parcours" className="max-sm:hidden">
              <Map aria-hidden="true" className="size-4" />
              <span className={label}>{fr.nav.path}</span>
            </NavLink>
            <NavLink href="/recherche">
              <Search aria-hidden="true" className="size-4" />
              <span className={label}>{fr.nav.search}</span>
            </NavLink>
            {user ? (
              <>
                <NavLink href="/tableau-de-bord">
                  <LayoutDashboard aria-hidden="true" className="size-4" />
                  <span className={label}>{fr.nav.dashboard}</span>
                </NavLink>
                {user.role === 'admin' && (
                  <NavLink href="/admin/reexamens">
                    <ShieldCheck aria-hidden="true" className="size-4" />
                    <span className={label}>{fr.admin.nav}</span>
                  </NavLink>
                )}
                <NavLink href="/compte">
                  <span
                    aria-hidden="true"
                    className="grid size-6 place-items-center rounded-full bg-gradient-to-br from-accent to-accent-strong text-[0.7rem] font-bold text-white dark:text-slate-950"
                  >
                    {initials(user.displayName ?? user.email)}
                  </span>
                  <span className={label}>{fr.nav.account}</span>
                </NavLink>
                <form action={logoutAction}>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-muted transition hover:bg-sunken hover:text-ink"
                  >
                    <LogOut aria-hidden="true" className="size-4" />
                    <span className={label}>{fr.nav.logout}</span>
                  </button>
                </form>
              </>
            ) : (
              <>
                <NavLink href="/connexion">
                  <LogIn aria-hidden="true" className="size-4" />
                  <span className={label}>{fr.nav.login}</span>
                </NavLink>
                <Link
                  href="/inscription"
                  className="ml-1 inline-flex items-center gap-1.5 rounded-xl bg-accent px-3.5 py-2 font-semibold text-white shadow-[0_8px_20px_-8px] shadow-accent/60 transition hover:bg-accent-strong dark:text-slate-950"
                >
                  {fr.nav.register}
                  <ArrowRight aria-hidden="true" className="size-4" />
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>
      {/* Outside the sticky header: on a phone it would keep a fifth of the screen. */}
      {user && !user.emailVerified && <VerifyBanner />}
    </>
  );
}

function initials(name: string) {
  const parts = name
    .replace(/@.*/, '')
    .split(/[\s._-]+/)
    .filter(Boolean);
  return (
    (parts[0]?.[0] ?? '?') + (parts.length > 1 ? (parts[1]?.[0] ?? '') : '')
  ).toUpperCase();
}

function Footer() {
  const link = 'text-muted transition hover:text-accent';
  return (
    <footer className="mt-24 border-t border-line bg-raised/60">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:grid-cols-[2fr_1fr_1fr]">
        <div>
          <Link
            href="/"
            className="flex items-center gap-2.5 font-display text-lg font-extrabold"
          >
            <LogoMark className="size-8" />
            {fr.title}
          </Link>
          <p className="mt-3 max-w-sm text-sm text-muted">{fr.footer.pitch}</p>
          <p className="mt-4 max-w-sm text-xs text-faint">{fr.footer.note}</p>
        </div>
        <nav aria-label="Découvrir" className="text-sm">
          <p className="mb-3 font-semibold text-ink">{fr.footer.discover}</p>
          <ul className="space-y-2">
            <li>
              <Link href="/#parcours" className={link}>
                {fr.nav.path}
              </Link>
            </li>
            <li>
              <Link href="/comment-ca-marche" className={link}>
                {fr.footer.about}
              </Link>
            </li>
            <li>
              <Link href="/recherche" className={link}>
                {fr.nav.search}
              </Link>
            </li>
          </ul>
        </nav>
        <nav aria-label="Liens légaux" className="text-sm">
          <p className="mb-3 font-semibold text-ink">{fr.footer.legalTitle}</p>
          <ul className="space-y-2">
            <li>
              <Link href="/conditions" className={link}>
                {fr.footer.terms}
              </Link>
            </li>
            <li>
              <Link href="/confidentialite" className={link}>
                {fr.footer.privacy}
              </Link>
            </li>
            <li>
              <Link href="/mentions-legales" className={link}>
                {fr.footer.legal}
              </Link>
            </li>
          </ul>
        </nav>
      </div>
    </footer>
  );
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body className="flex min-h-screen flex-col">
        <a
          href="#contenu"
          className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-raised focus:px-3 focus:py-2"
        >
          {fr.nav.skip}
        </a>
        <Header />
        <main
          id="contenu"
          className="mx-auto w-full max-w-6xl flex-1 px-4 py-10"
        >
          {children}
        </main>
        <Footer />
      </body>
    </html>
  );
}
