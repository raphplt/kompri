import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { LoginForm } from '../../components/auth-forms';
import { AuthShell } from '../../components/auth-shell';
import { Alert } from '../../components/ui';
import { getCurrentUser, safeRedirect } from '../../lib/session';
import { fr } from '../../messages/fr';

export const metadata: Metadata = { title: fr.auth.loginTitle };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const next = safeRedirect(query.suite);
  if (await getCurrentUser().catch(() => null)) redirect(next);
  return (
    <AuthShell title={fr.auth.loginTitle} lead={fr.auth.loginLead}>
      {query['mot-de-passe'] === 'change' && (
        <div className="mb-4">
          <Alert tone="success">{fr.auth.resetDone}</Alert>
        </div>
      )}
      <LoginForm next={next} />
    </AuthShell>
  );
}
