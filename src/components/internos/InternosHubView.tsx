import React from 'react';
import {
  Building2,
  Briefcase,
  FolderKanban,
  PieChart,
  Truck,
} from 'lucide-react';
import { InternosResumenView } from './InternosResumenView';
import { InternosCapexView } from './InternosCapexView';
import { InternosFlotaView } from './InternosFlotaView';
import { InternosInfraView } from './InternosInfraView';
import { InternosAdmonView } from './InternosAdmonView';
import { UsuarioSistema } from '../../types/usuarios';

interface InternosHubViewProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  currentUser?: UsuarioSistema;
  onDrillDownToMaster?: () => void;
}

export const InternosHubView: React.FC<InternosHubViewProps> = ({
  activeTab,
  setActiveTab,
}) => {
  const tabs = [
    { id: 'internos-dashboard', label: 'Resumen CAPEX / OPEX', icon: PieChart },
    { id: 'internos-capex', label: 'CAPEX', icon: FolderKanban },
    { id: 'internos-activos', label: 'Mantenimiento de Flota (OPEX)', icon: Truck },
    { id: 'internos-gruas', label: 'Control de Grúas', icon: Truck },
    { id: 'internos-infra', label: 'Infraestructura (OPEX)', icon: Building2 },
    { id: 'internos-admon', label: 'Gastos de Administración', icon: Briefcase },
  ];

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200/90 rounded-xl p-2 shadow-2xs flex flex-wrap items-center gap-1.5 overflow-x-auto">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active =
            activeTab === t.id ||
            (t.id === 'internos-activos' && activeTab === 'internos-flota');
          return (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#020C54] text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'internos-dashboard' || activeTab === 'dashboard' ? (
        <InternosResumenView />
      ) : activeTab === 'internos-capex' ? (
        <InternosCapexView />
      ) : activeTab === 'internos-gruas' ? (
        <InternosFlotaView initialSection="gruas" />
      ) : activeTab === 'internos-infra' ? (
        <InternosInfraView />
      ) : activeTab === 'internos-admon' ? (
        <InternosAdmonView />
      ) : (
        <InternosFlotaView initialSection="general" />
      )}
    </div>
  );
};
