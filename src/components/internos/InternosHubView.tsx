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
import { InternosDanielaSuiteView } from '../daniela/InternosDanielaSuiteView';
import { UsuarioSistema } from '../../types/usuarios';

interface InternosHubViewProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  currentUser: UsuarioSistema;
  onDrillDownToMaster?: () => void;
}

export const InternosHubView: React.FC<InternosHubViewProps> = ({
  activeTab,
  setActiveTab,
  currentUser,
  onDrillDownToMaster,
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
      ) : (
        <InternosDanielaSuiteView
          activeSubTab={
            activeTab === 'internos-gruas'
              ? 'gruas'
              : activeTab === 'internos-infra'
              ? 'infra'
              : activeTab === 'internos-admon'
              ? 'admon'
              : 'activos'
          }
          onSelectSubTab={(sub) => {
            if (sub === 'resumen') setActiveTab('internos-dashboard');
            else if (sub === 'presentacion') setActiveTab('internos-ppt');
            else if (sub === 'horas_hombre') setActiveTab('internos-mod');
            else if (sub === 'mdo_tabla') setActiveTab('internos-mdo-tabla');
            else if (sub === 'cuentas_auxiliares') setActiveTab('cuentas-auxiliares');
            else setActiveTab(`internos-${sub}`);
          }}
          currentUser={currentUser}
          onDrillDownToMaster={onDrillDownToMaster}
        />
      )}
    </div>
  );
};
