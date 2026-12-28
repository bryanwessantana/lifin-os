import type { Metadata } from 'next';
import { LoginForm } from '@/components/auth/LoginForm';

export const metadata: Metadata = {
  title: 'Entrar',
  description: 'Acesse o LiFin OS com Google, Microsoft 365 ou Apple.',
};

export default function LoginPage() {
  return <LoginForm />;
}
