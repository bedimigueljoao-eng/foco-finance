import React, { useEffect, useState } from 'react';
import {
  Landmark,
  Plus,
  ArrowLeftRight,
  Edit2,
  Trash2,
  ArrowLeft,
  Wallet,
  Users,
  PiggyBank,
  Banknote,
  Smartphone,
  Lock,
  AlertCircle,
  Eye,
  Archive,
  RotateCcw,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { AccountLocation, AccountSummary, AccountType, LedgerEntry } from '../../types/finance';
import {
  ACCOUNT_TYPE_LABELS,
  formatDatePT,
  formatKwanza,
  getTodayISO,
  LEDGER_TYPE_LABELS,
  WALLET_LABELS,
} from '../../utils/formatters';
import { Modal } from '../common/Modal';
import { ConfirmDialog } from '../common/ConfirmDialog';

interface AccountsViewProps {
  initialSelectedAccountId?: string | null;
  onClearInitialSelection?: () => void;
}

const ACCOUNT_ICONS: Record<AccountType, React.ElementType> = {
  bank: Landmark,
  cash: Banknote,
  digital_wallet: Smartphone,
  vault: Lock,
  other: Wallet,
};

export const AccountsView: React.FC<AccountsViewProps> = ({
  initialSelectedAccountId,
  onClearInitialSelection,
}) => {
  const {
    state,
    accountsSummary,
    addAccount,
    updateAccount,
    deleteAccount,
    transferBetweenAccounts,
    reverseLedgerEntry,
    purgeOrphanedSubAccount,
  } = useFinance();

  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(
    initialSelectedAccountId || null
  );

  useEffect(() => {
    if (initialSelectedAccountId) {
      setSelectedAccountId(initialSelectedAccountId);
    }
  }, [initialSelectedAccountId]);

  // Create / Edit Account Modal
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<AccountLocation | null>(null);
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<AccountType>('bank');
  const [accInitialBalance, setAccInitialBalance] = useState<number>(0);
  const [accNotes, setAccNotes] = useState('');

  // Delete Confirm
  const [deletingAccount, setDeletingAccount] = useState<AccountLocation | null>(null);

  // Transfer Modal
  const [isTransferOpen, setIsTransferOpen] = useState(false);
  const [fromAccountId, setFromAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [transferAmount, setTransferAmount] = useState<number>(10000);
  const [transferDate, setTransferDate] = useState(getTodayISO());
  const [transferNotes, setTransferNotes] = useState('');
  const [transferError, setTransferError] = useState<string | null>(null);

  // Reversal / Orphan SubAccount Purge state
  const [reversalTarget, setReversalTarget] = useState<LedgerEntry | null>(null);
  const [reversalReason, setReversalReason] = useState('Estorno / correcção de movimento');
  const [actionError, setActionError] = useState<string | null>(null);
  const [orphanSubToPurge, setOrphanSubToPurge] = useState<string | null>(null);

  const openAddModal = () => {
    setEditingAccount(null);
    setAccName('');
    setAccType('bank');
    setAccInitialBalance(0);
    setAccNotes('');
    setIsAccountModalOpen(true);
  };

  const openEditModal = (acc: AccountLocation) => {
    setEditingAccount(acc);
    setAccName(acc.name);
    setAccType(acc.type);
    setAccInitialBalance(acc.initialBalance);
    setAccNotes(acc.notes || '');
    setIsAccountModalOpen(true);
  };

  const handleAccountSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!accName.trim()) return;

    if (editingAccount) {
      updateAccount(editingAccount.id, {
        name: accName.trim(),
        type: accType,
        initialBalance: accInitialBalance,
        notes: accNotes.trim() || undefined,
      });
    } else {
      addAccount({
        name: accName.trim(),
        type: accType,
        initialBalance: accInitialBalance,
        notes: accNotes.trim() || undefined,
      });
    }
    setIsAccountModalOpen(false);
  };

  const openTransferModal = () => {
    const first = state.accounts[0]?.id || '';
    const second = state.accounts[1]?.id || '';
    setFromAccountId(first);
    setToAccountId(second);
    setTransferAmount(10000);
    setTransferDate(getTodayISO());
    setTransferNotes('');
    setTransferError(null);
    setIsTransferOpen(true);
  };

  const handleTransferSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = transferBetweenAccounts({
      fromAccountId,
      toAccountId,
      amount: transferAmount,
      date: transferDate,
      notes: transferNotes,
    });
    if (!res.success) {
      setTransferError(res.error || 'Não foi possível transferir.');
      return;
    }
    setIsTransferOpen(false);
  };

  const unassignedTotal =
    accountsSummary.unassignedPersonalCash +
    accountsSummary.unassignedPersonalSubAccounts +
    accountsSummary.unassignedPersonalReserves +
    accountsSummary.unassignedThirdPartyTotal;

  // Drilldown resolution
  const allSummaries: AccountSummary[] = [
    ...accountsSummary.accounts,
    ...accountsSummary.deletedAccountsSummaries,
  ];
  const activeDrilldown = selectedAccountId
    ? allSummaries.find((s) => s.account.id === selectedAccountId) || null
    : null;

  const isSelectedActiveAccount = activeDrilldown
    ? state.accounts.some((a) => a.id === activeDrilldown.account.id)
    : false;

  const drilldownMovements = activeDrilldown
    ? state.ledger.filter(
        (e) =>
          e.originAccountId === activeDrilldown.account.id ||
          e.destinationAccountId === activeDrilldown.account.id
      )
    : [];

  const activeSubAccountIds = new Set((state.subAccounts || []).map((sa) => sa.id));
  const getOrphanSubIdForEntry = (entry: LedgerEntry): string | null => {
    if (entry.type === 'goal_withdrawal') return null;
    const isSubRelated =
      entry.type === 'sub_account_deposit' ||
      entry.type === 'sub_account_withdrawal' ||
      entry.originWallet === 'sub_accounts' ||
      entry.destinationWallet === 'sub_accounts' ||
      entry.relatedEntityType === 'sub_account';
    if (!isSubRelated) return null;
    const subId = entry.subAccountId || (entry.relatedEntityType === 'sub_account' ? entry.relatedEntityId : undefined);
    if (subId && !activeSubAccountIds.has(subId)) return subId;
    return null;
  };
  const orphanSubIdsInDrilldown = Array.from(
    new Set(
      drilldownMovements
        .map(getOrphanSubIdForEntry)
        .filter((id): id is string => Boolean(id))
    )
  );

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 shrink-0">
              <Landmark className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
              Contas, Bancos & Locais
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
            Crie bancos ou locais físicos (BAI, Atlântico, Em Mão, Cofre) e veja exactamente quanto há em cada um e a quem pertence
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2.5 w-full sm:w-auto">
          <button
            onClick={openTransferModal}
            disabled={state.accounts.length < 2}
            className="flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2.5 min-h-[44px] border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold transition cursor-pointer"
          >
            <ArrowLeftRight className="w-4 h-4 shrink-0" />
            <span className="truncate">Transferir</span>
          </button>

          <button
            onClick={openAddModal}
            className="flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 min-h-[44px] bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-xs transition cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span className="truncate">Nova Conta</span>
          </button>
        </div>
      </div>

      {/* Global KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 block">
            Total nos Bancos & Locais
          </span>
          <p className="text-lg sm:text-2xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">
            {formatKwanza(accountsSummary.totalInAccounts)}
          </p>
          <span className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 block">
            {state.accounts.length} conta(s) activa(s)
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 block">
            Meu Dinheiro nas Contas
          </span>
          <p className="text-lg sm:text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {formatKwanza(accountsSummary.totalPersonalInAccounts)}
          </p>
          <span className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 block">
            Caixa + Reservas associadas
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 block">
            De Terceiros nas Contas
          </span>
          <p className="text-lg sm:text-2xl font-black text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
            {formatKwanza(accountsSummary.totalThirdPartyInAccounts)}
          </p>
          <span className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 block">
            Custódia separada por banco
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 block">
            Sem Conta Associada
          </span>
          <p className="text-lg sm:text-2xl font-black text-slate-600 dark:text-slate-300 mt-1 tabular-nums">
            {formatKwanza(unassignedTotal)}
          </p>
          <span className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 block">
            Registos anteriores ou sem banco
          </span>
        </div>
      </div>

      {/* DRILLDOWN VIEW OR GRID */}
      {activeDrilldown ? (
        <div className="space-y-4 sm:space-y-6">
          <div className="bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-blue-200 dark:border-blue-900/60 shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <button
                  onClick={() => {
                    setSelectedAccountId(null);
                    onClearInitialSelection?.();
                  }}
                  className="inline-flex items-center gap-1.5 min-h-[36px] text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer mb-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Voltar para todas as Contas / Bancos</span>
                </button>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                    {activeDrilldown.account.name}
                  </h3>
                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                    {ACCOUNT_TYPE_LABELS[activeDrilldown.account.type]}
                  </span>
                </div>
                {activeDrilldown.account.notes && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {activeDrilldown.account.notes}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-4 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800">
                <div className="sm:text-right">
                  <span className="text-[11px] uppercase tracking-wider text-slate-400 font-bold block">
                    Total Físico neste Local
                  </span>
                  <span className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                    {formatKwanza(activeDrilldown.totalPhysicalBalance)}
                  </span>
                </div>
                {isSelectedActiveAccount && (
                  <button
                    onClick={() => openEditModal(activeDrilldown.account)}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    title="Editar conta"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Ownership Breakdown inside this Bank/Location */}
            <div>
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
                Distribuição por Dono neste Banco / Local
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50">
                  <div className="flex items-center justify-between text-emerald-800 dark:text-emerald-300 mb-1">
                    <span className="text-xs font-bold">Titular (Caixa Pessoal Disponível)</span>
                    <Wallet className="w-4 h-4 shrink-0" />
                  </div>
                  <p className="text-lg font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {formatKwanza(activeDrilldown.personalCashBalance)}
                  </p>
                  {activeDrilldown.account.initialBalance > 0 && (
                    <span className="text-[10px] text-emerald-700/80 dark:text-emerald-300/80">
                      Inclui saldo inicial: {formatKwanza(activeDrilldown.account.initialBalance)}
                    </span>
                  )}
                </div>

                <div className="p-4 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900/50">
                  <div className="flex items-center justify-between text-indigo-800 dark:text-indigo-300 mb-1">
                    <span className="text-xs font-bold">Titular (Subcontas por Objetivos)</span>
                    <Wallet className="w-4 h-4 shrink-0" />
                  </div>
                  <p className="text-lg font-black text-indigo-700 dark:text-indigo-400 tabular-nums">
                    {formatKwanza(activeDrilldown.personalSubAccountsBalance)}
                  </p>
                  {activeDrilldown.subAccountsBreakdown.length > 0 ? (
                    <div className="mt-1 space-y-0.5 text-[10px] text-indigo-800 dark:text-indigo-200">
                      {activeDrilldown.subAccountsBreakdown.map((sa) => (
                        <div key={sa.subAccountId} className="flex justify-between gap-2">
                          <span className="truncate">• {sa.subAccountName}</span>
                          <span className="font-bold tabular-nums shrink-0">{formatKwanza(sa.balance)}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <span className="text-[10px] text-indigo-700/80 dark:text-indigo-300/80">
                      Sem subcontas alocadas neste banco
                    </span>
                  )}
                </div>

                <div className="p-4 rounded-2xl bg-purple-50/70 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-900/50">
                  <div className="flex items-center justify-between text-purple-800 dark:text-purple-300 mb-1">
                    <span className="text-xs font-bold">Titular (Metas & Emergência)</span>
                    <PiggyBank className="w-4 h-4 shrink-0" />
                  </div>
                  <p className="text-lg font-black text-purple-700 dark:text-purple-400 tabular-nums">
                    {formatKwanza(activeDrilldown.personalReservesBalance)}
                  </p>
                  <span className="text-[10px] text-purple-700/80 dark:text-purple-300/80">
                    Reservas próprias neste local
                  </span>
                </div>

                {activeDrilldown.thirdPartyBreakdown.map((tp) => (
                  <div
                    key={tp.personId}
                    className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50"
                  >
                    <div className="flex items-center justify-between text-amber-800 dark:text-amber-300 mb-1">
                      <span className="text-xs font-bold">{tp.personName} (Terceiro)</span>
                      <Users className="w-4 h-4 shrink-0" />
                    </div>
                    <p className="text-lg font-black text-amber-700 dark:text-amber-400 tabular-nums">
                      {formatKwanza(tp.balance)}
                    </p>
                    <span className="text-[10px] text-amber-700/80 dark:text-amber-300/80">
                      Custódia pertencente a {tp.personName}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Ledger Entries for this account */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/50 dark:bg-slate-800/30">
              <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                Movimentações em {activeDrilldown.account.name} ({drilldownMovements.length})
              </h4>
              <div className="flex items-center gap-2">
                {orphanSubIdsInDrilldown.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setOrphanSubToPurge(orphanSubIdsInDrilldown[0])}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[11px] font-bold hover:bg-amber-100 dark:hover:bg-amber-950 transition cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Limpar histórico de subconta removida</span>
                  </button>
                )}
                <span className="text-[11px] text-slate-400 shrink-0">Extrato por Banco</span>
              </div>
            </div>

            {actionError && (
              <div className="m-4 p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{actionError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActionError(null)}
                  className="text-xs font-bold underline cursor-pointer shrink-0"
                >
                  Fechar
                </button>
              </div>
            )}

            {drilldownMovements.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                Ainda não existem movimentos registados nesta conta.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {drilldownMovements.map((entry) => {
                  const isReversed = entry.status === 'reversed';
                  const isOrigin = entry.originAccountId === activeDrilldown.account.id;
                  const isDest = entry.destinationAccountId === activeDrilldown.account.id;
                  const orphanSubId = getOrphanSubIdForEntry(entry);
                  const canReverse = entry.status === 'confirmed' && entry.type !== 'reversal';
                  const directionBadge =
                    isOrigin && isDest
                      ? 'Movimento Interno'
                      : isDest
                      ? 'Entrada (+)'
                      : 'Saída (-)';

                  return (
                    <div
                      key={entry.id}
                      className={`p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                        isReversed ? 'opacity-50 line-through' : ''
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-slate-900 dark:text-white text-sm">
                            {entry.description}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              isOrigin && isDest
                                ? 'bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300'
                                : isDest
                                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                                : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {directionBadge}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-semibold">
                            {LEDGER_TYPE_LABELS[entry.type]}
                          </span>
                          {orphanSubId && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                              Subconta eliminada
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-400 block">
                          {formatDatePT(entry.date)} • {WALLET_LABELS[entry.originWallet]} &rarr;{' '}
                          {WALLET_LABELS[entry.destinationWallet]}
                          {entry.originAccountName && entry.destinationAccountName && entry.originAccountId !== entry.destinationAccountId
                            ? ` (${entry.originAccountName} → ${entry.destinationAccountName})`
                            : ''}
                        </span>
                      </div>
                      <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                        <span
                          className={`text-sm sm:text-base font-black whitespace-nowrap tabular-nums ${
                            isOrigin && isDest
                              ? 'text-purple-700 dark:text-purple-400'
                              : isDest
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {isOrigin && isDest ? '' : isDest ? '+' : '-'}
                          {formatKwanza(entry.amountKz)}
                        </span>
                        {orphanSubId ? (
                          <button
                            type="button"
                            onClick={() => setOrphanSubToPurge(orphanSubId)}
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center text-amber-600 hover:text-red-600 hover:bg-red-50 dark:hover:bg-slate-800 rounded-lg transition cursor-pointer"
                            title="Eliminar histórico desta subconta removida"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        ) : canReverse ? (
                          <button
                            type="button"
                            onClick={() => {
                              setActionError(null);
                              setReversalTarget(entry);
                              setReversalReason('Estorno / correcção de movimento');
                            }}
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-slate-800 rounded-lg transition cursor-pointer"
                            title="Estornar movimento"
                          >
                            <RotateCcw className="w-4 h-4" />
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4 sm:space-y-6">
          {/* Active Accounts Grid */}
          {accountsSummary.accounts.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 p-8 sm:p-10 text-center space-y-3">
              <Landmark className="w-12 h-12 mx-auto text-slate-300 dark:text-slate-600" />
              <h3 className="text-base font-bold text-slate-800 dark:text-white">
                Nenhuma conta ou banco cadastrado
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Adicione as suas contas (ex: Banco BAI, Banco Atlântico, Dinheiro em Mão) para associar cada rendimento, despesa, poupança ou empréstimo ao respectivo banco.
              </p>
              <button
                onClick={openAddModal}
                className="px-4 py-2.5 min-h-[44px] bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold cursor-pointer"
              >
                Criar Primeira Conta
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
              {accountsSummary.accounts.map((accSum) => {
                const Icon = ACCOUNT_ICONS[accSum.account.type] || Wallet;
                return (
                  <div
                    key={accSum.account.id}
                    className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-xs hover:border-blue-300 dark:hover:border-blue-700 transition flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="p-2.5 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 shrink-0">
                            <Icon className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                              {ACCOUNT_TYPE_LABELS[accSum.account.type]}
                            </span>
                            <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                              {accSum.account.name}
                            </h3>
                          </div>
                        </div>

                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 shrink-0">
                          {accSum.movementCount} mov.
                        </span>
                      </div>

                      <div
                        onClick={() => setSelectedAccountId(accSum.account.id)}
                        className="p-3.5 sm:p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 space-y-2 cursor-pointer hover:bg-slate-100/80 dark:hover:bg-slate-800 transition"
                      >
                        <div>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                            Total Físico nesta Conta
                          </span>
                          <span className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight tabular-nums">
                            {formatKwanza(accSum.totalPhysicalBalance)}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700 text-xs">
                          <div>
                            <span className="text-[10px] text-slate-400 block">Meu Dinheiro</span>
                            <span className="font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                              {formatKwanza(accSum.personalTotalBalance)}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-400 block">De Terceiros</span>
                            <span className="font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
                              {formatKwanza(accSum.thirdPartyTotalBalance)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1.5 pt-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                          Pessoas & Saldos neste Banco
                        </span>
                        <div className="space-y-1 text-xs">
                          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 font-semibold">
                            <span>Titular (Caixa)</span>
                            <span className="tabular-nums shrink-0">{formatKwanza(accSum.personalCashBalance)}</span>
                          </div>
                          {accSum.subAccountsBreakdown.map((sa) => (
                            <div
                              key={sa.subAccountId}
                              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-indigo-50/70 dark:bg-indigo-950/30 text-indigo-800 dark:text-indigo-300 font-semibold"
                            >
                              <span className="truncate">Subconta: {sa.subAccountName}</span>
                              <span className="tabular-nums shrink-0">{formatKwanza(sa.balance)}</span>
                            </div>
                          ))}
                          {accSum.personalReservesBalance > 0 && (
                            <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-purple-50/70 dark:bg-purple-950/30 text-purple-800 dark:text-purple-300 font-semibold">
                              <span>Titular (Metas & Reserva)</span>
                              <span className="tabular-nums shrink-0">{formatKwanza(accSum.personalReservesBalance)}</span>
                            </div>
                          )}
                          {accSum.thirdPartyBreakdown.map((tp) => (
                            <div
                              key={tp.personId}
                              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 font-semibold border border-amber-200/70 dark:border-amber-900/50"
                            >
                              <span className="truncate">{tp.personName}</span>
                              <span className="tabular-nums shrink-0">{formatKwanza(tp.balance)}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                      <button
                        onClick={() => setSelectedAccountId(accSum.account.id)}
                        className="flex items-center gap-1.5 min-h-[40px] px-2 text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Ver Distribuição</span>
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => openEditModal(accSum.account)}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-xl transition cursor-pointer"
                          title="Editar conta"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setDeletingAccount(accSum.account)}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-xl transition cursor-pointer"
                          title="Remover conta"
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

          {/* Preserved Deleted Accounts History */}
          {accountsSummary.deletedAccountsSummaries.length > 0 && (
            <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <Archive className="w-4 h-4 shrink-0" />
                <span>Contas Removidas (Histórico Auditável Preservado)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {accountsSummary.deletedAccountsSummaries.map((ds) => (
                  <button
                    key={ds.account.id}
                    onClick={() => setSelectedAccountId(ds.account.id)}
                    className="p-3.5 min-h-[52px] rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-left hover:border-blue-300 dark:hover:border-blue-700 transition cursor-pointer flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block truncate">
                        {ds.account.name}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {ds.movementCount} movimento(s) preservado(s)
                      </span>
                    </div>
                    <span className="text-sm font-black text-slate-700 dark:text-slate-200 tabular-nums shrink-0">
                      {formatKwanza(ds.totalPhysicalBalance)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal Add / Edit Account */}
      <Modal
        isOpen={isAccountModalOpen}
        onClose={() => setIsAccountModalOpen(false)}
        title={editingAccount ? 'Editar Conta / Local' : 'Nova Conta / Banco'}
        subtitle="Crie contas bancárias ou locais físicos para rastrear onde cada valor entra ou sai"
      >
        <form onSubmit={handleAccountSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Nome da Conta / Banco *
            </label>
            <input
              type="text"
              required
              value={accName}
              onChange={(e) => setAccName(e.target.value)}
              placeholder="Ex: Banco BAI, Banco Atlântico, BFA, Dinheiro em Mão..."
              className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Tipo de Conta *
              </label>
              <select
                value={accType}
                onChange={(e) => setAccType(e.target.value as AccountType)}
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
              >
                {Object.entries(ACCOUNT_TYPE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Saldo Pessoal Inicial (Kz)
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={accInitialBalance}
                onChange={(e) => setAccInitialBalance(Math.max(0, Number(e.target.value)))}
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm font-bold tabular-nums"
              />
              <span className="text-[11px] text-slate-400 mt-1 block tabular-nums">
                {formatKwanza(accInitialBalance)} (integra caixa pessoal)
              </span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Notas / IBAN / Referência (Opcional)
            </label>
            <input
              type="text"
              value={accNotes}
              onChange={(e) => setAccNotes(e.target.value)}
              placeholder="Ex: Conta salário, AO06..."
              className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
            />
          </div>

          <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setIsAccountModalOpen(false)}
              className="px-4 py-2.5 min-h-[44px] text-sm font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 min-h-[44px] bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-sm transition cursor-pointer"
            >
              {editingAccount ? 'Guardar Alterações' : 'Criar Conta'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Transfer Between Accounts */}
      <Modal
        isOpen={isTransferOpen}
        onClose={() => setIsTransferOpen(false)}
        title="Transferir Entre Contas / Bancos"
        subtitle="Mova dinheiro pessoal de uma conta sua para outra (ex: BAI → Dinheiro em Mão)"
      >
        <form onSubmit={handleTransferSubmit} className="space-y-4">
          {transferError && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{transferError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Conta de Origem *
              </label>
              <select
                required
                value={fromAccountId}
                onChange={(e) => {
                  setFromAccountId(e.target.value);
                  setTransferError(null);
                }}
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
              >
                {accountsSummary.accounts.map((a) => (
                  <option key={a.account.id} value={a.account.id}>
                    {a.account.name} (Pessoal disp.: {formatKwanza(a.personalCashBalance)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Conta de Destino *
              </label>
              <select
                required
                value={toAccountId}
                onChange={(e) => {
                  setToAccountId(e.target.value);
                  setTransferError(null);
                }}
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
              >
                {accountsSummary.accounts.map((a) => (
                  <option key={a.account.id} value={a.account.id}>
                    {a.account.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Valor (Kz) *</label>
              <input
                type="number"
                min="1"
                step="1"
                required
                value={transferAmount}
                onChange={(e) => {
                  setTransferAmount(Number(e.target.value));
                  setTransferError(null);
                }}
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm font-bold tabular-nums"
              />
              <span className="text-[11px] text-slate-400 mt-1 block tabular-nums">{formatKwanza(transferAmount)}</span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Data *</label>
              <input
                type="date"
                required
                value={transferDate}
                onChange={(e) => setTransferDate(e.target.value)}
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Descrição / Nota (Opcional)
            </label>
            <input
              type="text"
              value={transferNotes}
              onChange={(e) => setTransferNotes(e.target.value)}
              placeholder="Ex: Levantamento ATM, transferência multicaixa..."
              className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
            />
          </div>

          <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setIsTransferOpen(false)}
              className="px-4 py-2.5 min-h-[44px] text-sm font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 min-h-[44px] bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-sm transition cursor-pointer"
            >
              Confirmar
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation */}
      {deletingAccount && (
        <ConfirmDialog
          isOpen={!!deletingAccount}
          onClose={() => setDeletingAccount(null)}
          onConfirm={() => {
            if (deletingAccount) {
              if (selectedAccountId === deletingAccount.id) {
                setSelectedAccountId(null);
              }
              deleteAccount(deletingAccount.id);
              setDeletingAccount(null);
            }
          }}
          title="Remover Conta / Banco"
          message={`Deseja remover "${deletingAccount.name}" da lista de contas activas? Os movimentos históricos já registados no razão serão preservados como "${deletingAccount.name} (Conta removida)" para manter a integridade contabilística.`}
          confirmText="Remover Conta"
          isDestructive={true}
        />
      )}

      {/* Confirm Orphan SubAccount History Cleanup */}
      {orphanSubToPurge && (
        <ConfirmDialog
          isOpen={!!orphanSubToPurge}
          onClose={() => setOrphanSubToPurge(null)}
          onConfirm={() => {
            const res = purgeOrphanedSubAccount(orphanSubToPurge);
            if (!res.success && res.error) setActionError(res.error);
            setOrphanSubToPurge(null);
          }}
          title="Limpar Histórico de Subconta Removida"
          message="Esta movimentação pertence a uma subconta que já foi eliminada anteriormente. Ao limpar, todas as entradas, saídas e despesas dessa subconta serão removidas do histórico e os valores colocados voltarão directamente ao Caixa Pessoal deste banco."
          confirmText="Limpar Histórico e Devolver"
          isDestructive={true}
        />
      )}

      {/* Reversal Modal */}
      {reversalTarget && (
        <Modal
          isOpen={!!reversalTarget}
          onClose={() => setReversalTarget(null)}
          title="Estornar Movimento"
          subtitle={`${reversalTarget.description} (${formatKwanza(reversalTarget.amountKz)})`}
          maxWidth="max-w-md"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const res = reverseLedgerEntry(
                reversalTarget.id,
                reversalReason.trim() || 'Estorno manual'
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
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
              />
              <span className="text-[11px] text-slate-400 mt-1 block">
                O valor será revertido automaticamente para a conta/carteira de origem.
              </span>
            </div>
            <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setReversalTarget(null)}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-xl cursor-pointer"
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
