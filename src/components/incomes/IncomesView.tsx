import React, { useState } from 'react';
import { Plus, Wallet, Edit2, Trash2, Landmark } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { ExecutionStatus, Income, IncomeType } from '../../types/finance';
import {
  EXECUTION_STATUS_LABELS,
  formatKwanza,
  formatMonthYear,
  INCOME_FREQUENCY_LABELS,
  INCOME_TYPE_LABELS,
} from '../../utils/formatters';
import { isIncomeActiveInMonth } from '../../utils/calculations';
import { Modal } from '../common/Modal';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { PartialPaymentModal } from '../common/PartialPaymentModal';

export const IncomesView: React.FC = () => {
  const {
    state,
    selectedMonth,
    addIncome,
    updateIncome,
    deleteIncome,
    setIncomeExecution,
  } = useFinance();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingIncome, setEditingIncome] = useState<Income | null>(null);
  const [deletingIncome, setDeletingIncome] = useState<Income | null>(null);
  const [partialIncome, setPartialIncome] = useState<Income | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [amount, setAmount] = useState<number>(350000);
  const [type, setType] = useState<IncomeType>('salary_main');
  const [frequency, setFrequency] = useState<'monthly' | 'one_time' | 'annual'>('monthly');
  const [startMonth, setStartMonth] = useState(selectedMonth);
  const [endMonth, setEndMonth] = useState('');
  const [accountId, setAccountId] = useState('');
  const [notes, setNotes] = useState('');
  const [active, setActive] = useState(true);
  const [alreadyReceived, setAlreadyReceived] = useState(true);

  const openAddModal = () => {
    setEditingIncome(null);
    setName('');
    setAmount(350000);
    setType('salary_main');
    setFrequency('monthly');
    setStartMonth(selectedMonth);
    setEndMonth('');
    setAccountId(state.accounts[0]?.id || '');
    setNotes('');
    setActive(true);
    setAlreadyReceived(true);
    setIsModalOpen(true);
  };

  const openEditModal = (inc: Income) => {
    const exec = inc.monthExecutions?.[selectedMonth];
    setEditingIncome(inc);
    setName(inc.name);
    setAmount(inc.amount);
    setType(inc.type);
    setFrequency(inc.frequency);
    setStartMonth(inc.startMonth);
    setEndMonth(inc.endMonth || '');
    setAccountId(inc.accountId || '');
    setNotes(inc.notes || '');
    setActive(inc.active);
    setAlreadyReceived(exec?.status === 'realizada' || exec?.status === 'parcial');
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || amount <= 0) return;

    const payload = {
      name: name.trim(),
      amount,
      type,
      frequency,
      startMonth,
      endMonth: endMonth.trim() ? endMonth.trim() : undefined,
      isRecurring: frequency === 'monthly',
      accountId: accountId || undefined,
      notes: notes.trim() || undefined,
      active,
    };

    if (editingIncome) {
      const currentExec = editingIncome.monthExecutions?.[selectedMonth];
      const wasReceived =
        currentExec?.status === 'realizada' || currentExec?.status === 'parcial';
      updateIncome(
        editingIncome.id,
        payload,
        alreadyReceived !== wasReceived
          ? {
              execStatus: alreadyReceived ? 'realizada' : 'prevista',
              realizedAmount: alreadyReceived ? amount : 0,
            }
          : undefined
      );
    } else {
      addIncome(payload, { alreadyReceived });
    }

    setIsModalOpen(false);
  };

  // Uses central audited engine (fixes annual frequency bug!)
  const activeInSelectedMonth = state.incomes.filter((inc) =>
    isIncomeActiveInMonth(inc, selectedMonth)
  );

  const totalCurrentIncome = activeInSelectedMonth.reduce((sum, inc) => sum + inc.amount, 0);

  return (
    <div className="space-y-6">
      {/* Top Banner / Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600">
              <Wallet className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">Gestão de Rendimentos</h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Defina salários mensais, rendimentos pontuais ou anuais e confirme o recebimento real em caixa
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right sm:border-r border-slate-200 dark:border-slate-700 sm:pr-4">
            <span className="text-[11px] text-slate-500 block">Total Previsto em {selectedMonth}</span>
            <span className="text-lg font-extrabold text-emerald-600">
              {formatKwanza(totalCurrentIncome)}
            </span>
          </div>

          <button
            onClick={openAddModal}
            className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold shadow-xs transition active:scale-95 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Adicionar Rendimento</span>
          </button>
        </div>
      </div>

      {/* Incomes List */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/30">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Fontes de Rendimento Cadastradas ({state.incomes.length})
          </h3>
          <span className="text-xs text-slate-500">
            {activeInSelectedMonth.length} activo(s) em {formatMonthYear(selectedMonth)}
          </span>
        </div>

        {state.incomes.length === 0 ? (
          <div className="p-12 text-center text-slate-500">
            <Wallet className="w-12 h-12 mx-auto text-slate-300 mb-3" />
            <p className="font-semibold text-slate-700">Nenhum rendimento cadastrado</p>
            <p className="text-xs mt-1">Comece por cadastrar o seu salário mensal principal.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {state.incomes.map((inc) => {
              const isActiveThisMonth = isIncomeActiveInMonth(inc, selectedMonth);
              const exec = inc.monthExecutions?.[selectedMonth];
              const execStatus: ExecutionStatus = exec?.status || 'prevista';
              const statusConfig = EXECUTION_STATUS_LABELS[execStatus];

              return (
                <div
                  key={inc.id}
                  className={`p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition hover:bg-slate-50/80 dark:hover:bg-slate-800/40 ${
                    !isActiveThisMonth ? 'opacity-55 bg-slate-50/30 dark:bg-slate-800/20' : ''
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h4 className="text-base font-bold text-slate-900 dark:text-white">{inc.name}</h4>
                      <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                        {INCOME_TYPE_LABELS[inc.type]}
                      </span>
                      <span
                        className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                          inc.frequency === 'one_time'
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : inc.frequency === 'annual'
                            ? 'bg-purple-50 text-purple-700 border-purple-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {INCOME_FREQUENCY_LABELS[inc.frequency]}
                      </span>
                      {(() => {
                        const acc = state.accounts.find((a) => a.id === inc.accountId);
                        return acc ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                            <Landmark className="w-3 h-3 text-blue-600" />
                            {acc.name}
                          </span>
                        ) : null;
                      })()}
                      {!isActiveThisMonth && (
                        <span className="text-[10px] text-slate-500 italic">
                          (Não aplicável em {selectedMonth})
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                      <span>
                        Início: <strong>{inc.startMonth}</strong>
                      </span>
                      {inc.endMonth && (
                        <span>
                          Término: <strong>{inc.endMonth}</strong>
                        </span>
                      )}
                      {inc.notes && <span className="truncate max-w-xs">{inc.notes}</span>}
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between lg:justify-end gap-4">
                    {isActiveThisMonth && (
                      <div className="space-y-1">
                        <label className="block text-[10px] font-bold text-slate-400 uppercase">
                          Recebimento em {selectedMonth}
                        </label>
                        <select
                          value={execStatus}
                          onChange={(e) => {
                            const newStatus = e.target.value as ExecutionStatus;
                            if (newStatus === 'parcial') {
                              setPartialIncome(inc);
                              return;
                            }
                            setIncomeExecution(inc.id, selectedMonth, newStatus);
                          }}
                          className={`px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${statusConfig.color}`}
                        >
                          <option value="prevista">Previsto (Não recebido)</option>
                          <option value="realizada">Recebido (Realizado)</option>
                          <option value="parcial">Recebido parcialmente</option>
                          <option value="nao_realizada">Não recebido</option>
                        </select>
                      </div>
                    )}

                    <div className="text-right min-w-[120px]">
                      <span className="text-lg font-black text-slate-900 dark:text-white block">
                        {formatKwanza(inc.amount)}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {execStatus === 'realizada'
                          ? 'Confirmado em caixa'
                          : execStatus === 'parcial'
                          ? `Recebido: ${formatKwanza(exec?.realizedAmount || 0)}`
                          : inc.frequency === 'annual'
                          ? 'a cada 12 meses'
                          : inc.frequency === 'monthly'
                          ? 'por mês'
                          : 'valor único'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 border-l border-slate-200 dark:border-slate-700 pl-3">
                      <button
                        onClick={() => openEditModal(inc)}
                        className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition cursor-pointer"
                        title="Editar"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setDeletingIncome(inc)}
                        className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition cursor-pointer"
                        title="Eliminar rendimento"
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
      </div>

      {/* Modal Add / Edit Income */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingIncome ? 'Editar Rendimento' : 'Novo Rendimento'}
        subtitle="Registe o salário principal, bónus anuais ou rendimentos pontuais"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nome do Rendimento *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Salário Principal, Subsídio de Férias Anual..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Valor em Kwanzas (Kz) *
              </label>
              <input
                type="number"
                min="1"
                step="1"
                required
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold tabular-nums"
              />
              <span className="text-[11px] text-slate-400 mt-1 block">
                Visualização: {formatKwanza(amount)}
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tipo de Rendimento *
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as IncomeType)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              >
                <option value="salary_main">Salário principal</option>
                <option value="salary_extra">Salário extraordinário</option>
                <option value="allowance">Subsídio</option>
                <option value="bonus">Bónus</option>
                <option value="side_job">Trabalho adicional</option>
                <option value="other">Outros rendimentos</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Frequência *</label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as 'monthly' | 'one_time' | 'annual')}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              >
                <option value="monthly">Mensal (Recorrente)</option>
                <option value="one_time">Pontual (Mês único)</option>
                <option value="annual">Anual (A cada 12 meses)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Mês de Início *</label>
              <input
                type="month"
                required
                value={startMonth}
                onChange={(e) => setStartMonth(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Mês de Término (Opcional)
              </label>
              <input
                type="month"
                value={endMonth}
                onChange={(e) => setEndMonth(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          {state.accounts.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Conta / Banco de Entrada (Onde o rendimento entra)
              </label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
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

          <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 cursor-pointer">
            <input
              type="checkbox"
              checked={alreadyReceived}
              onChange={(e) => setAlreadyReceived(e.target.checked)}
              className="mt-0.5 accent-emerald-600"
            />
            <div>
              <span className="text-xs font-bold text-emerald-950 block">
                Já foi recebido / Creditar imediatamente no banco seleccionado
              </span>
              <span className="text-[11px] text-emerald-700">
                Quando marcado, o valor entra logo no saldo do banco ({accountId ? state.accounts.find((a) => a.id === accountId)?.name || 'seleccionado' : 'sem banco'}) em {frequency === 'one_time' ? startMonth : selectedMonth}. Desmarque se for apenas uma previsão futura.
              </span>
            </div>
          </label>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Observações</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Notas adicionais sobre o rendimento..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-sm shadow-xs"
            >
              {editingIncome ? 'Guardar Alterações' : 'Criar Rendimento'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={!!deletingIncome}
        onClose={() => setDeletingIncome(null)}
        onConfirm={() => {
          if (deletingIncome) {
            deleteIncome(deletingIncome.id);
            setDeletingIncome(null);
          }
        }}
        title="Eliminar Rendimento"
        message={`Tem a certeza que deseja eliminar o rendimento "${deletingIncome?.name}" (${
          deletingIncome ? formatKwanza(deletingIncome.amount) : ''
        })?`}
        confirmText="Eliminar Rendimento"
        isDestructive={true}
      />

      {partialIncome && (
        <PartialPaymentModal
          isOpen={!!partialIncome}
          onClose={() => setPartialIncome(null)}
          itemName={partialIncome.name}
          itemTypeLabel="Rendimento Recebido"
          plannedAmount={partialIncome.amount}
          initialRealizedAmount={partialIncome.monthExecutions?.[selectedMonth]?.realizedAmount}
          initialAccountId={partialIncome.accountId}
          showAccountSelect={true}
          onConfirm={(realizedAmount, selectedAccId) => {
            setIncomeExecution(partialIncome.id, selectedMonth, 'parcial', realizedAmount, selectedAccId);
            setPartialIncome(null);
          }}
        />
      )}
    </div>
  );
};
