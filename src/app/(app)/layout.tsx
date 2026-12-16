import type { ReactNode } from 'react';
import { AppHeader } from '@/components/AppHeader';
import { AppSidebar } from '@/components/AppSidebar';
import { AssistantDrawer } from '@/components/assistant/AssistantDrawer';
import { AuthGuard } from '@/components/auth/AuthGuard';
import { CommandPalette } from '@/components/CommandPalette';
import { PlanMonthDialog } from '@/components/finance/PlanMonthDialog';
import { RouteFeatureGate } from '@/components/plans/FeatureGate';
import { SmartQuickAddModal } from '@/components/SmartQuickAddModal';
import { ActionLiveRegion } from '@/components/ui/ActionLiveRegion';

/** Shell do app autenticado: sidebar + topbar + diálogos globais. Rotas fora do plano mostram o upgrade. */
export default function AppShellLayout({ children }: { children: ReactNode }) {
  return (
    <AuthGuard>
      <div className="flex min-h-screen w-full">
        <AppSidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <AppHeader />
          <div className="flex-1 pb-[env(safe-area-inset-bottom)]">
            <RouteFeatureGate>{children}</RouteFeatureGate>
          </div>
        </div>
      </div>
      <CommandPalette />
      <SmartQuickAddModal />
      <PlanMonthDialog />
      <AssistantDrawer />
      <ActionLiveRegion />
    </AuthGuard>
  );
}
