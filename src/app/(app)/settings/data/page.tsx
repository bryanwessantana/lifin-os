'use client';

import { CalendarRange, Cloud, Database, HardDrive } from 'lucide-react';
import { useMemo } from 'react';
import { JsonBackupCard } from '@/components/config/JsonBackupCard';
import { LocalToCloudMigrationCard } from '@/components/config/LocalToCloudMigrationCard';
import { ExcelImporterCard } from '@/components/finance/ExcelImporterCard';
import { StatTile } from '@/components/ui/StatTile';
import { useLifeOs } from '@/context/LifeOsContext';
import { describeSession } from '@/lib/authProviders';
import { formatPercent } from '@/lib/format';
import { estimateStorageUsage, formatBytes } from '@/lib/metrics';
import { getMonthDataStatus } from '@/lib/months';
import { readLocalStorageEntries } from '@/lib/storage';
import { useClientValue } from '@/lib/useClientValue';
import type { MonthKey } from '@/types/finance';

export default function ConfiguracoesDadosPage() {
  const { financeData, isCloudSession, authSession } = useLifeOs();

  const usageKey = useClientValue(() => {
    const u = estimateStorageUsage(readLocalStorageEntries());
    return `${u.bytes}:${u.keys}`;
  }, '0:0');

  const usage = useMemo(() => {
    const [bytes, keys] = usageKey.split(':').map(Number);
    const base = estimateStorageUsage([]);
    return {
      ...base,
      bytes,
      keys,
      percent: Math.round((bytes / base.quotaBytes) * 1000) / 10,
    };
  }, [usageKey]);

  const monthsWithData = (Object.keys(financeData.months) as MonthKey[]).filter(
    (k) => getMonthDataStatus(financeData, k) !== 'empty',
  ).length;

  return (
    <div className="space-y-[var(--space-stack)] animate-fade-in">
      {/* Resumo de Armazenamento, Meses Alocados e Sincronização */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatTile
          label="Armazenamento local"
          icon={<HardDrive />}
          tone={usage.percent > 80 ? 'rose' : usage.percent > 50 ? 'amber' : 'cyan'}
          value={formatBytes(usage.bytes)}
          progress={Math.max(usage.percent, usage.bytes > 0 ? 1 : 0)}
          hint={`${usage.keys} chaves · ${formatPercent(usage.percent)} de ~5 MB`}
        />
        <StatTile
          label="Meses alocados"
          icon={<CalendarRange />}
          tone="violet"
          value={monthsWithData}
          hint="Com lançamentos ou planejados"
        />
        <StatTile
          label="Origem dos dados"
          icon={isCloudSession ? <Cloud /> : <Database />}
          tone={isCloudSession ? 'emerald' : 'neutral'}
          value={isCloudSession ? 'Neon Sync' : 'Local / Demo'}
          hint={describeSession(authSession)}
        />
      </div>

      <LocalToCloudMigrationCard />

      <ExcelImporterCard />

      <JsonBackupCard />
    </div>
  );
}
