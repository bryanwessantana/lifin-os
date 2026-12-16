import { SettingsMetricsPanel } from '@/components/metrics/RouteMetrics';
import { SettingsNav } from '@/components/settings/SettingsNav';
import { PageContainer } from '@/components/ui/PageContainer';

export default function ConfiguracoesLayout({ children }: { children: React.ReactNode }) {
  return (
    <PageContainer>
      <SettingsMetricsPanel />
      <SettingsNav />
      {children}
    </PageContainer>
  );
}
