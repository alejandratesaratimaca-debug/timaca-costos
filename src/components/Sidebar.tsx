import React, { useState } from 'react';
import { UsuarioSistema } from '../types/usuarios';
import { SuiteModulo } from '../types/suite';
import {
  Building2,
  BookOpen,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Layers,
  Clock,
  Database,
  TableProperties,
  Users,
  LogOut,
  Briefcase,
  LayoutDashboard,
  Truck,
  Presentation,
  DollarSign,
  PieChart,
  FolderKanban,
  HardHat,
  Boxes,
  ShoppingBag,
  ArrowRightLeft,
  Wrench,
  Home,
  Package,
  Upload,
  Settings,
} from 'lucide-react';

interface SidebarProps {
  moduloActivo: SuiteModulo;
  onCambiarModulo: (modulo: SuiteModulo) => void;
  entornoActivo: 'externos' | 'internos';
  onCambiarEntorno: (entorno: 'externos' | 'internos') => void;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  currentUser: UsuarioSistema;
  onLogout?: () => void;
  isCollapsed: boolean;
  setIsCollapsed: (collapsed: boolean) => void;
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
  modoGerencia?: boolean;
}

interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  isActive: boolean;
  onClick: () => void;
  indent?: boolean;
  dotColor?: string;
}

export const SIP_TAB_IDS = new Set([
  'unificada-sip',
  'cuentas-auxiliares',
  'unificada-consumos',
  'unificada-compras',
  'unificada-servicios',
  'unificada-correcciones',
  'matriz-anterior',
  'tablero-anterior',
  'internos-suite-anterior',
  'internos-mod',
  'catalogo-precios',
  'catalogo-precios-anterior',
  'internos-mdo-tabla',
  'importar',
  'usuarios',
  'horas-maquina-anterior',
  'mano-obra-interna',
  'informe-anterior',
  'internos-ppt',
  'costos-indirectos-anterior',
]);

export const Sidebar: React.FC<SidebarProps> = ({
  moduloActivo,
  onCambiarModulo,
  entornoActivo,
  onCambiarEntorno,
  activeTab,
  setActiveTab,
  currentUser,
  onLogout,
  isCollapsed,
  setIsCollapsed,
  mobileOpen,
  setMobileOpen,
  modoGerencia = false,
}) => {
  const esInternos = entornoActivo === 'internos';
  const [externosOpen, setExternosOpen] = useState<boolean>(true);
  const [categoriasOpen, setCategoriasOpen] = useState<boolean>(true);
  const [internosOpen, setInternosOpen] = useState<boolean>(true);
  const [informesOpen, setInformesOpen] = useState<boolean>(true);
  const [sipOpen, setSipOpen] = useState<boolean>(() => SIP_TAB_IDS.has(activeTab));

  const handleNav = (
    tabId: string,
    modulo: SuiteModulo = 'costos',
    entorno?: 'externos' | 'internos'
  ) => {
    onCambiarModulo(modulo);
    if (entorno && entorno !== entornoActivo) {
      onCambiarEntorno(entorno);
    }
    setActiveTab(tabId);
    setMobileOpen(false);
  };

  // 1. PROYECTOS EXTERNOS (§3)
  const externosItems: NavItem[] = [
    {
      id: 'dashboard',
      label: 'Tablero Ejecutivo',
      icon: LayoutDashboard,
      isActive:
        moduloActivo === 'costos' &&
        !esInternos &&
        (activeTab === 'dashboard' || activeTab === 'meses' || activeTab === 'semanas'),
      onClick: () => handleNav('dashboard', 'costos', 'externos'),
    },
    {
      id: 'proyectos-timaca',
      label: 'Proyectos TIMACA',
      icon: TableProperties,
      isActive:
        moduloActivo === 'costos' &&
        !esInternos &&
        (activeTab === 'proyectos-timaca' ||
          activeTab === 'proyectos' ||
          activeTab === 'matriz-proyectos'),
      onClick: () => handleNav('proyectos-timaca', 'costos', 'externos'),
    },
  ];

  // Accesos directos de Análisis por Categoría (§3) con colores oficiales de categoría (§4.7)
  const categoriasItems: NavItem[] = [
    {
      id: 'cat-materiales',
      label: 'Materiales Directos',
      icon: Package,
      dotColor: 'bg-blue-600',
      indent: true,
      isActive: moduloActivo === 'costos' && !esInternos && activeTab === 'cat-materiales',
      onClick: () => handleNav('cat-materiales', 'costos', 'externos'),
    },
    {
      id: 'cat-servicios',
      label: 'Servicios Directos',
      icon: Wrench,
      dotColor: 'bg-orange-500',
      indent: true,
      isActive: moduloActivo === 'costos' && !esInternos && activeTab === 'cat-servicios',
      onClick: () => handleNav('cat-servicios', 'costos', 'externos'),
    },
    {
      id: 'mano-obra',
      label: 'Mano de Obra (MOD)',
      icon: Clock,
      dotColor: 'bg-emerald-600',
      indent: true,
      isActive: moduloActivo === 'costos' && !esInternos && activeTab === 'mano-obra',
      onClick: () => handleNav('mano-obra', 'costos', 'externos'),
    },
    {
      id: 'horas-maquina',
      label: 'Horas Máquina',
      icon: Truck,
      dotColor: 'bg-purple-600',
      indent: true,
      isActive: moduloActivo === 'costos' && !esInternos && activeTab === 'horas-maquina',
      onClick: () => handleNav('horas-maquina', 'costos', 'externos'),
    },
    {
      id: 'costos-indirectos',
      label: 'Costos Indirectos',
      icon: Layers,
      dotColor: 'bg-amber-500',
      indent: true,
      isActive: moduloActivo === 'costos' && !esInternos && activeTab === 'costos-indirectos',
      onClick: () => handleNav('costos-indirectos', 'costos', 'externos'),
    },
  ];

  // 2. PROYECTOS INTERNOS (§3)
  const internosItems: NavItem[] = [
    {
      id: 'internos-dashboard',
      label: 'Resumen CAPEX / OPEX',
      icon: PieChart,
      isActive:
        moduloActivo === 'costos' &&
        esInternos &&
        (activeTab === 'internos-dashboard' || activeTab === 'dashboard'),
      onClick: () => handleNav('internos-dashboard', 'costos', 'internos'),
    },
    {
      id: 'internos-capex',
      label: 'CAPEX',
      icon: FolderKanban,
      isActive: moduloActivo === 'costos' && esInternos && activeTab === 'internos-capex',
      onClick: () => handleNav('internos-capex', 'costos', 'internos'),
    },
    {
      id: 'internos-activos',
      label: 'Mantenimiento de Flota (OPEX)',
      icon: Truck,
      isActive:
        moduloActivo === 'costos' &&
        esInternos &&
        (activeTab === 'internos-activos' || activeTab === 'internos-flota'),
      onClick: () => handleNav('internos-activos', 'costos', 'internos'),
    },
    {
      id: 'internos-gruas',
      label: 'Control de Grúas (OPEX)',
      icon: Truck,
      indent: true,
      isActive: moduloActivo === 'costos' && esInternos && activeTab === 'internos-gruas',
      onClick: () => handleNav('internos-gruas', 'costos', 'internos'),
    },
    {
      id: 'internos-infra',
      label: 'Mantenimiento de Infraestructura',
      icon: Building2,
      isActive: moduloActivo === 'costos' && esInternos && activeTab === 'internos-infra',
      onClick: () => handleNav('internos-infra', 'costos', 'internos'),
    },
    {
      id: 'internos-admon',
      label: 'Gastos de Administración',
      icon: Briefcase,
      isActive: moduloActivo === 'costos' && esInternos && activeTab === 'internos-admon',
      onClick: () => handleNav('internos-admon', 'costos', 'internos'),
    },
    {
      id: 'internos-cat-materiales',
      label: 'Cat. Materiales Directos',
      icon: Layers,
      indent: true,
      isActive: moduloActivo === 'costos' && esInternos && activeTab === 'internos-cat-materiales',
      onClick: () => handleNav('internos-cat-materiales', 'costos', 'internos'),
    },
    {
      id: 'internos-cat-servicios',
      label: 'Cat. Servicios Directos',
      icon: Wrench,
      indent: true,
      isActive: moduloActivo === 'costos' && esInternos && activeTab === 'internos-cat-servicios',
      onClick: () => handleNav('internos-cat-servicios', 'costos', 'internos'),
    },
    {
      id: 'internos-cat-mod',
      label: 'Cat. Mano de Obra / HH (ECO)',
      icon: HardHat,
      indent: true,
      isActive: moduloActivo === 'costos' && esInternos && activeTab === 'internos-cat-mod',
      onClick: () => handleNav('internos-cat-mod', 'costos', 'internos'),
    },
  ];

  // 3. INFORMES DE GESTIÓN (PPT) (§3)
  const informesItems: NavItem[] = [
    {
      id: 'informe',
      label: 'Informe Externos (PPT)',
      icon: Presentation,
      isActive: moduloActivo === 'costos' && !esInternos && activeTab === 'informe',
      onClick: () => handleNav('informe', 'costos', 'externos'),
    },
    {
      id: 'informe-internos',
      label: 'Informe Internos (PPT)',
      icon: Presentation,
      isActive: moduloActivo === 'costos' && activeTab === 'informe-internos',
      onClick: () => handleNav('informe-internos', 'costos', 'internos'),
    },
  ];

  // 4. SIP · USO INTERNO (§3 — incluye toda la barra superior anterior)
  const sipFuentesItems: NavItem[] = [
    {
      id: 'unificada-sip',
      label: 'Sábana Master Unificado',
      icon: Database,
      isActive: moduloActivo === 'costos' && activeTab === 'unificada-sip',
      onClick: () => handleNav('unificada-sip', 'costos'),
    },
    {
      id: 'cuentas-auxiliares',
      label: 'Cuentas Auxiliares',
      icon: BookOpen,
      isActive: moduloActivo === 'costos' && activeTab === 'cuentas-auxiliares',
      onClick: () => handleNav('cuentas-auxiliares', 'costos'),
    },
    {
      id: 'unificada-consumos',
      label: 'Monitor SIP: Consumos',
      icon: Boxes,
      isActive: moduloActivo === 'costos' && activeTab === 'unificada-consumos',
      onClick: () => handleNav('unificada-consumos', 'costos'),
    },
    {
      id: 'unificada-compras',
      label: 'Compras OC · SC vs OC',
      icon: ShoppingBag,
      isActive: moduloActivo === 'costos' && activeTab === 'unificada-compras',
      onClick: () => handleNav('unificada-compras', 'costos'),
    },
    {
      id: 'unificada-servicios',
      label: 'Servicios Ejecutados',
      icon: Wrench,
      isActive: moduloActivo === 'costos' && activeTab === 'unificada-servicios',
      onClick: () => handleNav('unificada-servicios', 'costos'),
    },
    {
      id: 'unificada-correcciones',
      label: 'Correcciones',
      icon: ArrowRightLeft,
      isActive: moduloActivo === 'costos' && activeTab === 'unificada-correcciones',
      onClick: () => handleNav('unificada-correcciones', 'costos'),
    },
    {
      id: 'matriz-anterior',
      label: 'Matriz anterior (lámina e impresión)',
      icon: TableProperties,
      isActive: moduloActivo === 'costos' && activeTab === 'matriz-anterior',
      onClick: () => handleNav('matriz-anterior', 'costos', 'externos'),
    },
    {
      id: 'tablero-anterior',
      label: 'Tablero anterior (Resumen General)',
      icon: LayoutDashboard,
      isActive: moduloActivo === 'costos' && activeTab === 'tablero-anterior',
      onClick: () => handleNav('tablero-anterior', 'costos', 'externos'),
    },
    {
      id: 'internos-suite-anterior',
      label: 'Internos (Suite anterior)',
      icon: FolderKanban,
      isActive: moduloActivo === 'costos' && activeTab === 'internos-suite-anterior',
      onClick: () => handleNav('internos-suite-anterior', 'costos', 'internos'),
    },
    {
      id: 'internos-mod',
      label: 'HH ECO',
      icon: HardHat,
      isActive: moduloActivo === 'costos' && activeTab === 'internos-mod',
      onClick: () => handleNav('internos-mod', 'costos', 'internos'),
    },
  ];

  const sipConfigItems: NavItem[] = [
    {
      id: 'catalogo-precios',
      label: 'Catálogo de Precios SIP',
      icon: DollarSign,
      isActive: moduloActivo === 'costos' && activeTab === 'catalogo-precios',
      onClick: () => handleNav('catalogo-precios', 'costos'),
    },
    {
      id: 'catalogo-precios-anterior',
      label: 'Catálogo de Precios anterior',
      icon: DollarSign,
      isActive: moduloActivo === 'costos' && activeTab === 'catalogo-precios-anterior',
      onClick: () => handleNav('catalogo-precios-anterior', 'costos'),
    },
    {
      id: 'internos-mdo-tabla',
      label: 'Tarifas ECO · MDO y HM',
      icon: Settings,
      isActive: moduloActivo === 'costos' && activeTab === 'internos-mdo-tabla',
      onClick: () => handleNav('internos-mdo-tabla', 'costos'),
    },
    {
      id: 'importar',
      label: 'Importaciones y Sincronización',
      icon: Upload,
      isActive: moduloActivo === 'costos' && activeTab === 'importar',
      onClick: () => handleNav('importar', 'costos', 'externos'),
    },
    {
      id: 'usuarios',
      label: 'Usuarios y Permisos',
      icon: Users,
      isActive: moduloActivo === 'costos' && activeTab === 'usuarios',
      onClick: () => handleNav('usuarios', 'costos'),
    },
    {
      id: 'horas-maquina-anterior',
      label: 'Horas Máquina anterior (Drive)',
      icon: Truck,
      isActive: moduloActivo === 'costos' && activeTab === 'horas-maquina-anterior',
      onClick: () => handleNav('horas-maquina-anterior', 'costos', 'externos'),
    },
    {
      id: 'mano-obra-interna',
      label: 'MOD · Devengo y Conciliación',
      icon: Clock,
      isActive: moduloActivo === 'costos' && activeTab === 'mano-obra-interna',
      onClick: () => handleNav('mano-obra-interna', 'costos', 'externos'),
    },
    {
      id: 'informe-anterior',
      label: 'Informe Externos anterior (PPT)',
      icon: Presentation,
      isActive: moduloActivo === 'costos' && activeTab === 'informe-anterior',
      onClick: () => handleNav('informe-anterior', 'costos', 'externos'),
    },
    {
      id: 'costos-indirectos-anterior',
      label: 'Costos Indirectos anterior (Drive)',
      icon: Layers,
      isActive: moduloActivo === 'costos' && activeTab === 'costos-indirectos-anterior',
      onClick: () => handleNav('costos-indirectos-anterior', 'costos', 'externos'),
    },
    {
      id: 'internos-ppt',
      label: 'Informe Internos anterior (PPT)',
      icon: Presentation,
      isActive: moduloActivo === 'costos' && esInternos && activeTab === 'internos-ppt',
      onClick: () => handleNav('internos-ppt', 'costos', 'internos'),
    },
  ];

  const renderItem = (item: NavItem) => {
    const Icon = item.icon;
    return (
      <button
        key={item.id}
        type="button"
        onClick={item.onClick}
        title={item.label}
        className={`w-full flex items-center rounded-lg transition-colors cursor-pointer ${
          isCollapsed
            ? 'justify-center p-2'
            : item.indent
            ? 'gap-2.5 pl-6 pr-2.5 py-1.5 text-left'
            : 'gap-2.5 px-2.5 py-2 text-left'
        } ${
          item.isActive
            ? 'bg-[#0f1e36] text-white font-semibold shadow-2xs'
            : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
        }`}
      >
        {item.dotColor && !isCollapsed ? (
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              item.isActive ? 'bg-white' : item.dotColor
            }`}
          />
        ) : (
          <Icon
            className={`w-4 h-4 shrink-0 ${
              item.isActive ? 'text-white' : 'text-slate-500'
            }`}
          />
        )}
        {!isCollapsed && (
          <span className="text-[13px] leading-snug break-words">{item.label}</span>
        )}
      </button>
    );
  };

  const puedeVerExternos = modoGerencia || currentUser?.permisos?.ambitoEdicion !== 'internos';
  const puedeVerInternos = modoGerencia || currentUser?.permisos?.ambitoEdicion !== 'externos';

  return (
    <>
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-xs md:hidden"
        />
      )}

      <aside
        className={`fixed md:sticky top-0 left-0 z-50 h-screen flex flex-col bg-white text-slate-800 border-r border-slate-200 transition-all duration-200 select-none ${
          isCollapsed ? 'w-[68px]' : 'w-[264px]'
        } ${mobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}`}
      >
        {/* Cabecera del Sidebar */}
        <div className="h-14 border-b border-slate-200 flex items-center justify-between px-3 shrink-0">
          {!isCollapsed ? (
            <div className="flex items-center justify-between w-full">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-[#020C54] text-white font-bold text-xs">
                  S
                </span>
                <div>
                  <div className="font-bold text-xs tracking-wide text-[#020C54]">SIGMA</div>
                  <div className="text-[11px] text-slate-500 leading-none">Costos TIMACA</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCollapsed(true)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                title="Contraer menú lateral"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="w-full flex items-center justify-center">
              <button
                type="button"
                onClick={() => setIsCollapsed(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                title="Expandir menú lateral"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Navegación jerárquica (§3) */}
        <nav className="flex-1 overflow-y-auto overflow-x-hidden p-2 space-y-3">
          {/* RESUMEN TIMACA */}
          <div>
            {renderItem({
              id: 'resumen-timaca',
              label: 'Resumen TIMACA',
              icon: Home,
              isActive:
                moduloActivo === 'costos' &&
                !esInternos &&
                activeTab === 'resumen-timaca',
              onClick: () => handleNav('resumen-timaca', 'costos', 'externos'),
            })}
          </div>

          {/* PROYECTOS EXTERNOS */}
          {puedeVerExternos && (
            <div className="pt-2 border-t border-slate-100 space-y-1">
              {!isCollapsed ? (
                <button
                  type="button"
                  onClick={() => setExternosOpen((v) => !v)}
                  className="w-full flex items-center justify-between px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  <span>Proyectos Externos</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${
                      externosOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              ) : (
                <div className="text-center text-[10px] font-bold uppercase text-slate-400">
                  EXT
                </div>
              )}

              {(externosOpen || isCollapsed) && (
                <div className="space-y-0.5">
                  {externosItems.map(renderItem)}

                  {/* Análisis por Categoría + accesos directos */}
                  {!isCollapsed ? (
                    <div className="pt-0.5">
                      <div className="flex items-center">
                        <button
                          type="button"
                          onClick={() =>
                            handleNav('analisis-categoria', 'costos', 'externos')
                          }
                          className={`flex-1 flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                            moduloActivo === 'costos' &&
                            !esInternos &&
                            (activeTab === 'analisis-categoria' ||
                              activeTab === 'categorias' ||
                              activeTab === 'desglose-partida')
                              ? 'bg-[#0f1e36] text-white font-semibold'
                              : 'text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <Layers className="w-4 h-4 shrink-0 text-slate-500" />
                          <span className="text-[13px] leading-snug">
                            Análisis por Categoría
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setCategoriasOpen((v) => !v)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                          title="Mostrar u ocultar categorías"
                        >
                          <ChevronDown
                            className={`w-3.5 h-3.5 transition-transform ${
                              categoriasOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                      </div>
                      {categoriasOpen && (
                        <div className="mt-0.5 space-y-0.5">
                          {categoriasItems.map(renderItem)}
                        </div>
                      )}
                    </div>
                  ) : (
                    categoriasItems.map(renderItem)
                  )}
                </div>
              )}
            </div>
          )}

          {/* PROYECTOS INTERNOS */}
          {puedeVerInternos && (
            <div className="pt-2 border-t border-slate-100 space-y-1">
              {!isCollapsed ? (
                <button
                  type="button"
                  onClick={() => setInternosOpen((v) => !v)}
                  className="w-full flex items-center justify-between px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  <span>Proyectos Internos</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${
                      internosOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              ) : (
                <div className="text-center text-[10px] font-bold uppercase text-slate-400">
                  INT
                </div>
              )}

              {(internosOpen || isCollapsed) && (
                <div className="space-y-0.5">{internosItems.map(renderItem)}</div>
              )}
            </div>
          )}

          {/* INFORMES DE GESTIÓN (PPT) */}
          <div className="pt-2 border-t border-slate-100 space-y-1">
            {!isCollapsed ? (
              <button
                type="button"
                onClick={() => setInformesOpen((v) => !v)}
                className="w-full flex items-center justify-between px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <span>Informes de Gestión (PPT)</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${
                    informesOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
            ) : (
              <div className="text-center text-[10px] font-bold uppercase text-slate-400">
                PPT
              </div>
            )}

            {(informesOpen || isCollapsed) && (
              <div className="space-y-0.5">
                {informesItems
                  .filter(
                    (it) =>
                      (it.id === 'informe' && puedeVerExternos) ||
                      (it.id === 'informe-internos' && puedeVerInternos)
                  )
                  .map(renderItem)}
              </div>
            )}
          </div>

          {/* SIP · USO INTERNO (oculto para rol Gerencia §9.3) */}
          {!modoGerencia && (
          <div className="pt-2 border-t border-slate-200 space-y-1">
            {!isCollapsed ? (
              <button
                type="button"
                onClick={() => setSipOpen((v) => !v)}
                className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-600 cursor-pointer"
              >
                <span>SIP · Uso interno</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${
                    sipOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
            ) : (
              <div className="text-center text-[10px] font-bold uppercase text-slate-400">
                SIP
              </div>
            )}

            {(sipOpen || isCollapsed) && (
              <div className="space-y-2 pt-1">
                <div>
                  {!isCollapsed && (
                    <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Fuentes y registros
                    </div>
                  )}
                  <div className="space-y-0.5">{sipFuentesItems.map(renderItem)}</div>
                </div>
                <div>
                  {!isCollapsed && (
                    <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Configuración y control
                    </div>
                  )}
                  <div className="space-y-0.5">{sipConfigItems.map(renderItem)}</div>
                </div>
              </div>
            )}
          </div>
          )}
        </nav>

        {/* Footer del Sidebar: Usuario y Salir */}
        <div className="p-2 border-t border-slate-200 space-y-1 shrink-0">
          {modoGerencia ? (
            <div
              className={`w-full flex items-center rounded-lg p-2 bg-slate-50 border border-slate-200/80 ${
                isCollapsed ? 'justify-center' : 'gap-2.5 text-left'
              }`}
              title={`${currentUser.nombre} · Gerencia (solo lectura)`}
            >
              <div
                className={`w-7 h-7 rounded-full ${
                  currentUser.avatarColor || 'bg-[#020C54]'
                } text-white flex items-center justify-center font-bold text-xs shrink-0`}
              >
                {currentUser.nombre.slice(0, 1)}
              </div>
              {!isCollapsed && (
                <div className="min-w-0 flex-1">
                  <span className="font-semibold text-xs text-slate-800 block leading-tight">
                    {currentUser.nombre}
                  </span>
                  <span className="text-[11px] text-indigo-700 font-medium block leading-tight">
                    Gerencia · Solo lectura
                  </span>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => handleNav('usuarios', 'costos')}
              className={`w-full flex items-center rounded-lg p-2 transition-colors cursor-pointer hover:bg-slate-100 ${
                isCollapsed ? 'justify-center' : 'gap-2.5 text-left'
              } ${activeTab === 'usuarios' ? 'bg-slate-100 ring-1 ring-slate-300' : ''}`}
              title="Administración de Usuarios y Permisos"
            >
              <div
                className={`w-7 h-7 rounded-full ${
                  currentUser.avatarColor || 'bg-[#020C54]'
                } text-white flex items-center justify-center font-bold text-xs shrink-0`}
              >
                {currentUser.nombre.slice(0, 1)}
              </div>
              {!isCollapsed && (
                <div className="min-w-0 flex-1">
                  <span className="font-semibold text-xs text-slate-800 block leading-tight">
                    {currentUser.nombre}
                  </span>
                  <span className="text-[11px] text-slate-500 block leading-tight">
                    {currentUser.rol}
                  </span>
                </div>
              )}
            </button>
          )}

          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className={`w-full flex items-center rounded-lg p-2 text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer ${
                isCollapsed ? 'justify-center' : 'gap-2 text-xs font-semibold'
              }`}
              title="Cerrar sesión del sistema"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              {!isCollapsed && <span>Cerrar sesión</span>}
            </button>
          )}
        </div>
      </aside>
    </>
  );
};
