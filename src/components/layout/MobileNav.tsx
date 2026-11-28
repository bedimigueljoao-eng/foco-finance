import React from 'react';
import {
  LayoutDashboard,
  Wallet,
  Receipt,
  Target,
  MoreHorizontal,
  X,
  ShieldCheck,
  CalendarCheck2,
  LineChart,
  History,
  CreditCard,
  Users,
  HandCoins,
  Layers,
  Landmark,
} from 'lucide-react';
import appIcon from '../../assets/images/focofinance_app_icon_1795857967584.jpg';
import { NavTab } from './Sidebar';
import { PWAInstallButton } from '../common/PWAInstallButton';

interface MobileNavProps {
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  isOpenDrawer: boolean;
  onOpenDrawer: () => void;
  onCloseDrawer: () => void;
}

export const MobileNav: React.FC<MobileNavProps> = ({
  currentTab,
  onSelectTab,
  isOpenDrawer,
  onOpenDrawer,
  onCloseDrawer,
}) => {
  const primaryTabs: Array<{ id: NavTab; label: string; icon: React.ElementType }> = [
    { id: 'dashboard', label: 'Início', icon: LayoutDashboard },
    { id: 'accounts', label: 'Bancos', icon: Landmark },
    { id: 'subaccounts', label: 'Subcontas', icon: Layers },
    { id: 'expenses', label: 'Despesas', icon: Receipt },
  ];

  const drawerSections: Array<{
    title: string;
    items: Array<{ id: NavTab; label: string; icon: React.ElementType; desc: string }>;
  }> = [
    {
      title: 'Visão & Património',
      items: [
        { id: 'dashboard', label: 'Dashboard Executivo', icon: LayoutDashboard, desc: 'Visão geral separada' },
        { id: 'accounts', label: 'Contas & Bancos', icon: Landmark, desc: 'Bancos, cofres e distribuição' },
        { id: 'subaccounts', label: 'Subcontas (Objetivos)', icon: Layers, desc: 'Passeio, formação e compras' },
      ],
    },
    {
      title: 'Fluxo Mensal & Dívidas',
      items: [
        { id: 'incomes', label: 'Rendimentos', icon: Wallet, desc: 'Salários, extras e anuais' },
        { id: 'expenses', label: 'Despesas', icon: Receipt, desc: 'Fixas, variáveis e execução' },
        { id: 'debts', label: 'Gestão de Dívidas', icon: CreditCard, desc: 'Amortização e vencimentos' },
        { id: 'loans', label: 'Empréstimos', icon: HandCoins, desc: 'Concedidos e recebidos' },
        { id: 'third_parties', label: 'Dinheiro de Terceiros', icon: Users, desc: 'Custódia separada e extractos' },
      ],
    },
    {
      title: 'Reservas & Planeamento',
      items: [
        { id: 'goals', label: 'Metas Financeiras', icon: Target, desc: 'Poupanças e objectivos' },
        { id: 'emergency', label: 'Fundo de Emergência', icon: ShieldCheck, desc: 'Reserva para imprevistos' },
        { id: 'planning', label: 'Planeamento Mensal', icon: CalendarCheck2, desc: 'Orçamento detalhado por mês' },
        { id: 'simulator', label: 'Simulador Financeiro', icon: LineChart, desc: 'Projecção a médio e longo prazo' },
        { id: 'reports', label: 'Relatórios & Segurança', icon: History, desc: 'Backup, PIN e critérios' },
      ],
    },
  ];

  const isMoreActive = !primaryTabs.some((t) => t.id === currentTab);

  return (
    <>
      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Navegação principal móvel"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-lg border-t border-slate-200/90 dark:border-slate-800 px-1.5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] grid grid-cols-5 items-center shadow-[0_-4px_20px_rgba(15,23,42,0.06)] dark:shadow-[0_-4px_20px_rgba(0,0,0,0.35)]"
      >
        {primaryTabs.map((item) => {
          const Icon = item.icon;
          const isActive = currentTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition active:scale-95 cursor-pointer ${
                isActive
                  ? 'text-blue-600 dark:text-blue-400 font-bold'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-medium'
              }`}
            >
              <span
                className={`px-3 py-1 rounded-full transition-colors ${
                  isActive ? 'bg-blue-50 dark:bg-blue-950/70' : ''
                }`}
              >
                <Icon className="w-[19px] h-[19px]" />
              </span>
              <span className="text-[11px] leading-none tracking-tight">{item.label}</span>
            </button>
          );
        })}

        <button
          onClick={onOpenDrawer}
          className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition active:scale-95 cursor-pointer ${
            isMoreActive
              ? 'text-blue-600 dark:text-blue-400 font-bold'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-medium'
          }`}
        >
          <span
            className={`px-3 py-1 rounded-full transition-colors ${
              isMoreActive ? 'bg-blue-50 dark:bg-blue-950/70' : ''
            }`}
          >
            <MoreHorizontal className="w-[19px] h-[19px]" />
          </span>
          <span className="text-[11px] leading-none tracking-tight">Mais</span>
        </button>
      </nav>

      {/* Mobile Drawer Menu */}
      {isOpenDrawer && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs transition-opacity"
            onClick={onCloseDrawer}
          />
          <div className="relative w-[86%] max-w-xs bg-slate-900 text-white flex flex-col h-full shadow-2xl pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] px-4 overflow-y-auto z-10 animate-in slide-in-from-left duration-200">
            <div className="flex items-center justify-between pb-4 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl overflow-hidden bg-[#09132E] border border-slate-700/80 shadow-sm shrink-0">
                  <img
                    src={appIcon}
                    alt="FocoFinance"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover scale-125"
                  />
                </div>
                <div>
                  <h2 className="text-base font-bold text-white leading-tight">FocoFinance</h2>
                  <p className="text-[11px] text-slate-400">Planeamento Pessoal</p>
                </div>
              </div>
              <button
                onClick={onCloseDrawer}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 cursor-pointer"
                aria-label="Fechar menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-3.5">
              <PWAInstallButton className="w-full justify-center py-2.5" />
            </div>

            <div className="space-y-5 mt-4">
              {drawerSections.map((section) => (
                <div key={section.title} className="space-y-1">
                  <h3 className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    {section.title}
                  </h3>
                  <div className="space-y-1">
                    {section.items.map((tab) => {
                      const Icon = tab.icon;
                      const isActive = currentTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          onClick={() => {
                            onSelectTab(tab.id);
                            onCloseDrawer();
                          }}
                          className={`w-full min-h-[48px] flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition cursor-pointer ${
                            isActive
                              ? 'bg-blue-600 text-white shadow-sm'
                              : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                          }`}
                        >
                          <Icon className={`w-5 h-5 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold leading-tight truncate">{tab.label}</p>
                            <p
                              className={`text-[11px] mt-0.5 leading-tight truncate ${
                                isActive ? 'text-blue-100' : 'text-slate-400'
                              }`}
                            >
                              {tab.desc}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
