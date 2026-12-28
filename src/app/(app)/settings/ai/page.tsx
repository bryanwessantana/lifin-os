'use client';

import { CircleAlert, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { AiIntegrationSection } from '@/components/settings/AiIntegrationSection';
import { Badge } from '@/components/ui/Badge';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { Switch } from '@/components/ui/Switch';
import { useLifeOs } from '@/context/LifeOsContext';
import { formatBRL } from '@/lib/format';
import {
  ADD_ONS,
  FEATURE_LABELS,
  describeSubscription,
  getLostFeatures,
  type PlanSubscription,
} from '@/lib/plans';

export default function ConfiguracoesIaPage() {
  const { planSubscription, updatePlanSubscription } = useLifeOs();
  const [pending, setPending] = useState<PlanSubscription | null>(null);

  const ai = ADD_ONS.aiCopilot;
  const lost = pending ? getLostFeatures(planSubscription, pending) : [];

  const handleToggleAddOn = (enabled: boolean) => {
    const next: PlanSubscription = {
      ...planSubscription,
      addOns: { ...planSubscription.addOns, aiCopilot: enabled },
    };
    if (getLostFeatures(planSubscription, next).length > 0) {
      setPending(next);
    } else {
      setPending(null);
      updatePlanSubscription(next);
    }
  };

  return (
    <div className="space-y-[var(--space-stack)] animate-fade-in">
      {/* Add-on IA & Automações */}
      <Card className="border-violet-500/30 bg-violet-500/[0.04] dark:border-violet-500/25">
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-violet-500/12 text-violet-600 dark:text-violet-300">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                  Add-on {ai.name}
                </h2>
                <Badge tone="violet" className="font-mono">
                  + {formatBRL(ai.priceMonthlyBrl)}/mês
                </Badge>
                <Badge tone={planSubscription.addOns.aiCopilot ? 'emerald' : 'neutral'}>
                  {planSubscription.addOns.aiCopilot ? 'Ativo' : 'Desativado'}
                </Badge>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                {ai.description}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <Link href="/settings/plan" className={buttonClasses('ghost', 'sm')}>
                Ver plano
              </Link>
              <Switch
                checked={planSubscription.addOns.aiCopilot}
                onCheckedChange={handleToggleAddOn}
                label={`Ativar ${ai.name}`}
              />
            </div>
          </div>

          {pending && lost.length > 0 && (
            <div
              role="alert"
              className="space-y-3 rounded-2xl border border-rose-500/25 bg-rose-500/8 p-4"
            >
              <p className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <CircleAlert className="h-4 w-4 text-rose-500" aria-hidden="true" />
                Desativar {ai.name} ({describeSubscription(pending)})?
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Deixa de aparecer:{' '}
                <strong>{lost.map((f) => FEATURE_LABELS[f]).join(', ')}</strong>. Suas chaves e
                preferências continuam salvas.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    updatePlanSubscription(pending);
                    setPending(null);
                  }}
                >
                  Confirmar
                </Button>
                <Button variant="outline" size="sm" onClick={() => setPending(null)}>
                  Cancelar
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Configuração de Provedor, Descoberta 24h e BYOK */}
      <AiIntegrationSection />
    </div>
  );
}
