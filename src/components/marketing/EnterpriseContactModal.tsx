'use client';

import {
  Building2,
  CheckCircle2,
  Loader2,
  SendHorizontal,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { cn } from '@/lib/cn';
import { useAnimatedPresence } from '@/lib/useAnimatedPresence';

interface EnterpriseContactModalProps {
  isOpen: boolean;
  defaultPlan?: string;
  onClose: () => void;
}

const SEAT_OPTIONS = [
  'Até 10 assentos',
  '11 a 25 assentos',
  '26 a 50 assentos',
  '51 a 100 assentos',
  'Mais de 100 assentos',
];

export function EnterpriseContactModal({
  isOpen,
  defaultPlan = 'Enterprise',
  onClose,
}: EnterpriseContactModalProps) {
  const { shouldRender, isVisible } = useAnimatedPresence(isOpen, 190);
  if (!shouldRender || typeof document === 'undefined') return null;

  return createPortal(
    <EnterpriseContactDialog
      isVisible={isVisible}
      defaultPlan={defaultPlan}
      onClose={onClose}
    />,
    document.body,
  );
}

function EnterpriseContactDialog({
  isVisible,
  defaultPlan,
  onClose,
}: {
  isVisible: boolean;
  defaultPlan: string;
  onClose: () => void;
}) {
  const nameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [estimatedSeats, setEstimatedSeats] = useState(
    defaultPlan === 'Starter'
      ? 'Até 10 assentos'
      : defaultPlan === 'Team'
        ? 'Até 10 assentos'
        : defaultPlan === 'Scale'
          ? '11 a 25 assentos'
          : '26 a 50 assentos',
  );
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentMessage, setSentMessage] = useState<string | null>(null);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const timer = window.setTimeout(() => nameRef.current?.focus(), 30);
    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const res = await fetch('/api/contact/enterprise', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          email,
          company,
          estimatedSeats,
          message,
          planInterest: defaultPlan,
        }),
      });
      const payload = (await res.json().catch(() => null)) as {
        ok?: boolean;
        message?: string;
      } | null;

      if (!res.ok || !payload?.ok) {
        setError(
          payload?.message || 'Não foi possível enviar sua solicitação. Verifique os campos.',
        );
        return;
      }

      setSentMessage(
        payload.message ||
          'Solicitação enviada! Nossa equipe responderá em breve no seu e-mail corporativo.',
      );
    } catch {
      setError('Falha de conexão ao enviar sua mensagem. Tente novamente.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className={cn(
        'fixed inset-0 z-50 flex items-center justify-center p-4',
        !isVisible && 'pointer-events-none',
      )}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
    >
      <div
        className={cn(
          'fixed inset-0 bg-slate-950/60 backdrop-blur-sm transition-opacity duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]',
          isVisible ? 'opacity-100' : 'opacity-0',
        )}
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Contato Enterprise e Suporte Business"
        className={cn(
          'relative z-10 flex max-h-[calc(100dvh-2rem)] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl',
          'transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]',
          isVisible
            ? 'translate-y-0 scale-100 opacity-100'
            : 'translate-y-2 scale-[0.97] opacity-0',
        )}
      >
        {/* Cabeçalho fixo */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500/12 text-cyan-700 dark:text-cyan-300">
              <Building2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Falar com o suporte · {defaultPlan}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Conte o perfil da sua empresa e retornamos com uma proposta sob medida.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de contato"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Corpo rolável */}
        {sentMessage ? (
          <div className="space-y-4 p-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                Solicitação enviada com sucesso
              </h3>
              <p className="text-sm text-[var(--text-secondary)]">{sentMessage}</p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-3 text-left text-xs text-[var(--text-secondary)]">
              <p>
                <strong className="text-[var(--text-primary)]">Empresa:</strong> {company}
              </p>
              <p className="mt-1">
                <strong className="text-[var(--text-primary)]">Assentos estimados:</strong>{' '}
                {estimatedSeats}
              </p>
              <p className="mt-1">
                <strong className="text-[var(--text-primary)]">Retorno para:</strong> {email}
              </p>
            </div>
            <div className="pt-2">
              <Button variant="primary" size="sm" onClick={onClose}>
                Concluir
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="ent-name"
                    className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Nome *
                  </label>
                  <Input
                    ref={nameRef}
                    id="ent-name"
                    type="text"
                    required
                    maxLength={120}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Seu nome completo"
                  />
                </div>

                <div>
                  <label
                    htmlFor="ent-email"
                    className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    E-mail corporativo *
                  </label>
                  <Input
                    id="ent-email"
                    type="email"
                    required
                    maxLength={255}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nome@empresa.com.br"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="ent-company"
                    className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Empresa *
                  </label>
                  <Input
                    id="ent-company"
                    type="text"
                    required
                    maxLength={120}
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    placeholder="Nome da empresa"
                  />
                </div>

                <div>
                  <label
                    htmlFor="ent-seats"
                    className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Qtd. estimada de assentos *
                  </label>
                  <Select
                    id="ent-seats"
                    value={estimatedSeats}
                    onChange={(e) => setEstimatedSeats(e.target.value)}
                  >
                    {SEAT_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="ent-message"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Mensagem *
                </label>
                <textarea
                  id="ent-message"
                  rows={4}
                  required
                  minLength={10}
                  maxLength={2000}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Conte sobre sua operação, centros de custo, integrações desejadas ou prazos…"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--brand-primary)] focus:outline-none"
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300"
                >
                  {error}
                </div>
              )}
            </div>

            {/* Rodapé fixo */}
            <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[var(--border-subtle)] px-6 py-4">
              <Button type="button" variant="outline" size="sm" onClick={onClose}>
                Cancelar
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={isSubmitting}
                icon={
                  isSubmitting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <SendHorizontal className="h-3.5 w-3.5" />
                  )
                }
              >
                {isSubmitting ? 'Enviando…' : 'Enviar solicitação'}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
