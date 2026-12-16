import type { Metadata } from 'next';
import { LoginForm } from '@/components/auth/LoginForm';

export const metadata: Metadata = {
  title: 'Login',
  description: 'Acesso local e modo demonstração do LiFin OS.',
};

export default function LoginPage() {
  return <LoginForm />;
}
