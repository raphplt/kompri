import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { RegisterForm } from '../../components/auth-forms';
import { AuthShell } from '../../components/auth-shell';
import { getCurrentUser } from '../../lib/session';
import { fr } from '../../messages/fr';

export const metadata: Metadata = { title: fr.auth.registerTitle };

export default async function RegisterPage() {
  if (await getCurrentUser().catch(() => null)) redirect('/tableau-de-bord');
  return (
    <AuthShell title={fr.auth.registerTitle} lead={fr.tagline}>
      <RegisterForm />
    </AuthShell>
  );
}
