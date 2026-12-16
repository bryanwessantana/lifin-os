'use client';

import { ArrowRightLeft, Lock, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageContainer } from '@/components/ui/PageContainer';
import { useLifeOs } from '@/context/LifeOsContext';
import { cn } from '@/lib/cn';
import {
  FEATURE_LABELS,
  PLANS,
  describeSubscription,
  getRouteFeature,
  getUpgradeFor,
  type FeatureId,
} from '@/lib/plans';

const FEATURE_PITCH: Record<FeatureId, string> = {
  finance: 'Controle de entradas, saídas, contas fixas e meios de pagamento.',
  goals: 'Metas financeiras com aportes, resgates e progresso.',
  monthPlanning: 'Planeje meses futuros a partir de recorrências ou templates.',
  routine: 'Grade semanal, tarefas e hábitos com acompanhamento diário.',
  performance: 'Metas de performance, aderência e roadmap de evolução.',
  aiAssistant: 'Sugestões inteligentes com prévia, aplicação em 1 clique e desfazer.',
};

/**
 * Estado claro de "fora do plano": explica o que a feature faz e permite
 * trocar o plano de teste na hora (sem cobrança nesta fase).
 */
export function UpgradeNotice({
  feature,
  compact = false,
  className,
}: {
  feature: FeatureId;
  compact?: boolean;
  className?: string;
}) {
  const { planSubscription, updatePlanSubscription } = useLifeOs();
  const upgrade = getUpgradeFor(planSubscription, feature);
  const isAi = feature === 'aiAssistant';
  const Icon = isAi ? Sparkles : Lock;

  return (
    <div
      role="status"
      className={cn(
        'flex flex-col gap-3 rounded-2xl border border-dashed border-violet-500/35 bg-violet-500/5',
        compact ? 'p-3.5 sm:flex-row sm:items-center' : 'items-center px-6 py-10 text-center',
        className,
      )}
    >
      <span
        className={cn(
          'flex shrink-0 items-center justify-center rounded-xl bg-violet-500/10 text-violet-600 ring-1 ring-violet-500/25 dark:text-violet-300',
          compact ? 'h-9 w-9' : 'h-12 w-12',
        )}
      >
        <Icon className={compact ? 'h-4 w-4' : 'h-5 w-5'} aria-hidden="true" />
      </span>
      <div className={cn('min-w-0 space-y-1', compact && 'flex-1')}>
        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
          {FEATURE_LABELS[feature]} não faz parte do seu plano
          {!compact && <Badge tone="violet">{describeSubscription(planSubscription)}</Badge>}
        </p>
        <p className={cn('text-xs leading-relaxed text-[var(--text-secondary)]', !compact && 'mx-auto max-w-md')}>
          {FEATURE_PITCH[feature]}{' '}
          {upgrade &&
            (isAi
              ? 'Ative o add-on IA & Automações para usar.'
              : `Disponível no plano ${PLANS[upgrade.planTier].name}.`)}
        </p>
      </div>
      <div className={cn('flex flex-wrap gap-2', !compact && 'justify-center')}>
        {upgrade && (
          <Button
            variant="primary"
            size={compact ? 'xs' : 'sm'}
            onClick={() => updatePlanSubscription(upgrade)}
            icon={<ArrowRightLeft className="h-3.5 w-3.5" />}
          >
            {isAi ? 'Ativar IA (teste)' : `Mudar para ${PLANS[upgrade.planTier].shortName} (teste)`}
          </Button>
        )}
        <Link href="/configuracoes/plano" className={buttonClasses('outline', compact ? 'xs' : 'sm')}>
          Comparar planos
        </Link>
      </div>
    </div>
  );
}

/** Envolve as rotas do app: se a rota exige uma feature fora do plano, mostra o upgrade. */
export function RouteFeatureGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { entitlements, isHydrated } = useLifeOs();
  const feature = getRouteFeature(pathname);

  // Antes de hidratar usamos o plano padrão (igual ao servidor) para não divergir
  if (!isHydrated || feature === null || entitlements.can(feature)) return <>{children}</>;

  return (
    <PageContainer size="narrow">
      <Card>
        <UpgradeNotice feature={feature} className="border-0 bg-transparent" />
      </Card>
    </PageContainer>
  );
}

/** Mostra `children` se a feature estiver no plano; senão um aviso compacto (ou nada). */
export function FeatureSection({
  feature,
  children,
  fallback = 'notice',
}: {
  feature: FeatureId;
  children: ReactNode;
  fallback?: 'notice' | 'hide';
}) {
  const { entitlements } = useLifeOs();
  if (entitlements.can(feature)) return <>{children}</>;
  return fallback === 'notice' ? <UpgradeNotice feature={feature} compact /> : null;
}
