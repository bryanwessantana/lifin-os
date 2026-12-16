'use client';

import { BookmarkPlus, Check, LayoutTemplate, Pencil, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { FinanceMetricsPanel } from '@/components/metrics/RouteMetrics';
import { Button } from '@/components/ui/Button';
import { PageContainer } from '@/components/ui/PageContainer';
import { useLifeOs } from '@/context/LifeOsContext';
import {
  calculateMonthComparison,
  getPreviousMonthKey,
} from '@/lib/calculations';
import { getMonthRecord } from '@/lib/months';
import { BUILTIN_MONTH_TEMPLATES } from '@/lib/templates';
import { ExcelImporterCard } from './ExcelImporterCard';
import { GoalsSection } from './GoalsSection';
import { MonthSelector } from './MonthSelector';
import { MonthlySummaryBar } from './MonthlySummaryBar';
import { TransactionsSection } from './TransactionsSection';

export function FinanceDashboard() {
  const {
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

  const selectedTemplate = monthTemplates.find((t) => t.id === selectedTemplateId);
  const isCustomTemplate =
    Boolean(selectedTemplate) &&
    !BUILTIN_MONTH_TEMPLATES.some((b) => b.id === selectedTemplateId);

  const currentRecord = getMonthRecord(financeData, selectedMonthKey);
  const prevKey = getPreviousMonthKey(selectedMonthKey);
  const previousRecord = financeData.months[prevKey] ?? null;

  const comparison = calculateMonthComparison(currentRecord, previousRecord);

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
      <section className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
            <LayoutTemplate className="h-4 w-4 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
            Template de mês
          </span>
          <select
            aria-label="Selecionar template de mês"
            value={selectedTemplateId}
            onChange={(e) => {
              setSelectedTemplateId(e.target.value);
              setIsRenamingTemplate(false);
              setConfirmDeleteTemplate(false);
            }}
            className="h-8 min-w-0 max-w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-xs text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none"
          >
            {monthTemplates.map((tpl) => (
              <option key={tpl.id} value={tpl.id}>
                {tpl.name}
              </option>
            ))}
          </select>
          <Button variant="secondary" size="sm" onClick={() => applyMonthTemplate(selectedTemplateId)} icon={<Check className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />}>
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
              <input
                type="text"
                required
                value={renameTemplateInput}
                onChange={(e) => setRenameTemplateInput(e.target.value)}
                aria-label="Novo nome do template"
                className="h-8 w-36 rounded-lg border border-cyan-500/50 bg-[var(--bg-elevated)] px-2 text-xs text-[var(--text-primary)] focus:outline-none"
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
            <input
              type="text"
              required
              autoFocus
              value={newTemplateName}
              onChange={(e) => setNewTemplateName(e.target.value)}
              placeholder="Nome do template…"
              className="h-8 min-w-0 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-xs text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none sm:w-48 sm:flex-none"
            />
            <Button type="submit" variant="success" size="sm" icon={<Check className="h-4 w-4" />}>
              Salvar
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label="Cancelar" onClick={() => setIsSavingTemplate(false)} icon={<X className="h-4 w-4" />} />
          </form>
        ) : (
          <Button variant="outline" size="sm" onClick={() => setIsSavingTemplate(true)} icon={<BookmarkPlus className="h-4 w-4" />}>
            Salvar mês como template
          </Button>
        )}
      </section>

      <MonthlySummaryBar
        comparison={comparison}
        expenses={currentRecord.expenses}
      />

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
