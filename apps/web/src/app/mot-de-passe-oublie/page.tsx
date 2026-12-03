import type { Metadata } from 'next';
import { ForgotPasswordForm } from '../../components/auth-forms';
import { AuthShell } from '../../components/auth-shell';
import { fr } from '../../messages/fr';

export const metadata: Metadata = { title: fr.auth.forgotTitle };

export default function ForgotPasswordPage() {
  return (
    <AuthShell title={fr.auth.forgotTitle} lead={fr.auth.forgotText}>
      <ForgotPasswordForm />
    </AuthShell>
  );
}
