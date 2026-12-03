import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { Mic } from 'lucide-react';
import { oralViewSchema } from '@kompri/shared';
import { OralChat } from '../../../components/oral-chat';
import { Breadcrumbs } from '../../../components/ui';
import { api, ApiRequestError } from '../../../lib/api';
import { getCurrentUser, getToken } from '../../../lib/session';
import { fr } from '../../../messages/fr';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: fr.oral.title,
  robots: { index: false },
};

export default async function OralPage({
  params,
}: {
  params: Promise<{ oralId: string }>;
}) {
  const { oralId } = await params;
  if (!(await getCurrentUser())) redirect(`/connexion?suite=/oraux/${oralId}`);
  let oral;
  try {
    oral = await api(`/orals/${encodeURIComponent(oralId)}`, oralViewSchema, {
      token: await getToken(),
    });
  } catch (error) {
    if (error instanceof ApiRequestError && [400, 404].includes(error.status))
      notFound();
    throw error;
  }
  return (
    <div className="mx-auto max-w-3xl">
      <Breadcrumbs
        items={[
          { href: '/tableau-de-bord', label: fr.nav.dashboard },
          { href: `/defis/${oral.challengeId}`, label: oral.challengeTitle },
          { label: fr.oral.title },
        ]}
      />
      <header className="mb-6">
        <p className="inline-flex items-center gap-2 rounded-full border border-line bg-raised px-3 py-1 text-sm font-semibold text-muted">
          <Mic aria-hidden="true" className="size-4 text-accent" />
          {fr.oral.title}
        </p>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
          {oral.challengeTitle}
        </h1>
      </header>
      <OralChat initial={oral} />
    </div>
  );
}
