import React, { useRef, useState } from 'react';
import {
  History,
  Download,
  Upload,
  RotateCcw,
  FileSpreadsheet,
  CheckCircle,
  CreditCard,
  Target,
  Lock,
  Unlock,
  AlertCircle,
  SlidersHorizontal,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { Priority } from '../../types/finance';
import {
  formatKwanza,
  formatMonthYear,
  EXPENSE_CATEGORY_LABELS,
} from '../../utils/formatters';
import { exportSimulationToCSV } from '../../services/storage';
import { ConfirmDialog } from '../common/ConfirmDialog';

export const ReportsView: React.FC = () => {
  const {
    state,
    simulatedYear,
    exportBackup,
    importBackup,
    resetToDefaults,
    enablePin,
    disablePin,
    setEssentialCriteria,
  } = useFinance();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importStatus, setImportStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  // PIN management state
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinMsg, setPinMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      const result = importBackup(content);
      if (result.success) {
        setImportStatus({ ok: true, msg: 'Dados importados e validados com sucesso!' });
        setTimeout(() => setImportStatus(null), 5000);
      } else {
        setImportStatus({
          ok: false,
          msg: result.error || 'Erro: ficheiro de cópia de segurança inválido.',
        });
        setTimeout(() => setImportStatus(null), 6000);
      }
    };
    reader.readAsText(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPin !== confirmPin) {
      setPinMsg({ ok: false, text: 'Os dois PINs não coincidem.' });
      return;
    }
    const res = await enablePin(newPin);
    if (!res.success) {
      setPinMsg({ ok: false, text: res.error || 'PIN inválido.' });
      return;
    }
    setNewPin('');
    setConfirmPin('');
    setPinMsg({ ok: true, text: 'PIN local activado com sucesso!' });
    setTimeout(() => setPinMsg(null), 4000);
  };

  const toggleEssentialPriority = (p: Priority) => {
    const current = state.essentialCriteria.priorities;
    const updated = current.includes(p) ? current.filter((x) => x !== p) : [...current, p];
    setEssentialCriteria({ ...state.essentialCriteria, priorities: updated });
  };

  // Category breakdown
  const categorySummary = new Map<string, { planned: number; count: number }>();
  state.expenses.forEach((e) => {
    const current = categorySummary.get(e.category) || { planned: 0, count: 0 };
    categorySummary.set(e.category, {
      planned: current.planned + e.amount,
      count: current.count + 1,
    });
  });

  const totalExpensesAll = Array.from(categorySummary.values()).reduce(
    (acc, v) => acc + v.planned,
    0
  );

  const completedGoals = state.goals.filter(
    (g) => g.status === 'completed' || g.currentAmount >= g.targetAmount
  );
  const inProgressGoals = state.goals.filter(
    (g) => g.status !== 'completed' && g.currentAmount < g.targetAmount
  );
  const totalDebts = state.debts.reduce((sum, d) => sum + d.totalAmount, 0);

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600">
              <History className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              Relatórios, Backup & Segurança
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Relatórios consolidados, exportação CSV/JSON com verificação de integridade e bloqueio por PIN offline
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            onClick={() => exportSimulationToCSV(simulatedYear)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-xs transition cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Exportar CSV</span>
          </button>

          <button
            onClick={exportBackup}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-semibold shadow-xs transition cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Backup (JSON)</span>
          </button>

          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold transition cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Restaurar Backup</span>
          </button>

          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept=".json"
            className="hidden"
          />
        </div>
      </div>

      {importStatus && (
        <div
          className={`p-4 rounded-2xl border text-xs font-semibold flex items-center gap-2 ${
            importStatus.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {importStatus.ok ? (
            <CheckCircle className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{importStatus.msg}</span>
        </div>
      )}

      {/* Security (PIN) & Essential Expense Criteria */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* PIN Security Card */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Lock className="w-5 h-5 text-blue-600" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Protecção Offline por PIN
              </h3>
            </div>
            <span
              className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                state.security?.pinEnabled
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-100 text-slate-600 border-slate-200'
              }`}
            >
              {state.security?.pinEnabled ? 'Activo' : 'Desactivado'}
            </span>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            Exige um PIN numérico de 4 a 6 dígitos ao abrir a aplicação no dispositivo (armazenado com hash SHA-256 local).
          </p>

          {pinMsg && (
            <div
              className={`p-3 rounded-xl text-xs font-semibold ${
                pinMsg.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
              }`}
            >
              {pinMsg.text}
            </div>
          )}

          <form onSubmit={handlePinSubmit} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <input
                type="password"
                inputMode="numeric"
                pattern="\d{4,6}"
                maxLength={6}
                required
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                placeholder="Novo PIN (4-6 dígitos)"
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
              <input
                type="password"
                inputMode="numeric"
                pattern="\d{4,6}"
                maxLength={6}
                required
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                placeholder="Confirmar PIN"
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              {state.security?.pinEnabled ? (
                <button
                  type="button"
                  onClick={disablePin}
                  className="flex items-center gap-1.5 px-3 py-2 text-red-600 hover:bg-red-50 rounded-xl font-semibold cursor-pointer"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>Desactivar PIN</span>
                </button>
              ) : (
                <span />
              )}

              <button
                type="submit"
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold cursor-pointer"
              >
                {state.security?.pinEnabled ? 'Alterar PIN' : 'Activar PIN'}
              </button>
            </div>
          </form>
        </div>

        {/* Configurable Essential Expenses Criteria */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-5 h-5 text-teal-600" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Critério de Despesas Essenciais
            </h3>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            Configure quais despesas entram no cálculo da meta do Fundo de Emergência:
          </p>

          <div className="space-y-3 text-xs">
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={state.essentialCriteria.includeFixed}
                onChange={(e) =>
                  setEssentialCriteria({
                    ...state.essentialCriteria,
                    includeFixed: e.target.checked,
                  })
                }
                className="accent-teal-600 w-4 h-4"
              />
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Incluir todas as despesas fixas recorrentes
              </span>
            </label>

            <div>
              <span className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Prioridades consideradas essenciais:
              </span>
              <div className="flex flex-wrap gap-2">
                {(['essential', 'high', 'medium', 'low'] as Priority[]).map((p) => {
                  const active = state.essentialCriteria.priorities.includes(p);
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => toggleEssentialPriority(p)}
                      className={`px-3 py-1 rounded-xl border font-semibold cursor-pointer transition ${
                        active
                          ? 'bg-teal-600 text-white border-teal-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {p === 'essential'
                        ? 'Essencial'
                        : p === 'high'
                        ? 'Alta'
                        : p === 'medium'
                        ? 'Média'
                        : 'Baixa'}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Category Distribution Report */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
        <div className="px-6 py-4.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Distribuição por Categoria de Despesa
            </h3>
            <p className="text-xs text-slate-500">Valores mensais comprometidos por área</p>
          </div>
          <span className="text-xs font-bold text-slate-900 dark:text-white">
            Total: {formatKwanza(totalExpensesAll)}
          </span>
        </div>

        <div className="p-6 space-y-4">
          {Array.from(categorySummary.entries()).map(([catKey, data]) => {
            const label =
              EXPENSE_CATEGORY_LABELS[catKey as keyof typeof EXPENSE_CATEGORY_LABELS] || catKey;
            const pct = totalExpensesAll > 0 ? (data.planned / totalExpensesAll) * 100 : 0;
            return (
              <div key={catKey} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    {label}{' '}
                    <span className="text-slate-400 font-normal">({data.count} despesa(s))</span>
                  </span>
                  <span className="font-extrabold text-slate-900 dark:text-white">
                    {formatKwanza(data.planned)}{' '}
                    <span className="text-slate-500 font-semibold">({pct.toFixed(1)}%)</span>
                  </span>
                </div>
                <div className="w-full bg-slate-100 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden">
                  <div className="h-full bg-blue-600 rounded-full" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Goals & Debts Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center gap-2 mb-4">
            <Target className="w-5 h-5 text-purple-600" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Estado das Metas Financeiras
            </h3>
          </div>

          <div className="space-y-3 text-xs">
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200">
              <span className="font-bold text-emerald-900 block">
                Metas Concluídas ({completedGoals.length})
              </span>
              <div className="mt-2 space-y-1">
                {completedGoals.map((g) => (
                  <p key={g.id} className="text-emerald-800">
                    ✓ <strong>{g.name}</strong> — {formatKwanza(g.targetAmount)}
                  </p>
                ))}
                {completedGoals.length === 0 && (
                  <p className="text-emerald-700 italic">Nenhuma meta concluída ainda.</p>
                )}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-blue-50 border border-blue-200">
              <span className="font-bold text-blue-900 block">
                Metas em Andamento ou Planeadas ({inProgressGoals.length})
              </span>
              <div className="mt-2 space-y-1.5">
                {inProgressGoals.map((g) => (
                  <div key={g.id} className="flex justify-between items-center text-blue-900">
                    <span>
                      • {g.name} (Início: {g.startMonth})
                    </span>
                    <span className="font-bold">
                      {formatKwanza(g.currentAmount)} / {formatKwanza(g.targetAmount)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center gap-2 mb-4">
            <CreditCard className="w-5 h-5 text-red-600" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Amortização de Dívidas
            </h3>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-slate-500">Valor Inicial das Dívidas:</span>
              <span className="text-base font-black text-slate-900 dark:text-white">
                {formatKwanza(totalDebts)}
              </span>
            </div>

            {state.debts.map((d) => (
              <div
                key={d.id}
                className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1"
              >
                <div className="flex justify-between font-bold text-slate-900 dark:text-white">
                  <span>{d.name}</span>
                  <span className="text-red-600">{formatKwanza(d.remainingAmount)}</span>
                </div>
                <p className="text-slate-500 text-[11px]">
                  Pagamento programado: {formatKwanza(d.monthlyPayment)}/mês • Início:{' '}
                  {formatMonthYear(d.startMonth)}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Reset Zone using ConfirmDialog instead of window.confirm */}
      <div className="p-6 rounded-3xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h4 className="text-sm font-bold text-slate-900 dark:text-white">Repor Dados Iniciais</h4>
          <p className="text-xs text-slate-500 mt-0.5">
            Restaura as configurações de fábrica sugeridas. Faça um backup antes de repor.
          </p>
        </div>

        <button
          onClick={() => setConfirmResetOpen(true)}
          className="flex items-center gap-1.5 px-4 py-2 border border-red-200 bg-white hover:bg-red-50 text-red-600 rounded-xl text-xs font-semibold transition cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Repor Dados Originais</span>
        </button>
      </div>

      <ConfirmDialog
        isOpen={confirmResetOpen}
        onClose={() => setConfirmResetOpen(false)}
        onConfirm={() => {
          resetToDefaults();
          setConfirmResetOpen(false);
        }}
        title="Repor Dados Originais"
        message="Tem a certeza que deseja repor todos os dados para os valores padrão de fábrica? Todos os registos actuais serão substituídos."
        confirmText="Repor Tudo"
        cancelText="Cancelar"
        isDestructive={true}
      />
    </div>
  );
};
