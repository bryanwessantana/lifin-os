'use client';

import { BookmarkPlus, Check, LayoutTemplate, Pencil, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { FinanceMetricsPanel } from '@/components/metrics/RouteMetrics';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { PageContainer } from '@/components/ui/PageContainer';
import { FinancePageSkeleton } from '@/components/ui/PageSkeletons';
import { Select } from '@/components/ui/Select';
import { useLifeOs } from '@/context/LifeOsContext';
import { getMonthRecord } from '@/lib/months';
import { BUILTIN_MONTH_TEMPLATES } from '@/lib/templates';
import { ExcelImporterCard } from './ExcelImporterCard';
import { GoalsSection } from './GoalsSection';
import { MonthSelector } from './MonthSelector';
import { TransactionsSection } from './TransactionsSection';

export function FinanceDashboard() {
  const {
    isHydrated,
    financeData,
    selectedMonthKey,
    monthTemplates,
    addTransaction,
    toggleTransactionStatus,
    updateTransaction,
    deleteTransaction,
    addGoalMovement,
    applyMonthTemplate,
    saveCurrentMonthAsTemplate,
    renameMonthTemplate,
    deleteMonthTemplate,
    resetFinance,
  } = useLifeOs();

  const [selectedTemplateId, setSelectedTemplateId] = useState(
    monthTemplates[0]?.id ?? '',
  );
  const [newTemplateName, setNewTemplateName] = useState('');
  const [isSavingTemplate, setIsSavingTemplate] = useState(false);
  const [isRenamingTemplate, setIsRenamingTemplate] = useState(false);
  const [renameTemplateInput, setRenameTemplateInput] = useState('');
  const [confirmDeleteTemplate, setConfirmDeleteTemplate] = useState(false);

  if (!isHydrated) {
    return <FinancePageSkeleton />;
  }

  const selectedTemplate = monthTemplates.find((t) => t.id === selectedTemplateId);
  const isCustomTemplate =
    Boolean(selectedTemplate) &&
    !BUILTIN_MONTH_TEMPLATES.some((b) => b.id === selectedTemplateId);

  const currentRecord = getMonthRecord(financeData, selectedMonthKey);

  const handleSaveTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTemplateName.trim()) return;
    saveCurrentMonthAsTemplate(newTemplateName);
    setNewTemplateName('');
    setIsSavingTemplate(false);
  };

  return (
    <PageContainer>
      <MonthSelector onResetData={resetFinance} />

      <FinanceMetricsPanel />

      {/* Barra de Templates de Mês */}
      <Card className="flex flex-col gap-3 px-4 py-3.5 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
            <LayoutTemplate className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
            Template de mês
          </span>
          <div className="w-full sm:w-52">
            <Select
              aria-label="Selecionar template de mês"
              selectSize="sm"
              value={selectedTemplateId}
              onChange={(e) => {
                setSelectedTemplateId(e.target.value);
                setIsRenamingTemplate(false);
                setConfirmDeleteTemplate(false);
              }}
            >
              {monthTemplates.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  {tpl.name}
                </option>
              ))}
            </Select>
          </div>
          <Button
            variant="secondary"
            size="sm"
            className="w-full sm:w-auto"
            onClick={() => applyMonthTemplate(selectedTemplateId)}
            icon={<Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />}
          >
            Aplicar em {currentRecord.label}
          </Button>
          {isCustomTemplate && !isRenamingTemplate && !confirmDeleteTemplate && (
            <>
              <Button
                variant="ghost"
                size="icon-sm"
                title="Renomear template"
                aria-label="Renomear template"
                onClick={() => {
                  setRenameTemplateInput(selectedTemplate?.name ?? '');
                  setIsRenamingTemplate(true);
                }}
                icon={<Pencil className="h-3.5 w-3.5" />}
              />
              <Button
                variant="ghost"
                size="icon-sm"
                title="Excluir template"
                aria-label="Excluir template"
                onClick={() => setConfirmDeleteTemplate(true)}
                icon={<Trash2 className="h-3.5 w-3.5 text-rose-500" />}
              />
            </>
          )}
          {isCustomTemplate && isRenamingTemplate && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!renameTemplateInput.trim()) return;
                renameMonthTemplate(selectedTemplateId, renameTemplateInput);
                setIsRenamingTemplate(false);
              }}
              className="flex items-center gap-1.5"
            >
              <Input
                inputSize="sm"
                type="text"
                required
                value={renameTemplateInput}
                onChange={(e) => setRenameTemplateInput(e.target.value)}
                aria-label="Novo nome do template"
                className="w-40"
              />
              <Button type="submit" variant="success" size="sm">
                OK
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Cancelar renomeação"
                onClick={() => setIsRenamingTemplate(false)}
                icon={<X className="h-3.5 w-3.5" />}
              />
            </form>
          )}
          {isCustomTemplate && confirmDeleteTemplate && (
            <div className="flex items-center gap-1.5">
              <Button
                variant="danger"
                size="sm"
                onClick={() => {
                  deleteMonthTemplate(selectedTemplateId);
                  setSelectedTemplateId(monthTemplates[0]?.id ?? '');
                  setConfirmDeleteTemplate(false);
                }}
              >
                Confirmar exclusão
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setConfirmDeleteTemplate(false)}
              >
                Cancelar
              </Button>
            </div>
          )}
        </div>

        {isSavingTemplate ? (
          <form onSubmit={handleSaveTemplate} className="flex flex-wrap items-center gap-2">
            <Input
              inputSize="sm"
              type="text"
              required
              autoFocus
              value={newTemplateName}
              onChange={(e) => setNewTemplateName(e.target.value)}
              placeholder="Nome do template…"
              className="w-full sm:w-48"
            />
            <Button type="submit" variant="success" size="sm" icon={<Check className="h-3.5 w-3.5" />}>
              Salvar
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Cancelar"
              onClick={() => setIsSavingTemplate(false)}
              icon={<X className="h-3.5 w-3.5" />}
            />
          </form>
        ) : (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsSavingTemplate(true)}
            icon={<BookmarkPlus className="h-3.5 w-3.5" />}
          >
            Salvar mês como template
          </Button>
        )}
      </Card>

      <TransactionsSection
        monthKey={selectedMonthKey}
        incomes={currentRecord.incomes}
        expenses={currentRecord.expenses}
        onAddTransaction={addTransaction}
        onToggleStatus={toggleTransactionStatus}
        onUpdateTransaction={updateTransaction}
        onDeleteTransaction={deleteTransaction}
      />

      <GoalsSection
        monthKey={selectedMonthKey}
        goals={financeData.goals}
        onAddGoalMovement={addGoalMovement}
      />

      <ExcelImporterCard />
    </PageContainer>
  );
}
