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
  ShieldCheck,
  Copy,
  Check,
  Trash2,
  ClipboardPaste,
  FileText,
  X,
  HardDrive,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { Priority } from '../../types/finance';
import {
  formatKwanza,
  formatMonthYear,
  EXPENSE_CATEGORY_LABELS,
} from '../../utils/formatters';
import {
  AutoBackupReason,
  AutoBackupSnapshot,
  AutoBackupSummary,
  exportLedgerToCSV,
  ExportResult,
  exportSimulationToCSV,
} from '../../services/storage';
import { ConfirmDialog } from '../common/ConfirmDialog';

const REASON_LABELS: Record<AutoBackupReason, { label: string; badgeClass: string }> = {
  auto_daily: {
    label: 'Automático Diário',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900',
  },
  auto_periodic: {
    label: 'Automático',
    badgeClass:
      'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-900',
  },
  manual: {
    label: 'Manual',
    badgeClass:
      'bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-900',
  },
  pre_restore: {
    label: 'Pré-Restauração',
    badgeClass:
      'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-900',
  },
  pre_reset: {
    label: 'Pré-Reposição',
    badgeClass:
      'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-900',
  },
};

function formatDateTimePt(iso: string): string {
  try {
    return new Date(iso).toLocaleString('pt-PT', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

function formatSummaryText(summary?: AutoBackupSummary): string {
  if (!summary) return '';
  return `${summary.accountsCount} contas · ${summary.incomesCount} rendimentos · ${summary.expensesCount} despesas · ${summary.goalsCount} metas · ${summary.subAccountsCount} subcontas · ${summary.ledgerCount} movimentos`;
}

export const ReportsView: React.FC = () => {
  const {
    state,
    simulatedYear,
    autoBackups,
    autoBackupEnabled,
    toggleAutoBackupEnabled,
    createManualAutoBackup,
    restoreAutoBackup,
    deleteAutoBackup,
    exportAutoBackup,
    exportBackup,
    importBackup,
    resetToDefaults,
    enablePin,
    disablePin,
    setEssentialCriteria,
  } = useFinance();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [statusBanner, setStatusBanner] = useState<{
    ok: boolean;
    msg: string;
    detail?: string;
    exportResult?: ExportResult;
  } | null>(null);

  const [isExporting, setIsExporting] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [confirmRestoreSnap, setConfirmRestoreSnap] = useState<AutoBackupSnapshot | null>(null);
  const [confirmDeleteSnap, setConfirmDeleteSnap] = useState<AutoBackupSnapshot | null>(null);

  // Preview / Copy exported content modal
  const [previewExport, setPreviewExport] = useState<ExportResult | null>(null);
  const [copiedPreview, setCopiedPreview] = useState(false);

  // Paste JSON restore modal
  const [pasteModalOpen, setPasteModalOpen] = useState(false);
  const [pastedJson, setPastedJson] = useState('');
  const [pasteError, setPasteError] = useState<string | null>(null);

  // PIN management state
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinMsg, setPinMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const showExportFeedback = (res: ExportResult) => {
    if (res.success) {
      const locationNote = res.savedLocation
        ? `Guardado em ${res.savedLocation} e preparado para partilha.`
        : res.method === 'native_share'
        ? `Ficheiro ${res.filename} pronto no menu de partilha do telemóvel.`
        : `Transferência iniciada: ${res.filename}`;
      setStatusBanner({
        ok: true,
        msg: locationNote,
        detail: 'Se o ficheiro não abrir automaticamente no dispositivo, toque em "Ver / Copiar".',
        exportResult: res,
      });
    } else {
      setStatusBanner({
        ok: false,
        msg: res.error || 'Não foi possível transferir o ficheiro directamente.',
        detail: 'Pode copiar o conteúdo manualmente através do botão "Ver / Copiar".',
        exportResult: res,
      });
      setPreviewExport(res);
    }
  };

  const handleExportSimulationCsv = async () => {
    setIsExporting(true);
    try {
      const res = await exportSimulationToCSV(simulatedYear);
      showExportFeedback(res);
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportLedgerCsv = async () => {
    setIsExporting(true);
    try {
      const res = await exportLedgerToCSV(state.ledger || []);
      showExportFeedback(res);
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportBackupJson = async () => {
    setIsExporting(true);
    try {
      const res = await exportBackup();
      showExportFeedback(res);
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportAutoSnapshot = async (snapshotId: string) => {
    setIsExporting(true);
    try {
      const res = await exportAutoBackup(snapshotId);
      if (res) showExportFeedback(res);
    } finally {
      setIsExporting(false);
    }
  };

  const handleManualSnapshot = async () => {
    const snap = await createManualAutoBackup();
    if (snap) {
      setStatusBanner({
        ok: true,
        msg: 'Snapshot guardado localmente com sucesso!',
        detail: formatSummaryText(snap.summary),
      });
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = String(event.target?.result || '');
      const result = importBackup(content);
      if (result.success) {
        setStatusBanner({
          ok: true,
          msg: 'Backup restaurado e validado com sucesso!',
          detail: `${formatSummaryText(result.summary)}. Foi guardado um snapshot automático dos dados anteriores antes da restauração.`,
        });
      } else {
        setStatusBanner({
          ok: false,
          msg: result.error || 'Erro: ficheiro de cópia de segurança inválido.',
        });
      }
    };
    reader.onerror = () => {
      setStatusBanner({
        ok: false,
        msg: 'Não foi possível ler o ficheiro seleccionado no dispositivo.',
      });
    };
    reader.readAsText(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handlePasteRestoreSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = importBackup(pastedJson);
    if (!res.success) {
      setPasteError(res.error || 'Conteúdo JSON inválido.');
      return;
    }
    setPasteError(null);
    setPastedJson('');
    setPasteModalOpen(false);
    setStatusBanner({
      ok: true,
      msg: 'Backup restaurado a partir do texto JSON!',
      detail: `${formatSummaryText(res.summary)}. Snapshot de segurança anterior preservado.`,
    });
  };

  const handleCopyPreview = async () => {
    if (!previewExport) return;
    try {
      await navigator.clipboard.writeText(previewExport.content);
      setCopiedPreview(true);
      setTimeout(() => setCopiedPreview(false), 2500);
    } catch {
      // ignore clipboard errors
    }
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

  const withdrawnGoals = state.goals.filter((g) => g.status === 'withdrawn');
  const completedGoals = state.goals.filter(
    (g) => g.status === 'completed' || (g.status !== 'withdrawn' && g.targetAmount > 0 && g.currentAmount >= g.targetAmount)
  );
  const inProgressGoals = state.goals.filter(
    (g) => g.status !== 'completed' && g.status !== 'withdrawn' && g.currentAmount < g.targetAmount
  );
  const totalDebts = state.debts.reduce((sum, d) => sum + d.totalAmount, 0);
  const latestAutoBackup = autoBackups[0];

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col gap-4 bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 shrink-0">
                <History className="w-5 h-5" />
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                Relatórios, Backup & Segurança
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
              Backup automático local, exportação CSV/JSON compatível com Android e Web, e restauro com verificação de integridade
            </p>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full lg:w-auto">
            <button
              type="button"
              disabled={isExporting}
              onClick={handleExportSimulationCsv}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[44px] bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-xl text-xs font-semibold shadow-xs transition cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span className="truncate">CSV Planeamento</span>
            </button>

            <button
              type="button"
              disabled={isExporting}
              onClick={handleExportLedgerCsv}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[44px] bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white rounded-xl text-xs font-semibold shadow-xs transition cursor-pointer"
            >
              <FileText className="w-4 h-4 shrink-0" />
              <span className="truncate">CSV Movimentações</span>
            </button>

            <button
              type="button"
              disabled={isExporting}
              onClick={handleExportBackupJson}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[44px] bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-60 text-white rounded-xl text-xs font-semibold shadow-xs transition cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span className="truncate">Backup (JSON)</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[44px] border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold transition cursor-pointer"
            >
              <Upload className="w-4 h-4 shrink-0" />
              <span className="truncate">Carregar Ficheiro</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setPasteError(null);
                setPasteModalOpen(true);
              }}
              className="col-span-2 sm:col-span-1 flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[44px] border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/30 hover:bg-blue-100 dark:hover:bg-blue-950/60 text-blue-700 dark:text-blue-300 rounded-xl text-xs font-semibold transition cursor-pointer"
            >
              <ClipboardPaste className="w-4 h-4 shrink-0" />
              <span>Colar JSON</span>
            </button>

            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept=".json,application/json,text/plain,*/*"
              className="hidden"
            />
          </div>
        </div>
      </div>

      {statusBanner && (
        <div
          className={`p-3.5 sm:p-4 rounded-2xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            statusBanner.ok
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300'
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            {statusBanner.ok ? (
              <CheckCircle className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <div className="space-y-0.5 min-w-0">
              <p className="font-bold">{statusBanner.msg}</p>
              {statusBanner.detail && (
                <p className="text-[11px] opacity-90 leading-relaxed">{statusBanner.detail}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {statusBanner.exportResult && (
              <button
                type="button"
                onClick={() => {
                  setCopiedPreview(false);
                  setPreviewExport(statusBanner.exportResult!);
                }}
                className="px-3 py-1.5 rounded-xl bg-white/90 dark:bg-slate-800 border border-current/20 font-bold text-[11px] cursor-pointer hover:opacity-90"
              >
                Ver / Copiar
              </button>
            )}
            <button
              type="button"
              onClick={() => setStatusBanner(null)}
              aria-label="Fechar aviso"
              className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Automatic Rolling Backups Card */}
      <div className="bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Backup Automático Local
              </h3>
              <span
                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                  autoBackupEnabled
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                {autoBackupEnabled ? 'Activo' : 'Desactivado'}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Guarda cópias automáticas no dispositivo (até 10 snapshots) sempre que faz alterações e antes de qualquer restauro.
              {latestAutoBackup && (
                <span className="block sm:inline sm:ml-1.5 font-semibold text-slate-700 dark:text-slate-300">
                  Último backup: {formatDateTimePt(latestAutoBackup.createdAt)}
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => toggleAutoBackupEnabled(!autoBackupEnabled)}
              className="px-3 py-2 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              {autoBackupEnabled ? 'Pausar Automático' : 'Activar Automático'}
            </button>
            <button
              type="button"
              onClick={handleManualSnapshot}
              className="flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition cursor-pointer"
            >
              <HardDrive className="w-3.5 h-3.5 shrink-0" />
              <span>Guardar Snapshot Agora</span>
            </button>
          </div>
        </div>

        {autoBackups.length === 0 ? (
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-500 dark:text-slate-400">
            Ainda não existem snapshots guardados. Clique em "Guardar Snapshot Agora" ou faça uma alteração para criar o primeiro backup automático.
          </div>
        ) : (
          <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
            {autoBackups.map((snap) => {
              const reasonInfo = REASON_LABELS[snap.reason] || REASON_LABELS.auto_periodic;
              const sizeKb = (snap.sizeBytes / 1024).toFixed(1);
              return (
                <div
                  key={snap.id}
                  className="p-3 sm:p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                        {formatDateTimePt(snap.createdAt)}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${reasonInfo.badgeClass}`}
                      >
                        {reasonInfo.label}
                      </span>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {sizeKb} KB · #{snap.checksum}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate sm:whitespace-normal">
                      {formatSummaryText(snap.summary)}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfirmRestoreSnap(snap)}
                      className="px-3 py-2 min-h-[36px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition cursor-pointer"
                    >
                      Restaurar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportAutoSnapshot(snap.id)}
                      title="Exportar / Partilhar este backup"
                      className="p-2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteSnap(snap)}
                      title="Eliminar snapshot"
                      className="p-2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border border-red-200 dark:border-red-900/50 bg-white dark:bg-slate-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Security (PIN) & Essential Expense Criteria */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        {/* PIN Security Card */}
        <div className="bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Lock className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Protecção Offline por PIN
              </h3>
            </div>
            <span
              className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border shrink-0 ${
                state.security?.pinEnabled
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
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
                pinMsg.ok
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                  : 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
              }`}
            >
              {pinMsg.text}
            </div>
          )}

          <form onSubmit={handlePinSubmit} className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="password"
                inputMode="numeric"
                pattern="\d{4,6}"
                maxLength={6}
                required
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                placeholder="Novo PIN (4-6 dígitos)"
                className="px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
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
                className="px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              {state.security?.pinEnabled ? (
                <button
                  type="button"
                  onClick={disablePin}
                  className="flex items-center gap-1.5 px-3 py-2.5 min-h-[42px] text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-xl font-semibold cursor-pointer"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>Desactivar PIN</span>
                </button>
              ) : (
                <span />
              )}

              <button
                type="submit"
                className="px-4 py-2.5 min-h-[42px] bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold cursor-pointer"
              >
                {state.security?.pinEnabled ? 'Alterar PIN' : 'Activar PIN'}
              </button>
            </div>
          </form>
        </div>

        {/* Configurable Essential Expenses Criteria */}
        <div className="bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-5 h-5 text-teal-600 dark:text-teal-400 shrink-0" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Critério de Despesas Essenciais
            </h3>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            Configure quais despesas entram no cálculo da meta do Fundo de Emergência:
          </p>

          <div className="space-y-3 text-xs">
            <label className="flex items-center gap-2.5 min-h-[36px] cursor-pointer">
              <input
                type="checkbox"
                checked={state.essentialCriteria.includeFixed}
                onChange={(e) =>
                  setEssentialCriteria({
                    ...state.essentialCriteria,
                    includeFixed: e.target.checked,
                  })
                }
                className="accent-teal-600 w-4 h-4 shrink-0"
              />
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Incluir todas as despesas fixas recorrentes
              </span>
            </label>

            <div>
              <span className="block font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Prioridades consideradas essenciais:
              </span>
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
                {(['essential', 'high', 'medium', 'low'] as Priority[]).map((p) => {
                  const active = state.essentialCriteria.priorities.includes(p);
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => toggleEssentialPriority(p)}
                      className={`px-3 py-2 min-h-[40px] rounded-xl border font-semibold cursor-pointer transition ${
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
      <div className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
        <div className="px-4 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Distribuição por Categoria de Despesa
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">Valores mensais comprometidos por área</p>
          </div>
          <span className="text-xs font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
            Total: {formatKwanza(totalExpensesAll)}
          </span>
        </div>

        <div className="p-4 sm:p-6 space-y-4">
          {Array.from(categorySummary.entries()).map(([catKey, data]) => {
            const label =
              EXPENSE_CATEGORY_LABELS[catKey as keyof typeof EXPENSE_CATEGORY_LABELS] || catKey;
            const pct = totalExpensesAll > 0 ? (data.planned / totalExpensesAll) * 100 : 0;
            return (
              <div key={catKey} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-800 dark:text-slate-200 truncate">
                    {label}{' '}
                    <span className="text-slate-400 font-normal">({data.count})</span>
                  </span>
                  <span className="font-extrabold text-slate-900 dark:text-white tabular-nums shrink-0">
                    {formatKwanza(data.planned)}{' '}
                    <span className="text-slate-500 dark:text-slate-400 font-semibold">({pct.toFixed(1)}%)</span>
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
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
        <div className="bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center gap-2 mb-4">
            <Target className="w-5 h-5 text-purple-600 dark:text-purple-400 shrink-0" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Estado das Metas Financeiras
            </h3>
          </div>

          <div className="space-y-3 text-xs">
            <div className="p-3.5 sm:p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50">
              <span className="font-bold text-emerald-900 dark:text-emerald-200 block">
                Metas Alcançadas ({completedGoals.length})
              </span>
              <div className="mt-2 space-y-1">
                {completedGoals.map((g) => (
                  <p key={g.id} className="text-emerald-800 dark:text-emerald-300 tabular-nums">
                    ✓ <strong>{g.name}</strong> — {formatKwanza(g.currentAmount)} / {formatKwanza(g.targetAmount)}
                  </p>
                ))}
                {completedGoals.length === 0 && (
                  <p className="text-emerald-700 dark:text-emerald-400 italic">
                    Nenhuma meta alcançada aguardando levantamento.
                  </p>
                )}
              </div>
            </div>

            {withdrawnGoals.length > 0 && (
              <div className="p-3.5 sm:p-4 rounded-2xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900/50">
                <span className="font-bold text-indigo-900 dark:text-indigo-200 block">
                  Metas Levantadas / Encerradas ({withdrawnGoals.length})
                </span>
                <div className="mt-2 space-y-1">
                  {withdrawnGoals.map((g) => (
                    <p key={g.id} className="text-indigo-800 dark:text-indigo-300 tabular-nums">
                      ✓ <strong>{g.name}</strong> — Conquistada e levantada ({formatKwanza(g.withdrawnAmount || g.targetAmount)})
                    </p>
                  ))}
                </div>
              </div>
            )}

            <div className="p-3.5 sm:p-4 rounded-2xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/50">
              <span className="font-bold text-blue-900 dark:text-blue-200 block">
                Metas em Andamento ou Planeadas ({inProgressGoals.length})
              </span>
              <div className="mt-2 space-y-1.5">
                {inProgressGoals.map((g) => (
                  <div key={g.id} className="flex justify-between items-center gap-2 text-blue-900 dark:text-blue-200">
                    <span className="truncate">
                      • {g.name} ({g.startMonth})
                    </span>
                    <span className="font-bold tabular-nums shrink-0">
                      {formatKwanza(g.currentAmount)} / {formatKwanza(g.targetAmount)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center gap-2 mb-4">
            <CreditCard className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Amortização de Dívidas
            </h3>
          </div>

          <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs space-y-3">
            <div className="flex justify-between items-center gap-2">
              <span className="text-slate-500 dark:text-slate-400">Valor Inicial das Dívidas:</span>
              <span className="text-base font-black text-slate-900 dark:text-white tabular-nums">
                {formatKwanza(totalDebts)}
              </span>
            </div>

            {state.debts.map((d) => (
              <div
                key={d.id}
                className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1"
              >
                <div className="flex justify-between gap-2 font-bold text-slate-900 dark:text-white">
                  <span className="truncate">{d.name}</span>
                  <span className="text-red-600 dark:text-red-400 tabular-nums shrink-0">{formatKwanza(d.remainingAmount)}</span>
                </div>
                <p className="text-slate-500 dark:text-slate-400 text-[11px] tabular-nums">
                  Pagamento programado: {formatKwanza(d.monthlyPayment)}/mês • Início:{' '}
                  {formatMonthYear(d.startMonth)}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Reset Zone using ConfirmDialog instead of window.confirm */}
      <div className="p-4 sm:p-6 rounded-2xl sm:rounded-3xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h4 className="text-sm font-bold text-slate-900 dark:text-white">Repor Dados Iniciais</h4>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Restaura as configurações de fábrica sugeridas. Faça um backup antes de repor.
          </p>
        </div>

        <button
          onClick={() => setConfirmResetOpen(true)}
          className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/40 text-red-600 dark:text-red-400 rounded-xl text-xs font-semibold transition cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5 shrink-0" />
          <span>Repor Dados Originais</span>
        </button>
      </div>

      <ConfirmDialog
        isOpen={confirmResetOpen}
        onClose={() => setConfirmResetOpen(false)}
        onConfirm={() => {
          resetToDefaults();
          setConfirmResetOpen(false);
          setStatusBanner({
            ok: true,
            msg: 'Dados padrão repostos. Um snapshot dos dados anteriores foi guardado em Backup Automático.',
          });
        }}
        title="Repor Dados Originais"
        message="Tem a certeza que deseja repor todos os dados para os valores padrão de fábrica? Um snapshot automático de segurança será guardado antes da reposição."
        confirmText="Repor Tudo"
        cancelText="Cancelar"
        isDestructive={true}
      />

      <ConfirmDialog
        isOpen={Boolean(confirmRestoreSnap)}
        onClose={() => setConfirmRestoreSnap(null)}
        onConfirm={() => {
          if (!confirmRestoreSnap) return;
          const res = restoreAutoBackup(confirmRestoreSnap.id);
          setConfirmRestoreSnap(null);
          if (res.success) {
            setStatusBanner({
              ok: true,
              msg: `Snapshot de ${formatDateTimePt(confirmRestoreSnap.createdAt)} restaurado com sucesso!`,
              detail: `${formatSummaryText(res.summary)}. Os dados anteriores foram guardados num novo snapshot Pré-Restauração.`,
            });
          } else {
            setStatusBanner({
              ok: false,
              msg: res.error || 'Erro ao restaurar snapshot.',
            });
          }
        }}
        title="Restaurar Backup Automático"
        message={
          confirmRestoreSnap
            ? `Deseja restaurar a cópia guardada em ${formatDateTimePt(
                confirmRestoreSnap.createdAt
              )} (${formatSummaryText(
                confirmRestoreSnap.summary
              )})? Os dados actuais serão preservados num snapshot de segurança antes da substituição.`
            : ''
        }
        confirmText="Restaurar Snapshot"
        cancelText="Cancelar"
      />

      <ConfirmDialog
        isOpen={Boolean(confirmDeleteSnap)}
        onClose={() => setConfirmDeleteSnap(null)}
        onConfirm={() => {
          if (!confirmDeleteSnap) return;
          void deleteAutoBackup(confirmDeleteSnap.id);
          setConfirmDeleteSnap(null);
        }}
        title="Eliminar Snapshot Automático"
        message={
          confirmDeleteSnap
            ? `Tem a certeza que deseja eliminar o snapshot de ${formatDateTimePt(
                confirmDeleteSnap.createdAt
              )}? Esta acção não altera os seus dados financeiros actuais.`
            : ''
        }
        confirmText="Eliminar Snapshot"
        cancelText="Cancelar"
        isDestructive={true}
      />

      {/* Preview / Copy Exported File Content Modal */}
      {previewExport && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 w-full max-w-2xl rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-4 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                  {previewExport.filename}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Pré-visualização e cópia manual do ficheiro exportado
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyPreview}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                >
                  {copiedPreview ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Copiado!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar Tudo</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewExport(null)}
                  className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-4 sm:p-6 overflow-auto flex-1">
              <textarea
                readOnly
                value={previewExport.content}
                rows={14}
                className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 font-mono text-[11px] leading-relaxed focus:outline-none"
              />
            </div>
          </div>
        </div>
      )}

      {/* Paste JSON Backup Modal */}
      {pasteModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handlePasteRestoreSubmit}
            className="bg-white dark:bg-slate-900 w-full max-w-xl rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
          >
            <div className="px-4 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  Restaurar Backup por Texto JSON
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Cole aqui o conteúdo do seu ficheiro FocoFinance_Backup_*.json
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPasteModalOpen(false)}
                className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-6 space-y-3">
              {pasteError && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs font-semibold text-red-700 dark:text-red-300 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{pasteError}</span>
                </div>
              )}

              <textarea
                required
                value={pastedJson}
                onChange={(e) => setPastedJson(e.target.value)}
                rows={10}
                placeholder='{"app": "FocoFinance", "schemaVersion": 3, ...}'
                className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
              />

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPasteModalOpen(false)}
                  className="px-4 py-2.5 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2.5 min-h-[42px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Validar e Restaurar
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

