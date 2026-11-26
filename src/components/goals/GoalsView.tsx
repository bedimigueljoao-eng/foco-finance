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
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { FinancialGoal, GoalCategory, GoalStatus, Priority } from '../../types/finance';
import {
  formatKwanza,
  formatMonthShort,
  formatMonthYear,
  GOAL_CATEGORY_LABELS,
  GOAL_STATUS_LABELS,
  PRIORITY_LABELS,
} from '../../utils/formatters';
import { calculateGoalProjection } from '../../utils/calculations';
import { Modal } from '../common/Modal';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { PartialPaymentModal } from '../common/PartialPaymentModal';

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

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<FinancialGoal | null>(null);
  const [selectedGoalDetail, setSelectedGoalDetail] = useState<FinancialGoal | null>(null);
  const [depositModalGoal, setDepositModalGoal] = useState<FinancialGoal | null>(null);
  const [movementType, setMovementType] = useState<'deposit' | 'withdrawal'>('deposit');
  const [depositAmount, setDepositAmount] = useState<number>(10000);
  const [movementAccountId, setMovementAccountId] = useState<string>('');
  const [movementNote, setMovementNote] = useState<string>('');
  const [movementError, setMovementError] = useState<string | null>(null);
  const [goalToDelete, setGoalToDelete] = useState<FinancialGoal | null>(null);
  const [partialModalGoal, setPartialModalGoal] = useState<FinancialGoal | null>(null);

  // Form states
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || targetAmount <= 0) return;

    const payload = {
      name: name.trim(),
      description: description.trim() || undefined,
      category,
      targetAmount,
      currentAmount,
      priority,
      desiredCompletionDate: desiredCompletionDate.trim() || undefined,
      startMonth,
      monthlyContribution,
      frequency: 'monthly' as const,
      status: currentAmount >= targetAmount ? ('completed' as const) : status,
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
    const delta = movementType === 'deposit' ? depositAmount : -depositAmount;
    const result = adjustGoalAccumulated(
      depositModalGoal.id,
      delta,
      movementNote.trim() || undefined,
      movementAccountId || undefined
    );
    if (!result.success) {
      setMovementError(result.error || 'Não foi possível registar o movimento.');
      return;
    }
    setMovementError(null);
    setMovementNote('');
    setDepositModalGoal(null);
  };

  const totalTargetAllGoals = state.goals.reduce((acc, g) => acc + g.targetAmount, 0);
  const totalAccumulatedAllGoals = state.goals.reduce((acc, g) => acc + g.currentAmount, 0);
  const overallGoalsProgress =
    totalTargetAllGoals > 0 ? Math.round((totalAccumulatedAllGoals / totalTargetAllGoals) * 100) : 0;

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
            Planeie passaporte, escola de condução, casa própria, cursos e projectos
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800">
          <div className="text-left sm:text-right sm:border-r border-slate-200 dark:border-slate-700 sm:pr-4">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Total Acumulado</span>
            <span className="text-lg font-extrabold text-purple-900 dark:text-purple-300 tabular-nums">
              {formatKwanza(totalAccumulatedAllGoals)}
              <span className="text-xs text-slate-400 dark:text-slate-500 font-normal">
                {' '}
                / {formatKwanza(totalTargetAllGoals)}
              </span>
            </span>
          </div>

          <button
            onClick={openAddModal}
            className="flex items-center justify-center gap-2 w-full sm:w-auto min-h-[44px] px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold shadow-xs transition active:scale-[0.98] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Nova Meta</span>
          </button>
        </div>
      </div>

      {/* Overview Progress bar */}
      <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 mb-2">
          <span className="font-semibold">Progresso Global dos Objectivos</span>
          <span className="font-extrabold text-purple-700 dark:text-purple-400 tabular-nums">
            {overallGoalsProgress}% Concluído
          </span>
        </div>
        <div className="w-full bg-slate-100 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-purple-500 to-indigo-600 rounded-full transition-all duration-500"
            style={{ width: `${overallGoalsProgress}%` }}
          />
        </div>
      </div>

      {/* Goals Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
        {state.goals.map((goal) => {
          const projection = calculateGoalProjection(goal, undefined, selectedMonth);
          const pct = Math.min(100, Math.round((goal.currentAmount / goal.targetAmount) * 100));
          const isCompleted = goal.currentAmount >= goal.targetAmount || goal.status === 'completed';
          const isFuture = goal.startMonth > selectedMonth;
          const statusConfig = GOAL_STATUS_LABELS[goal.status];
          const acc = state.accounts.find((a) => a.id === goal.accountId);

          return (
            <div
              key={goal.id}
              className={`rounded-2xl sm:rounded-3xl border bg-white dark:bg-slate-900 p-4 sm:p-6 shadow-xs flex flex-col justify-between transition-all hover:shadow-md ${
                isCompleted
                  ? 'border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/15 dark:bg-emerald-950/10'
                  : isFuture
                  ? 'border-slate-200 dark:border-slate-800 opacity-90'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div>
                {/* Header & Badges */}
                <div className="flex items-start justify-between gap-2 mb-2.5">
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/50 px-2 py-0.5 rounded-md">
                      {GOAL_CATEGORY_LABELS[goal.category]}
                    </span>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white mt-1.5 leading-snug">
                      {goal.name}
                    </h3>
                  </div>

                  <span
                    className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border shrink-0 ${statusConfig.color}`}
                  >
                    {isCompleted ? 'Concluída' : statusConfig.label}
                  </span>
                </div>

                {goal.description && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-2.5 line-clamp-2">
                    {goal.description}
                  </p>
                )}

                {acc && (
                  <div className="mb-3">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                      <Landmark className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                      {acc.name}
                    </span>
                  </div>
                )}

                {/* Progress Visual */}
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

                  <div className="flex justify-between items-center text-[11px] text-slate-400 dark:text-slate-500 pt-0.5 tabular-nums">
                    <span>{pct}% concluído</span>
                    <span>Falta: {formatKwanza(projection.remainingAmount)}</span>
                  </div>
                </div>

                {/* Key Financing Projection Metrics */}
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-100 dark:border-slate-800 text-xs space-y-2 mb-4">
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
                    <span className="text-slate-600 dark:text-slate-300 font-medium">Previsão Conclusão:</span>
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
                      <span className="text-slate-500 dark:text-slate-400">Aporte {selectedMonth}:</span>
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
                        className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold bg-white dark:bg-slate-900 text-slate-900 dark:text-white cursor-pointer"
                      >
                        <option value="prevista">Prevista</option>
                        <option value="realizada">Realizada (Integral)</option>
                        <option value="parcial">Realizada parcialmente</option>
                        <option value="nao_realizada">Não realizada</option>
                      </select>
                    </div>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  onClick={() => setSelectedGoalDetail(goal)}
                  className="min-h-[40px] px-1 text-xs text-blue-600 dark:text-blue-400 font-semibold hover:underline flex items-center gap-1.5 cursor-pointer"
                >
                  <Info className="w-4 h-4" />
                  <span>Ver Detalhes</span>
                </button>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => {
                      setDepositModalGoal(goal);
                      setMovementType('deposit');
                      setDepositAmount(goal.monthlyContribution || 10000);
                      setMovementAccountId(goal.accountId || '');
                      setMovementNote('');
                      setMovementError(null);
                    }}
                    className="min-h-[40px] px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-xl transition cursor-pointer"
                    title="Registar depósito ou levantamento nesta meta"
                  >
                    + Movimento
                  </button>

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
                value={currentAmount}
                onChange={(e) => setCurrentAmount(Number(e.target.value))}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm tabular-nums"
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

      {/* Modal Detailed Goal View with Financing Timeline */}
      {selectedGoalDetail && (
        <Modal
          isOpen={!!selectedGoalDetail}
          onClose={() => setSelectedGoalDetail(null)}
          title={`Detalhes: ${selectedGoalDetail.name}`}
          subtitle="Plano de financiamento e cronograma de conclusão"
        >
          {(() => {
            const liveGoal =
              state.goals.find((g) => g.id === selectedGoalDetail.id) ?? selectedGoalDetail;
            const proj = calculateGoalProjection(liveGoal, undefined, selectedMonth);
            const pct = Math.min(
              100,
              Math.round((liveGoal.currentAmount / liveGoal.targetAmount) * 100)
            );
            const movements = liveGoal.movements || [];

            return (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800/60">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-purple-900 dark:text-purple-200 uppercase tracking-wider">
                      Estado de Conclusão
                    </span>
                    <span className="text-sm font-extrabold text-purple-800 dark:text-purple-300">{pct}%</span>
                  </div>
                  <div className="w-full bg-purple-200/60 dark:bg-purple-900/60 h-3 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-purple-700 dark:bg-purple-500 rounded-full"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-xs text-purple-900 dark:text-purple-200 mt-2 font-medium tabular-nums">
                    <span>Acumulado: {formatKwanza(liveGoal.currentAmount)}</span>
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
                    <span className="text-slate-500 dark:text-slate-400 block">Meses Restantes</span>
                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                      {proj.monthsNeeded} meses
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-100 dark:border-slate-700">
                    <span className="text-slate-500 dark:text-slate-400 block">Previsão Conclusão</span>
                    <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                      {liveGoal.currentAmount >= liveGoal.targetAmount
                        ? 'Alcançada!'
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
                    <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl">
                      {movements.map((mv) => (
                        <div
                          key={mv.id}
                          className="px-3 py-2.5 flex items-center justify-between text-xs"
                        >
                          <div className="min-w-0 pr-2">
                            <span className="font-semibold text-slate-800 dark:text-slate-200 block truncate">
                              {mv.notes || (mv.type === 'deposit' ? 'Depósito' : 'Levantamento')}
                            </span>
                            <span className="text-[10px] text-slate-400 dark:text-slate-500">
                              {new Date(mv.date).toLocaleDateString('pt-AO')} • {mv.month}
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

                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end">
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

      {/* Modal Direct Deposit / Withdrawal */}
      {depositModalGoal && (
        <Modal
          isOpen={!!depositModalGoal}
          onClose={() => {
            setDepositModalGoal(null);
            setMovementError(null);
          }}
          title={`Movimentar Meta: ${depositModalGoal.name}`}
          subtitle={`Acumulado actual: ${formatKwanza(depositModalGoal.currentAmount)}`}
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
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Valor em Kwanzas (Kz) *
              </label>
              <input
                type="number"
                min="1"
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

            {state.accounts.length > 0 && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Conta / Banco (Opcional)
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
                    : 'Ex: Uso para despesa do objectivo...'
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
            setGoalExecution(partialModalGoal.id, selectedMonth, 'parcial', realizedAmount, selectedAccId);
            setPartialModalGoal(null);
          }}
        />
      )}
    </div>
  );
};
