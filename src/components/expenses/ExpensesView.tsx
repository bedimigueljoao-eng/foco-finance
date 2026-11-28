import React, { useState } from 'react';
import {
  Plus,
  Receipt,
  Edit2,
  Trash2,
  Pause,
  Play,
  Filter,
  CheckCircle,
  AlertCircle,
  Sparkles,
  ArrowRight,
  Target,
  Landmark,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { Expense, ExpenseCategory, ExpenseRecurrence, ExecutionStatus, Priority } from '../../types/finance';
import {
  formatKwanza,
  formatMonthYear,
  EXPENSE_CATEGORY_LABELS,
  PRIORITY_LABELS,
  EXECUTION_STATUS_LABELS,
  EXPENSE_RECURRENCE_LABELS,
} from '../../utils/formatters';
import { Modal } from '../common/Modal';
import { UnspentFundsModal } from '../common/UnspentFundsModal';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { PartialPaymentModal } from '../common/PartialPaymentModal';

export const ExpensesView: React.FC = () => {
  const {
    state,
    selectedMonth,
    currentMonthBreakdown,
    addExpense,
    updateExpense,
    deleteExpense,
    togglePauseExpense,
    setExpenseExecution,
    setGoalExecution,
  } = useFinance();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isUnspentModalOpen, setIsUnspentModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [expenseToDelete, setExpenseToDelete] = useState<Expense | null>(null);
  const [partialPaymentItem, setPartialPaymentItem] = useState<{
    id: string;
    type: 'expense' | 'goal';
    name: string;
    plannedAmount: number;
    currentRealized?: number;
    accountId?: string;
  } | null>(null);
  const [filterRecurrence, setFilterRecurrence] = useState<string>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');

  // Form states
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('family');
  const [recurrence, setRecurrence] = useState<ExpenseRecurrence>('fixa');
  const [amount, setAmount] = useState<number>(10000);
  const [startMonth, setStartMonth] = useState(selectedMonth);
  const [endMonth, setEndMonth] = useState('');
  const [paymentDay, setPaymentDay] = useState<number | undefined>(undefined);
  const [priority, setPriority] = useState<Priority>('high');
  const [accountId, setAccountId] = useState('');
  const [notes, setNotes] = useState('');

  const openAddModal = () => {
    setEditingExpense(null);
    setName('');
    setCategory('family');
    setRecurrence('fixa');
    setAmount(10000);
    setStartMonth(selectedMonth);
    setEndMonth('');
    setPaymentDay(undefined);
    setPriority('high');
    setAccountId(state.accounts[0]?.id || '');
    setNotes('');
    setIsModalOpen(true);
  };

  const openEditModal = (exp: Expense) => {
    setEditingExpense(exp);
    setName(exp.name);
    setCategory(exp.category);
    setRecurrence(exp.recurrence || 'fixa');
    setAmount(exp.amount);
    setStartMonth(exp.startMonth);
    setEndMonth(exp.endMonth || '');
    setPaymentDay(exp.paymentDay);
    setPriority(exp.priority);
    setAccountId(exp.accountId || '');
    setNotes(exp.notes || '');
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || amount <= 0) return;

    const payload = {
      name: name.trim(),
      category,
      recurrence,
      amount,
      startMonth,
      endMonth: recurrence === 'fixa' && endMonth.trim() ? endMonth.trim() : undefined,
      paymentDay: paymentDay ? Number(paymentDay) : undefined,
      priority,
      isPaused: false,
      accountId: accountId || undefined,
      notes: notes.trim() || undefined,
    };

    if (editingExpense) {
      updateExpense(editingExpense.id, payload);
    } else {
      addExpense(payload);
    }

    setIsModalOpen(false);
  };

  // Active in current month from central breakdown
  const currentMonthExpenses = currentMonthBreakdown.expenses;
  const currentMonthGoals = currentMonthBreakdown.goalsContributions;

  const totalPlannedThisMonth = currentMonthBreakdown.totalPlannedExpenses;
  const totalPlannedGoalsThisMonth = currentMonthBreakdown.totalPlannedGoalsContribution;
  const totalAllPlannedOutflows = totalPlannedThisMonth + totalPlannedGoalsThisMonth;

  const totalRealizedThisMonth = currentMonthBreakdown.totalRealizedExpenses;
  const totalRealizedGoalsThisMonth = currentMonthBreakdown.totalRealizedGoalsContribution;
  const totalAllRealizedOutflows = totalRealizedThisMonth + totalRealizedGoalsThisMonth;

  const unspentFromExpensesThisMonth = currentMonthBreakdown.unspentFromExpenses;
  const unspentFromGoalsThisMonth = currentMonthBreakdown.unspentFromGoals;
  const totalAllUnspentThisMonth = unspentFromExpensesThisMonth + unspentFromGoalsThisMonth;

  // Filter regular expenses
  const displayedExpenses = currentMonthExpenses.filter((item) => {
    if (filterRecurrence === 'goals') return false;
    if (filterRecurrence === 'fixa' && item.item.recurrence !== 'fixa') return false;
    if (filterRecurrence === 'variavel' && item.item.recurrence !== 'variavel') return false;
    if (filterCategory !== 'all' && item.item.category !== filterCategory) return false;
    return true;
  });

  // Filter goal deposits
  const shouldShowGoals =
    filterRecurrence === 'all' ||
    filterRecurrence === 'goals';

  const displayedGoals = shouldShowGoals ? currentMonthGoals : [];
  const totalItemsCount = displayedExpenses.length + displayedGoals.length;

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Top Header Card */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 shrink-0">
              <Receipt className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white leading-tight">
              Gestão de Despesas & Saídas
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Controle de despesas fixas, variáveis e depósitos em metas do salário mensal
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800">
          <div className="text-left sm:text-right sm:border-r border-slate-200 dark:border-slate-700 sm:pr-4">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
              Total a Sair em {selectedMonth}
            </span>
            <span className="text-lg font-black text-slate-900 dark:text-white tabular-nums">
              {formatKwanza(totalAllPlannedOutflows)}
            </span>
            <span className="text-[10px] text-slate-400 dark:text-slate-500 block">
              Despesas: {formatKwanza(totalPlannedThisMonth)} • Metas: {formatKwanza(totalPlannedGoalsThisMonth)}
            </span>
          </div>

          <button
            onClick={openAddModal}
            className="flex items-center justify-center gap-2 w-full sm:w-auto min-h-[44px] px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold shadow-xs transition active:scale-[0.98] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Criar Despesa</span>
          </button>
        </div>
      </div>

      {/* Unspent Expenses Banner if any savings generated this month */}
      {totalAllUnspentThisMonth > 0 && (
        <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3">
            <div className="p-2 rounded-xl bg-white/20 backdrop-blur-sm shrink-0">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div>
              <h4 className="text-sm font-extrabold">
                {formatKwanza(totalAllUnspentThisMonth)} libertados em despesas e metas!
              </h4>
              <p className="text-xs text-emerald-100 mt-0.5">
                O valor não gasto foi adicionado ao seu saldo acumulado disponível.
              </p>
            </div>
          </div>
          <button
            onClick={() => setIsUnspentModalOpen(true)}
            className="w-full sm:w-auto min-h-[40px] px-4 py-2 bg-white text-emerald-800 hover:bg-emerald-50 rounded-xl text-xs font-bold transition whitespace-nowrap shadow-xs cursor-pointer"
          >
            Gerir Saldo Não Utilizado
          </button>
        </div>
      )}

      {/* Filter Tabs & Month Summary Ribbon */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-3.5 sm:p-4 rounded-2xl border border-slate-200 dark:border-slate-800 text-xs">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto">
          <div className="flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-300">
            <Filter className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>Filtros</span>
          </div>

          <select
            value={filterRecurrence}
            onChange={(e) => setFilterRecurrence(e.target.value)}
            className="w-full sm:w-auto min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <option value="all">Todas as Despesas & Metas</option>
            <option value="expenses_only">Apenas Despesas Gerais (Fixas e Variáveis)</option>
            <option value="goals">Apenas Depósitos para Metas ({currentMonthGoals.length})</option>
            <option value="fixa">Apenas Despesas Fixas</option>
            <option value="variavel">Apenas Despesas Variáveis</option>
          </select>

          {filterRecurrence !== 'goals' && (
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="w-full sm:w-auto min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <option value="all">Todas as Categorias</option>
              {Object.entries(EXPENSE_CATEGORY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-4 text-xs pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800">
          <span className="text-slate-500 dark:text-slate-400">
            Realizado: <strong className="text-slate-900 dark:text-white tabular-nums">{formatKwanza(totalAllRealizedOutflows)}</strong>
          </span>
          <span className="text-slate-500 dark:text-slate-400">
            Economizado: <strong className="text-emerald-600 dark:text-emerald-400 tabular-nums">+{formatKwanza(totalAllUnspentThisMonth)}</strong>
          </span>
        </div>
      </div>

      {/* Expenses & Goals Table with Execution Statuses */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-1 bg-slate-50/50 dark:bg-slate-800/30">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Despesas & Saídas — {formatMonthYear(selectedMonth)} ({totalItemsCount})
          </h3>
          <span className="text-[11px] text-slate-400 dark:text-slate-500">
            Inclui despesas e depósitos destinados às metas
          </span>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {/* 1. Depósitos para Metas Financeiras */}
          {displayedGoals.map(({ goal, plannedContribution, realizedContribution, status, unspentAmount, accumulatedAfter }) => {
            const statusConfig = EXECUTION_STATUS_LABELS[status];
            const priorityConfig = PRIORITY_LABELS[goal.priority];
            const acc = state.accounts.find((a) => a.id === goal.accountId);

            return (
              <div
                key={`goal-dep-${goal.id}`}
                className={`p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 sm:gap-4 transition ${
                  status === 'nao_realizada'
                    ? 'bg-rose-50/30 dark:bg-rose-950/15'
                    : status === 'parcial'
                    ? 'bg-amber-50/30 dark:bg-amber-950/15'
                    : 'bg-purple-50/20 dark:bg-purple-950/10'
                }`}
              >
                {/* Details */}
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="p-1.5 rounded-lg bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 shrink-0">
                        <Target className="w-4 h-4" />
                      </div>
                      <h4 className="text-sm sm:text-base font-bold text-purple-950 dark:text-purple-200 truncate">
                        Depósito Meta: {goal.name}
                      </h4>
                    </div>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border shrink-0 ${priorityConfig.color}`}>
                      {priorityConfig.label}
                    </span>
                  </div>

                  <div className="flex items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 flex-wrap">
                    <span className="font-semibold text-purple-700 dark:text-purple-300">Poupança Meta</span>
                    {acc && (
                      <>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300">
                          <Landmark className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                          {acc.name}
                        </span>
                      </>
                    )}
                    <span>·</span>
                    <span>
                      Acumulado: <strong className="text-slate-700 dark:text-slate-200">{formatKwanza(accumulatedAfter)}</strong> / {formatKwanza(goal.targetAmount)}
                    </span>
                  </div>
                  {goal.notes && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 italic truncate">«{goal.notes}»</p>
                  )}
                </div>

                {/* Status Selector & Amounts */}
                <div className="flex items-center justify-between lg:justify-end gap-3 pt-2.5 lg:pt-0 border-t lg:border-t-0 border-purple-100/70 dark:border-slate-800">
                  <select
                    value={status}
                    aria-label={`Estado do depósito ${goal.name}`}
                    onChange={(e) => {
                      const newStatus = e.target.value as ExecutionStatus;
                      if (newStatus === 'parcial') {
                        setPartialPaymentItem({
                          id: goal.id,
                          type: 'goal',
                          name: `Aporte Meta: ${goal.name}`,
                          plannedAmount: plannedContribution,
                          currentRealized: realizedContribution,
                          accountId: goal.accountId,
                        });
                        return;
                      }
                      setGoalExecution(goal.id, selectedMonth, newStatus);
                    }}
                    className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-bold transition cursor-pointer ${statusConfig.color}`}
                  >
                    <option value="prevista">Prevista</option>
                    <option value="realizada">Realizada (Depositado)</option>
                    <option value="parcial">Realizada parcialmente</option>
                    <option value="nao_realizada">Não realizada</option>
                  </select>

                  <div className="text-right shrink-0">
                    <div className="text-base font-black text-purple-900 dark:text-purple-200 tabular-nums">
                      {formatKwanza(realizedContribution)}
                    </div>
                    <div className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                      Prev: {formatKwanza(plannedContribution)}
                    </div>
                    {unspentAmount > 0 && (
                      <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 block">
                        +{formatKwanza(unspentAmount)} livre
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {/* 2. Despesas Gerais Regulares (Fixas e Variáveis) */}
          {displayedExpenses.map(({ item: exp, plannedAmount, realizedAmount, status, unspentAmount }) => {
            const priorityConfig = PRIORITY_LABELS[exp.priority];
            const statusConfig = EXECUTION_STATUS_LABELS[status];
            const acc = state.accounts.find((a) => a.id === exp.accountId);

            return (
              <div
                key={exp.id}
                className={`p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 sm:gap-4 transition hover:bg-slate-50/70 dark:hover:bg-slate-800/30 ${
                  status === 'nao_realizada'
                    ? 'bg-rose-50/25 dark:bg-rose-950/15'
                    : status === 'parcial'
                    ? 'bg-amber-50/25 dark:bg-amber-950/15'
                    : exp.isPaused
                    ? 'bg-slate-50/60 dark:bg-slate-800/20 opacity-65'
                    : ''
                }`}
              >
                {/* Details */}
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap min-w-0">
                      <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">{exp.name}</h4>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                          exp.recurrence === 'fixa'
                            ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                            : 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
                        }`}
                      >
                        {exp.recurrence === 'fixa' ? 'Fixa' : 'Variável'}
                      </span>
                      {exp.isPaused && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                          Suspensa
                        </span>
                      )}
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md border shrink-0 ${priorityConfig.color}`}
                    >
                      {priorityConfig.label}
                    </span>
                  </div>

                  <div className="flex items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 flex-wrap">
                    <span className="font-medium text-slate-600 dark:text-slate-300">
                      {EXPENSE_CATEGORY_LABELS[exp.category]}
                    </span>
                    {acc && (
                      <>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300">
                          <Landmark className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                          {acc.name}
                        </span>
                      </>
                    )}
                    {exp.subAccountId && exp.subAccountName && (
                      <>
                        <span>·</span>
                        <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                          Subconta: {exp.subAccountName}
                        </span>
                      </>
                    )}
                    <span>·</span>
                    <span>
                      {exp.recurrence === 'fixa' ? `Desde ${exp.startMonth}` : exp.startMonth}
                    </span>
                    {exp.endMonth && <span>até {exp.endMonth}</span>}
                    {exp.paymentDay && (
                      <>
                        <span>·</span>
                        <span className="text-blue-600 dark:text-blue-400 font-medium">Dia {exp.paymentDay}</span>
                      </>
                    )}
                  </div>
                  {exp.notes && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 italic truncate">«{exp.notes}»</p>
                  )}
                </div>

                {/* Status Selector, Amounts & Actions */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between lg:justify-end gap-3 pt-2.5 lg:pt-0 border-t lg:border-t-0 border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between sm:justify-start gap-3">
                    <select
                      value={status}
                      aria-label={`Estado da despesa ${exp.name}`}
                      onChange={(e) => {
                        const newStatus = e.target.value as ExecutionStatus;
                        if (newStatus === 'parcial') {
                          setPartialPaymentItem({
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
                      className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-bold transition cursor-pointer ${statusConfig.color}`}
                    >
                      <option value="prevista">Prevista</option>
                      <option value="realizada">Realizada (Integral)</option>
                      <option value="parcial">Realizada parcialmente</option>
                      <option value="nao_realizada">Não realizada</option>
                    </select>

                    <div className="text-right shrink-0">
                      <div className="text-base font-black text-slate-900 dark:text-white tabular-nums">
                        {formatKwanza(realizedAmount)}
                      </div>
                      <div className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                        Prev: {formatKwanza(plannedAmount)}
                      </div>
                      {unspentAmount > 0 && (
                        <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 block">
                          +{formatKwanza(unspentAmount)} livre
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center justify-end gap-1 sm:border-l border-slate-200 dark:border-slate-700 sm:pl-3">
                    <button
                      onClick={() => togglePauseExpense(exp.id)}
                      className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl transition cursor-pointer ${
                        exp.isPaused
                          ? 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100'
                          : 'text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                      }`}
                      title={exp.isPaused ? 'Reactivar despesa' : 'Suspender temporariamente'}
                    >
                      {exp.isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                    </button>

                    <button
                      onClick={() => openEditModal(exp)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-xl transition cursor-pointer"
                      title="Editar"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>

                    <button
                      onClick={() => setExpenseToDelete(exp)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-xl transition cursor-pointer"
                      title="Eliminar"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Modal Add / Edit Expense with 1.1 Fixed vs Variable */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingExpense ? 'Editar Despesa' : 'Criar Nova Despesa'}
        subtitle="Escolha entre Despesa Fixa (recorrente) ou Despesa Variável (mês específico)"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Nome da Despesa *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Universidade da irmã, Comprar camisas, Táxi..."
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
            />
          </div>

          {/* Tipo de Despesa: Fixa vs Variável */}
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2.5">
            <label className="block text-xs font-bold text-slate-900 dark:text-white">
              Tipo de Recorrência da Despesa *
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label
                className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition ${
                  recurrence === 'fixa'
                    ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-500 text-blue-950 dark:text-blue-100 shadow-xs'
                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                <input
                  type="radio"
                  name="recurrence"
                  value="fixa"
                  checked={recurrence === 'fixa'}
                  onChange={() => setRecurrence('fixa')}
                  className="mt-0.5 accent-blue-600"
                />
                <div>
                  <span className="font-bold text-xs block">Despesa Fixa</span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Recorrente nos meses seguintes a partir do início.
                  </span>
                </div>
              </label>

              <label
                className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition ${
                  recurrence === 'variavel'
                    ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-500 text-blue-950 dark:text-blue-100 shadow-xs'
                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                <input
                  type="radio"
                  name="recurrence"
                  value="variavel"
                  checked={recurrence === 'variavel'}
                  onChange={() => setRecurrence('variavel')}
                  className="mt-0.5 accent-blue-600"
                />
                <div>
                  <span className="font-bold text-xs block">Despesa Variável</span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Prevista apenas para o mês indicado.
                  </span>
                </div>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Valor Previsto em Kwanzas (Kz) *
              </label>
              <input
                type="number"
                min="1"
                step="1"
                required
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm font-semibold tabular-nums"
              />
              <span className="text-[11px] text-slate-400 mt-1 block">
                Visualização: {formatKwanza(amount)}
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Prioridade Orçamental *
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as Priority)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              >
                <option value="essential">Essencial (Sobrevivência & Família)</option>
                <option value="high">Alta prioridade</option>
                <option value="medium">Média prioridade</option>
                <option value="low">Baixa prioridade (Cortável)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Categoria *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              >
                {Object.entries(EXPENSE_CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                {recurrence === 'fixa' ? 'Mês de Início *' : 'Mês Correspondente *'}
              </label>
              <input
                type="month"
                required
                value={startMonth}
                onChange={(e) => setStartMonth(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              />
            </div>
          </div>

          {recurrence === 'fixa' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Mês de Término (Opcional)
                </label>
                <input
                  type="month"
                  value={endMonth}
                  onChange={(e) => setEndMonth(e.target.value)}
                  placeholder="Sem fim definido"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Dia de Pagamento (1-31, Opcional)
                </label>
                <input
                  type="number"
                  min="1"
                  max="31"
                  value={paymentDay || ''}
                  onChange={(e) => setPaymentDay(e.target.value ? Number(e.target.value) : undefined)}
                  placeholder="Ex: 5, 10, 25..."
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                />
              </div>
            </div>
          )}

          {state.accounts.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Conta / Banco de Saída
              </label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              >
                <option value="">Sem conta específica</option>
                {state.accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Observações
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex: Pagamento no início do mês, compra específica..."
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2.5 pt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="min-h-[44px] px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-sm shadow-xs transition cursor-pointer"
            >
              {editingExpense ? 'Guardar' : 'Criar Despesa'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Unspent Funds Modal */}
      <UnspentFundsModal
        isOpen={isUnspentModalOpen}
        onClose={() => setIsUnspentModalOpen(false)}
      />

      {/* Confirm Deletion of Expense Modal */}
      {expenseToDelete && (
        <ConfirmDialog
          isOpen={!!expenseToDelete}
          onClose={() => setExpenseToDelete(null)}
          onConfirm={() => {
            if (expenseToDelete) {
              deleteExpense(expenseToDelete.id);
              setExpenseToDelete(null);
            }
          }}
          title="Eliminar Despesa"
          message={
            expenseToDelete.subAccountId
              ? `Esta despesa foi registada a partir da subconta "${expenseToDelete.subAccountName || 'Subconta'}". Ao eliminar, o valor de ${formatKwanza(expenseToDelete.amount)} será devolvido automaticamente ao saldo dessa subconta.`
              : Object.values(expenseToDelete.monthExecutions || {}).some(
                  (ex) => (ex.status === 'realizada' || ex.status === 'parcial') && ex.realizedAmount > 0
                )
              ? `Tem a certeza que deseja eliminar a despesa "${expenseToDelete.name}" (${formatKwanza(expenseToDelete.amount)})? Os pagamentos já realizados serão estornados e devolvidos à respectiva conta/banco de origem.`
              : `Tem a certeza que deseja eliminar a despesa "${expenseToDelete.name}" (${formatKwanza(expenseToDelete.amount)})? O valor será removido do seu planeamento orçamental.`
          }
          confirmText="Eliminar Despesa"
          cancelText="Cancelar"
          isDestructive={true}
        />
      )}

      {/* Partial Payment Modal for Expenses & Goal Deposits */}
      {partialPaymentItem && (
        <PartialPaymentModal
          isOpen={!!partialPaymentItem}
          onClose={() => setPartialPaymentItem(null)}
          itemName={partialPaymentItem.name}
          itemTypeLabel={partialPaymentItem.type === 'expense' ? 'Despesa' : 'Meta Financeira'}
          plannedAmount={partialPaymentItem.plannedAmount}
          initialRealizedAmount={partialPaymentItem.currentRealized}
          initialAccountId={partialPaymentItem.accountId}
          showAccountSelect={true}
          onConfirm={(realizedAmount, selectedAccId) => {
            if (partialPaymentItem.type === 'expense') {
              setExpenseExecution(partialPaymentItem.id, selectedMonth, 'parcial', realizedAmount, selectedAccId);
            } else {
              setGoalExecution(partialPaymentItem.id, selectedMonth, 'parcial', realizedAmount, selectedAccId);
            }
            setPartialPaymentItem(null);
          }}
        />
      )}
    </div>
  );
};
