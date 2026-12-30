import { Suspense, type ReactNode } from 'react';
import { AppHeader } from '@/components/AppHeader';
import { AppSidebar } from '@/components/AppSidebar';
import { AuthGuard } from '@/components/auth/AuthGuard';
import { CommandPalette } from '@/components/CommandPalette';
import { PlanMonthDialog } from '@/components/finance/PlanMonthDialog';
import { RouteFeatureGate } from '@/components/plans/FeatureGate';
import { SmartQuickAddModal } from '@/components/SmartQuickAddModal';
import { ActionLiveRegion } from '@/components/ui/ActionLiveRegion';
import { CreateWorkspaceModal } from '@/components/WorkspaceSwitcher';

/** Shell do app autenticado: sidebar + topbar + bottom nav mobile + diálogos globais. */
export default function AppShellLayout({ children }: { children: ReactNode }) {
  return (
    <AuthGuard>
      <div className="flex min-h-dvh w-full">
        <AppSidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <AppHeader />
          <div className="flex-1 pb-[calc(4.25rem+env(safe-area-inset-bottom))] md:pb-0">
            <Suspense fallback={null}>
              <RouteFeatureGate>{children}</RouteFeatureGate>
            </Suspense>
          </div>
        </div>
      </div>
      <CommandPalette />
      <SmartQuickAddModal />
      <CreateWorkspaceModal />
      <PlanMonthDialog />
      <ActionLiveRegion />
    </AuthGuard>
  );
}
