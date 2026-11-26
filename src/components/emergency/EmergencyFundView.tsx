import React, { useState } from 'react';
import {
  ShieldCheck,
  ArrowDownCircle,
  ArrowUpCircle,
  Landmark,
  Edit2,
  Trash2,
  AlertCircle,
  SlidersHorizontal,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import {
  formatKwanza,
  formatMonthYear,
  addMonths,
} from '../../utils/formatters';
import { Modal } from '../common/Modal';
import { PartialPaymentModal } from '../common/PartialPaymentModal';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { EmergencyTransaction, ExecutionStatus } from '../../types/finance';

export const EmergencyFundView: React.FC = () => {
  const {
    state,
    selectedMonth,
    essentialExpenses,
    addEmergencyTransaction,
    updateEmergencyTransaction,
    deleteEmergencyTransaction,
    redefineEmergencyFund,
    setEmergencyExecution,
  } = useFinance();

  const ef = state.emergencyFund;
  const monthExec = ef.monthExecutions?.[selectedMonth];
  const currentMonthStatus: ExecutionStatus = monthExec?.status || 'prevista';
  const currentMonthRealized =
    currentMonthStatus === 'realizada'
      ? ef.monthlyContribution
      : currentMonthStatus === 'parcial'
      ? monthExec?.realizedAmount || 0
      : 0;

  // Add / Edit Transaction modal
  const [isTxModalOpen, setIsTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<EmergencyTransaction | null>(null);
  const [txType, setTxType] = useState<'deposit' | 'withdrawal'>('deposit');
  const [txAmount, setTxAmount] = useState<number>(20000);
  const [txReason, setTxReason] = useState('');
  const [txAccountId, setTxAccountId] = useState(ef.accountId || '');
  const [txError, setTxError] = useState<string | null>(null);

  // Delete Transaction Confirm
  const [txToDelete, setTxToDelete] = useState<EmergencyTransaction | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [isPartialModalOpen, setIsPartialModalOpen] = useState(false);

  // Redefine Fund / Settings Modal
  const [isConfigModalOpen, setIsConfigModalOpen] = useState(false);
  const [configBalance, setConfigBalance] = useState<number>(ef.currentBalance);
  const [useCustomTarget, setUseCustomTarget] = useState<boolean>(
    ef.customTargetAmount !== undefined
  );
  const [customTargetAmount, setCustomTargetAmount] = useState<number>(
    ef.customTargetAmount ?? Math.max(100000, essentialExpenses * ef.targetMonths)
  );
  const [targetMonths, setTargetMonths] = useState<number>(ef.targetMonths);
  const [monthlyContribution, setMonthlyContribution] = useState<number>(ef.monthlyContribution);
  const [startMonth, setStartMonth] = useState<string>(ef.startMonth);
  const [efAccountId, setEfAccountId] = useState<string>(ef.accountId || '');
  const [configError, setConfigError] = useState<string | null>(null);

  const linkedAccount = ef.accountId
    ? state.accounts.find((a) => a.id === ef.accountId)
    : undefined;

  // Calculations
  const targetAmount = ef.customTargetAmount ?? essentialExpenses * ef.targetMonths;
  const remainingToTarget = Math.max(0, targetAmount - ef.currentBalance);
  const monthsCoveredCurrently =
    essentialExpenses > 0 ? (ef.currentBalance / essentialExpenses).toFixed(1) : '0';
  const progressPercent =
    targetAmount > 0 ? Math.min(100, Math.round((ef.currentBalance / targetAmount) * 100)) : 0;

  // Month to complete emergency fund
  let projectedCompletionMonth = 'Em dia';
  if (remainingToTarget > 0) {
    if (ef.monthlyContribution > 0) {
      const monthsNeeded = Math.ceil(remainingToTarget / ef.monthlyContribution);
      projectedCompletionMonth = formatMonthYear(addMonths(selectedMonth, monthsNeeded - 1));
    } else {
      projectedCompletionMonth = 'Aporte mensal não definido';
    }
  } else {
    projectedCompletionMonth = 'Objectivo alcançado!';
  }

  const openNewTxModal = (type: 'deposit' | 'withdrawal') => {
    setEditingTx(null);
    setTxType(type);
    setTxAmount(type === 'deposit' ? ef.monthlyContribution || 20000 : 10000);
    setTxReason('');
    setTxAccountId(ef.accountId || state.accounts[0]?.id || '');
    setTxError(null);
    setIsTxModalOpen(true);
  };

  const openEditTxModal = (tx: EmergencyTransaction) => {
    setEditingTx(tx);
    setTxType(tx.type);
    setTxAmount(tx.amount);
    setTxReason(tx.reason);
    setTxAccountId(ef.accountId || state.accounts[0]?.id || '');
    setTxError(null);
    setIsTxModalOpen(true);
  };

  const handleTxSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (txAmount <= 0 || !txReason.trim()) return;

    const res = editingTx
      ? updateEmergencyTransaction(editingTx.id, {
          type: txType,
          amount: txAmount,
          reason: txReason.trim(),
          accountId: txAccountId || undefined,
        })
      : addEmergencyTransaction(
          txType,
          txAmount,
          txReason.trim(),
          txAccountId || undefined
        );

    if (!res.success) {
      setTxError(res.error || 'Erro ao processar transacção.');
      return;
    }
    setTxError(null);
    setEditingTx(null);
    setIsTxModalOpen(false);
    setTxReason('');
  };

  const openRedefineModal = () => {
    setConfigBalance(ef.currentBalance);
    setUseCustomTarget(ef.customTargetAmount !== undefined);
    setCustomTargetAmount(
      ef.customTargetAmount ?? Math.max(100000, essentialExpenses * ef.targetMonths)
    );
    setTargetMonths(ef.targetMonths);
    setMonthlyContribution(ef.monthlyContribution);
    setStartMonth(ef.startMonth);
    setEfAccountId(ef.accountId || '');
    setConfigError(null);
    setIsConfigModalOpen(true);
  };

  const handleConfigSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = redefineEmergencyFund({
      currentBalance: configBalance,
      targetMonths,
      customTargetAmount: useCustomTarget ? customTargetAmount : undefined,
      clearCustomTarget: !useCustomTarget,
      monthlyContribution,
      startMonth,
      accountId: efAccountId || undefined,
    });
    if (!res.success) {
      setConfigError(res.error || 'Não foi possível redefinir o fundo.');
      return;
    }
    setIsConfigModalOpen(false);
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="p-2 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">Fundo de Emergência</h2>
            {linkedAccount && (
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900 flex items-center gap-1">
                <Landmark className="w-3 h-3" />
                {linkedAccount.name}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
            Reserva de segurança para cobrir imprevistos, com correcção de lançamentos e redefinição directa de saldo
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
          <button
            onClick={openRedefineModal}
            className="col-span-2 sm:col-span-1 flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold transition cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
            <span>Redefinir Fundo</span>
          </button>
          <button
            onClick={() => openNewTxModal('deposit')}
            className="flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[44px] bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-xs transition cursor-pointer"
          >
            <ArrowUpCircle className="w-4 h-4 shrink-0" />
            <span className="truncate">Depósito</span>
          </button>
          <button
            onClick={() => openNewTxModal('withdrawal')}
            className="flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[44px] bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white rounded-xl text-xs font-semibold shadow-xs transition cursor-pointer"
          >
            <ArrowDownCircle className="w-4 h-4 shrink-0" />
            <span className="truncate">Levantamento</span>
          </button>
        </div>
      </div>

      {actionError && (
        <div className="p-3.5 sm:p-4 rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{actionError}</span>
          </div>
          <button
            onClick={() => setActionError(null)}
            className="min-h-[36px] px-2 text-xs font-bold underline cursor-pointer shrink-0"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Main KPI Cards Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 block">
            Saldo Actual Guardado
          </span>
          <p className="text-lg sm:text-2xl font-black text-teal-800 dark:text-teal-400 tracking-tight mt-1 tabular-nums">
            {formatKwanza(ef.currentBalance)}
          </p>
          <span className="text-[11px] text-teal-600 dark:text-teal-400 font-semibold mt-1 block tabular-nums">
            {progressPercent}% do objectivo total
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 block">
            Cobertura Actual
          </span>
          <p className="text-lg sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight mt-1 tabular-nums">
            {monthsCoveredCurrently} <span className="text-xs sm:text-sm font-semibold text-slate-500">meses</span>
          </p>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block truncate tabular-nums">
            {ef.customTargetAmount !== undefined
              ? `Meta fixa: ${formatKwanza(targetAmount)}`
              : `Objectivo: ${ef.targetMonths} meses (${formatKwanza(targetAmount)})`}
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 block">
            Falta para Atingir a Meta
          </span>
          <p className="text-lg sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight mt-1 tabular-nums">
            {formatKwanza(remainingToTarget)}
          </p>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block tabular-nums">
            Aporte: {formatKwanza(ef.monthlyContribution)}/mês
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 block">
            Previsão de Meta Plena
          </span>
          <p className="text-base sm:text-lg font-black text-emerald-700 dark:text-emerald-400 tracking-tight mt-1">
            {projectedCompletionMonth}
          </p>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block truncate tabular-nums">
            Essenciais: {formatKwanza(essentialExpenses)}/mês
          </span>
        </div>
      </div>

      {/* Visual Progress Bar Card */}
      <div className="bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2 text-sm">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-bold text-slate-900 dark:text-white">Progresso do Fundo de Emergência</span>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 font-semibold border border-teal-200 dark:border-teal-900">
              {ef.customTargetAmount !== undefined
                ? `Meta Personalizada (${formatKwanza(targetAmount)})`
                : `${ef.targetMonths} Meses de Despesas Essenciais`}
            </span>
          </div>
          <span className="font-extrabold text-teal-700 dark:text-teal-400 tabular-nums shrink-0">{progressPercent}%</span>
        </div>

        <div className="w-full bg-slate-100 dark:bg-slate-800 h-3.5 rounded-full overflow-hidden p-0.5 border border-slate-200 dark:border-slate-700">
          <div
            className="h-full bg-gradient-to-r from-teal-500 to-emerald-600 rounded-full transition-all duration-500"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-1 tabular-nums">
          <span>Actual: {formatKwanza(ef.currentBalance)}</span>
          <span>Meta: {formatKwanza(targetAmount)}</span>
        </div>
      </div>

      {/* Execução Agendada do Mês Seleccionado */}
      {selectedMonth >= ef.startMonth && ef.monthlyContribution > 0 && (
        <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl sm:rounded-3xl border border-teal-200 dark:border-teal-900/60 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
              Transferência Mensal Programada ({selectedMonth})
            </span>
            <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
              Previsto: {formatKwanza(ef.monthlyContribution)} • Realizado este mês:{' '}
              <span className="text-teal-700 dark:text-teal-400">{formatKwanza(currentMonthRealized)}</span>
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              A reserva é uma transferência entre a carteira corrente e a reserva (sem contar como despesa perdida).
            </p>
          </div>
          <select
            value={currentMonthStatus}
            onChange={(e) => {
              const newStatus = e.target.value as ExecutionStatus;
              if (newStatus === 'parcial') {
                setIsPartialModalOpen(true);
                return;
              }
              setEmergencyExecution(selectedMonth, newStatus);
            }}
            className="w-full sm:w-auto px-3 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold bg-white dark:bg-slate-800 text-slate-900 dark:text-white cursor-pointer"
          >
            <option value="prevista">Prevista</option>
            <option value="realizada">Realizada (Integral)</option>
            <option value="parcial">Realizada parcialmente</option>
            <option value="nao_realizada">Não realizada</option>
          </select>
        </div>
      )}

      {/* Histórico de Movimentos (Com Editar e Eliminar/Reverter) */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
        <div className="px-4 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/50 dark:bg-slate-800/30">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Histórico de Movimentações</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Depósitos, levantamentos e redefinições — edite ou elimine lançamentos errados
            </p>
          </div>
          <span className="text-xs text-slate-400 shrink-0 tabular-nums">
            {ef.transactions.length} registo(s)
          </span>
        </div>

        {ef.transactions.length === 0 ? (
          <div className="p-8 text-center text-slate-500 dark:text-slate-400 text-xs">
            Ainda não há transacções registadas no fundo de emergência.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {ef.transactions.map((tx) => (
              <div
                key={tx.id}
                className={`p-3.5 sm:p-4 flex items-center justify-between gap-3 hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition text-sm ${
                  tx.reversed ? 'opacity-50 line-through' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`p-2 rounded-xl shrink-0 ${
                      tx.type === 'deposit'
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400'
                        : 'bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400'
                    }`}
                  >
                    {tx.type === 'deposit' ? (
                      <ArrowUpCircle className="w-5 h-5" />
                    ) : (
                      <ArrowDownCircle className="w-5 h-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-bold text-slate-900 dark:text-white truncate">{tx.reason}</p>
                      {tx.reversed && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300">
                          ESTORNADO
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-slate-400">
                      {new Date(tx.date).toLocaleDateString('pt-AO')} • Mês: {tx.month}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                  <span
                    className={`font-black text-sm sm:text-base tabular-nums ${
                      tx.type === 'deposit' ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {tx.type === 'deposit' ? '+' : '-'}
                    {formatKwanza(tx.amount)}
                  </span>

                  <div className="flex items-center gap-1 border-l border-slate-200 dark:border-slate-700 pl-2">
                    {!tx.reversed && (
                      <button
                        onClick={() => openEditTxModal(tx)}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-800 rounded-xl transition cursor-pointer"
                        title="Corrigir / Editar movimento"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      onClick={() => {
                        setActionError(null);
                        setTxToDelete(tx);
                      }}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-slate-800 rounded-xl transition cursor-pointer"
                      title="Eliminar movimento"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal Add / Edit Transaction */}
      <Modal
        isOpen={isTxModalOpen}
        onClose={() => {
          setIsTxModalOpen(false);
          setEditingTx(null);
        }}
        title={
          editingTx
            ? 'Corrigir Movimento do Fundo de Emergência'
            : txType === 'deposit'
            ? 'Depósito no Fundo de Emergência'
            : 'Registar Levantamento'
        }
        subtitle="Mantenha o saldo e o histórico sincronizados com os seus bancos"
      >
        <form onSubmit={handleTxSubmit} className="space-y-4">
          <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
            <button
              type="button"
              onClick={() => {
                setTxType('deposit');
                setTxError(null);
              }}
              className={`flex-1 py-2.5 min-h-[40px] text-xs font-bold rounded-lg transition cursor-pointer ${
                txType === 'deposit'
                  ? 'bg-white dark:bg-slate-700 text-emerald-700 dark:text-emerald-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Depósito
            </button>
            <button
              type="button"
              onClick={() => {
                setTxType('withdrawal');
                setTxError(null);
              }}
              className={`flex-1 py-2.5 min-h-[40px] text-xs font-bold rounded-lg transition cursor-pointer ${
                txType === 'withdrawal'
                  ? 'bg-white dark:bg-slate-700 text-red-600 dark:text-red-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Levantamento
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
              value={txAmount}
              onChange={(e) => {
                setTxAmount(Number(e.target.value));
                setTxError(null);
              }}
              className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm font-bold text-slate-900 dark:text-white bg-white dark:bg-slate-800 tabular-nums"
            />
            <span className="text-[11px] text-slate-400 mt-1 block tabular-nums">
              {formatKwanza(txAmount)}
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Motivo / Justificação *
            </label>
            <input
              type="text"
              required
              value={txReason}
              onChange={(e) => setTxReason(e.target.value)}
              placeholder={
                txType === 'deposit'
                  ? 'Ex: Aporte mensal de poupança, sobra de salário...'
                  : 'Ex: Reparação mecânica urgente, medicamento...'
              }
              className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-800"
            />
          </div>

          {state.accounts.length > 0 && (
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                <Landmark className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Conta / Banco do Movimento</span>
              </label>
              <select
                value={txAccountId}
                onChange={(e) => setTxAccountId(e.target.value)}
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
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

          {txError && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs font-semibold text-red-700 dark:text-red-300">
              {txError}
            </div>
          )}

          <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                setIsTxModalOpen(false);
                setEditingTx(null);
                setTxError(null);
              }}
              className="px-4 py-2.5 min-h-[44px] text-sm font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className={`px-5 py-2.5 min-h-[44px] text-white font-semibold rounded-xl text-sm shadow-xs transition cursor-pointer ${
                txType === 'deposit' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-red-600 hover:bg-red-700'
              }`}
            >
              {editingTx
                ? 'Guardar'
                : `Confirmar ${txType === 'deposit' ? 'Depósito' : 'Levantamento'}`}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Redefinir Fundo de Emergência */}
      <Modal
        isOpen={isConfigModalOpen}
        onClose={() => setIsConfigModalOpen(false)}
        title="Redefinir Saldo & Parâmetros do Fundo"
        subtitle="Corrija directamente o saldo actual guardado, a meta e a contribuição mensal"
      >
        <form onSubmit={handleConfigSubmit} className="space-y-4">
          {configError && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs font-semibold text-red-700 dark:text-red-300">
              {configError}
            </div>
          )}

          <div className="p-3.5 rounded-2xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-900/50 space-y-2">
            <label className="block text-xs font-bold text-teal-950 dark:text-teal-200">
              Saldo Actual Guardado no Fundo (Kz) *
            </label>
            <input
              type="number"
              min="0"
              step="1"
              required
              value={configBalance}
              onChange={(e) => setConfigBalance(Math.max(0, Number(e.target.value)))}
              className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-teal-300 dark:border-teal-800 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500 text-sm font-black tabular-nums"
            />
            <span className="text-[11px] text-teal-800 dark:text-teal-300 block tabular-nums">
              Visualização: {formatKwanza(configBalance)} (se alterar o saldo actual, será registado um ajuste auditável no histórico)
            </span>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
            <label className="flex items-center gap-2.5 min-h-[36px] text-xs font-bold text-slate-800 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={useCustomTarget}
                onChange={(e) => setUseCustomTarget(e.target.checked)}
                className="accent-blue-600 w-4 h-4 shrink-0"
              />
              <span>Definir Meta Fixa Personalizada (em vez de meses automáticos)</span>
            </label>

            {useCustomTarget ? (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Valor Alvo do Fundo (Kz) *
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  required
                  value={customTargetAmount}
                  onChange={(e) => setCustomTargetAmount(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm font-semibold tabular-nums"
                />
                <span className="text-[11px] text-slate-400 mt-1 block tabular-nums">
                  {formatKwanza(customTargetAmount)}
                </span>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Meta de Cobertura (Meses de Despesas Essenciais) *
                </label>
                <select
                  value={targetMonths}
                  onChange={(e) => setTargetMonths(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                >
                  <option value="3">3 Meses (Recomendado para início)</option>
                  <option value="6">6 Meses (Excelente segurança financeira)</option>
                  <option value="9">9 Meses</option>
                  <option value="12">12 Meses (Protecção máxima)</option>
                </select>
                <span className="text-[11px] text-slate-400 mt-1 block tabular-nums">
                  Com despesas essenciais de {formatKwanza(essentialExpenses)}/mês, a meta será de{' '}
                  {formatKwanza(essentialExpenses * targetMonths)}.
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Contribuição Mensal Prevista (Kz) *
              </label>
              <input
                type="number"
                min="0"
                step="1"
                required
                value={monthlyContribution}
                onChange={(e) => setMonthlyContribution(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm font-semibold tabular-nums"
              />
              <span className="text-[11px] text-slate-400 mt-1 block tabular-nums">
                {formatKwanza(monthlyContribution)} alocado mensalmente
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Mês de Início *
              </label>
              <input
                type="month"
                required
                value={startMonth}
                onChange={(e) => setStartMonth(e.target.value)}
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              />
            </div>
          </div>

          {state.accounts.length > 0 && (
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                <Landmark className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Conta / Banco Onde Fica a Reserva (Opcional)</span>
              </label>
              <select
                value={efAccountId}
                onChange={(e) => setEfAccountId(e.target.value)}
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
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

          <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setIsConfigModalOpen(false)}
              className="px-4 py-2.5 min-h-[44px] text-sm font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 min-h-[44px] bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-sm shadow-xs transition cursor-pointer"
            >
              Aplicar Redefinição
            </button>
          </div>
        </form>
      </Modal>

      {/* Confirm Delete Transaction */}
      {txToDelete && (
        <ConfirmDialog
          isOpen={!!txToDelete}
          onClose={() => setTxToDelete(null)}
          onConfirm={() => {
            if (txToDelete) {
              const res = deleteEmergencyTransaction(txToDelete.id);
              if (!res.success && res.error) {
                setActionError(res.error);
              }
              setTxToDelete(null);
            }
          }}
          title="Eliminar Movimento do Fundo"
          message={`Deseja eliminar "${txToDelete.reason}" (${formatKwanza(txToDelete.amount)})? O saldo do Fundo de Emergência e do respectivo banco serão actualizados automaticamente.`}
          confirmText="Eliminar Movimento"
          isDestructive={true}
        />
      )}

      {isPartialModalOpen && (
        <PartialPaymentModal
          isOpen={isPartialModalOpen}
          onClose={() => setIsPartialModalOpen(false)}
          itemName="Transferência Fundo de Emergência"
          itemTypeLabel="Fundo de Emergência"
          plannedAmount={ef.monthlyContribution}
          initialRealizedAmount={
            currentMonthStatus === 'parcial' ? monthExec?.realizedAmount : undefined
          }
          initialAccountId={ef.accountId}
          showAccountSelect={true}
          onConfirm={(realizedAmount, selectedAccId) => {
            setEmergencyExecution(selectedMonth, 'parcial', realizedAmount, selectedAccId);
            setIsPartialModalOpen(false);
          }}
        />
      )}
    </div>
  );
};
