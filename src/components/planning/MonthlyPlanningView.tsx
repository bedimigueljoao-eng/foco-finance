import React, { useState } from 'react';
import {
  CalendarCheck2,
  TrendingUp,
  Receipt,
  PiggyBank,
  CheckCircle2,
  Sparkles,
  PlusCircle,
  CreditCard,
  ShieldCheck,
  Landmark,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { ExecutionStatus } from '../../types/finance';
import {
  formatKwanza,
  formatMonthShort,
  formatMonthYear,
  generateMonthList,
  EXECUTION_STATUS_LABELS,
} from '../../utils/formatters';
import { UnspentFundsModal } from '../common/UnspentFundsModal';
import { PartialPaymentModal } from '../common/PartialPaymentModal';

export const MonthlyPlanningView: React.FC = () => {
  const {
    state,
    selectedMonth,
    setSelectedMonth,
    currentMonthBreakdown,
    setIncomeExecution,
    setExpenseExecution,
    setGoalExecution,
    setDebtExecution,
    setEmergencyExecution,
  } = useFinance();

  const [isUnspentModalOpen, setIsUnspentModalOpen] = useState(false);
  const [partialItem, setPartialItem] = useState<{
    id: string;
    type: 'income' | 'expense' | 'debt' | 'goal' | 'emergency';
    name: string;
    plannedAmount: number;
    currentRealized?: number;
    accountId?: string;
  } | null>(null);

  const getAccountName = (accountId?: string) =>
    accountId ? state.accounts.find((a) => a.id === accountId)?.name : undefined;

  const next12Months = generateMonthList('2026-11', 12);
  const mb = currentMonthBreakdown;

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Top Banner with Quick Month Selector Ribbon */}
      <div className="bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 shrink-0">
                <CalendarCheck2 className="w-5 h-5" />
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                Planeamento Mensal Detalhado
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
              Extrato orçamental projectado com todas as entradas (+), despesas (-) e alocações de capital
            </p>
          </div>

          <div className="sm:text-right pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800 flex sm:block items-center justify-between">
            <span className="text-xs text-slate-400 block">Mês em Análise</span>
            <span className="text-base sm:text-xl font-black text-slate-900 dark:text-white">
              {formatMonthYear(selectedMonth)}
            </span>
          </div>
        </div>

        {/* Quick Month Switcher Pill Ribbon */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 pt-1 scrollbar-none">
          {next12Months.map((m) => {
            const isSelected = selectedMonth === m;
            return (
              <button
                key={m}
                onClick={() => setSelectedMonth(m)}
                className={`px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer shrink-0 ${
                  isSelected
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                {formatMonthShort(m)}
              </button>
            );
          })}
        </div>
      </div>

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        {/* Rendimento */}
        <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between gap-1 text-slate-500 dark:text-slate-400 mb-1">
            <span className="text-[11px] sm:text-xs font-medium leading-tight">Rendimento Realizado</span>
            <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          </div>
          <p className="text-base sm:text-xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
            {formatKwanza(mb.totalRealizedIncome)}
          </p>
          <span className="text-[10px] sm:text-[11px] text-slate-400 dark:text-slate-500 mt-1 block truncate tabular-nums">
            Previsto: {formatKwanza(mb.totalIncome)} ({mb.incomes.length})
          </span>
        </div>

        {/* Despesas Realizadas */}
        <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between gap-1 text-slate-500 dark:text-slate-400 mb-1">
            <span className="text-[11px] sm:text-xs font-medium leading-tight">Despesas Realizadas</span>
            <Receipt className="w-4 h-4 text-slate-600 dark:text-slate-400 shrink-0" />
          </div>
          <p className="text-base sm:text-xl font-black text-slate-900 dark:text-white tabular-nums">
            {formatKwanza(mb.totalRealizedExpenses)}
          </p>
          <span className="text-[10px] sm:text-[11px] text-slate-400 dark:text-slate-500 mt-1 block truncate tabular-nums">
            Previsto: {formatKwanza(mb.totalPlannedExpenses)}
          </span>
        </div>

        {/* Capital Poupado Realizado */}
        <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between gap-1 text-slate-500 dark:text-slate-400 mb-1">
            <span className="text-[11px] sm:text-xs font-medium leading-tight">Capital Poupado</span>
            <PiggyBank className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
          </div>
          <p className="text-base sm:text-xl font-black text-purple-800 dark:text-purple-400 tabular-nums">
            {formatKwanza(mb.totalRealizedGoalsContribution + mb.emergencyFundContribution)}
          </p>
          <span className="text-[10px] sm:text-[11px] text-purple-600 dark:text-purple-400 font-medium mt-1 block truncate tabular-nums">
            Metas ({formatKwanza(mb.totalRealizedGoalsContribution)}) + Fundo ({formatKwanza(mb.emergencyFundContribution)})
          </span>
        </div>

        {/* Saldo Não Utilizado & Botão */}
        <div
          onClick={() => setIsUnspentModalOpen(true)}
          className="bg-emerald-50/50 dark:bg-emerald-950/20 p-3.5 sm:p-5 rounded-2xl border border-emerald-200 dark:border-emerald-900/60 shadow-xs cursor-pointer hover:border-emerald-300 dark:hover:border-emerald-700 transition"
        >
          <div className="flex items-center justify-between gap-1 text-emerald-800 dark:text-emerald-300 mb-1">
            <span className="text-[11px] sm:text-xs font-bold leading-tight">Saldo Não Utilizado</span>
            <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          </div>
          <p className="text-base sm:text-xl font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
            {formatKwanza(mb.netMonthUnspentAvailable)}
          </p>
          <span className="text-[10px] sm:text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold mt-1 block underline">
            Ver origem e alocar &rarr;
          </span>
        </div>
      </div>

      {/* Metas Iniciadas e Concluídas Neste Mês */}
      {(mb.goalsStarted.length > 0 || mb.goalsCompleted.length > 0) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
          {mb.goalsStarted.length > 0 && (
            <div className="p-4 rounded-2xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/60 flex items-start gap-3">
              <div className="p-2 rounded-xl bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 shrink-0">
                <PlusCircle className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h4 className="text-xs font-bold text-blue-900 dark:text-blue-200 uppercase tracking-wider">
                  Metas que Iniciam em {formatMonthShort(selectedMonth)}
                </h4>
                <div className="mt-1 space-y-1">
                  {mb.goalsStarted.map((g) => (
                    <p key={g.id} className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
                      • {g.name} (Aporte previsto: {formatKwanza(g.monthlyContribution)}/mês)
                    </p>
                  ))}
                </div>
              </div>
            </div>
          )}

          {mb.goalsCompleted.length > 0 && (
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 flex items-start gap-3">
              <div className="p-2 rounded-xl bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h4 className="text-xs font-bold text-emerald-900 dark:text-emerald-200 uppercase tracking-wider">
                  Objectivos Concluídos em {formatMonthShort(selectedMonth)}!
                </h4>
                <div className="mt-1 space-y-1">
                  {mb.goalsCompleted.map((g) => (
                    <p key={g.id} className="text-xs sm:text-sm font-semibold text-emerald-800 dark:text-emerald-200 tabular-nums">
                      🎉 {g.name} (Meta de {formatKwanza(g.targetAmount)} concluída com êxito!)
                    </p>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Extrato Detalhado do Mês */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
        <div className="px-4 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wide">
              {formatMonthYear(selectedMonth)} — Extrato de Execução
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Altere o estado de execução directamente para actualizar os valores efectivamente gastos
            </p>
          </div>
          <span className="self-start sm:self-auto text-xs font-bold px-3 py-1.5 rounded-full bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200 tabular-nums">
            Saldo Inicial Transportado: {formatKwanza(mb.initialBalance)}
          </span>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {/* 1. Rendimentos */}
          {mb.incomes.map((inc) => (
            <div
              key={inc.item.id}
              className="px-4 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-sm hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-slate-900 dark:text-white">{inc.item.name}</span>
                    <span className="text-xs text-slate-400">
                      (
                      {inc.item.frequency === 'monthly'
                        ? 'Recorrente mensal'
                        : inc.item.frequency === 'annual'
                        ? 'Recorrente anual'
                        : 'Pontual'}
                      )
                    </span>
                    {getAccountName(inc.item.accountId) && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900">
                        <Landmark className="w-2.5 h-2.5" />
                        {getAccountName(inc.item.accountId)}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3 sm:gap-4 justify-between sm:justify-end pl-5 sm:pl-0">
                <select
                  value={inc.status}
                  onChange={(e) => {
                    const newStatus = e.target.value as ExecutionStatus;
                    if (newStatus === 'parcial') {
                      setPartialItem({
                        id: inc.item.id,
                        type: 'income',
                        name: inc.item.name,
                        plannedAmount: inc.plannedAmount,
                        currentRealized: inc.realizedAmount,
                        accountId: inc.item.accountId,
                      });
                      return;
                    }
                    setIncomeExecution(inc.item.id, selectedMonth, newStatus);
                  }}
                  className="px-2.5 py-2 min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold bg-white dark:bg-slate-800 text-slate-900 dark:text-white cursor-pointer"
                >
                  <option value="prevista">Previsto</option>
                  <option value="realizada">Recebido</option>
                  <option value="parcial">Recebido parcialmente</option>
                  <option value="nao_realizada">Não recebido</option>
                </select>
                <div className="text-right min-w-[100px] tabular-nums">
                  <span className="font-black text-emerald-600 dark:text-emerald-400 block">
                    +{formatKwanza(inc.realizedAmount)}
                  </span>
                  {inc.status !== 'realizada' && (
                    <span className="text-[10px] text-slate-400">
                      previsto: {formatKwanza(inc.plannedAmount)}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}

          {/* 2. Despesas */}
          {mb.expenses.map(({ item: exp, plannedAmount, realizedAmount, status, unspentAmount }) => (
            <div
              key={exp.id}
              className={`px-4 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-sm transition ${
                status === 'nao_realizada'
                  ? 'bg-rose-50/20 dark:bg-rose-950/15'
                  : status === 'parcial'
                  ? 'bg-amber-50/20 dark:bg-amber-950/15'
                  : 'hover:bg-slate-50/60 dark:hover:bg-slate-800/40'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-400 shrink-0" />
                <div className="flex items-center gap-2 flex-wrap min-w-0">
                  <span className="font-semibold text-slate-800 dark:text-slate-100">{exp.name}</span>
                  <span className="text-xs text-slate-400">
                    ({exp.recurrence === 'fixa' ? 'Fixa' : 'Variável'})
                  </span>
                  {getAccountName(exp.accountId) && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900">
                      <Landmark className="w-2.5 h-2.5" />
                      {getAccountName(exp.accountId)}
                    </span>
                  )}
                  {unspentAmount > 0 && (
                    <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      (+{formatKwanza(unspentAmount)} não gasto)
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-3 sm:gap-4 justify-between sm:justify-end pl-5 sm:pl-0">
                <select
                  value={status}
                  onChange={(e) => {
                    const newStatus = e.target.value as ExecutionStatus;
                    if (newStatus === 'parcial') {
                      setPartialItem({
                        id: exp.id,
                        type: 'expense',
                        name: exp.name,
                        plannedAmount,
                        currentRealized: realizedAmount,
                        accountId: exp.accountId,
                      });
                      return;
                    }
                    setExpenseExecution(exp.id, selectedMonth, newStatus);
                  }}
                  className="px-2.5 py-2 min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold bg-white dark:bg-slate-800 text-slate-900 dark:text-white cursor-pointer"
                >
                  <option value="prevista">Prevista</option>
                  <option value="realizada">Realizada</option>
                  <option value="parcial">Realizada parcialmente</option>
                  <option value="nao_realizada">Não realizada</option>
                </select>

                <div className="text-right min-w-[100px] tabular-nums">
                  <span className="font-bold text-slate-900 dark:text-white block">
                    -{formatKwanza(realizedAmount)}
                  </span>
                  {status !== 'realizada' && (
                    <span className="text-[10px] text-slate-400">
                      previsto: {formatKwanza(plannedAmount)}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}

          {/* 3. Pagamento de Dívidas */}
          {mb.debtsPayments.map(({ debt, plannedPayment, realizedPayment, status, unspentAmount }) => (
            <div
              key={debt.id}
              className="px-4 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-sm bg-red-50/20 dark:bg-red-950/15 hover:bg-red-50/40 dark:hover:bg-red-950/25 transition"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-red-500 shrink-0" />
                <div className="flex items-center gap-2 flex-wrap min-w-0">
                  <span className="font-bold text-red-950 dark:text-red-200">Amortização Dívida: {debt.name}</span>
                  <span className="text-xs text-red-700 dark:text-red-400">(Credor: {debt.creditor})</span>
                  {getAccountName(debt.accountId) && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900">
                      <Landmark className="w-2.5 h-2.5" />
                      {getAccountName(debt.accountId)}
                    </span>
                  )}
                  {unspentAmount > 0 && (
                    <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      (+{formatKwanza(unspentAmount)} não utilizado)
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-3 sm:gap-4 justify-between sm:justify-end pl-5 sm:pl-0">
                <select
                  value={status}
                  onChange={(e) => {
                    const newStatus = e.target.value as ExecutionStatus;
                    if (newStatus === 'parcial') {
                      setPartialItem({
                        id: debt.id,
                        type: 'debt',
                        name: `Dívida: ${debt.name}`,
                        plannedAmount: plannedPayment,
                        currentRealized: realizedPayment,
                        accountId: debt.accountId,
                      });
                      return;
                    }
                    setDebtExecution(debt.id, selectedMonth, newStatus);
                  }}
                  className="px-2.5 py-2 min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold bg-white dark:bg-slate-800 text-slate-900 dark:text-white cursor-pointer"
                >
                  <option value="prevista">Prevista</option>
                  <option value="realizada">Realizada</option>
                  <option value="parcial">Realizada parcialmente</option>
                  <option value="nao_realizada">Não realizada</option>
                </select>

                <div className="text-right min-w-[100px] tabular-nums">
                  <span className="font-bold text-red-700 dark:text-red-400 block">
                    -{formatKwanza(realizedPayment)}
                  </span>
                  {status !== 'realizada' && (
                    <span className="text-[10px] text-slate-400">
                      previsto: {formatKwanza(plannedPayment)}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}

          {/* 4. Metas Financeiras (Poupança) */}
          {mb.goalsContributions.map(({ goal, plannedContribution, realizedContribution, status, unspentAmount, accumulatedAfter }) => (
            <div
              key={goal.id}
              className="px-4 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-sm bg-purple-50/20 dark:bg-purple-950/15 hover:bg-purple-50/40 dark:hover:bg-purple-950/25 transition"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-purple-600 shrink-0" />
                <div className="flex items-center gap-2 flex-wrap min-w-0">
                  <span className="font-bold text-purple-900 dark:text-purple-200">
                    Alocação Meta: {goal.name}
                  </span>
                  <span className="text-xs text-purple-600 dark:text-purple-400 tabular-nums">
                    (Acumulado: {formatKwanza(accumulatedAfter)} de {formatKwanza(goal.targetAmount)})
                  </span>
                  {getAccountName(goal.accountId) && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900">
                      <Landmark className="w-2.5 h-2.5" />
                      {getAccountName(goal.accountId)}
                    </span>
                  )}
                  {unspentAmount > 0 && (
                    <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      (+{formatKwanza(unspentAmount)} libertados)
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-3 sm:gap-4 justify-between sm:justify-end pl-5 sm:pl-0">
                <select
                  value={status}
                  onChange={(e) => {
                    const newStatus = e.target.value as ExecutionStatus;
                    if (newStatus === 'parcial') {
                      setPartialItem({
                        id: goal.id,
                        type: 'goal',
                        name: `Meta: ${goal.name}`,
                        plannedAmount: plannedContribution,
                        currentRealized: realizedContribution,
                        accountId: goal.accountId,
                      });
                      return;
                    }
                    setGoalExecution(goal.id, selectedMonth, newStatus);
                  }}
                  className="px-2.5 py-2 min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold bg-white dark:bg-slate-800 text-slate-900 dark:text-white cursor-pointer"
                >
                  <option value="prevista">Prevista</option>
                  <option value="realizada">Realizada</option>
                  <option value="parcial">Realizada parcialmente</option>
                  <option value="nao_realizada">Não realizada</option>
                </select>

                <div className="text-right min-w-[100px] tabular-nums">
                  <span className="font-bold text-purple-800 dark:text-purple-300 block">
                    -{formatKwanza(realizedContribution)}
                  </span>
                  {status !== 'realizada' && (
                    <span className="text-[10px] text-slate-400">
                      previsto: {formatKwanza(plannedContribution)}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}

          {/* 5. Fundo de Emergência */}
          {mb.emergencyFundPlannedContribution > 0 && (
            <div className="px-4 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-sm bg-teal-50/30 dark:bg-teal-950/15 hover:bg-teal-50/60 dark:hover:bg-teal-950/25 transition">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-teal-600 shrink-0" />
                <div className="flex items-center gap-2 flex-wrap min-w-0">
                  <span className="font-bold text-teal-900 dark:text-teal-200">Fundo de Emergência</span>
                  <span className="text-xs text-teal-600 dark:text-teal-400 tabular-nums">
                    (Saldo reserva: {formatKwanza(mb.emergencyFundBalanceAfter)})
                  </span>
                  {getAccountName(state.emergencyFund.accountId) && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900">
                      <Landmark className="w-2.5 h-2.5" />
                      {getAccountName(state.emergencyFund.accountId)}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-3 sm:gap-4 justify-between sm:justify-end pl-5 sm:pl-0">
                <select
                  value={mb.emergencyFundStatus}
                  onChange={(e) => {
                    const newStatus = e.target.value as ExecutionStatus;
                    if (newStatus === 'parcial') {
                      setPartialItem({
                        id: 'emergency-fund',
                        type: 'emergency',
                        name: 'Fundo de Emergência',
                        plannedAmount: mb.emergencyFundPlannedContribution,
                        currentRealized: mb.emergencyFundContribution,
                        accountId: state.emergencyFund.accountId,
                      });
                      return;
                    }
                    setEmergencyExecution(selectedMonth, newStatus);
                  }}
                  className="px-2.5 py-2 min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold bg-white dark:bg-slate-800 text-slate-900 dark:text-white cursor-pointer"
                >
                  <option value="prevista">Prevista</option>
                  <option value="realizada">Realizada</option>
                  <option value="parcial">Realizada parcialmente</option>
                  <option value="nao_realizada">Não realizada</option>
                </select>
                <div className="text-right min-w-[100px] tabular-nums">
                  <span className="font-bold text-teal-800 dark:text-teal-300 block">
                    -{formatKwanza(mb.emergencyFundContribution)}
                  </span>
                  {mb.emergencyFundStatus !== 'realizada' && (
                    <span className="text-[10px] text-slate-400">
                      previsto: {formatKwanza(mb.emergencyFundPlannedContribution)}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Totais Finais da Linha de Saldo */}
          <div className="px-4 sm:px-6 py-4 sm:py-5 bg-slate-900 dark:bg-slate-950 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-base border-t border-slate-800">
            <div>
              <span className="font-bold block text-sm sm:text-base">
                Saldo Realizado em Caixa (Pessoal)
              </span>
              <span className="text-xs text-slate-400 block mt-0.5 tabular-nums">
                Caixa Inicial ({formatKwanza(mb.realizedFinalBalance - mb.realizedNetCashFlow)}) + Recebido ({formatKwanza(mb.totalRealizedIncome)}) - Saídas ({formatKwanza(mb.totalRealizedOutflows)})
              </span>
              <span className="text-[11px] text-slate-400 block mt-0.5 tabular-nums">
                Projeção Orçamental Total do Mês: {formatKwanza(mb.finalBalance)}
              </span>
            </div>
            <span
              className={`text-xl sm:text-2xl font-black tabular-nums ${
                mb.realizedFinalBalance < 0 ? 'text-red-400' : 'text-emerald-400'
              }`}
            >
              {formatKwanza(mb.realizedFinalBalance)}
            </span>
          </div>
        </div>
      </div>

      {/* Unspent Funds Modal */}
      <UnspentFundsModal
        isOpen={isUnspentModalOpen}
        onClose={() => setIsUnspentModalOpen(false)}
      />

      {/* Partial Payment Modal */}
      {partialItem && (
        <PartialPaymentModal
          isOpen={!!partialItem}
          onClose={() => setPartialItem(null)}
          itemName={partialItem.name}
          itemTypeLabel={
            partialItem.type === 'income'
              ? 'Rendimento'
              : partialItem.type === 'expense'
              ? 'Despesa'
              : partialItem.type === 'debt'
              ? 'Dívida'
              : partialItem.type === 'emergency'
              ? 'Fundo de Emergência'
              : 'Meta Financeira'
          }
          plannedAmount={partialItem.plannedAmount}
          initialRealizedAmount={partialItem.currentRealized}
          initialAccountId={partialItem.accountId}
          showAccountSelect={true}
          onConfirm={(realizedAmount, selectedAccId) => {
            if (partialItem.type === 'income') {
              setIncomeExecution(
                partialItem.id,
                selectedMonth,
                'parcial',
                realizedAmount,
                selectedAccId
              );
            } else if (partialItem.type === 'expense') {
              setExpenseExecution(
                partialItem.id,
                selectedMonth,
                'parcial',
                realizedAmount,
                selectedAccId
              );
            } else if (partialItem.type === 'debt') {
              setDebtExecution(
                partialItem.id,
                selectedMonth,
                'parcial',
                realizedAmount,
                selectedAccId
              );
            } else if (partialItem.type === 'goal') {
              setGoalExecution(
                partialItem.id,
                selectedMonth,
                'parcial',
                realizedAmount,
                selectedAccId
              );
            } else if (partialItem.type === 'emergency') {
              setEmergencyExecution(selectedMonth, 'parcial', realizedAmount, selectedAccId);
            }
            setPartialItem(null);
          }}
        />
      )}
    </div>
  );
};
