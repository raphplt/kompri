'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

/** Header link that marks the current section. */
export function NavLink({
  href,
  children,
  className = '',
}: {
  href: string;
  children: ReactNode;
  className?: string;
}) {
  const pathname = usePathname();
  const base = href.split('#')[0]!;
  const current =
    base !== '/' && (pathname === base || pathname.startsWith(`${base}/`));
  return (
    <Link
      href={href}
      aria-current={current ? 'page' : undefined}
      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 transition ${
        current
          ? 'bg-accent-soft text-accent'
          : 'text-muted hover:bg-sunken hover:text-ink'
      } ${className}`}
    >
      {children}
    </Link>
  );
}
