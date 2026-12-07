import React, { useCallback, useEffect, useState } from 'react';
import {
  Briefcase,
  Building2,
  BookOpen,
  Clock,
  FolderKanban,
  HardHat,
  PieChart,
  Presentation,
  RefreshCw,
  Table,
  Truck,
} from 'lucide-react';
import ResumenEjecutivo, { ResumenEjecutivoData } from './ResumenEjecutivo';
import CapexModule, { CapexModuleData } from './CapexModule';
import ManttoActivosModule, { ManttoActivosData } from './ManttoActivosModule';
import ManttoGruasModule, { ManttoGruasData } from './ManttoGruasModule';
import ManttoInfraModule, { ManttoInfraData } from './ManttoInfraModule';
import AdmonModule, { AdmonModuleData } from './AdmonModule';
import HorasHombreModule, { HorasHombreData } from './HorasHombreModule';
import MdoTablaModule from './MdoTablaModule';
import CuentasAuxiliaresModule, { CuentasAuxiliaresDefinicionesData } from './CuentasAuxiliaresModule';
import PresentacionModule from './PresentacionModule';
import {
  fetchAdmon,
  fetchCapex,
  fetchCuentasAuxiliaresDefiniciones,
  fetchHorasHombre,
  fetchManttoActivos,
  fetchManttoGruas,
  fetchManttoInfra,
  fetchResumenEjecutivo,
  postToggleCapexFlota,
  setCapexFlotaLocalOverride,
} from '../../services/danielaApi';
import { UsuarioSistema } from '../../types/usuarios';

export type DanielaSubTab =
  | 'resumen'
  | 'capex'
  | 'activos'
  | 'gruas'
  | 'infra'
  | 'admon'
  | 'horas_hombre'
  | 'mdo_tabla'
  | 'cuentas_auxiliares'
  | 'presentacion';

interface InternosDanielaSuiteViewProps {
  activeSubTab: DanielaSubTab;
  onSelectSubTab: (tab: DanielaSubTab) => void;
  currentUser: UsuarioSistema;
  onDrillDownToMaster?: (opts: { mes?: string; clasificacion?: string; cta?: string; search?: string; tipo?: string }) => void;
}

const SUBNAV_ITEMS: Array<{
  id: DanielaSubTab;
  label: string;
  icon: React.FC<{ className?: string }>;
  badge?: string;
}> = [
  { id: 'resumen', label: 'Resumen CAPEX/OPEX', icon: PieChart },
  { id: 'capex', label: 'CAPEX', icon: FolderKanban },
  { id: 'activos', label: 'Mantto Activos (OPEX)', icon: Truck },
  { id: 'gruas', label: 'Control Grúas (26)', icon: Truck, badge: '26' },
  { id: 'infra', label: 'Infraestructura', icon: Building2 },
  { id: 'admon', label: 'Gastos Admon', icon: Briefcase },
  { id: 'horas_hombre', label: 'Horas Hombre (MOD)', icon: HardHat },
  { id: 'mdo_tabla', label: 'MDO Tabla / ECO', icon: Table },
  { id: 'cuentas_auxiliares', label: 'Cuentas Auxiliares SIP', icon: BookOpen },
  { id: 'presentacion', label: 'Informes PPT', icon: Presentation, badge: 'PPTX' },
];

export const InternosDanielaSuiteView: React.FC<InternosDanielaSuiteViewProps> = ({
  activeSubTab,
  onSelectSubTab,
  onDrillDownToMaster,
}) => {
  const [selectedAno, setSelectedAno] = useState<string>('2026');
  const [selectedMes, setSelectedMes] = useState<string>('noviembre');

  const [resumenData, setResumenData] = useState<ResumenEjecutivoData | null>(null);
  const [capexData, setCapexData] = useState<CapexModuleData | null>(null);
  const [manttoActivosData, setManttoActivosData] = useState<ManttoActivosData | null>(null);
  const [manttoGruasData, setManttoGruasData] = useState<ManttoGruasData | null>(null);
  const [manttoInfraData, setManttoInfraData] = useState<ManttoInfraData | null>(null);
  const [admonData, setAdmonData] = useState<AdmonModuleData | null>(null);
  const [horasHombreData, setHorasHombreData] = useState<HorasHombreData | null>(null);
  const [cuentasAuxData, setCuentasAuxData] = useState<CuentasAuxiliaresDefinicionesData | null>(null);

  const [loadingTab, setLoadingTab] = useState<Record<string, boolean>>({});
  const [togglingCuenta, setTogglingCuenta] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const setTabLoading = (key: string, val: boolean) => {
    setLoadingTab((prev) => ({ ...prev, [key]: val }));
  };

  const loadResumen = useCallback(async (ano = selectedAno, mes = selectedMes) => {
    setTabLoading('resumen', true);
    try {
      const data = await fetchResumenEjecutivo(ano, mes);
      setResumenData(data);
    } catch (e) {
      console.error('Error cargando Resumen Ejecutivo:', e);
    } finally {
      setTabLoading('resumen', false);
    }
  }, [selectedAno, selectedMes]);

  const loadCapex = useCallback(async (ano = selectedAno, mes = selectedMes) => {
    setTabLoading('capex', true);
    try {
      const data = await fetchCapex(ano, mes);
      setCapexData(data);
    } catch (e) {
      console.error('Error cargando CAPEX:', e);
    } finally {
      setTabLoading('capex', false);
    }
  }, [selectedAno, selectedMes]);

  const loadManttoActivos = useCallback(async (ano = selectedAno, mes = selectedMes) => {
    setTabLoading('activos', true);
    try {
      const data = await fetchManttoActivos(ano, mes);
      setManttoActivosData(data);
    } catch (e) {
      console.error('Error cargando Mantto Activos:', e);
    } finally {
      setTabLoading('activos', false);
    }
  }, [selectedAno, selectedMes]);

  const loadManttoGruas = useCallback(async (ano = selectedAno, mes = selectedMes) => {
    setTabLoading('gruas', true);
    try {
      const data = await fetchManttoGruas(ano, mes);
      setManttoGruasData(data);
    } catch (e) {
      console.error('Error cargando Control Grúas:', e);
    } finally {
      setTabLoading('gruas', false);
    }
  }, [selectedAno, selectedMes]);

  const loadManttoInfra = useCallback(async (ano = selectedAno, mes = selectedMes) => {
    setTabLoading('infra', true);
    try {
      const data = await fetchManttoInfra(ano, mes);
      setManttoInfraData(data);
    } catch (e) {
      console.error('Error cargando Mantto Infraestructura:', e);
    } finally {
      setTabLoading('infra', false);
    }
  }, [selectedAno, selectedMes]);

  const loadAdmon = useCallback(async (ano = selectedAno, mes = selectedMes) => {
    setTabLoading('admon', true);
    try {
      const data = await fetchAdmon(ano, mes);
      setAdmonData(data);
    } catch (e) {
      console.error('Error cargando Admon:', e);
    } finally {
      setTabLoading('admon', false);
    }
  }, [selectedAno, selectedMes]);

  const loadHorasHombre = useCallback(async (ano = selectedAno, mes = selectedMes) => {
    setTabLoading('hh', true);
    try {
      const data = await fetchHorasHombre(ano, mes);
      setHorasHombreData(data);
    } catch (e) {
      console.error('Error cargando Horas Hombre:', e);
    } finally {
      setTabLoading('hh', false);
    }
  }, [selectedAno, selectedMes]);

  const loadCuentasAux = useCallback(async (refresh = false) => {
    setTabLoading('cuentas', true);
    try {
      const data = await fetchCuentasAuxiliaresDefiniciones(refresh);
      setCuentasAuxData(data);
    } catch (e) {
      console.error('Error cargando Cuentas Auxiliares:', e);
    } finally {
      setTabLoading('cuentas', false);
    }
  }, []);

  useEffect(() => {
    if (activeSubTab === 'resumen') {
      void loadResumen();
    } else if (activeSubTab === 'capex') {
      void loadCapex();
    } else if (activeSubTab === 'activos') {
      void loadManttoActivos();
    } else if (activeSubTab === 'gruas') {
      void loadManttoGruas();
    } else if (activeSubTab === 'infra') {
      void loadManttoInfra();
    } else if (activeSubTab === 'admon') {
      void loadAdmon();
    } else if (activeSubTab === 'horas_hombre' || activeSubTab === 'mdo_tabla') {
      void loadHorasHombre();
    } else if (activeSubTab === 'cuentas_auxiliares') {
      void loadCuentasAux(false);
    } else if (activeSubTab === 'presentacion') {
      void Promise.all([
        loadResumen(),
        loadCapex(),
        loadManttoActivos(),
        loadManttoInfra(),
        loadAdmon(),
      ]);
    }
  }, [
    activeSubTab,
    selectedAno,
    selectedMes,
    loadResumen,
    loadCapex,
    loadManttoActivos,
    loadManttoGruas,
    loadManttoInfra,
    loadAdmon,
    loadHorasHombre,
    loadCuentasAux,
  ]);

  const handleToggleCapexFlota = async (cuentaAux: string, esCapex: boolean, motivo: string) => {
    setTogglingCuenta(cuentaAux);
    try {
      setCapexFlotaLocalOverride(cuentaAux, esCapex);
      const res = await postToggleCapexFlota(cuentaAux, esCapex, selectedAno, selectedMes, motivo);
      if (res?.cloudLocalOverride) {
        setToastMsg(`Reclasificación de ${cuentaAux} (${esCapex ? 'CAPEX' : 'OPEX'}) aplicada en sesión cloud.`);
      } else {
        setToastMsg(`Cuenta ${cuentaAux} actualizada a ${esCapex ? 'CAPEX' : 'OPEX'}.`);
      }
      setTimeout(() => setToastMsg(null), 5000);
      await Promise.all([loadResumen(), loadCapex(), loadManttoActivos()]);
    } finally {
      setTogglingCuenta(null);
    }
  };

  const handleDrillDown = (opts: { mes?: string; clasificacion?: string; cta?: string; search?: string; tipo?: string; tipoEquipo?: string }) => {
    if (onDrillDownToMaster) {
      onDrillDownToMaster({
        mes: opts.mes || selectedMes,
        clasificacion: opts.clasificacion,
        cta: opts.cta,
        search: opts.search || opts.tipoEquipo,
        tipo: opts.tipo,
      });
    }
  };

  return (
    <div className="space-y-4">
      {/* Barra superior estilo Daniela Riveros integrada en SIGMA */}
      <div className="bg-white border border-slate-200 rounded-2xl p-2 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 px-2 pb-2 mb-2 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-xs font-extrabold text-[#0f2952] uppercase tracking-wider">
              Suite Proyectos Internos, Grúas &amp; Clasificación SIP
            </span>
            <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
              <Clock className="w-3 h-3" />
              Corte SIP 7/12/2026
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              if (activeSubTab === 'resumen') void loadResumen();
              else if (activeSubTab === 'capex') void loadCapex();
              else if (activeSubTab === 'activos') void loadManttoActivos();
              else if (activeSubTab === 'gruas') void loadManttoGruas();
              else if (activeSubTab === 'infra') void loadManttoInfra();
              else if (activeSubTab === 'admon') void loadAdmon();
              else if (activeSubTab === 'horas_hombre' || activeSubTab === 'mdo_tabla') void loadHorasHombre();
              else if (activeSubTab === 'cuentas_auxiliares') void loadCuentasAux(true);
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Actualizar vista</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {SUBNAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSubTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSubTab(item.id)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                  active
                    ? 'bg-[#0f2952] text-white shadow-sm shadow-[#0f2952]/20'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-transparent'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
                {item.badge && (
                  <span
                    className={`text-[9px] font-mono font-extrabold px-1.5 py-0.2 rounded-full ${
                      active ? 'bg-white/20 text-white' : 'bg-cyan-100 text-cyan-800'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {toastMsg && (
        <div className="bg-blue-50 border border-blue-200 text-blue-900 rounded-xl px-4 py-2.5 text-xs font-semibold">
          {toastMsg}
        </div>
      )}

      {/* Contenido de cada módulo de Daniela */}
      {activeSubTab === 'resumen' && (
        <ResumenEjecutivo
          data={resumenData}
          loading={Boolean(loadingTab.resumen)}
          togglingCuenta={togglingCuenta}
          selectedAno={selectedAno}
          selectedMes={selectedMes}
          onChangeAno={setSelectedAno}
          onChangeMes={setSelectedMes}
          onRefresh={() => void loadResumen()}
          onToggleCapexFlota={handleToggleCapexFlota}
          onDrillDown={handleDrillDown}
        />
      )}

      {activeSubTab === 'capex' && (
        <CapexModule
          data={capexData}
          loading={Boolean(loadingTab.capex)}
          togglingCuenta={togglingCuenta}
          selectedAno={selectedAno}
          selectedMes={selectedMes}
          onChangeAno={setSelectedAno}
          onChangeMes={setSelectedMes}
          onRefresh={() => void loadCapex()}
          onToggleCapexFlota={handleToggleCapexFlota}
          onDrillDown={handleDrillDown}
        />
      )}

      {activeSubTab === 'activos' && (
        <ManttoActivosModule
          data={manttoActivosData}
          loading={Boolean(loadingTab.activos)}
          togglingCuenta={togglingCuenta}
          selectedAno={selectedAno}
          selectedMes={selectedMes}
          onChangeAno={setSelectedAno}
          onChangeMes={setSelectedMes}
          onRefresh={() => void loadManttoActivos()}
          onToggleCapexFlota={handleToggleCapexFlota}
          onDrillDown={handleDrillDown}
          onNavigateToGruas={() => onSelectSubTab('gruas')}
        />
      )}

      {activeSubTab === 'gruas' && (
        <ManttoGruasModule
          data={manttoGruasData}
          loading={Boolean(loadingTab.gruas)}
          selectedAno={selectedAno}
          selectedMes={selectedMes}
          onChangeAno={setSelectedAno}
          onChangeMes={setSelectedMes}
          onRefresh={() => void loadManttoGruas()}
          onDrillDown={handleDrillDown}
          onNavigateToActivos={() => onSelectSubTab('activos')}
        />
      )}

      {activeSubTab === 'infra' && (
        <ManttoInfraModule
          data={manttoInfraData}
          loading={Boolean(loadingTab.infra)}
          selectedAno={selectedAno}
          selectedMes={selectedMes}
          onChangeAno={setSelectedAno}
          onChangeMes={setSelectedMes}
          onRefresh={() => void loadManttoInfra()}
          onDrillDown={handleDrillDown}
        />
      )}

      {activeSubTab === 'admon' && (
        <AdmonModule
          data={admonData}
          loading={Boolean(loadingTab.admon)}
          selectedAno={selectedAno}
          selectedMes={selectedMes}
          onChangeAno={setSelectedAno}
          onChangeMes={setSelectedMes}
          onRefresh={() => void loadAdmon()}
          onDrillDown={handleDrillDown}
        />
      )}

      {activeSubTab === 'horas_hombre' && (
        <HorasHombreModule
          data={horasHombreData}
          loading={Boolean(loadingTab.hh)}
          selectedAno={selectedAno}
          selectedMes={selectedMes}
          onChangeAno={setSelectedAno}
          onChangeMes={setSelectedMes}
          onRefresh={() => void loadHorasHombre()}
          onDrillDown={handleDrillDown}
          onEcoImported={(res) => {
            if (res.horasHombre) setHorasHombreData(res.horasHombre);
          }}
          onGoToCargas={() => onSelectSubTab('mdo_tabla')}
        />
      )}

      {activeSubTab === 'mdo_tabla' && (
        <MdoTablaModule
          data={horasHombreData}
          loading={Boolean(loadingTab.hh)}
          selectedAno={selectedAno}
          selectedMes={selectedMes}
          onChangeAno={setSelectedAno}
          onChangeMes={setSelectedMes}
          onRefresh={() => void loadHorasHombre()}
          onEcoImported={(res) => {
            if (res.horasHombre) setHorasHombreData(res.horasHombre);
          }}
        />
      )}

      {activeSubTab === 'cuentas_auxiliares' && (
        <CuentasAuxiliaresModule
          data={cuentasAuxData}
          loading={Boolean(loadingTab.cuentas)}
          onRefresh={(force) => void loadCuentasAux(Boolean(force))}
        />
      )}

      {activeSubTab === 'presentacion' && (
        <PresentacionModule
          resumenData={resumenData}
          capexData={capexData}
          manttoActivosData={manttoActivosData}
          manttoInfraData={manttoInfraData}
          admonData={admonData}
          selectedAno={selectedAno}
          selectedMes={selectedMes}
          onChangeAno={setSelectedAno}
          onChangeMes={setSelectedMes}
          onRefresh={() => {
            void Promise.all([
              loadResumen(),
              loadCapex(),
              loadManttoActivos(),
              loadManttoInfra(),
              loadAdmon(),
            ]);
          }}
        />
      )}
    </div>
  );
};
