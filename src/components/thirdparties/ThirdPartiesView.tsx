import React, { useState } from 'react';
import {
  Users,
  ArrowDownLeft,
  ArrowUpRight,
  ShieldAlert,
  UserPlus,
  AlertCircle,
  RotateCcw,
  Landmark,
  Trash2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { ThirdPartyMovementType, ThirdPartyPerson } from '../../types/finance';
import {
  formatDatePT,
  formatKwanza,
  getTodayISO,
  THIRD_PARTY_MOVEMENT_LABELS,
} from '../../utils/formatters';
import { getPersonBalanceInAccount } from '../../utils/calculations';
import { Modal } from '../common/Modal';
import { ConfirmDialog } from '../common/ConfirmDialog';

export const ThirdPartiesView: React.FC = () => {
  const {
    state,
    thirdPartySummary,
    accountsSummary,
    addThirdPartyPerson,
    deleteThirdPartyPerson,
    recordThirdPartyMovement,
    reverseLedgerEntry,
  } = useFinance();

  const [isPersonModalOpen, setIsPersonModalOpen] = useState(false);
  const [personName, setPersonName] = useState('');
  const [personContact, setPersonContact] = useState('');
  const [personNotes, setPersonNotes] = useState('');

  // Person-scoped movement modal (never generic)
  const [movPerson, setMovPerson] = useState<ThirdPartyPerson | null>(null);
  const [movType, setMovType] = useState<ThirdPartyMovementType>('receipt');
  const [movAmount, setMovAmount] = useState<number>(10000);
  const [movDate, setMovDate] = useState(getTodayISO());
  const [movResponsible, setMovResponsible] = useState('Titular');
  const [movReason, setMovReason] = useState('');
  const [movAccountId, setMovAccountId] = useState('');
  const [movAuthNote, setMovAuthNote] = useState('');
  const [movError, setMovError] = useState<string | null>(null);

  // Per-person expanded history
  const [expandedHistory, setExpandedHistory] = useState<Record<string, boolean>>({});

  // Delete & Reversal confirmation
  const [personToDelete, setPersonToDelete] = useState<ThirdPartyPerson | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [reversalTarget, setReversalTarget] = useState<{
    ledgerEntryId: string;
    label: string;
  } | null>(null);
  const [reversalReason, setReversalReason] = useState('Correcção de lançamento de terceiro');

  const handleAddPerson = (e: React.FormEvent) => {
    e.preventDefault();
    if (!personName.trim()) return;
    addThirdPartyPerson({
      name: personName.trim(),
      contact: personContact.trim() || undefined,
      notes: personNotes.trim() || undefined,
    });
    setPersonName('');
    setPersonContact('');
    setPersonNotes('');
    setIsPersonModalOpen(false);
  };

  const openMovementModal = (
    person: ThirdPartyPerson,
    defaultType: ThirdPartyMovementType = 'receipt'
  ) => {
    setMovPerson(person);
    setMovType(defaultType);
    setMovAmount(10000);
    setMovDate(getTodayISO());
    setMovResponsible('Titular');
    setMovReason('');
    setMovAccountId(state.accounts[0]?.id || '');
    setMovAuthNote('');
    setMovError(null);
  };

  const handleMovementSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!movPerson || movAmount <= 0 || !movReason.trim()) return;

    const res = recordThirdPartyMovement({
      personId: movPerson.id,
      type: movType,
      amount: movAmount,
      date: movDate,
      responsibleName: movResponsible,
      reason: movReason,
      accountId: movAccountId || undefined,
      authorizationNote: movAuthNote || undefined,
    });

    if (!res.success) {
      setMovError(res.error || 'Operação não permitida.');
      return;
    }

    setMovPerson(null);
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header Banner — only "Nova Pessoa", movements happen strictly inside each person's card */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
              O Dinheiro dos Outros
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Custódia separada por pessoa e histórico individual — 100% isolado do seu património
          </p>
        </div>

        <button
          onClick={() => setIsPersonModalOpen(true)}
          className="flex items-center justify-center gap-2 w-full sm:w-auto min-h-[44px] px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-xs transition cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          <span>Nova Pessoa</span>
        </button>
      </div>

      {/* Warning Notice of Strict Separation */}
      <div className="p-3.5 sm:p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 flex items-start gap-3 text-xs text-amber-900 dark:text-amber-200">
        <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
        <div>
          <strong className="block">Regra de Separação Total</strong>
          Os saldos abaixo pertencem a terceiros sob sua guarda. Nunca são somados ao seu salário ou património líquido pessoal.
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

      {/* Global Custody KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-4">
        <div className="col-span-2 sm:col-span-1 bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-xs text-slate-500 dark:text-slate-400 block">
            Total Dinheiro dos Outros
          </span>
          <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">
            {formatKwanza(thirdPartySummary.totalThirdPartyCustody)}
          </p>
          <span className="text-[11px] text-slate-400 mt-1 block">
            {state.thirdPartyPeople.length} pessoa(s) registada(s)
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 block">
            Disponível Imediato
          </span>
          <p className="text-base sm:text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {formatKwanza(thirdPartySummary.totalThirdPartyAvailableToReturn)}
          </p>
          <span className="text-[10px] sm:text-[11px] text-slate-400 mt-1 block">
            Em caixa/banco
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 block">
            Uso Autorizado
          </span>
          <p className="text-base sm:text-2xl font-black text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
            {formatKwanza(thirdPartySummary.totalThirdPartyInAuthorizedUse)}
          </p>
          <span className="text-[10px] sm:text-[11px] text-slate-400 mt-1 block">
            Aguardando reposição
          </span>
        </div>
      </div>

      {/* Person Accounts Cards */}
      {thirdPartySummary.people.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 p-8 sm:p-10 text-center space-y-3">
          <Users className="w-12 h-12 mx-auto text-slate-300 dark:text-slate-600" />
          <h3 className="text-base font-bold text-slate-800 dark:text-white">
            Nenhuma pessoa registada em custódia
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Cadastre familiares, amigos ou sócios cujo dinheiro esteja sob sua guarda para controlar entradas, devoluções e histórico individual.
          </p>
          <button
            onClick={() => setIsPersonModalOpen(true)}
            className="min-h-[42px] px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold cursor-pointer"
          >
            Registar Primeira Pessoa
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
          {thirdPartySummary.people.map((ps) => {
            const perAccountChips = accountsSummary.accounts
              .map((accSum) => {
                const match = accSum.thirdPartyBreakdown.find(
                  (b) => b.personId === ps.person.id
                );
                return match ? { name: accSum.account.name, balance: match.balance } : null;
              })
              .filter((x): x is { name: string; balance: number } => Boolean(x));

            const unassignedMatch = accountsSummary.unassignedThirdPartyBreakdown.find(
              (b) => b.personId === ps.person.id
            );

            const personMovements = state.thirdPartyMovements.filter(
              (m) => m.personId === ps.person.id
            );
            const isExpanded = expandedHistory[ps.person.id] ?? true;

            return (
              <div
                key={ps.person.id}
                className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-xs space-y-4 flex flex-col justify-between"
              >
                <div className="space-y-3.5 sm:space-y-4">
                  {/* Person Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        {ps.person.name}
                      </h3>
                      {(ps.person.contact || ps.person.notes) && (
                        <p className="text-xs text-slate-400 truncate">
                          {[ps.person.contact, ps.person.notes].filter(Boolean).join(' • ')}
                        </p>
                      )}
                    </div>

                    <button
                      onClick={() => {
                        setActionError(null);
                        setPersonToDelete(ps.person);
                      }}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-slate-800 rounded-xl transition cursor-pointer shrink-0"
                      title={`Eliminar conta de ${ps.person.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Balances & Bank Breakdown */}
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-slate-400">Saldo em Custódia:</span>
                      <span className="font-extrabold text-slate-900 dark:text-white tabular-nums">
                        {formatKwanza(ps.custodyBalance)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-slate-400">Disponível Imediato:</span>
                      <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {formatKwanza(ps.availableForReturn)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-slate-400">Uso Autorizado:</span>
                      <span className="font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                        {formatKwanza(ps.authorizedInUse)}
                      </span>
                    </div>

                    {(perAccountChips.length > 0 || unassignedMatch) && (
                      <div className="pt-2 mt-1 border-t border-slate-200/70 dark:border-slate-700 space-y-1.5">
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          Guardado nos Bancos / Locais
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {perAccountChips.map((chip) => (
                            <span
                              key={chip.name}
                              className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-200 border border-blue-200 dark:border-blue-900 tabular-nums"
                            >
                              <Landmark className="w-2.5 h-2.5" />
                              {chip.name}: {formatKwanza(chip.balance)}
                            </span>
                          ))}
                          {unassignedMatch && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 tabular-nums">
                              Sem conta: {formatKwanza(unassignedMatch.balance)}
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Direct Person-Scoped Actions */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => openMovementModal(ps.person, 'receipt')}
                      className="min-h-[42px] py-2 px-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-xs font-bold transition cursor-pointer"
                    >
                      + Entrada
                    </button>
                    <button
                      onClick={() => openMovementModal(ps.person, 'return')}
                      disabled={ps.availableForReturn <= 0}
                      className="min-h-[42px] py-2 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer"
                    >
                      Devolver
                    </button>
                    <button
                      onClick={() => openMovementModal(ps.person, 'withdrawal')}
                      disabled={ps.availableForReturn <= 0}
                      className="min-h-[40px] py-2 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 text-slate-600 dark:text-slate-300 text-xs font-semibold transition cursor-pointer"
                    >
                      Levantamento
                    </button>
                    <button
                      onClick={() => openMovementModal(ps.person, 'authorized_use')}
                      disabled={ps.availableForReturn <= 0}
                      className="min-h-[40px] py-2 px-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-950 disabled:opacity-40 text-amber-800 dark:text-amber-300 text-xs font-semibold transition cursor-pointer"
                    >
                      Uso Autorizado
                    </button>
                    {ps.authorizedInUse > 0 && (
                      <button
                        onClick={() => openMovementModal(ps.person, 'authorized_return')}
                        className="col-span-2 min-h-[40px] py-2 px-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-950 text-blue-700 dark:text-blue-300 text-xs font-semibold transition cursor-pointer"
                      >
                        Repor Uso Autorizado
                      </button>
                    )}
                  </div>

                  {/* Per-Person Embedded History */}
                  <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedHistory((prev) => ({
                          ...prev,
                          [ps.person.id]: !isExpanded,
                        }))
                      }
                      className="w-full min-h-[42px] px-3.5 py-2.5 bg-slate-50/70 dark:bg-slate-800/40 flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <span className="truncate pr-2">
                        Histórico de {ps.person.name} ({personMovements.length})
                      </span>
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                    </button>

                    {isExpanded && (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-60 overflow-y-auto">
                        {personMovements.length === 0 ? (
                          <div className="p-4 text-center text-[11px] text-slate-400">
                            Nenhum movimento registado nesta conta ainda.
                          </div>
                        ) : (
                          personMovements.map((m) => {
                            const isInflow = m.type === 'receipt' || m.type === 'authorized_return';
                            return (
                              <div
                                key={m.id}
                                className={`p-3 flex items-center justify-between gap-2 text-xs ${
                                  m.reversed ? 'opacity-50 line-through' : ''
                                }`}
                              >
                                <div className="flex items-start gap-2.5 min-w-0">
                                  <div
                                    className={`p-1.5 rounded-lg shrink-0 mt-0.5 ${
                                      isInflow
                                        ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600'
                                        : 'bg-amber-50 dark:bg-amber-950/50 text-amber-600'
                                    }`}
                                  >
                                    {isInflow ? (
                                      <ArrowDownLeft className="w-3.5 h-3.5" />
                                    ) : (
                                      <ArrowUpRight className="w-3.5 h-3.5" />
                                    )}
                                  </div>
                                  <div className="min-w-0 space-y-0.5">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="font-bold text-slate-800 dark:text-slate-100">
                                        {THIRD_PARTY_MOVEMENT_LABELS[m.type]}
                                      </span>
                                      {m.accountName && (
                                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-semibold text-[10px]">
                                          <Landmark className="w-2.5 h-2.5" />
                                          {m.accountName}
                                        </span>
                                      )}
                                      {m.reversed && (
                                        <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-700 font-bold text-[10px]">
                                          ESTORNADO
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                                      {m.reason}
                                    </p>
                                    <span className="text-[10px] text-slate-400 block">
                                      {formatDatePT(m.date)} • {m.responsibleName}
                                      {m.authorizationNote ? ` • ${m.authorizationNote}` : ''}
                                    </span>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  <span
                                    className={`font-black whitespace-nowrap tabular-nums ${
                                      isInflow
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : 'text-amber-600 dark:text-amber-400'
                                    }`}
                                  >
                                    {isInflow ? '+' : '-'}
                                    {formatKwanza(m.amount)}
                                  </span>
                                  {!m.reversed && m.ledgerEntryId && (
                                    <button
                                      onClick={() => {
                                        setReversalTarget({
                                          ledgerEntryId: m.ledgerEntryId!,
                                          label: `${ps.person.name}: ${m.reason} (${formatKwanza(m.amount)})`,
                                        });
                                        setReversalReason('Correcção de movimento na conta');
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

      {/* Add Person Modal */}
      <Modal
        isOpen={isPersonModalOpen}
        onClose={() => setIsPersonModalOpen(false)}
        title="Registar Pessoa (Terceiro)"
        subtitle="Cadastre a pessoa cujo dinheiro será guardado ou gerido em separado"
      >
        <form onSubmit={handleAddPerson} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Nome Completo *
            </label>
            <input
              type="text"
              required
              value={personName}
              onChange={(e) => setPersonName(e.target.value)}
              placeholder="Ex: João Manuel, Maria António..."
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Contacto (Opcional)
            </label>
            <input
              type="text"
              value={personContact}
              onChange={(e) => setPersonContact(e.target.value)}
              placeholder="Telefone ou nota de contacto..."
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Observações
            </label>
            <input
              type="text"
              value={personNotes}
              onChange={(e) => setPersonNotes(e.target.value)}
              placeholder="Acordo ou contexto..."
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-800"
            />
          </div>
          <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setIsPersonModalOpen(false)}
              className="min-h-[44px] px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-sm cursor-pointer"
            >
              Guardar Pessoa
            </button>
          </div>
        </form>
      </Modal>

      {/* Person-Scoped Movement Modal */}
      {movPerson && (
        <Modal
          isOpen={!!movPerson}
          onClose={() => setMovPerson(null)}
          title={`Movimento: ${movPerson.name}`}
          subtitle="Operação registada exclusivamente na conta e histórico desta pessoa"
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
                  Conta da Pessoa
                </label>
                <div className="min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-bold text-slate-900 dark:text-white flex items-center">
                  {movPerson.name}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Tipo *
                </label>
                <select
                  value={movType}
                  onChange={(e) => {
                    setMovType(e.target.value as ThirdPartyMovementType);
                    setMovError(null);
                  }}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-800"
                >
                  <option value="receipt">Recebimento / Entrada para Guarda</option>
                  <option value="return">Devolução ao Dono</option>
                  <option value="withdrawal">Levantamento pelo Dono</option>
                  <option value="authorized_use">Uso Temporário Autorizado</option>
                  <option value="authorized_return">Reposição de Uso Autorizado</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Valor (Kz) *
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  required
                  value={movAmount}
                  onChange={(e) => {
                    setMovAmount(Number(e.target.value));
                    setMovError(null);
                  }}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white bg-white dark:bg-slate-800 tabular-nums"
                />
                <span className="text-[11px] text-slate-400">{formatKwanza(movAmount)}</span>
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Responsável *
                </label>
                <input
                  type="text"
                  required
                  value={movResponsible}
                  onChange={(e) => setMovResponsible(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Motivo *
                </label>
                <input
                  type="text"
                  required
                  value={movReason}
                  onChange={(e) => setMovReason(e.target.value)}
                  placeholder="Ex: Guarda de valor para viagem..."
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-800"
                />
              </div>
            </div>

            {state.accounts.length > 0 && (
              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  <Landmark className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>
                    {movType === 'receipt' || movType === 'authorized_return'
                      ? 'Conta / Banco Onde Entra *'
                      : 'Conta / Banco de Onde Sai *'}
                  </span>
                </label>
                <select
                  value={movAccountId}
                  onChange={(e) => setMovAccountId(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="">Sem conta associada (Apenas registo global)</option>
                  {state.accounts.map((acc) => {
                    const isOutflow =
                      movType === 'withdrawal' ||
                      movType === 'return' ||
                      movType === 'authorized_use';
                    const accBal = isOutflow
                      ? getPersonBalanceInAccount(acc.id, movPerson.id, state.ledger)
                      : null;
                    return (
                      <option key={acc.id} value={acc.id}>
                        {acc.name}
                        {accBal !== null ? ` — Saldo: ${formatKwanza(accBal)}` : ''}
                      </option>
                    );
                  })}
                </select>
              </div>
            )}

            {movType === 'authorized_use' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Registo da Autorização *
                </label>
                <input
                  type="text"
                  required
                  value={movAuthNote}
                  onChange={(e) => setMovAuthNote(e.target.value)}
                  placeholder="Ex: Autorizou por telefone em 25/11..."
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-800"
                />
              </div>
            )}

            <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setMovPerson(null)}
                className="min-h-[44px] px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-sm cursor-pointer"
              >
                Confirmar
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Delete Person Account Confirm */}
      {personToDelete && (
        <ConfirmDialog
          isOpen={!!personToDelete}
          onClose={() => setPersonToDelete(null)}
          onConfirm={() => {
            if (personToDelete) {
              const res = deleteThirdPartyPerson(personToDelete.id);
              if (!res.success && res.error) {
                setActionError(res.error);
              }
              setPersonToDelete(null);
            }
          }}
          title="Eliminar Conta de Terceiro"
          message={`Tem a certeza que deseja eliminar a conta de "${personToDelete.name}"? Todos os movimentos de custódia desta pessoa serão estornados nos respectivos bancos e removidos do registo.`}
          confirmText="Eliminar Conta"
          isDestructive={true}
        />
      )}

      {/* Reversal Modal */}
      {reversalTarget && (
        <Modal
          isOpen={!!reversalTarget}
          onClose={() => setReversalTarget(null)}
          title="Estornar Movimento de Terceiro"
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
