import React, { useState } from 'react';
import {
  Plus,
  Target,
  Edit2,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Info,
  Landmark,
  ArrowUpRight,
  Archive,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import {
  FinancialGoal,
  GoalCategory,
  GoalStatus,
  GoalWithdrawalDestinationType,
  Priority,
} from '../../types/finance';
import {
  formatDatePT,
  formatKwanza,
  formatMonthShort,
  formatMonthYear,
  GOAL_CATEGORY_LABELS,
  GOAL_STATUS_LABELS,
} from '../../utils/formatters';
import { calculateGoalProjection, calculateGoalsSummary } from '../../utils/calculations';
import { Modal } from '../common/Modal';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { PartialPaymentModal } from '../common/PartialPaymentModal';

type GoalFilterTab = 'all' | 'active' | 'completed' | 'withdrawn';

export const GoalsView: React.FC = () => {
  const {
    state,
    selectedMonth,
    addGoal,
    updateGoal,
    deleteGoal,
    adjustGoalAccumulated,
    setGoalExecution,
  } = useFinance();

  const [filterTab, setFilterTab] = useState<GoalFilterTab>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<FinancialGoal | null>(null);
  const [selectedGoalDetail, setSelectedGoalDetail] = useState<FinancialGoal | null>(null);

  // Deposit / Withdrawal Modal state
  const [depositModalGoal, setDepositModalGoal] = useState<FinancialGoal | null>(null);
  const [movementType, setMovementType] = useState<'deposit' | 'withdrawal'>('deposit');
  const [depositAmount, setDepositAmount] = useState<number>(10000);
  const [movementAccountId, setMovementAccountId] = useState<string>('');
  const [withdrawalDestType, setWithdrawalDestType] =
    useState<GoalWithdrawalDestinationType>('personal_cash');
  const [withdrawalDestEntityId, setWithdrawalDestEntityId] = useState<string>('');
  const [movementNote, setMovementNote] = useState<string>('');
  const [movementError, setMovementError] = useState<string | null>(null);

  const [goalToDelete, setGoalToDelete] = useState<FinancialGoal | null>(null);
  const [partialModalGoal, setPartialModalGoal] = useState<FinancialGoal | null>(null);

  // Add/Edit Form states
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<GoalCategory>('documents');
  const [targetAmount, setTargetAmount] = useState<number>(35000);
  const [currentAmount, setCurrentAmount] = useState<number>(0);
  const [priority, setPriority] = useState<Priority>('high');
  const [desiredCompletionDate, setDesiredCompletionDate] = useState('');
  const [startMonth, setStartMonth] = useState(selectedMonth);
  const [monthlyContribution, setMonthlyContribution] = useState<number>(10000);
  const [status, setStatus] = useState<GoalStatus>('in_progress');
  const [accountId, setAccountId] = useState('');
  const [notes, setNotes] = useState('');

  const goalsSummary = calculateGoalsSummary(state.goals);

  const openAddModal = () => {
    setEditingGoal(null);
    setName('');
    setDescription('');
    setCategory('documents');
    setTargetAmount(35000);
    setCurrentAmount(0);
    setPriority('high');
    setDesiredCompletionDate('');
    setStartMonth(selectedMonth);
    setMonthlyContribution(10000);
    setStatus('in_progress');
    setAccountId(state.accounts[0]?.id || '');
    setNotes('');
    setIsModalOpen(true);
  };

  const openEditModal = (goal: FinancialGoal) => {
    setEditingGoal(goal);
    setName(goal.name);
    setDescription(goal.description || '');
    setCategory(goal.category);
    setTargetAmount(goal.targetAmount);
    setCurrentAmount(goal.currentAmount);
    setPriority(goal.priority);
    setDesiredCompletionDate(goal.desiredCompletionDate || '');
    setStartMonth(goal.startMonth);
    setMonthlyContribution(goal.monthlyContribution);
    setStatus(goal.status);
    setAccountId(goal.accountId || '');
    setNotes(goal.notes || '');
    setIsModalOpen(true);
  };

  const openMovementModal = (
    goal: FinancialGoal,
    initialType: 'deposit' | 'withdrawal'
  ) => {
    setDepositModalGoal(goal);
    setMovementType(initialType);
    setDepositAmount(
      initialType === 'withdrawal'
        ? Math.max(1, goal.currentAmount)
        : goal.monthlyContribution || 10000
    );
    setMovementAccountId(goal.accountId || state.accounts[0]?.id || '');
    setWithdrawalDestType('personal_cash');
    setWithdrawalDestEntityId('');
    setMovementNote('');
    setMovementError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || targetAmount <= 0) return;

    const resolvedStatus: GoalStatus =
      editingGoal?.status === 'withdrawn'
        ? 'withdrawn'
        : currentAmount >= targetAmount
        ? 'completed'
        : editingGoal?.status === 'completed' && targetAmount <= editingGoal.targetAmount
        ? 'completed'
        : status;

    const payload = {
      name: name.trim(),
      description: description.trim() || undefined,
      category,
      targetAmount,
      currentAmount: editingGoal?.status === 'withdrawn' ? 0 : currentAmount,
      priority,
      desiredCompletionDate: desiredCompletionDate.trim() || undefined,
      startMonth,
      monthlyContribution,
      frequency: 'monthly' as const,
      status: resolvedStatus,
      accountId: accountId || undefined,
      notes: notes.trim() || undefined,
    };

    if (editingGoal) {
      updateGoal(editingGoal.id, payload);
    } else {
      addGoal(payload);
    }

    setIsModalOpen(false);
  };

  const handleDepositSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!depositModalGoal || depositAmount <= 0) return;

    if (movementType === 'withdrawal') {
      if (withdrawalDestType === 'goal' && !withdrawalDestEntityId) {
        setMovementError('Seleccione a meta de destino para transferir o valor.');
        return;
      }
      if (withdrawalDestType === 'sub_account' && !withdrawalDestEntityId) {
        setMovementError('Seleccione a subconta de destino para transferir o valor.');
        return;
      }
    }

    const delta = movementType === 'deposit' ? depositAmount : -depositAmount;
    const result = adjustGoalAccumulated(
      depositModalGoal.id,
      delta,
      movementNote.trim() || undefined,
      movementAccountId || undefined,
      movementType === 'withdrawal'
        ? {
            destinationType: withdrawalDestType,
            destinationEntityId: withdrawalDestEntityId || undefined,
          }
        : undefined
    );

    if (!result.success) {
      setMovementError(result.error || 'Não foi possível registar o movimento.');
      return;
    }
    setMovementError(null);
    setMovementNote('');
    setDepositModalGoal(null);
  };

  const isGoalCompleted = (g: FinancialGoal) =>
    g.status !== 'withdrawn' &&
    (g.status === 'completed' || (g.targetAmount > 0 && g.currentAmount >= g.targetAmount));

  const filteredGoals = state.goals.filter((g) => {
    if (filterTab === 'withdrawn') return g.status === 'withdrawn';
    if (filterTab === 'completed') return isGoalCompleted(g);
    if (filterTab === 'active') return g.status !== 'withdrawn' && !isGoalCompleted(g);
    return true;
  });

  const otherReceivableGoals = depositModalGoal
    ? state.goals.filter((g) => g.id !== depositModalGoal.id && g.status !== 'withdrawn')
    : [];

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Top Banner / Summary Card */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 shrink-0">
              <Target className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
              Metas Financeiras
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Planeie objectivos, acompanhe conquistas e levante metas alcançadas sem distorcer o progresso
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800">
          <div className="text-left sm:text-right sm:border-r border-slate-200 dark:border-slate-700 sm:pr-4">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
              Acumulado / Previsto em Jogo
            </span>
            <span className="text-lg font-extrabold text-purple-900 dark:text-purple-300 tabular-nums">
              {formatKwanza(goalsSummary.totalAccumulated)}
              <span className="text-xs text-slate-400 dark:text-slate-500 font-normal">
                {' '}
                / {formatKwanza(goalsSummary.totalPlannedTarget)}
              </span>
            </span>
          </div>

          <button
            onClick={openAddModal}
            className="flex items-center justify-center gap-2 w-full sm:w-auto min-h-[44px] px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold shadow-xs transition active:scale-[0.98] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Nova Meta</span>
          </button>
        </div>
      </div>

      {/* KPI Breakdown Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
            Metas Ativas
          </span>
          <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">
            {goalsSummary.activeCount}
          </p>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 block">
            {goalsSummary.inProgressCount} em andamento · {goalsSummary.notStartedCount} planeadas
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-5 rounded-2xl border border-emerald-200 dark:border-emerald-900/50 shadow-xs">
          <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 block">
            Alcançadas (No Saldo)
          </span>
          <p className="text-xl sm:text-2xl font-black text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
            {goalsSummary.completedCount}
          </p>
          <span className="text-[11px] text-emerald-600 dark:text-emerald-400/90 mt-0.5 block">
            Disponíveis p/ levantamento
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-5 rounded-2xl border border-indigo-200 dark:border-indigo-900/50 shadow-xs">
          <span className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-400 block">
            Levantadas / Encerradas
          </span>
          <p className="text-xl sm:text-2xl font-black text-indigo-700 dark:text-indigo-400 mt-1 tabular-nums">
            {goalsSummary.withdrawnCount}
          </p>
          <span className="text-[11px] text-indigo-600 dark:text-indigo-400/90 mt-0.5 block tabular-nums">
            {formatKwanza(goalsSummary.totalWithdrawnValue)} já levantados
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
            Progresso em Jogo
          </span>
          <p className="text-xl sm:text-2xl font-black text-purple-700 dark:text-purple-400 mt-1 tabular-nums">
            {goalsSummary.overallProgressPercent}%
          </p>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 block tabular-nums">
            Previsto ativo: {formatKwanza(goalsSummary.totalPlannedTarget)}
          </span>
        </div>
      </div>

      {/* Overview Progress bar */}
      <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs text-slate-600 dark:text-slate-300">
          <span className="font-semibold">
            Progresso Global dos Objectivos Activos &amp; Alcançados
          </span>
          <span className="font-extrabold text-purple-700 dark:text-purple-400 tabular-nums">
            {goalsSummary.overallProgressPercent}% Concluído
          </span>
        </div>
        <div className="w-full bg-slate-100 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-purple-500 to-indigo-600 rounded-full transition-all duration-500"
            style={{ width: `${goalsSummary.overallProgressPercent}%` }}
          />
        </div>
        {goalsSummary.withdrawnCount > 0 && (
          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {goalsSummary.withdrawnCount} meta(s) já conquistada(s) e levantada(s) (
            {formatKwanza(goalsSummary.totalConqueredValue)}) — excluída(s) do total em jogo para manter a proporção real.
          </p>
        )}
      </div>

      {/* Interactive Filter Segmented Control */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl overflow-x-auto">
        {(
          [
            { key: 'all', label: `Todas (${state.goals.length})` },
            { key: 'active', label: `Ativas (${goalsSummary.activeCount})` },
            { key: 'completed', label: `Alcançadas (${goalsSummary.completedCount})` },
            { key: 'withdrawn', label: `Levantadas (${goalsSummary.withdrawnCount})` },
          ] as Array<{ key: GoalFilterTab; label: string }>
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilterTab(tab.key)}
            className={`flex-1 min-w-fit min-h-[40px] px-3 py-2 text-xs font-semibold rounded-lg transition whitespace-nowrap shrink-0 cursor-pointer ${
              filterTab === tab.key
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Goals Grid */}
      {filteredGoals.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 p-8 rounded-2xl border border-slate-200 dark:border-slate-800 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            Nenhuma meta encontrada neste filtro.
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {filterTab === 'withdrawn'
              ? 'Quando alcançar uma meta e fizer o levantamento total do valor, ela ficará registada aqui no histórico.'
              : 'Crie uma nova meta financeira ou altere o filtro acima para visualizar outros objectivos.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {filteredGoals.map((goal) => {
            const projection = calculateGoalProjection(goal, undefined, selectedMonth);
            const isWithdrawn = goal.status === 'withdrawn';
            const isCompleted = isGoalCompleted(goal);
            const withdrawnAmt = Math.max(0, goal.withdrawnAmount || 0);
            const pct = isWithdrawn
              ? 100
              : isCompleted
              ? 100
              : Math.min(100, Math.round((goal.currentAmount / Math.max(1, goal.targetAmount)) * 100));
            const isFuture = goal.startMonth > selectedMonth && !isCompleted && !isWithdrawn;
            const statusConfig = GOAL_STATUS_LABELS[isCompleted ? 'completed' : goal.status];
            const acc = state.accounts.find((a) => a.id === goal.accountId);

            return (
              <div
                key={goal.id}
                className={`rounded-2xl sm:rounded-3xl border bg-white dark:bg-slate-900 p-4 sm:p-6 shadow-xs flex flex-col justify-between transition-all hover:shadow-md ${
                  isWithdrawn
                    ? 'border-indigo-200 dark:border-indigo-900/50 bg-indigo-50/10 dark:bg-indigo-950/10'
                    : isCompleted
                    ? 'border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/15 dark:bg-emerald-950/10'
                    : isFuture
                    ? 'border-slate-200 dark:border-slate-800 opacity-90'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div>
                  {/* Header & Status */}
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-purple-600 dark:text-purple-400">
                        <span>{GOAL_CATEGORY_LABELS[goal.category]}</span>
                        {acc && (
                          <>
                            <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                              ·
                            </span>
                            <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 font-medium truncate">
                              <Landmark className="w-3 h-3 text-blue-600 dark:text-blue-400 shrink-0" />
                              {acc.name}
                            </span>
                          </>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white mt-1 leading-snug">
                        {goal.name}
                      </h3>
                    </div>

                    <span
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-lg border shrink-0 ${statusConfig.color}`}
                    >
                      {statusConfig.label}
                    </span>
                  </div>

                  {goal.description && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mb-3 line-clamp-2">
                      {goal.description}
                    </p>
                  )}

                  {/* Progress Visual */}
                  {isWithdrawn ? (
                    <div className="space-y-1.5 my-3.5">
                      <div className="flex items-baseline justify-between text-xs gap-2">
                        <span className="text-slate-500 dark:text-slate-400">Meta Conquistada</span>
                        <span className="font-extrabold text-indigo-700 dark:text-indigo-300 tabular-nums text-right">
                          {formatKwanza(goal.targetAmount)}
                        </span>
                      </div>

                      <div className="w-full bg-slate-100 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden">
                        <div className="h-full rounded-full bg-indigo-500 w-full" />
                      </div>

                      <div className="flex justify-between items-center text-[11px] text-indigo-700 dark:text-indigo-300 pt-0.5 tabular-nums font-medium">
                        <span>100% conquistada</span>
                        <span>Levantado: {formatKwanza(withdrawnAmt || goal.targetAmount)}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1.5 my-3.5">
                      <div className="flex items-baseline justify-between text-xs gap-2">
                        <span className="text-slate-500 dark:text-slate-400">Acumulado</span>
                        <span className="font-extrabold text-slate-900 dark:text-white tabular-nums text-right">
                          {formatKwanza(goal.currentAmount)}
                          <span className="text-slate-400 dark:text-slate-500 font-normal">
                            {' '}
                            / {formatKwanza(goal.targetAmount)}
                          </span>
                        </span>
                      </div>

                      <div className="w-full bg-slate-100 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            isCompleted
                              ? 'bg-emerald-500'
                              : pct > 50
                              ? 'bg-purple-600'
                              : 'bg-blue-600'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      <div className="flex justify-between items-center text-[11px] text-slate-500 dark:text-slate-400 pt-0.5 tabular-nums">
                        <span>
                          {isCompleted
                            ? withdrawnAmt > 0
                              ? `Alcançada · ${formatKwanza(withdrawnAmt)} levantados`
                              : '100% alcançada'
                            : `${pct}% concluído`}
                        </span>
                        <span>
                          {isCompleted
                            ? `Disponível: ${formatKwanza(goal.currentAmount)}`
                            : `Falta: ${formatKwanza(projection.remainingAmount)}`}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Key Financing Projection Metrics */}
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-100 dark:border-slate-800 text-xs space-y-2 mb-4">
                    {isWithdrawn ? (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500 dark:text-slate-400">Saldo Actual na Meta:</span>
                          <span className="font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                            0 Kz (Encerrada)
                          </span>
                        </div>
                        {goal.achievedAt && (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-500 dark:text-slate-400">Alcançada em:</span>
                            <span className="font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                              {formatDatePT(goal.achievedAt)}
                            </span>
                          </div>
                        )}
                        <div className="flex items-center justify-between gap-2 border-t border-slate-200/60 dark:border-slate-700 pt-2">
                          <span className="text-slate-600 dark:text-slate-300 font-medium">
                            Estado do Objectivo:
                          </span>
                          <span className="font-bold flex items-center gap-1 text-indigo-700 dark:text-indigo-300">
                            <Archive className="w-3.5 h-3.5" />
                            {goal.withdrawnAt
                              ? `Levantada em ${formatDatePT(goal.withdrawnAt)}`
                              : 'Conquistada & Levantada'}
                          </span>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500 dark:text-slate-400">Início da Poupança:</span>
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {formatMonthShort(goal.startMonth)}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500 dark:text-slate-400">Aporte Mensal:</span>
                          <span className="font-bold text-purple-700 dark:text-purple-400 tabular-nums">
                            {formatKwanza(goal.monthlyContribution)}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 border-t border-slate-200/60 dark:border-slate-700 pt-2">
                          <span className="text-slate-600 dark:text-slate-300 font-medium">
                            {isCompleted ? 'Situação:' : 'Previsão Conclusão:'}
                          </span>
                          <span
                            className={`font-bold flex items-center gap-1 ${
                              isCompleted
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : projection.isDelayed
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-blue-700 dark:text-blue-400'
                            }`}
                          >
                            {isCompleted ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Alcançada!
                              </>
                            ) : (
                              formatMonthYear(projection.projectedEndMonth)
                            )}
                          </span>
                        </div>

                        {projection.isDelayed && !isCompleted && (
                          <div className="text-[10px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 p-2 rounded-lg flex items-center gap-1.5 border border-amber-200 dark:border-amber-800/60">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>Prazo pretendido ultrapassado com o aporte actual</span>
                          </div>
                        )}

                        {goal.startMonth <= selectedMonth && !isCompleted && (
                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/60 dark:border-slate-700">
                            <span className="text-slate-500 dark:text-slate-400">
                              Aporte {selectedMonth}:
                            </span>
                            <select
                              value={goal.monthExecutions?.[selectedMonth]?.status || 'prevista'}
                              onChange={(e) => {
                                const newStatus = e.target.value as any;
                                if (newStatus === 'parcial') {
                                  setPartialModalGoal(goal);
                                  return;
                                }
                                setGoalExecution(goal.id, selectedMonth, newStatus);
                              }}
                              className="min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold bg-white dark:bg-slate-900 text-slate-900 dark:text-white cursor-pointer"
                            >
                              <option value="prevista">Prevista</option>
                              <option value="realizada">Realizada (Integral)</option>
                              <option value="parcial">Realizada parcialmente</option>
                              <option value="nao_realizada">Não realizada</option>
                            </select>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 gap-2">
                  <button
                    onClick={() => setSelectedGoalDetail(goal)}
                    className="min-h-[40px] px-1 text-xs text-blue-600 dark:text-blue-400 font-semibold hover:underline flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Info className="w-4 h-4 shrink-0" />
                    <span>Ver Detalhes</span>
                  </button>

                  <div className="flex items-center gap-1">
                    {!isWithdrawn && (
                      <button
                        onClick={() =>
                          openMovementModal(goal, isCompleted ? 'withdrawal' : 'deposit')
                        }
                        className={`min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-xl transition cursor-pointer flex items-center gap-1 whitespace-nowrap ${
                          isCompleted
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                            : 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60'
                        }`}
                        title={
                          isCompleted
                            ? 'Levantar valor desta meta alcançada'
                            : 'Registar depósito ou levantamento nesta meta'
                        }
                      >
                        {isCompleted ? (
                          <>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                            <span>Levantar</span>
                          </>
                        ) : (
                          <span>+ Movimento</span>
                        )}
                      </button>
                    )}

                    <button
                      onClick={() => openEditModal(goal)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition cursor-pointer"
                      title="Editar meta"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>

                    <button
                      onClick={() => setGoalToDelete(goal)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-xl transition cursor-pointer"
                      title="Eliminar meta"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Add / Edit Goal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingGoal ? 'Editar Meta Financeira' : 'Criar Nova Meta Financeira'}
        subtitle="Defina o valor alvo, quando pretende começar a poupar e o aporte mensal"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Nome da Meta *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Passaporte, Escola de condução, Sair de casa..."
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Descrição / Propósito
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex: Emissão e taxas oficiais..."
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Valor Total Necessário (Kz) *
              </label>
              <input
                type="number"
                min="1"
                step="1"
                required
                value={targetAmount}
                onChange={(e) => setTargetAmount(Number(e.target.value))}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm font-semibold tabular-nums"
              />
              <span className="text-[11px] text-slate-400 mt-1 block">
                {formatKwanza(targetAmount)}
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Valor Já Acumulado (Kz)
              </label>
              <input
                type="number"
                min="0"
                step="1"
                disabled={editingGoal?.status === 'withdrawn'}
                value={currentAmount}
                onChange={(e) => setCurrentAmount(Number(e.target.value))}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm tabular-nums disabled:opacity-50"
              />
              <span className="text-[11px] text-slate-400 mt-1 block">
                {formatKwanza(currentAmount)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Mês de Início da Poupança *
              </label>
              <input
                type="month"
                required
                value={startMonth}
                onChange={(e) => setStartMonth(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              />
              <span className="text-[11px] text-slate-400 mt-1 block">
                Antes deste mês o valor destinado será 0 Kz
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Aporte Mensal Destinado (Kz) *
              </label>
              <input
                type="number"
                min="1"
                step="1"
                required
                value={monthlyContribution}
                onChange={(e) => setMonthlyContribution(Number(e.target.value))}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm font-semibold text-purple-700 dark:text-purple-400 tabular-nums"
              />
              <span className="text-[11px] text-slate-400 mt-1 block">
                {formatKwanza(monthlyContribution)} por mês
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Categoria *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as GoalCategory)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              >
                {Object.entries(GOAL_CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Prioridade
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as Priority)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              >
                <option value="essential">Essencial</option>
                <option value="high">Alta</option>
                <option value="medium">Média</option>
                <option value="low">Baixa</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Data Desejada (Opcional)
              </label>
              <input
                type="month"
                value={desiredCompletionDate}
                onChange={(e) => setDesiredCompletionDate(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              />
            </div>
          </div>

          {state.accounts.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Conta / Banco da Meta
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
              placeholder="Notas adicionais sobre a meta..."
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
              {editingGoal ? 'Guardar' : 'Criar Meta'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Detailed Goal View with Financing Timeline & History */}
      {selectedGoalDetail && (
        <Modal
          isOpen={!!selectedGoalDetail}
          onClose={() => setSelectedGoalDetail(null)}
          title={`Detalhes: ${selectedGoalDetail.name}`}
          subtitle="Plano de financiamento, estado e histórico completo"
        >
          {(() => {
            const liveGoal =
              state.goals.find((g) => g.id === selectedGoalDetail.id) ?? selectedGoalDetail;
            const proj = calculateGoalProjection(liveGoal, undefined, selectedMonth);
            const liveWithdrawn = liveGoal.status === 'withdrawn';
            const liveCompleted = isGoalCompleted(liveGoal);
            const pct =
              liveWithdrawn || liveCompleted
                ? 100
                : Math.min(100, Math.round((liveGoal.currentAmount / Math.max(1, liveGoal.targetAmount)) * 100));
            const movements = liveGoal.movements || [];

            return (
              <div className="space-y-4">
                <div
                  className={`p-4 rounded-2xl border ${
                    liveWithdrawn
                      ? 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800/60'
                      : 'bg-purple-50 dark:bg-purple-950/40 border-purple-200 dark:border-purple-800/60'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span
                      className={`text-xs font-bold uppercase tracking-wider ${
                        liveWithdrawn
                          ? 'text-indigo-900 dark:text-indigo-200'
                          : 'text-purple-900 dark:text-purple-200'
                      }`}
                    >
                      {liveWithdrawn
                        ? 'Meta Conquistada e Levantada'
                        : liveCompleted
                        ? 'Meta Alcançada'
                        : 'Estado de Conclusão'}
                    </span>
                    <span
                      className={`text-sm font-extrabold tabular-nums ${
                        liveWithdrawn
                          ? 'text-indigo-800 dark:text-indigo-300'
                          : 'text-purple-800 dark:text-purple-300'
                      }`}
                    >
                      {pct}%
                    </span>
                  </div>
                  <div className="w-full bg-purple-200/60 dark:bg-purple-900/60 h-3 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        liveWithdrawn
                          ? 'bg-indigo-600 dark:bg-indigo-500'
                          : liveCompleted
                          ? 'bg-emerald-600 dark:bg-emerald-500'
                          : 'bg-purple-700 dark:bg-purple-500'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-xs text-purple-900 dark:text-purple-200 mt-2 font-medium tabular-nums">
                    <span>
                      {liveWithdrawn
                        ? `Levantado: ${formatKwanza(liveGoal.withdrawnAmount || liveGoal.targetAmount)}`
                        : `Acumulado: ${formatKwanza(liveGoal.currentAmount)}`}
                    </span>
                    <span>Alvo: {formatKwanza(liveGoal.targetAmount)}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-100 dark:border-slate-700">
                    <span className="text-slate-500 dark:text-slate-400 block">Mês de Arranque</span>
                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                      {formatMonthYear(liveGoal.startMonth)}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-100 dark:border-slate-700">
                    <span className="text-slate-500 dark:text-slate-400 block">Aporte Mensal</span>
                    <span className="text-sm font-bold text-purple-700 dark:text-purple-400 tabular-nums">
                      {formatKwanza(liveGoal.monthlyContribution)}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-100 dark:border-slate-700">
                    <span className="text-slate-500 dark:text-slate-400 block">
                      {liveWithdrawn ? 'Já Levantado' : 'Meses Restantes'}
                    </span>
                    <span className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                      {liveWithdrawn
                        ? formatKwanza(liveGoal.withdrawnAmount || liveGoal.targetAmount)
                        : `${proj.monthsNeeded} meses`}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-100 dark:border-slate-700">
                    <span className="text-slate-500 dark:text-slate-400 block">
                      {liveWithdrawn ? 'Encerramento' : 'Previsão Conclusão'}
                    </span>
                    <span
                      className={`text-sm font-bold ${
                        liveWithdrawn
                          ? 'text-indigo-700 dark:text-indigo-300'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {liveWithdrawn
                        ? liveGoal.withdrawnAt
                          ? `Levantada (${formatDatePT(liveGoal.withdrawnAt)})`
                          : 'Levantada'
                        : liveCompleted
                        ? liveGoal.achievedAt
                          ? `Alcançada (${formatDatePT(liveGoal.achievedAt)})`
                          : 'Alcançada!'
                        : formatMonthYear(proj.projectedEndMonth)}
                    </span>
                  </div>
                </div>

                {liveGoal.description && (
                  <div className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/70 p-3 rounded-xl">
                    <strong className="block text-slate-700 dark:text-slate-200 mb-1">Descrição:</strong>
                    {liveGoal.description}
                  </div>
                )}

                <div>
                  <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2">
                    Histórico de Movimentos ({movements.length})
                  </h4>
                  {movements.length === 0 ? (
                    <p className="text-xs text-slate-400 dark:text-slate-500 bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl">
                      Nenhum aporte ou levantamento manual registado ainda nesta meta.
                    </p>
                  ) : (
                    <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl">
                      {movements.map((mv) => (
                        <div
                          key={mv.id}
                          className={`px-3 py-2.5 flex items-center justify-between text-xs ${
                            mv.reversed ? 'opacity-50 line-through' : ''
                          }`}
                        >
                          <div className="min-w-0 pr-2">
                            <span className="font-semibold text-slate-800 dark:text-slate-200 block truncate">
                              {mv.notes || (mv.type === 'deposit' ? 'Depósito' : 'Levantamento')}
                            </span>
                            <span className="text-[10px] text-slate-400 dark:text-slate-500 block truncate">
                              {formatDatePT(mv.date)} · {mv.month}
                              {mv.destinationName ? ` · Destino: ${mv.destinationName}` : ''}
                            </span>
                          </div>
                          <span
                            className={`font-bold tabular-nums shrink-0 ${
                              mv.type === 'deposit'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-red-600 dark:text-red-400'
                            }`}
                          >
                            {mv.type === 'deposit' ? '+' : '-'}
                            {formatKwanza(mv.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row justify-end gap-2">
                  {liveCompleted && (
                    <button
                      onClick={() => {
                        setSelectedGoalDetail(null);
                        openMovementModal(liveGoal, 'withdrawal');
                      }}
                      className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-xl cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <ArrowUpRight className="w-4 h-4" />
                      <span>Levantar Valor da Meta</span>
                    </button>
                  )}
                  <button
                    onClick={() => setSelectedGoalDetail(null)}
                    className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 bg-slate-900 dark:bg-slate-700 text-white font-semibold text-xs rounded-xl cursor-pointer"
                  >
                    Fechar Detalhes
                  </button>
                </div>
              </div>
            );
          })()}
        </Modal>
      )}

      {/* Modal Direct Deposit / Withdrawal with Destination Routing */}
      {depositModalGoal && (
        <Modal
          isOpen={!!depositModalGoal}
          onClose={() => {
            setDepositModalGoal(null);
            setMovementError(null);
          }}
          title={
            movementType === 'withdrawal' && isGoalCompleted(depositModalGoal)
              ? `Levantar Meta Alcançada: ${depositModalGoal.name}`
              : `Movimentar Meta: ${depositModalGoal.name}`
          }
          subtitle={`Saldo disponível na meta: ${formatKwanza(depositModalGoal.currentAmount)}`}
        >
          <form onSubmit={handleDepositSubmit} className="space-y-4">
            <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
              <button
                type="button"
                onClick={() => {
                  setMovementType('deposit');
                  setMovementError(null);
                }}
                className={`flex-1 min-h-[40px] py-2 text-xs font-bold rounded-lg transition cursor-pointer ${
                  movementType === 'deposit'
                    ? 'bg-white dark:bg-slate-700 text-emerald-700 dark:text-emerald-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Depositar (+)
              </button>
              <button
                type="button"
                onClick={() => {
                  setMovementType('withdrawal');
                  setDepositAmount(Math.max(1, depositModalGoal.currentAmount));
                  setMovementError(null);
                }}
                className={`flex-1 min-h-[40px] py-2 text-xs font-bold rounded-lg transition cursor-pointer ${
                  movementType === 'withdrawal'
                    ? 'bg-white dark:bg-slate-700 text-red-600 dark:text-red-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Levantar (-)
              </button>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5 gap-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Valor em Kwanzas (Kz) *
                </label>
                {movementType === 'withdrawal' && depositModalGoal.currentAmount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setDepositAmount(depositModalGoal.currentAmount);
                      setMovementError(null);
                    }}
                    className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer tabular-nums"
                  >
                    Levantar tudo ({formatKwanza(depositModalGoal.currentAmount)})
                  </button>
                )}
              </div>
              <input
                type="number"
                min="1"
                max={movementType === 'withdrawal' ? depositModalGoal.currentAmount : undefined}
                step="1"
                required
                value={depositAmount}
                onChange={(e) => {
                  setDepositAmount(Number(e.target.value));
                  setMovementError(null);
                }}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm font-bold text-slate-900 dark:text-white tabular-nums"
              />
              <span className="text-[11px] text-slate-400 mt-1 block">
                Visualização: {formatKwanza(depositAmount)}
              </span>
            </div>

            {movementType === 'withdrawal' ? (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Destino do Dinheiro Levantado *
                  </label>
                  <select
                    value={withdrawalDestType}
                    onChange={(e) => {
                      const val = e.target.value as GoalWithdrawalDestinationType;
                      setWithdrawalDestType(val);
                      setWithdrawalDestEntityId('');
                      setMovementError(null);
                    }}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
                  >
                    <option value="personal_cash">Conta Livre (Caixa Pessoal / Banco)</option>
                    <option value="goal">Outra Meta Financeira</option>
                    <option value="sub_account">Subconta (Objectivos)</option>
                    <option value="emergency">Fundo de Emergência</option>
                    <option value="external">Uso Direto / Investimento Externo</option>
                  </select>
                </div>

                {withdrawalDestType === 'personal_cash' && state.accounts.length > 0 && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Conta / Banco de Destino
                    </label>
                    <select
                      value={movementAccountId}
                      onChange={(e) => setMovementAccountId(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
                    >
                      <option value="">Sem conta específica / Padrão da meta</option>
                      {state.accounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {withdrawalDestType === 'goal' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Seleccionar Meta de Destino *
                    </label>
                    <select
                      required
                      value={withdrawalDestEntityId}
                      onChange={(e) => setWithdrawalDestEntityId(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
                    >
                      <option value="">Escolha a meta...</option>
                      {otherReceivableGoals.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name} ({formatKwanza(g.currentAmount)} / {formatKwanza(g.targetAmount)})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {withdrawalDestType === 'sub_account' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Seleccionar Subconta de Destino *
                    </label>
                    <select
                      required
                      value={withdrawalDestEntityId}
                      onChange={(e) => setWithdrawalDestEntityId(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
                    >
                      <option value="">Escolha a subconta...</option>
                      {(state.subAccounts || []).map((sa) => (
                        <option key={sa.id} value={sa.id}>
                          {sa.name} (Saldo: {formatKwanza(sa.balance)})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {isGoalCompleted(depositModalGoal) && depositAmount > 0 && (
                  <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/60 text-xs text-indigo-900 dark:text-indigo-200 leading-relaxed">
                    {depositAmount >= depositModalGoal.currentAmount ? (
                      <span>
                        <strong>Levantamento total:</strong> esta meta passará para{' '}
                        <strong>Levantada / Encerrada</strong>, manterá o registo de conquista no histórico e sairá do Total Previsto em jogo sem reabrir.
                      </span>
                    ) : (
                      <span>
                        <strong>Levantamento parcial:</strong> a meta permanecerá marcada como{' '}
                        <strong>Alcançada</strong> (não volta a «Em andamento») e o progresso global ajustará proporcionalmente.
                      </span>
                    )}
                  </div>
                )}
              </>
            ) : (
              state.accounts.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Conta / Banco de Origem (Opcional)
                  </label>
                  <select
                    value={movementAccountId}
                    onChange={(e) => setMovementAccountId(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
                  >
                    <option value="">Sem conta específica / Padrão da meta</option>
                    {state.accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name}
                      </option>
                    ))}
                  </select>
                </div>
              )
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Observação (Opcional)
              </label>
              <input
                type="text"
                value={movementNote}
                onChange={(e) => setMovementNote(e.target.value)}
                placeholder={
                  movementType === 'deposit'
                    ? 'Ex: Aporte extra de bónus...'
                    : 'Ex: Realização do objectivo / transferência...'
                }
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              />
            </div>

            {movementError && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 text-xs font-semibold text-red-700 dark:text-red-300">
                {movementError}
              </div>
            )}

            <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setDepositModalGoal(null);
                  setMovementError(null);
                }}
                className="min-h-[44px] px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className={`min-h-[44px] px-5 py-2.5 text-white font-semibold rounded-xl text-sm shadow-xs cursor-pointer ${
                  movementType === 'deposit'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {movementType === 'deposit' ? 'Confirmar Depósito' : 'Confirmar Levantamento'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Modal Confirmação de Eliminação de Meta */}
      {goalToDelete && (
        <ConfirmDialog
          isOpen={!!goalToDelete}
          onClose={() => setGoalToDelete(null)}
          onConfirm={() => {
            if (goalToDelete) {
              deleteGoal(goalToDelete.id);
              setGoalToDelete(null);
            }
          }}
          title="Eliminar Meta Financeira"
          message={
            goalToDelete.currentAmount > 0
              ? `Tem a certeza que deseja eliminar a meta "${goalToDelete.name}"? Esta meta possui ${formatKwanza(goalToDelete.currentAmount)} acumulados que serão libertados para o seu saldo.`
              : `Tem a certeza que deseja eliminar a meta financeira "${goalToDelete.name}"? O planeamento mensal será actualizado automaticamente.`
          }
          confirmText="Eliminar Meta"
          cancelText="Cancelar"
          isDestructive={true}
        />
      )}

      {/* Modal Pagamento Parcial de Meta */}
      {partialModalGoal && (
        <PartialPaymentModal
          isOpen={!!partialModalGoal}
          onClose={() => setPartialModalGoal(null)}
          itemName={`Aporte: ${partialModalGoal.name}`}
          itemTypeLabel="Meta Financeira"
          plannedAmount={partialModalGoal.monthlyContribution}
          initialRealizedAmount={
            partialModalGoal.monthExecutions?.[selectedMonth]?.status === 'parcial'
              ? partialModalGoal.monthExecutions?.[selectedMonth]?.realizedAmount
              : undefined
          }
          initialAccountId={partialModalGoal.accountId}
          showAccountSelect={true}
          onConfirm={(realizedAmount, selectedAccId) => {
            setGoalExecution(
              partialModalGoal.id,
              selectedMonth,
              'parcial',
              realizedAmount,
              selectedAccId
            );
            setPartialModalGoal(null);
          }}
        />
      )}
    </div>
  );
};
