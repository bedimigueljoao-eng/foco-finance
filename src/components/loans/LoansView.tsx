import React, { useState } from 'react';
import {
  HandCoins,
  Plus,
  ArrowUpRight,
  ArrowDownLeft,
  AlertCircle,
  CheckCircle2,
  Clock,
  Users,
  Wallet,
  Landmark,
  ArrowRight,
  Building2,
  Trash2,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import {
  Loan,
  LoanCounterpartyType,
  LoanDirection,
  LoanFundingSource,
} from '../../types/finance';
import { formatDatePT, formatKwanza, getTodayISO } from '../../utils/formatters';
import { getPersonBalanceInAccount } from '../../utils/calculations';
import { Modal } from '../common/Modal';
import { ConfirmDialog } from '../common/ConfirmDialog';

export const LoansView: React.FC = () => {
  const {
    state,
    loansSummary,
    thirdPartySummary,
    accountsSummary,
    createLoan,
    recordLoanPayment,
    deleteLoan,
  } = useFinance();

  const [activeTab, setActiveTab] = useState<LoanDirection>('granted');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [loanToDelete, setLoanToDelete] = useState<Loan | null>(null);
  const [deleteLoanError, setDeleteLoanError] = useState<string | null>(null);

  // Create form state
  const [direction, setDirection] = useState<LoanDirection>('granted');
  const [counterpartyType, setCounterpartyType] = useState<LoanCounterpartyType>('external');
  const [counterpartyPersonId, setCounterpartyPersonId] = useState('');
  const [partyName, setPartyName] = useState('');
  const [originAccountId, setOriginAccountId] = useState('');
  const [destinationAccountId, setDestinationAccountId] = useState('');
  const [externalAccountInfo, setExternalAccountInfo] = useState('');
  const [fundingSource, setFundingSource] = useState<LoanFundingSource>('personal');
  const [fundingPersonId, setFundingPersonId] = useState('');
  const [authorizationNote, setAuthorizationNote] = useState('');
  const [principalAmount, setPrincipalAmount] = useState<number>(50000);
  const [interestRate, setInterestRate] = useState<number>(0);
  const [loanDate, setLoanDate] = useState(getTodayISO());
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);

  // Repayment modal
  const [repayLoan, setRepayLoan] = useState<Loan | null>(null);
  const [repayAmount, setRepayAmount] = useState<number>(0);
  const [repayDate, setRepayDate] = useState(getTodayISO());
  const [repaySourceAccountId, setRepaySourceAccountId] = useState('');
  const [repayDestAccountId, setRepayDestAccountId] = useState('');
  const [repayNotes, setRepayNotes] = useState('');
  const [repayError, setRepayError] = useState<string | null>(null);

  const openCreateModal = (dir: LoanDirection) => {
    const firstAcc = state.accounts[0]?.id || '';
    const secondAcc = state.accounts[1]?.id || firstAcc;
    setDirection(dir);
    setCounterpartyType('external');
    setCounterpartyPersonId(state.thirdPartyPeople[0]?.id || '');
    setPartyName('');
    setOriginAccountId(dir === 'granted' ? firstAcc : '');
    setDestinationAccountId(dir === 'received' ? firstAcc : secondAcc);
    setExternalAccountInfo('');
    setFundingSource('personal');
    setFundingPersonId(state.thirdPartyPeople[0]?.id || '');
    setAuthorizationNote('');
    setPrincipalAmount(50000);
    setInterestRate(0);
    setLoanDate(getTodayISO());
    setDueDate('');
    setNotes('');
    setCreateError(null);
    setIsCreateOpen(true);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createLoan({
      direction,
      partyName: counterpartyType === 'internal' ? '' : partyName,
      counterpartyType,
      counterpartyPersonId: counterpartyType === 'internal' ? counterpartyPersonId : undefined,
      originAccountId: originAccountId || undefined,
      destinationAccountId:
        direction === 'received' || counterpartyType === 'internal'
          ? destinationAccountId || undefined
          : undefined,
      externalAccountInfo:
        counterpartyType === 'external' ? externalAccountInfo.trim() || undefined : undefined,
      fundingSource: direction === 'received' ? 'personal' : fundingSource,
      fundingPersonId:
        direction === 'granted' && fundingSource === 'third_party' ? fundingPersonId : undefined,
      authorizationNote:
        (direction === 'granted' && fundingSource === 'third_party') ||
        (direction === 'received' && counterpartyType === 'internal')
          ? authorizationNote
          : undefined,
      principalAmount,
      interestRate,
      loanDate,
      dueDate: dueDate || undefined,
      notes: notes || undefined,
    });

    if (!res.success) {
      setCreateError(res.error || 'Erro ao registar empréstimo.');
      return;
    }
    setIsCreateOpen(false);
  };

  const handleRepaySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!repayLoan) return;
    const res = recordLoanPayment(
      repayLoan.id,
      repayAmount,
      repayDate,
      repayNotes || undefined,
      {
        sourceAccountId: repaySourceAccountId || undefined,
        destinationAccountId: repayDestAccountId || undefined,
      }
    );
    if (!res.success) {
      setRepayError(res.error || 'Erro ao registar pagamento.');
      return;
    }
    setRepayLoan(null);
  };

  const today = getTodayISO();
  const visibleLoans = state.loans.filter(
    (l) => l.direction === activeTab && l.status !== 'reversed'
  );

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 shrink-0">
              <HandCoins className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
              Gestão de Empréstimos
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Empréstimos concedidos (pessoal ou terceiros) e recebidos (passivo)
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5">
          <button
            onClick={() => openCreateModal('granted')}
            className="flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-xs transition cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Conceder</span>
          </button>
          <button
            onClick={() => openCreateModal('received')}
            className="flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2.5 bg-slate-800 dark:bg-slate-700 hover:bg-slate-900 dark:hover:bg-slate-600 text-white rounded-xl text-xs font-semibold shadow-xs transition cursor-pointer"
          >
            <ArrowDownLeft className="w-4 h-4 shrink-0" />
            <span>Receber</span>
          </button>
        </div>
      </div>

      {/* Delete error notice */}
      {deleteLoanError && (
        <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{deleteLoanError}</span>
          </div>
          <button
            onClick={() => setDeleteLoanError(null)}
            className="text-xs font-bold underline cursor-pointer shrink-0"
          >
            Fechar
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 block">
            A Receber (Próprio)
          </span>
          <p className="text-base sm:text-xl font-black text-blue-600 dark:text-blue-400 mt-1 tabular-nums">
            {formatKwanza(loansSummary.personalGrantedReceivable)}
          </p>
          <span className="text-[10px] sm:text-[11px] text-slate-400 mt-1 block">
            Crédito pessoal
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 block">
            A Receber (Terceiros)
          </span>
          <p className="text-base sm:text-xl font-black text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
            {formatKwanza(loansSummary.thirdPartyFundedReceivable)}
          </p>
          <span className="text-[10px] sm:text-[11px] text-slate-400 mt-1 block">
            Retorna ao dono
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 block">
            Recebidos (A Pagar)
          </span>
          <p className="text-base sm:text-xl font-black text-red-600 dark:text-red-400 mt-1 tabular-nums">
            {formatKwanza(loansSummary.totalReceivedOwed)}
          </p>
          <span className="text-[10px] sm:text-[11px] text-slate-400 mt-1 block">
            Passivo financeiro
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 block">
            Já Recuperado
          </span>
          <p className="text-base sm:text-xl font-black text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {formatKwanza(loansSummary.totalGrantedRecovered)}
          </p>
          <span className="text-[10px] sm:text-[11px] text-slate-400 mt-1 block">
            De {formatKwanza(loansSummary.totalGrantedDue)}
          </span>
        </div>
      </div>

      {/* Direction Switcher Tabs */}
      <div className="grid grid-cols-2 sm:flex sm:items-center gap-1.5 sm:gap-2 bg-white dark:bg-slate-900 p-1.5 sm:p-2 rounded-2xl border border-slate-200 dark:border-slate-800 w-full sm:w-fit">
        <button
          onClick={() => setActiveTab('granted')}
          className={`flex items-center justify-center gap-1.5 min-h-[42px] px-3 sm:px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeTab === 'granted'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <ArrowUpRight className="w-4 h-4 shrink-0" />
          <span className="truncate">Concedidos ({loansSummary.grantedActiveCount})</span>
        </button>

        <button
          onClick={() => setActiveTab('received')}
          className={`flex items-center justify-center gap-1.5 min-h-[42px] px-3 sm:px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeTab === 'received'
              ? 'bg-slate-900 dark:bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <ArrowDownLeft className="w-4 h-4 shrink-0" />
          <span className="truncate">Recebidos ({loansSummary.receivedActiveCount})</span>
        </button>
      </div>

      {/* Loans List */}
      {visibleLoans.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 p-8 sm:p-10 text-center space-y-2">
          <HandCoins className="w-12 h-12 mx-auto text-slate-300 dark:text-slate-600" />
          <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
            Nenhum empréstimo {activeTab === 'granted' ? 'concedido' : 'recebido'} registado
          </p>
          <p className="text-xs text-slate-400">
            {activeTab === 'granted'
              ? 'Registe empréstimos feitos com dinheiro próprio ou autorizado de terceiros.'
              : 'Registe empréstimos recebidos sem contaminar os seus rendimentos mensais.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
          {visibleLoans.map((loan) => {
            const outstanding = Math.max(0, loan.totalDueAmount - loan.paidOrRecoveredAmount);
            const isSettled = outstanding === 0 || loan.status === 'settled';
            const isOverdue = !isSettled && Boolean(loan.dueDate && loan.dueDate < today);
            const pct =
              loan.totalDueAmount > 0
                ? Math.min(100, Math.round((loan.paidOrRecoveredAmount / loan.totalDueAmount) * 100))
                : 0;

            return (
              <div
                key={loan.id}
                className={`bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl border p-4 sm:p-6 shadow-xs flex flex-col justify-between space-y-4 ${
                  isSettled
                    ? 'border-emerald-200 dark:border-emerald-900/50'
                    : isOverdue
                    ? 'border-red-300 dark:border-red-900/60'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                            loan.direction === 'granted'
                              ? loan.fundingSource === 'third_party'
                                ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                                : 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                              : 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800'
                          }`}
                        >
                          {loan.direction === 'granted'
                            ? loan.fundingSource === 'third_party'
                              ? `Terceiro (${loan.fundingPersonName})`
                              : 'Dinheiro Pessoal'
                            : 'Passivo Recebido'}
                        </span>

                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                            loan.counterpartyType === 'internal'
                              ? 'bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {loan.counterpartyType === 'internal' ? 'Interna' : 'Externa'}
                        </span>

                        {isOverdue && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-red-600 text-white flex items-center gap-1">
                            <Clock className="w-3 h-3" /> Vencido
                          </span>
                        )}
                      </div>

                      <h3 className="text-base font-bold text-slate-900 dark:text-white mt-1.5">
                        {loan.direction === 'granted' ? `Para: ${loan.partyName}` : `De: ${loan.partyName}`}
                      </h3>

                      {(loan.originAccountName || loan.destinationAccountName || loan.externalAccountInfo) && (
                        <div className="flex items-center gap-1.5 flex-wrap mt-1 text-[11px] text-blue-700 dark:text-blue-300 font-semibold">
                          <Landmark className="w-3 h-3 shrink-0" />
                          <span>
                            {loan.originAccountName || (loan.direction === 'received' ? loan.externalAccountInfo || 'Externo' : 'Sem conta')}
                          </span>
                          <ArrowRight className="w-3 h-3 text-slate-400" />
                          <span>
                            {loan.destinationAccountName || loan.externalAccountInfo || (loan.direction === 'granted' ? 'Externo' : 'Sem conta')}
                          </span>
                        </div>
                      )}
                    </div>

                    <span
                      className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border shrink-0 ${
                        isSettled
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {isSettled ? 'Liquidado' : 'Em Aberto'}
                    </span>
                  </div>

                  {/* Progress */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-500 dark:text-slate-400">
                        {loan.direction === 'granted' ? 'Falta Receber' : 'Falta Pagar'}
                      </span>
                      <span className="font-black text-slate-900 dark:text-white tabular-nums">
                        {formatKwanza(outstanding)}
                      </span>
                    </div>
                    <div className="w-full bg-slate-100 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          isSettled ? 'bg-emerald-500' : 'bg-blue-600'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-400 tabular-nums">
                      <span>{pct}% {loan.direction === 'granted' ? 'recuperado' : 'pago'}</span>
                      <span>Total: {formatKwanza(loan.totalDueAmount)}</span>
                    </div>
                  </div>

                  {/* Details */}
                  <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 text-xs space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-slate-400">Data do Empréstimo:</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {formatDatePT(loan.loanDate)}
                      </span>
                    </div>
                    {loan.dueDate && (
                      <div className="flex justify-between">
                        <span className="text-slate-500 dark:text-slate-400">Vencimento:</span>
                        <span
                          className={`font-bold ${
                            isOverdue ? 'text-red-600 dark:text-red-400' : 'text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {formatDatePT(loan.dueDate)}
                        </span>
                      </div>
                    )}
                    {loan.interestRate && (
                      <div className="flex justify-between">
                        <span className="text-slate-500 dark:text-slate-400">Juros:</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {loan.interestRate}%
                        </span>
                      </div>
                    )}
                    {loan.authorizationNote && (
                      <p className="text-[11px] text-amber-700 dark:text-amber-300 pt-1">
                        Autorização: {loan.authorizationNote}
                      </p>
                    )}
                  </div>

                  {/* Payments history */}
                  {loan.payments.length > 0 && (
                    <div className="space-y-1 pt-1">
                      <span className="text-[10px] font-bold uppercase text-slate-400">
                        Histórico ({loan.payments.filter((p) => !p.reversed).length})
                      </span>
                      <div className="max-h-28 overflow-y-auto space-y-1">
                        {loan.payments.map((p) => (
                          <div
                            key={p.id}
                            className={`flex justify-between gap-2 text-[11px] px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 ${
                              p.reversed ? 'line-through opacity-50' : ''
                            }`}
                          >
                            <span className="text-slate-500 dark:text-slate-400 min-w-0 truncate">
                              {formatDatePT(p.date)}
                              {(p.sourceAccountName || p.destinationAccountName) &&
                                ` • ${p.sourceAccountName || 'Externo'} → ${p.destinationAccountName || 'Externo'}`}
                              {p.notes ? ` — ${p.notes}` : ''}
                            </span>
                            <span className="font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap tabular-nums">
                              {formatKwanza(p.amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <button
                    onClick={() => {
                      setDeleteLoanError(null);
                      setLoanToDelete(loan);
                    }}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-slate-800 rounded-xl transition cursor-pointer"
                    title="Eliminar empréstimo"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>

                  <button
                    disabled={isSettled}
                    onClick={() => {
                      const defaultAcc = state.accounts[0]?.id || '';
                      setRepayLoan(loan);
                      setRepayAmount(outstanding);
                      setRepayDate(getTodayISO());
                      if (loan.direction === 'granted') {
                        setRepaySourceAccountId(
                          loan.counterpartyType === 'internal' ? loan.destinationAccountId || '' : ''
                        );
                        setRepayDestAccountId(loan.originAccountId || defaultAcc);
                      } else {
                        setRepaySourceAccountId(loan.destinationAccountId || defaultAcc);
                        setRepayDestAccountId(
                          loan.counterpartyType === 'internal' ? loan.originAccountId || '' : ''
                        );
                      }
                      setRepayNotes('');
                      setRepayError(null);
                    }}
                    className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                      isSettled
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                    }`}
                  >
                    {isSettled ? (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Liquidado</span>
                      </>
                    ) : (
                      <span>
                        {loan.direction === 'granted' ? 'Registar Recebimento' : 'Registar Pagamento'}
                      </span>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Loan Modal */}
      <Modal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title={
          direction === 'granted'
            ? 'Registar Empréstimo Concedido'
            : 'Registar Empréstimo Recebido (Passivo)'
        }
        subtitle={
          direction === 'granted'
            ? 'Escolha se o capital sai do seu caixa pessoal ou do saldo autorizado de terceiros'
            : 'O valor aumenta o seu caixa e cria uma obrigação — nunca entra como rendimento'
        }
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          {createError && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 text-red-700 dark:text-red-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{createError}</span>
            </div>
          )}

          {direction === 'granted' && (
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2.5">
              <label className="block text-xs font-bold text-slate-900 dark:text-white">
                Origem do Dinheiro *
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setFundingSource('personal')}
                  className={`p-3 rounded-xl border text-left text-xs flex items-start gap-2 cursor-pointer ${
                    fundingSource === 'personal'
                      ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-500 text-blue-950 dark:text-blue-100 font-bold'
                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Wallet className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="block">Dinheiro Pessoal</span>
                    <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                      Sai do seu caixa próprio
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setFundingSource('third_party')}
                  className={`p-3 rounded-xl border text-left text-xs flex items-start gap-2 cursor-pointer ${
                    fundingSource === 'third_party'
                      ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-500 text-amber-950 dark:text-amber-100 font-bold'
                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Users className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="block">Dinheiro de Terceiro</span>
                    <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                      Uso autorizado de custódia
                    </span>
                  </div>
                </button>
              </div>

              {fundingSource === 'third_party' && (
                <div className="pt-2 space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Dono do Dinheiro em Custódia *
                    </label>
                    <select
                      required
                      value={fundingPersonId}
                      onChange={(e) => setFundingPersonId(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    >
                      <option value="">Seleccione a pessoa...</option>
                      {thirdPartySummary.people.map((ps) => (
                        <option key={ps.person.id} value={ps.person.id}>
                          {ps.person.name} — Disponível: {formatKwanza(ps.availableForReturn)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Nota de Autorização *
                    </label>
                    <input
                      type="text"
                      required
                      value={authorizationNote}
                      onChange={(e) => setAuthorizationNote(e.target.value)}
                      placeholder="Ex: Maria autorizou emprestar este valor ao Carlos"
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Tipo de Contraparte: Externa vs Interna */}
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2.5">
            <label className="block text-xs font-bold text-slate-900 dark:text-white">
              Tipo de Destino / Origem (Interno vs Externo) *
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setCounterpartyType('external');
                  if (direction === 'received') setOriginAccountId('');
                }}
                className={`p-3 rounded-xl border text-left text-xs flex items-start gap-2 cursor-pointer ${
                  counterpartyType === 'external'
                    ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-500 text-blue-950 dark:text-blue-100 font-bold'
                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                <div>
                  <span className="block">Conta Externa</span>
                  <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                    Pessoa ou banco fora da sua gestão
                  </span>
                </div>
              </button>

              <button
                type="button"
                disabled={state.thirdPartyPeople.length === 0}
                onClick={() => {
                  setCounterpartyType('internal');
                  const fallbackPerson =
                    state.thirdPartyPeople.find(
                      (p) => !(direction === 'granted' && fundingSource === 'third_party' && p.id === fundingPersonId)
                    ) || state.thirdPartyPeople[0];
                  setCounterpartyPersonId(fallbackPerson?.id || '');
                  if (direction === 'received' && !originAccountId) {
                    setOriginAccountId(state.accounts[0]?.id || '');
                  }
                }}
                className={`p-3 rounded-xl border text-left text-xs flex items-start gap-2 cursor-pointer disabled:opacity-40 ${
                  counterpartyType === 'internal'
                    ? 'bg-purple-50 dark:bg-purple-950/50 border-purple-500 text-purple-950 dark:text-purple-100 font-bold'
                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                <Users className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" />
                <div>
                  <span className="block">Conta Interna (Custódia)</span>
                  <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                    Pessoa registada nos seus bancos
                  </span>
                </div>
              </button>
            </div>
          </div>

          {counterpartyType === 'internal' ? (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {direction === 'granted'
                    ? 'Mutuário Interno (Pessoa em Custódia) *'
                    : 'Credor Interno (Pessoa em Custódia) *'}
                </label>
                <select
                  required
                  value={counterpartyPersonId}
                  onChange={(e) => setCounterpartyPersonId(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="">Seleccione a pessoa...</option>
                  {thirdPartySummary.people
                    .filter(
                      (ps) =>
                        !(
                          direction === 'granted' &&
                          fundingSource === 'third_party' &&
                          ps.person.id === fundingPersonId
                        )
                    )
                    .map((ps) => (
                      <option key={ps.person.id} value={ps.person.id}>
                        {ps.person.name} — Custódia: {formatKwanza(ps.availableForReturn)}
                      </option>
                    ))}
                </select>
              </div>
              {direction === 'received' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Nota de Autorização (Opcional)
                  </label>
                  <input
                    type="text"
                    value={authorizationNote}
                    onChange={(e) => setAuthorizationNote(e.target.value)}
                    placeholder="Ex: João autorizou usar este valor do Banco BAI..."
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {direction === 'granted' ? 'Mutuário (Quem recebe) *' : 'Credor (Quem emprestou) *'}
                </label>
                <input
                  type="text"
                  required
                  value={partyName}
                  onChange={(e) => setPartyName(e.target.value)}
                  placeholder="Ex: Carlos Silva, Pedro..."
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Banco / Conta Externa (Opcional)
                </label>
                <input
                  type="text"
                  value={externalAccountInfo}
                  onChange={(e) => setExternalAccountInfo(e.target.value)}
                  placeholder="Ex: BFA / IBAN externo..."
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
                />
              </div>
            </div>
          )}

          {/* Bancos / Contas do Movimento */}
          {state.accounts.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {(direction === 'granted' || counterpartyType === 'internal') && (
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    <Landmark className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>
                      {direction === 'granted'
                        ? 'Conta / Banco de Origem'
                        : `Origem (${
                            thirdPartySummary.people.find((p) => p.person.id === counterpartyPersonId)
                              ?.person.name || 'Credor'
                          })`}
                    </span>
                  </label>
                  <select
                    value={originAccountId}
                    onChange={(e) => setOriginAccountId(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="">Sem conta específica</option>
                    {state.accounts.map((acc) => {
                      const accSum = accountsSummary.accounts.find((a) => a.account.id === acc.id);
                      let balLabel = '';
                      if (direction === 'granted' && fundingSource === 'personal') {
                        balLabel = ` — Pessoal: ${formatKwanza(accSum?.personalCashBalance ?? 0)}`;
                      } else if (direction === 'granted' && fundingSource === 'third_party' && fundingPersonId) {
                        balLabel = ` — Disp: ${formatKwanza(
                          getPersonBalanceInAccount(acc.id, fundingPersonId, state.ledger)
                        )}`;
                      } else if (direction === 'received' && counterpartyType === 'internal' && counterpartyPersonId) {
                        balLabel = ` — Disp: ${formatKwanza(
                          getPersonBalanceInAccount(acc.id, counterpartyPersonId, state.ledger)
                        )}`;
                      }
                      return (
                        <option key={acc.id} value={acc.id}>
                          {acc.name}
                          {balLabel}
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}

              {(direction === 'received' || counterpartyType === 'internal') && (
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    <Landmark className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>
                      {direction === 'received'
                        ? 'Entra em qual Conta / Banco seu?'
                        : 'Entra em qual Conta / Banco interno?'}
                    </span>
                  </label>
                  <select
                    value={destinationAccountId}
                    onChange={(e) => setDestinationAccountId(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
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
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Valor Principal (Kz) *
              </label>
              <input
                type="number"
                min="1"
                step="1"
                required
                value={principalAmount}
                onChange={(e) => setPrincipalAmount(Number(e.target.value))}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm font-bold tabular-nums"
              />
              <span className="text-[11px] text-slate-400">{formatKwanza(principalAmount)}</span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Juros Opcionais (%)
              </label>
              <input
                type="number"
                min="0"
                step="0.5"
                value={interestRate}
                onChange={(e) => setInterestRate(Number(e.target.value))}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Data *
              </label>
              <input
                type="date"
                required
                value={loanDate}
                onChange={(e) => setLoanDate(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Prazo / Vencimento (Opcional)
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Observações
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Termos combinados..."
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
            />
          </div>

          <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setIsCreateOpen(false)}
              className="min-h-[44px] px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-sm cursor-pointer"
            >
              Registar
            </button>
          </div>
        </form>
      </Modal>

      {/* Repayment Modal */}
      {repayLoan && (
        <Modal
          isOpen={!!repayLoan}
          onClose={() => setRepayLoan(null)}
          title={
            repayLoan.direction === 'granted'
              ? `Receber de ${repayLoan.partyName}`
              : `Pagar a ${repayLoan.partyName}`
          }
          subtitle={`Saldo pendente: ${formatKwanza(
            Math.max(0, repayLoan.totalDueAmount - repayLoan.paidOrRecoveredAmount)
          )}`}
        >
          <form onSubmit={handleRepaySubmit} className="space-y-4">
            {repayError && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 text-red-700 dark:text-red-300 text-xs">
                {repayError}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Valor (Kz) *
              </label>
              <input
                type="number"
                min="1"
                max={Math.max(1, repayLoan.totalDueAmount - repayLoan.paidOrRecoveredAmount)}
                step="1"
                required
                value={repayAmount}
                onChange={(e) => setRepayAmount(Number(e.target.value))}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm font-bold tabular-nums"
              />
              <span className="text-[11px] text-slate-400">{formatKwanza(repayAmount)}</span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Data *
              </label>
              <input
                type="date"
                required
                value={repayDate}
                onChange={(e) => setRepayDate(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
              />
            </div>

            {state.accounts.length > 0 && (
              <div className="space-y-3">
                {repayLoan.direction === 'granted' &&
                  repayLoan.counterpartyType === 'internal' &&
                  repayLoan.counterpartyPersonId && (
                    <div>
                      <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        <Landmark className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                        <span>Sai de qual conta de {repayLoan.partyName}?</span>
                      </label>
                      <select
                        value={repaySourceAccountId}
                        onChange={(e) => setRepaySourceAccountId(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                      >
                        <option value="">Sem conta específica</option>
                        {state.accounts.map((acc) => {
                          const bal = getPersonBalanceInAccount(
                            acc.id,
                            repayLoan.counterpartyPersonId!,
                            state.ledger
                          );
                          return (
                            <option key={acc.id} value={acc.id}>
                              {acc.name} — Saldo: {formatKwanza(bal)}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  )}

                {repayLoan.direction === 'received' && (
                  <div>
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      <Landmark className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      <span>Sai de qual Conta / Banco seu?</span>
                    </label>
                    <select
                      value={repaySourceAccountId}
                      onChange={(e) => setRepaySourceAccountId(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    >
                      <option value="">Sem conta específica</option>
                      {accountsSummary.accounts.map((accSum) => (
                        <option key={accSum.account.id} value={accSum.account.id}>
                          {accSum.account.name} — Pessoal:{' '}
                          {formatKwanza(accSum.personalCashBalance)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {(repayLoan.direction === 'granted' ||
                  repayLoan.counterpartyType === 'internal') && (
                  <div>
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      <Landmark className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>
                        {repayLoan.direction === 'granted'
                          ? repayLoan.fundingSource === 'third_party'
                            ? `Entra em qual Conta (${repayLoan.fundingPersonName})?`
                            : 'Entra em qual Conta / Banco seu?'
                          : `Repor em qual Conta de ${repayLoan.partyName}?`}
                      </span>
                    </label>
                    <select
                      value={repayDestAccountId}
                      onChange={(e) => setRepayDestAccountId(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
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
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Observações
              </label>
              <input
                type="text"
                value={repayNotes}
                onChange={(e) => setRepayNotes(e.target.value)}
                placeholder="Ex: Pagamento parcial via transferência..."
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
              />
            </div>

            <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setRepayLoan(null)}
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

      {loanToDelete && (
        <ConfirmDialog
          isOpen={!!loanToDelete}
          onClose={() => setLoanToDelete(null)}
          onConfirm={() => {
            if (loanToDelete) {
              const res = deleteLoan(loanToDelete.id);
              if (!res.success && res.error) {
                setDeleteLoanError(res.error);
              }
              setLoanToDelete(null);
            }
          }}
          title="Eliminar Empréstimo"
          message={`Tem a certeza que deseja eliminar este empréstimo (${loanToDelete.direction === 'granted' ? 'Para' : 'De'}: ${loanToDelete.partyName}, ${formatKwanza(loanToDelete.totalDueAmount)})? Todos os lançamentos contabilísticos e saldos associados nos bancos e em custódia serão revertidos automaticamente.`}
          confirmText="Eliminar Empréstimo"
          isDestructive={true}
        />
      )}
    </div>
  );
};
