import React, { useState } from 'react';
import {
  CreditCard,
  Plus,
  Edit2,
  Trash2,
  Clock,
  User,
  Landmark,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { Debt, DebtCategory, ExecutionStatus } from '../../types/finance';
import {
  DEBT_CATEGORY_LABELS,
  formatDatePT,
  formatKwanza,
  formatMonthShort,
  formatMonthYear,
  getTodayISO,
} from '../../utils/formatters';
import { calculateDebtProjection } from '../../utils/calculations';
import { Modal } from '../common/Modal';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { PartialPaymentModal } from '../common/PartialPaymentModal';

export const DebtsView: React.FC = () => {
  const {
    state,
    selectedMonth,
    addDebt,
    updateDebt,
    deleteDebt,
    recordDebtPayment,
    setDebtExecution,
  } = useFinance();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDebt, setEditingDebt] = useState<Debt | null>(null);
  const [debtToDelete, setDebtToDelete] = useState<Debt | null>(null);
  const [partialModalDebt, setPartialModalDebt] = useState<Debt | null>(null);

  const [isPayModalOpen, setIsPayModalOpen] = useState(false);
  const [payingDebt, setPayingDebt] = useState<Debt | null>(null);
  const [paymentAmount, setPaymentAmount] = useState<number>(60000);
  const [paymentNotes, setPaymentNotes] = useState('');
  const [paymentAccountId, setPaymentAccountId] = useState('');

  // Form states
  const [name, setName] = useState('');
  const [creditor, setCreditor] = useState('');
  const [debtCategory, setDebtCategory] = useState<DebtCategory>('personal');
  const [totalAmount, setTotalAmount] = useState<number>(190000);
  const [monthlyPayment, setMonthlyPayment] = useState<number>(60000);
  const [startMonth, setStartMonth] = useState(selectedMonth);
  const [dueDate, setDueDate] = useState('');
  const [interestRate, setInterestRate] = useState<number | undefined>(undefined);
  const [accountId, setAccountId] = useState('');
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState<'active' | 'settled' | 'paused'>('active');

  const openAddModal = () => {
    setEditingDebt(null);
    setName('');
    setCreditor('');
    setDebtCategory('personal');
    setTotalAmount(190000);
    setMonthlyPayment(60000);
    setStartMonth(selectedMonth);
    setDueDate('');
    setInterestRate(undefined);
    setAccountId(state.accounts[0]?.id || '');
    setNotes('');
    setStatus('active');
    setIsModalOpen(true);
  };

  const openEditModal = (d: Debt) => {
    setEditingDebt(d);
    setName(d.name);
    setCreditor(d.creditor);
    setDebtCategory(d.debtCategory || 'personal');
    setTotalAmount(d.totalAmount);
    setMonthlyPayment(d.monthlyPayment);
    setStartMonth(d.startMonth);
    setDueDate(d.dueDate || '');
    setInterestRate(d.interestRate);
    setAccountId(d.accountId || '');
    setNotes(d.notes || '');
    setStatus(d.status);
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !creditor.trim() || totalAmount <= 0 || monthlyPayment <= 0) return;

    if (editingDebt) {
      updateDebt(editingDebt.id, {
        name: name.trim(),
        creditor: creditor.trim(),
        debtCategory,
        totalAmount,
        monthlyPayment,
        startMonth,
        dueDate: dueDate || undefined,
        interestRate,
        accountId: accountId || undefined,
        notes: notes.trim() || undefined,
        status,
      });
    } else {
      addDebt({
        name: name.trim(),
        creditor: creditor.trim(),
        debtCategory,
        totalAmount,
        monthlyPayment,
        startMonth,
        dueDate: dueDate || undefined,
        interestRate,
        accountId: accountId || undefined,
        notes: notes.trim() || undefined,
        status,
      });
    }
    setIsModalOpen(false);
  };

  const handlePaySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingDebt || paymentAmount <= 0) return;
    const safeAmount = Math.min(paymentAmount, payingDebt.remainingAmount);
    recordDebtPayment(
      payingDebt.id,
      safeAmount,
      paymentNotes || undefined,
      paymentAccountId || undefined
    );
    setIsPayModalOpen(false);
    setPaymentNotes('');
  };

  const today = getTodayISO();
  const totalOriginalDebt = state.debts.reduce((sum, d) => sum + d.totalAmount, 0);
  const totalPaidDebt = state.debts.reduce((sum, d) => sum + d.paidAmount, 0);
  const totalRemainingDebt = state.debts.reduce((sum, d) => sum + d.remainingAmount, 0);
  const overallPaidPct =
    totalOriginalDebt > 0 ? Math.round((totalPaidDebt / totalOriginalDebt) * 100) : 0;

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 shrink-0">
              <CreditCard className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
              Gestão de Dívidas
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Controle dívidas pessoais e com terceiros, vencimentos e previsões
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800">
          <div className="text-left sm:text-right sm:border-r border-slate-200 dark:border-slate-700 sm:pr-4">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
              Saldo Total em Dívida
            </span>
            <span className="text-lg font-black text-red-600 dark:text-red-400 tabular-nums">
              {formatKwanza(totalRemainingDebt)}
            </span>
          </div>

          <button
            onClick={openAddModal}
            className="flex items-center justify-center gap-2 w-full sm:w-auto min-h-[44px] px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold shadow-xs transition active:scale-[0.98] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Registar Dívida</span>
          </button>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-2">
        <div className="flex items-center justify-between text-xs gap-2">
          <span className="font-semibold text-slate-700 dark:text-slate-300">
            Progresso de Amortização
          </span>
          <span className="font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {overallPaidPct}% Amortizado
          </span>
        </div>
        <div className="w-full bg-slate-100 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-red-500 via-amber-500 to-emerald-500 rounded-full transition-all duration-500"
            style={{ width: `${overallPaidPct}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500 pt-0.5 tabular-nums">
          <span>Já pago: {formatKwanza(totalPaidDebt)}</span>
          <span>Original: {formatKwanza(totalOriginalDebt)}</span>
        </div>
      </div>

      {/* List of Debts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
        {state.debts.map((debt) => {
          const proj = calculateDebtProjection(debt, undefined, selectedMonth);
          const isSettled = debt.remainingAmount === 0 || debt.status === 'settled';
          const isOverdue = !isSettled && Boolean(debt.dueDate && debt.dueDate < today);
          const paidPct =
            debt.totalAmount > 0 ? Math.round((debt.paidAmount / debt.totalAmount) * 100) : 0;
          const currentExec = debt.monthExecutions?.[selectedMonth];
          const currentMonthStatus = currentExec?.status || 'prevista';
          const linkedAccount = debt.accountId
            ? state.accounts.find((a) => a.id === debt.accountId)
            : undefined;

          return (
            <div
              key={debt.id}
              className={`bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl border p-4 sm:p-6 shadow-xs flex flex-col justify-between transition ${
                isSettled
                  ? 'border-emerald-200 dark:border-emerald-900/50'
                  : isOverdue
                  ? 'border-red-300 dark:border-red-900/60'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2.5 mb-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-x-2 gap-y-1 flex-wrap text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-bold uppercase tracking-wider flex items-center gap-1 text-slate-700 dark:text-slate-300">
                        <User className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                        {debt.creditor}
                      </span>
                      <span>·</span>
                      <span>{DEBT_CATEGORY_LABELS[debt.debtCategory || 'personal']}</span>
                      {linkedAccount && (
                        <>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1 font-medium text-blue-600 dark:text-blue-400">
                            <Landmark className="w-3 h-3" />
                            {linkedAccount.name}
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white mt-1">
                      {debt.name}
                    </h3>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isOverdue && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-600 text-white flex items-center gap-1">
                        <Clock className="w-3 h-3" /> Vencida
                      </span>
                    )}
                    <span
                      className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                        isSettled
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                          : 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-300 dark:border-red-800'
                      }`}
                    >
                      {isSettled ? 'Liquidada' : 'Em Pagamento'}
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5 my-3.5">
                  <div className="flex items-baseline justify-between text-xs">
                    <span className="text-slate-500 dark:text-slate-400 font-medium">Saldo Restante</span>
                    <span className="font-black text-red-600 dark:text-red-400 text-sm tabular-nums">
                      {formatKwanza(debt.remainingAmount)}
                    </span>
                  </div>

                  <div className="w-full bg-slate-100 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isSettled ? 'bg-emerald-500' : 'bg-red-500'
                      }`}
                      style={{ width: `${paidPct}%` }}
                    />
                  </div>

                  <div className="flex justify-between items-center text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                    <span>{paidPct}% liquidado</span>
                    <span>Total: {formatKwanza(debt.totalAmount)}</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-100 dark:border-slate-800 text-xs space-y-2 mb-4">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Pagamento Mensal:</span>
                    <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                      {formatKwanza(debt.monthlyPayment)}/mês
                    </span>
                  </div>

                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Mês de Início:</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {formatMonthShort(debt.startMonth)}
                    </span>
                  </div>

                  {debt.dueDate && (
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">Vencimento:</span>
                      <span className={`font-bold ${isOverdue ? 'text-red-600 dark:text-red-400' : 'text-slate-800 dark:text-slate-200'}`}>
                        {formatDatePT(debt.dueDate)}
                      </span>
                    </div>
                  )}

                  <div className="flex justify-between gap-2 border-t border-slate-200/60 dark:border-slate-700 pt-2">
                    <span className="text-slate-600 dark:text-slate-300 font-medium">
                      Previsão Conclusão:
                    </span>
                    <span className="font-bold text-emerald-700 dark:text-emerald-400">
                      {isSettled ? 'Concluída!' : formatMonthYear(proj.projectedEndMonth)}
                    </span>
                  </div>

                  {!isSettled && (
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/60 dark:border-slate-700">
                      <span className="text-slate-500 dark:text-slate-400">Estado {selectedMonth}:</span>
                      <select
                        value={currentMonthStatus}
                        onChange={(e) => {
                          const newStatus = e.target.value as ExecutionStatus;
                          if (newStatus === 'parcial') {
                            setPartialModalDebt(debt);
                            return;
                          }
                          setDebtExecution(debt.id, selectedMonth, newStatus);
                        }}
                        className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold bg-white dark:bg-slate-900 text-slate-900 dark:text-white cursor-pointer"
                      >
                        <option value="prevista">Prevista</option>
                        <option value="realizada">Realizada</option>
                        <option value="parcial">Realizada parcialmente</option>
                        <option value="nao_realizada">Não realizada</option>
                      </select>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  onClick={() => {
                    setPayingDebt(debt);
                    setPaymentAmount(Math.min(debt.monthlyPayment, debt.remainingAmount));
                    setPaymentAccountId(debt.accountId || state.accounts[0]?.id || '');
                    setIsPayModalOpen(true);
                  }}
                  disabled={isSettled}
                  className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
                    isSettled
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs cursor-pointer'
                  }`}
                >
                  Amortizar Valor
                </button>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => openEditModal(debt)}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition cursor-pointer"
                    title="Editar dívida"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>

                  <button
                    onClick={() => setDebtToDelete(debt)}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-xl transition cursor-pointer"
                    title="Eliminar dívida"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal Add / Edit Debt */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingDebt ? 'Editar Dívida' : 'Registar Nova Dívida'}
        subtitle="Registe o credor, categoria, vencimento e plano de pagamento"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Nome da Dívida *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Dívida Inicial..."
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Categoria
              </label>
              <select
                value={debtCategory}
                onChange={(e) => setDebtCategory(e.target.value as DebtCategory)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
              >
                <option value="personal">Dívida Pessoal</option>
                <option value="to_third_party">Dívida com Terceiro</option>
                <option value="from_third_party">Dívida Assumida de Terceiro</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Credor ou Pessoa a quem deve *
            </label>
            <input
              type="text"
              required
              value={creditor}
              onChange={(e) => setCreditor(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Valor Total (Kz) *
              </label>
              <input
                type="number"
                min="1"
                step="1"
                required
                value={totalAmount}
                onChange={(e) => setTotalAmount(Number(e.target.value))}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm font-semibold tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Pagamento Mensal (Kz) *
              </label>
              <input
                type="number"
                min="1"
                step="1"
                required
                value={monthlyPayment}
                onChange={(e) => setMonthlyPayment(Number(e.target.value))}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-red-600 dark:text-red-400 tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Mês de Início *
              </label>
              <input
                type="month"
                required
                value={startMonth}
                onChange={(e) => setStartMonth(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Vencimento (Opcional)
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Estado
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'active' | 'settled' | 'paused')}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
              >
                <option value="active">Activa</option>
                <option value="settled">Liquidada</option>
                <option value="paused">Suspensa</option>
              </select>
            </div>
          </div>

          {state.accounts.length > 0 && (
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                <Landmark className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Conta / Banco de Pagamento (Opcional)</span>
              </label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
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
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
            />
          </div>

          <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2.5 pt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="min-h-[44px] px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-sm cursor-pointer"
            >
              {editingDebt ? 'Guardar' : 'Criar Dívida'}
            </button>
          </div>
        </form>
      </Modal>

      {payingDebt && (
        <Modal
          isOpen={isPayModalOpen}
          onClose={() => setIsPayModalOpen(false)}
          title={`Amortizar Dívida: ${payingDebt.name}`}
          subtitle={`Saldo actual restante: ${formatKwanza(payingDebt.remainingAmount)}`}
        >
          <form onSubmit={handlePaySubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Valor a Pagar / Amortizar (Kz) *
              </label>
              <input
                type="number"
                min="1"
                step="1"
                required
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(Number(e.target.value))}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm font-bold tabular-nums"
              />
            </div>

            {state.accounts.length > 0 && (
              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  <Landmark className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Conta / Banco de Saída</span>
                </label>
                <select
                  value={paymentAccountId}
                  onChange={(e) => setPaymentAccountId(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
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
                Notas (Opcional)
              </label>
              <input
                type="text"
                value={paymentNotes}
                onChange={(e) => setPaymentNotes(e.target.value)}
                placeholder="Ex: Amortização extraordinária..."
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
              />
            </div>

            <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsPayModalOpen(false)}
                className="min-h-[44px] px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl text-sm cursor-pointer"
              >
                Confirmar
              </button>
            </div>
          </form>
        </Modal>
      )}

      {debtToDelete && (
        <ConfirmDialog
          isOpen={!!debtToDelete}
          onClose={() => setDebtToDelete(null)}
          onConfirm={() => {
            if (debtToDelete) {
              deleteDebt(debtToDelete.id);
              setDebtToDelete(null);
            }
          }}
          title="Eliminar Dívida"
          message={`Tem a certeza que deseja eliminar o registo da dívida "${debtToDelete.name}" (${debtToDelete.creditor})?`}
          confirmText="Eliminar Dívida"
          cancelText="Cancelar"
          isDestructive={true}
        />
      )}

      {partialModalDebt && (
        <PartialPaymentModal
          isOpen={!!partialModalDebt}
          onClose={() => setPartialModalDebt(null)}
          itemName={`Amortização: ${partialModalDebt.name}`}
          itemTypeLabel="Dívida"
          plannedAmount={partialModalDebt.monthlyPayment}
          initialRealizedAmount={
            partialModalDebt.monthExecutions?.[selectedMonth]?.status === 'parcial'
              ? partialModalDebt.monthExecutions?.[selectedMonth]?.realizedAmount
              : undefined
          }
          initialAccountId={partialModalDebt.accountId}
          showAccountSelect={true}
          onConfirm={(realizedAmount, selectedAccId) => {
            setDebtExecution(
              partialModalDebt.id,
              selectedMonth,
              'parcial',
              realizedAmount,
              selectedAccId
            );
            setPartialModalDebt(null);
          }}
        />
      )}
    </div>
  );
};
