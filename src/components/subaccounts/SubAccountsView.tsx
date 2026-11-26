import React, { useState } from 'react';
import {
  Layers,
  Plus,
  ArrowDownLeft,
  ArrowUpRight,
  Landmark,
  Edit2,
  Trash2,
  RotateCcw,
  AlertCircle,
  Info,
  Receipt,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { ExpenseCategory, SubAccount } from '../../types/finance';
import {
  EXPENSE_CATEGORY_LABELS,
  formatDatePT,
  formatKwanza,
  getTodayISO,
} from '../../utils/formatters';
import { getSubAccountBalanceInAccount } from '../../utils/calculations';
import { Modal } from '../common/Modal';
import { ConfirmDialog } from '../common/ConfirmDialog';

export const SubAccountsView: React.FC = () => {
  const {
    state,
    selectedMonth,
    executiveSummary,
    accountsSummary,
    addSubAccount,
    updateSubAccount,
    deleteSubAccount,
    depositToSubAccount,
    withdrawFromSubAccount,
    reverseLedgerEntry,
  } = useFinance();

  const subAccounts = state.subAccounts || [];
  const subAccountMovements = state.subAccountMovements || [];

  // Create / Edit SubAccount modal
  const [isSubModalOpen, setIsSubModalOpen] = useState(false);
  const [editingSub, setEditingSub] = useState<SubAccount | null>(null);
  const [subName, setSubName] = useState('');
  const [subCategory, setSubCategory] = useState<ExpenseCategory>('leisure');
  const [subAccountId, setSubAccountId] = useState('');
  const [subNotes, setSubNotes] = useState('');

  // Deposit / Withdrawal movement modal
  const [movementSub, setMovementSub] = useState<SubAccount | null>(null);
  const [movementType, setMovementType] = useState<'deposit' | 'withdrawal'>('deposit');
  const [movAmount, setMovAmount] = useState<number>(500);
  const [movDate, setMovDate] = useState(getTodayISO());
  const [movAccountId, setMovAccountId] = useState('');
  const [movExpenseCat, setMovExpenseCat] = useState<ExpenseCategory>('leisure');
  const [movReason, setMovReason] = useState('');
  const [movNotes, setMovNotes] = useState('');
  const [movError, setMovError] = useState<string | null>(null);

  // Delete / Reversal confirms
  const [subToDelete, setSubToDelete] = useState<SubAccount | null>(null);
  const [reversalTarget, setReversalTarget] = useState<{
    ledgerEntryId: string;
    label: string;
  } | null>(null);
  const [reversalReason, setReversalReason] = useState('Correcção de movimento na subconta');
  const [actionError, setActionError] = useState<string | null>(null);

  // Per-card expanded history state
  const [expandedHistoryIds, setExpandedHistoryIds] = useState<Record<string, boolean>>({});

  const openAddModal = () => {
    setEditingSub(null);
    setSubName('');
    setSubCategory('leisure');
    setSubAccountId(state.accounts[0]?.id || '');
    setSubNotes('');
    setIsSubModalOpen(true);
  };

  const openEditModal = (sa: SubAccount) => {
    setEditingSub(sa);
    setSubName(sa.name);
    setSubCategory(sa.category || 'other');
    setSubAccountId(sa.accountId || '');
    setSubNotes(sa.notes || '');
    setIsSubModalOpen(true);
  };

  const handleSubSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subName.trim()) return;

    if (editingSub) {
      updateSubAccount(editingSub.id, {
        name: subName.trim(),
        category: subCategory,
        accountId: subAccountId || undefined,
        notes: subNotes.trim() || undefined,
      });
    } else {
      addSubAccount({
        name: subName.trim(),
        category: subCategory,
        accountId: subAccountId || undefined,
        notes: subNotes.trim() || undefined,
      });
    }
    setIsSubModalOpen(false);
  };

  const openMovementModal = (sa: SubAccount, type: 'deposit' | 'withdrawal') => {
    setMovementSub(sa);
    setMovementType(type);
    setMovAmount(type === 'withdrawal' ? Math.min(500, Math.max(1, sa.balance)) : 1000);
    setMovDate(getTodayISO());
    setMovAccountId(sa.accountId || state.accounts[0]?.id || '');
    setMovExpenseCat(sa.category || 'other');
    setMovReason('');
    setMovNotes('');
    setMovError(null);
  };

  const handleMovementSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!movementSub || movAmount <= 0 || !movReason.trim()) return;

    if (movementType === 'deposit') {
      const res = depositToSubAccount({
        subAccountId: movementSub.id,
        amount: movAmount,
        date: movDate,
        accountId: movAccountId || undefined,
        reason: movReason,
        notes: movNotes || undefined,
      });
      if (!res.success) {
        setMovError(res.error || 'Não foi possível registar a entrada na subconta.');
        return;
      }
    } else {
      const res = withdrawFromSubAccount({
        subAccountId: movementSub.id,
        amount: movAmount,
        date: movDate,
        accountId: movAccountId || undefined,
        expenseCategory: movExpenseCat,
        reason: movReason,
        notes: movNotes || undefined,
      });
      if (!res.success) {
        setMovError(res.error || 'Saída não permitida.');
        return;
      }
    }

    setMovementSub(null);
  };

  const monthlySubSpent = subAccountMovements
    .filter((m) => !m.reversed && m.type === 'withdrawal' && m.month === selectedMonth)
    .reduce((sum, m) => sum + m.amount, 0);

  const monthlySubDeposits = subAccountMovements
    .filter((m) => !m.reversed && m.type === 'deposit' && m.month === selectedMonth)
    .reduce((sum, m) => sum + m.amount, 0);

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 shrink-0">
              <Layers className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
              Subcontas por Objetivos
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Separe parcelas do seu dinheiro por finalidade mantendo tudo nos seus bancos
          </p>
        </div>

        <button
          onClick={openAddModal}
          className="flex items-center justify-center gap-2 w-full sm:w-auto min-h-[44px] px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-xs transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Nova Subconta</span>
        </button>
      </div>

      {/* Explanatory Banner */}
      <div className="p-3.5 sm:p-4 rounded-2xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900/60 flex items-start gap-3 text-xs text-indigo-950 dark:text-indigo-200">
        <Info className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
        <div>
          <strong className="block">Como funcionam as Subcontas Pessoais</strong>
          Os rendimentos entram nos seus bancos. Separe valores para cada subconta (+ Entrada) e registe gastos (- Saída) nunca acima do saldo disponível.
        </div>
      </div>

      {actionError && (
        <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{actionError}</span>
          </div>
          <button
            onClick={() => setActionError(null)}
            className="text-xs font-bold underline cursor-pointer shrink-0"
          >
            Fechar
          </button>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-4">
        <div className="col-span-2 sm:col-span-1 bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-xs text-slate-500 dark:text-slate-400 block">
            Total em Subcontas
          </span>
          <p className="text-xl sm:text-2xl font-black text-indigo-700 dark:text-indigo-400 mt-1 tabular-nums">
            {formatKwanza(executiveSummary.subAccountsTotal)}
          </p>
          <span className="text-[11px] text-slate-400 mt-1 block">
            {subAccounts.length} subconta(s) configurada(s)
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 block">
            Entradas ({selectedMonth})
          </span>
          <p className="text-base sm:text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            +{formatKwanza(monthlySubDeposits)}
          </p>
          <span className="text-[10px] sm:text-[11px] text-slate-400 mt-1 block">
            Separado do caixa
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 block">
            Gastos ({selectedMonth})
          </span>
          <p className="text-base sm:text-2xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">
            {formatKwanza(monthlySubSpent)}
          </p>
          <span className="text-[10px] sm:text-[11px] text-slate-400 mt-1 block">
            Em Despesas
          </span>
        </div>
      </div>

      {/* Subaccounts Grid */}
      {subAccounts.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-10 text-center space-y-3">
          <Layers className="w-12 h-12 mx-auto text-slate-300 dark:text-slate-600" />
          <h3 className="text-base font-bold text-slate-800 dark:text-white">
            Nenhuma subconta criada ainda
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Crie subcontas como «Passeio», «Formação», «Compras» ou «Outros objetivos» para reservar parcelas do seu dinheiro dentro dos bancos e controlar gastos por finalidade.
          </p>
          <button
            onClick={openAddModal}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold cursor-pointer"
          >
            Criar Primeira Subconta
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {subAccounts.map((sa) => {
            const perAccountChips = state.accounts
              .map((acc) => ({
                id: acc.id,
                name: acc.name,
                balance: getSubAccountBalanceInAccount(acc.id, sa.id, state.ledger),
              }))
              .filter((c) => c.balance > 0);

            const defaultAcc = state.accounts.find((a) => a.id === sa.accountId);
            const saMovs = subAccountMovements.filter((m) => m.subAccountId === sa.id);
            const isExpanded = expandedHistoryIds[sa.id] ?? true;

            return (
              <div
                key={sa.id}
                className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-xs flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3.5 sm:space-y-4">
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                          {sa.name}
                        </h3>
                        {sa.category && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-900">
                            {EXPENSE_CATEGORY_LABELS[sa.category]}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400 flex-wrap">
                        {defaultAcc && (
                          <span className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300">
                            <Landmark className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                            {defaultAcc.name}
                          </span>
                        )}
                        {sa.notes && (
                          <>
                            {defaultAcc && <span>·</span>}
                            <span className="truncate">{sa.notes}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => openEditModal(sa)}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-slate-800 rounded-xl transition cursor-pointer"
                        title="Editar subconta"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setSubToDelete(sa)}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-slate-800 rounded-xl transition cursor-pointer"
                        title="Eliminar subconta"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Balance Box */}
                  <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-100 dark:border-slate-800 space-y-2">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                        Saldo Disponível
                      </span>
                      <span className="text-lg sm:text-xl font-black text-indigo-700 dark:text-indigo-400 tabular-nums">
                        {formatKwanza(sa.balance)}
                      </span>
                    </div>

                    {perAccountChips.length > 0 && (
                      <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700 flex flex-wrap gap-1.5">
                        {perAccountChips.map((chip) => (
                          <span
                            key={chip.id}
                            className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-200 border border-blue-200 dark:border-blue-900 tabular-nums"
                          >
                            <Landmark className="w-2.5 h-2.5" />
                            {chip.name}: {formatKwanza(chip.balance)}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Direct Actions on this Subaccount */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => openMovementModal(sa, 'deposit')}
                      className="min-h-[42px] py-2 px-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <ArrowDownLeft className="w-3.5 h-3.5" />
                      <span>+ Entrada</span>
                    </button>
                    <button
                      onClick={() => openMovementModal(sa, 'withdrawal')}
                      disabled={sa.balance <= 0}
                      className="min-h-[42px] py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      <span>- Saída / Gasto</span>
                    </button>
                  </div>

                  {/* Embedded History for this Subaccount */}
                  <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedHistoryIds((prev) => ({ ...prev, [sa.id]: !isExpanded }))
                      }
                      className="w-full min-h-[42px] px-3.5 py-2.5 bg-slate-50/70 dark:bg-slate-800/40 flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <span>Histórico de Movimentos ({saMovs.length})</span>
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4 text-slate-400" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400" />
                      )}
                    </button>

                    {isExpanded && (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-60 overflow-y-auto">
                        {saMovs.length === 0 ? (
                          <div className="p-4 text-center text-[11px] text-slate-400">
                            Nenhum movimento registado nesta subconta.
                          </div>
                        ) : (
                          saMovs.map((m) => {
                            const isDeposit = m.type === 'deposit';
                            return (
                              <div
                                key={m.id}
                                className={`p-3 flex items-center justify-between gap-2 text-xs ${
                                  m.reversed ? 'opacity-50 line-through' : ''
                                }`}
                              >
                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                                      {m.reason}
                                    </span>
                                    {m.accountName && (
                                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                        {m.accountName}
                                      </span>
                                    )}
                                    {m.relatedExpenseId && !m.reversed && (
                                      <span className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-semibold">
                                        <Receipt className="w-2.5 h-2.5" /> Despesa
                                      </span>
                                    )}
                                    {m.reversed && (
                                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-100 text-red-700 font-bold">
                                        ESTORNADO
                                      </span>
                                    )}
                                  </div>
                                  <span className="text-[10px] text-slate-400 block">
                                    {formatDatePT(m.date)} • {m.month}
                                    {m.notes ? ` • ${m.notes}` : ''}
                                  </span>
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  <span
                                    className={`font-black tabular-nums ${
                                      isDeposit
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : 'text-rose-600 dark:text-rose-400'
                                    }`}
                                  >
                                    {isDeposit ? '+' : '-'}
                                    {formatKwanza(m.amount)}
                                  </span>
                                  {!m.reversed && m.ledgerEntryId && (
                                    <button
                                      onClick={() => {
                                        setReversalTarget({
                                          ledgerEntryId: m.ledgerEntryId!,
                                          label: `${m.reason} (${formatKwanza(m.amount)})`,
                                        });
                                        setReversalReason('Correcção de movimento na subconta');
                                      }}
                                      className="min-h-[34px] min-w-[34px] flex items-center justify-center text-slate-400 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-slate-800 rounded-lg transition cursor-pointer"
                                      title="Estornar movimento"
                                    >
                                      <RotateCcw className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit SubAccount Modal */}
      <Modal
        isOpen={isSubModalOpen}
        onClose={() => setIsSubModalOpen(false)}
        title={editingSub ? 'Editar Subconta' : 'Criar Subconta por Objetivo'}
        subtitle="Separe uma carteira pessoal para passeios, formação, compras ou outros objetivos"
      >
        <form onSubmit={handleSubSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Nome da Subconta / Objetivo *
            </label>
            <input
              type="text"
              required
              value={subName}
              onChange={(e) => setSubName(e.target.value)}
              placeholder="Ex: Passeio, Formação, Compras, Outros objetivos..."
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-800"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Categoria Padrão de Gastos *
              </label>
              <select
                value={subCategory}
                onChange={(e) => setSubCategory(e.target.value as ExpenseCategory)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-800"
              >
                {Object.entries(EXPENSE_CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>

            {state.accounts.length > 0 && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Banco / Conta Padrão (Opcional)
                </label>
                <select
                  value={subAccountId}
                  onChange={(e) => setSubAccountId(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-800"
                >
                  <option value="">Sem banco específico</option>
                  {state.accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Observações (Opcional)
            </label>
            <input
              type="text"
              value={subNotes}
              onChange={(e) => setSubNotes(e.target.value)}
              placeholder="Ex: Dinheiro reservado para lazer do fim-de-semana..."
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-800"
            />
          </div>

          <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setIsSubModalOpen(false)}
              className="min-h-[44px] px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-sm cursor-pointer"
            >
              {editingSub ? 'Guardar' : 'Criar Subconta'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Deposit / Withdrawal Modal */}
      {movementSub && (
        <Modal
          isOpen={!!movementSub}
          onClose={() => setMovementSub(null)}
          title={
            movementType === 'deposit'
              ? `+ Entrada em "${movementSub.name}"`
              : `- Saída / Gasto em "${movementSub.name}"`
          }
          subtitle={`Saldo actual da subconta: ${formatKwanza(movementSub.balance)}`}
        >
          <form onSubmit={handleMovementSubmit} className="space-y-4">
            {movError && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 text-red-700 dark:text-red-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{movError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Valor (Kz) *
                </label>
                <input
                  type="number"
                  min="1"
                  max={movementType === 'withdrawal' ? Math.max(1, movementSub.balance) : undefined}
                  step="1"
                  required
                  value={movAmount}
                  onChange={(e) => {
                    setMovAmount(Number(e.target.value));
                    setMovError(null);
                  }}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white bg-white dark:bg-slate-800 tabular-nums"
                />
                <span className="text-[11px] text-slate-400">
                  {formatKwanza(movAmount)}
                  {movementType === 'withdrawal'
                    ? ` (máx: ${formatKwanza(movementSub.balance)})`
                    : ''}
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Data *
                </label>
                <input
                  type="date"
                  required
                  value={movDate}
                  onChange={(e) => setMovDate(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-800"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                {movementType === 'deposit' ? 'Descrição da Entrada *' : 'Descrição do Gasto *'}
              </label>
              <input
                type="text"
                required
                value={movReason}
                onChange={(e) => setMovReason(e.target.value)}
                placeholder={
                  movementType === 'deposit'
                    ? 'Ex: Reserva do salário de Novembro...'
                    : 'Ex: Bilhete de cinema, compra de livro, jantar...'
                }
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-800"
              />
            </div>

            {state.accounts.length > 0 && (
              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  <Landmark className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>
                    {movementType === 'deposit'
                      ? 'Banco / Conta de onde sai o seu dinheiro'
                      : 'Banco / Conta onde o valor está guardado'}
                  </span>
                </label>
                <select
                  value={movAccountId}
                  onChange={(e) => {
                    setMovAccountId(e.target.value);
                    setMovError(null);
                  }}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="">Sem conta específica</option>
                  {accountsSummary.accounts.map((accSum) => {
                    const available =
                      movementType === 'deposit'
                        ? accSum.personalCashBalance
                        : getSubAccountBalanceInAccount(
                            accSum.account.id,
                            movementSub.id,
                            state.ledger
                          );
                    return (
                      <option key={accSum.account.id} value={accSum.account.id}>
                        {accSum.account.name} —{' '}
                        {movementType === 'deposit' ? 'Caixa: ' : 'Subconta: '}
                        {formatKwanza(available)}
                      </option>
                    );
                  })}
                </select>
              </div>
            )}

            {movementType === 'withdrawal' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Categoria da Despesa Gerada *
                </label>
                <select
                  value={movExpenseCat}
                  onChange={(e) => setMovExpenseCat(e.target.value as ExpenseCategory)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  {Object.entries(EXPENSE_CATEGORY_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
                <span className="text-[11px] text-indigo-600 dark:text-indigo-400 mt-1 block">
                  Esta saída será registada automaticamente como despesa realizada.
                </span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Observações (Opcional)
              </label>
              <input
                type="text"
                value={movNotes}
                onChange={(e) => setMovNotes(e.target.value)}
                placeholder="Notas adicionais..."
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-800"
              />
            </div>

            <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setMovementSub(null)}
                className="min-h-[44px] px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className={`min-h-[44px] px-5 py-2.5 text-white font-semibold rounded-xl text-sm cursor-pointer ${
                  movementType === 'deposit'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-indigo-600 hover:bg-indigo-700'
                }`}
              >
                {movementType === 'deposit' ? 'Confirmar' : 'Confirmar Saída'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Confirm Delete SubAccount */}
      {subToDelete && (
        <ConfirmDialog
          isOpen={!!subToDelete}
          onClose={() => setSubToDelete(null)}
          onConfirm={() => {
            if (subToDelete) {
              const res = deleteSubAccount(subToDelete.id);
              if (!res.success && res.error) setActionError(res.error);
              setSubToDelete(null);
            }
          }}
          title="Eliminar Subconta"
          message={
            subToDelete.balance > 0
              ? `Deseja eliminar a subconta "${subToDelete.name}"? O saldo restante de ${formatKwanza(subToDelete.balance)} será devolvido automaticamente ao seu Caixa Pessoal no respectivo banco.`
              : `Deseja eliminar a subconta "${subToDelete.name}"?`
          }
          confirmText="Eliminar Subconta"
          isDestructive={true}
        />
      )}

      {/* Reversal Modal */}
      {reversalTarget && (
        <Modal
          isOpen={!!reversalTarget}
          onClose={() => setReversalTarget(null)}
          title="Estornar Movimento da Subconta"
          subtitle={reversalTarget.label}
          maxWidth="max-w-md"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const res = reverseLedgerEntry(
                reversalTarget.ledgerEntryId,
                reversalReason.trim() || 'Estorno solicitado'
              );
              if (!res.success && res.error) {
                setActionError(res.error);
              }
              setReversalTarget(null);
            }}
            className="space-y-4"
          >
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Motivo do Estorno *
              </label>
              <input
                type="text"
                required
                value={reversalReason}
                onChange={(e) => setReversalReason(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-800"
              />
            </div>
            <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setReversalTarget(null)}
                className="min-h-[44px] px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded-xl text-sm cursor-pointer"
              >
                Confirmar Estorno
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
