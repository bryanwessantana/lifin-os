'use client';

import { AlertTriangle, CheckCircle2, CloudUpload, Database, Loader2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { useLifeOs } from '@/context/LifeOsContext';
import {
  inspectLocalDataForMigration,
  syncApiRequest,
} from '@/lib/client/neonSync';

interface MigrationResponse {
  ok: boolean;
  mode: 'merge' | 'replace';
  imported: Record<string, number>;
  skipped: Record<string, number>;
  warnings: string[];
}

const TABLE_LABELS: Record<string, string> = {
  goals: 'Metas',
  goal_movements: 'Mov. de metas',
  transactions: 'Lançamentos',
  weekly_tasks: 'Tarefas semanais',
  daily_habits: 'Hábitos',
  habit_logs: 'Registros de hábitos',
  schedule_blocks: 'Blocos da grade',
  dated_milestones: 'Marcos & prazos',
  training_items: 'Treinos',
  study_items: 'Estudos',
  performance_goals: 'Metas de performance',
  user_preferences: 'Preferências',
};

export function LocalToCloudMigrationCard() {
  const { isHydrated, isCloudSession, authSession, reloadFromCloud } = useLifeOs();
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [isMigrating, setIsMigrating] = useState(false);
  const [result, setResult] = useState<MigrationResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const detected = useMemo(() => {
    if (!isHydrated || !isCloudSession) return null;
    return inspectLocalDataForMigration(authSession.email);
  }, [isHydrated, isCloudSession, authSession.email]);

  if (!detected) {
    return null;
  }

  const handleMigrate = async () => {
    setError(null);
    setResult(null);
    setIsMigrating(true);
    try {
      const res = await syncApiRequest<MigrationResponse>(
        '/api/migration/import-backup',
        'POST',
        { mode, backup: detected.backup },
      );
      setResult(res);
      await reloadFromCloud();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível migrar os dados locais para a conta.',
      );
    } finally {
      setIsMigrating(false);
    }
  };

  const totalImported = result
    ? Object.values(result.imported).reduce((a, b) => a + b, 0)
    : 0;
  const totalSkipped = result
    ? Object.values(result.skipped).reduce((a, b) => a + b, 0)
    : 0;

  return (
    <Card className="border-cyan-500/35 bg-cyan-500/5">
      <CardHeader
        icon={<CloudUpload />}
        title="Migrar dados locais para minha conta"
        description={`Detectamos dados salvos neste navegador (${detected.label}). Envie-os para sua conta PostgreSQL (Neon) de forma idempotente.`}
        actions={
          <Badge tone="cyan">
            <Database />
            Neon Sync
          </Badge>
        }
      />
      <CardContent className="space-y-4">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
          <strong className="text-[var(--text-primary)]">Encontrados localmente:</strong>{' '}
          {detected.counts.monthsWithData} meses · {detected.counts.transactions} lançamentos ·{' '}
          {detected.counts.goals} metas · {detected.counts.habits} hábitos ·{' '}
          {detected.counts.weeklyTasks} tarefas · {detected.counts.blocks} blocos na grade.
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 text-xs">
            <button
              type="button"
              onClick={() => setMode('merge')}
              className={`rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                mode === 'merge'
                  ? 'bg-cyan-600 text-white dark:bg-cyan-500 dark:text-slate-950'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Mesclar (recomendado)
            </button>
            <button
              type="button"
              onClick={() => setMode('replace')}
              className={`rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                mode === 'replace'
                  ? 'bg-rose-600 text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Substituir dados da nuvem
            </button>
          </div>

          <Button
            variant="primary"
            onClick={() => void handleMigrate()}
            disabled={isMigrating}
            icon={
              isMigrating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CloudUpload className="h-4 w-4" />
              )
            }
          >
            {isMigrating ? 'Migrando para o Neon…' : 'Migrar dados locais para minha conta'}
          </Button>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>{error}</p>
          </div>
        )}

        {result && (
          <div
            role="status"
            className="space-y-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs"
          >
            <p className="flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              Migração concluída ({result.mode === 'replace' ? 'substituir' : 'mesclar'}):{' '}
              {totalImported} importados · {totalSkipped} ignorados (já existentes).
            </p>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(result.imported).map(([key, count]) => {
                const skip = result.skipped[key] ?? 0;
                if (count === 0 && skip === 0) return null;
                return (
                  <Badge key={key} tone="neutral">
                    {TABLE_LABELS[key] ?? key}: +{count}
                    {skip > 0 ? ` (${skip} já na nuvem)` : ''}
                  </Badge>
                );
              })}
            </div>
            {result.warnings.length > 0 && (
              <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-[var(--text-secondary)]">
                {result.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
