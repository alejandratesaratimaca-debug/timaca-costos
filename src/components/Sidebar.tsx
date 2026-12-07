import React, { useState } from 'react';
import { UsuarioSistema } from '../types/usuarios';
import { SuiteModulo } from '../types/suite';
import { 
  Building2, 
  BookOpen,
  ShieldCheck, 
  Award, 
  ChevronRight, 
  ChevronLeft,
  ChevronDown,
  Layers, 
  Clock, 
  Database,
  FileText, 
  TableProperties, 
  Users, 
  LogOut, 
  Briefcase,
  LayoutDashboard,
  Truck,
  Presentation,
  Tv,
  CheckCircle2,
  DollarSign,
  PieChart,
  FolderKanban,
  HardHat,
  Boxes,
  ShoppingBag,
  ArrowRightLeft,
  Wrench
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
}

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
  setMobileOpen
}) => {
  const esInternos = entornoActivo === 'internos';
  const [sipBaseMenuOpen, setSipBaseMenuOpen] = useState<boolean>(true);
  const [externosMenuOpen, setExternosMenuOpen] = useState<boolean>(true);
  const [internosMenuOpen, setInternosMenuOpen] = useState<boolean>(true);

  // Manejador centralizado de navegación
  const handleNav = (tabId: string, modulo: SuiteModulo = 'costos', entorno?: 'externos' | 'internos') => {
    onCambiarModulo(modulo);
    if (entorno && entorno !== entornoActivo) {
      onCambiarEntorno(entorno);
    }
    setActiveTab(tabId);
    setMobileOpen(false);
  };

  // 0. MENÚ BASE SIP DE DANIELA (ARRIBA DE PROYECTOS EXTERNOS: ALIMENTA EXTERNOS E INTERNOS)
  const DANIELA_SIP_BASE_ITEMS = [
    {
      id: 'unificada-sip',
      label: 'Sábana Master Unificado',
      sublabel: '100,883 filas (2026) · 37 cols',
      icon: Database,
      bgActive: 'bg-[#0f1e36] text-white shadow-md ring-2 ring-blue-500/30',
      bgInactive: 'bg-blue-50 text-blue-800 hover:bg-blue-100 border border-blue-200/80',
      isActive: moduloActivo === 'costos' && activeTab === 'unificada-sip',
      onClick: () => handleNav('unificada-sip', 'costos')
    },
    {
      id: 'cuentas-auxiliares',
      label: 'Cuentas Auxiliares',
      sublabel: '472 activas · I / X / E / O',
      icon: BookOpen,
      bgActive: 'bg-[#0f1e36] text-white shadow-md ring-2 ring-teal-500/30',
      bgInactive: 'bg-teal-50 text-teal-700 hover:bg-teal-100 border border-teal-200/80',
      isActive: moduloActivo === 'costos' && activeTab === 'cuentas-auxiliares',
      onClick: () => handleNav('cuentas-auxiliares', 'costos')
    },
    {
      id: 'unificada-consumos',
      label: 'Monitor SIP: Consumos',
      sublabel: '69,713 salidas de almacén (2026)',
      icon: Boxes,
      bgActive: 'bg-[#0f1e36] text-white shadow-md ring-2 ring-blue-500/30',
      bgInactive: 'bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200/80',
      isActive: moduloActivo === 'costos' && activeTab === 'unificada-consumos',
      onClick: () => handleNav('unificada-consumos', 'costos')
    },
    {
      id: 'unificada-compras',
      label: 'Solicitud contra Compras SIP',
      sublabel: '23,540 SC vs OC (2026)',
      icon: ShoppingBag,
      bgActive: 'bg-[#0f1e36] text-white shadow-md ring-2 ring-indigo-500/30',
      bgInactive: 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200/80',
      isActive: moduloActivo === 'costos' && activeTab === 'unificada-compras',
      onClick: () => handleNav('unificada-compras', 'costos')
    },
    {
      id: 'unificada-servicios',
      label: 'Servicios Ejecutados',
      sublabel: 'Almacén ALMSE · Consulta SIP',
      icon: Wrench,
      bgActive: 'bg-[#0f1e36] text-white shadow-md ring-2 ring-emerald-500/30',
      bgInactive: 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200/80',
      isActive: moduloActivo === 'costos' && activeTab === 'unificada-servicios',
      onClick: () => handleNav('unificada-servicios', 'costos')
    },
    {
      id: 'unificada-correcciones',
      label: 'Correcciones',
      sublabel: '427 reclasificaciones SIP',
      icon: ArrowRightLeft,
      bgActive: 'bg-[#0f1e36] text-white shadow-md ring-2 ring-purple-500/30',
      bgInactive: 'bg-purple-50 text-purple-700 hover:bg-purple-100 border border-purple-200/80',
      isActive: moduloActivo === 'costos' && activeTab === 'unificada-correcciones',
      onClick: () => handleNav('unificada-correcciones', 'costos')
    },
    {
      id: 'internos-mdo-tabla',
      label: 'MDO & Horas Máquina (Al Cierre)',
      sublabel: 'Tabla ECO, Tarifas y MOD',
      icon: HardHat,
      bgActive: 'bg-[#0f1e36] text-white shadow-md ring-2 ring-cyan-500/30',
      bgInactive: 'bg-cyan-50 text-cyan-800 hover:bg-cyan-100 border border-cyan-200/80',
      isActive: moduloActivo === 'costos' && activeTab === 'internos-mdo-tabla',
      onClick: () => handleNav('internos-mdo-tabla', 'costos')
    },
    {
      id: 'catalogo-precios',
      label: 'Catálogo de Precios SIP',
      sublabel: 'Auditoría OC vs Despachos',
      icon: DollarSign,
      bgActive: 'bg-[#0f1e36] text-white shadow-md ring-2 ring-sky-500/30',
      bgInactive: 'bg-sky-50 text-sky-700 hover:bg-sky-100 border border-sky-200/80',
      isActive: moduloActivo === 'costos' && activeTab === 'catalogo-precios',
      onClick: () => handleNav('catalogo-precios', 'costos')
    }
  ];

  // 1. PROYECTOS EXTERNOS (SIGMA: Obras, MOD, Horas Máquina, Costos Indirectos, PPT)
  const PROYECTOS_EXTERNOS_ITEMS = [
    {
      id: 'dashboard',
      label: 'Tablero Ejecutivo',
      sublabel: 'Resumen Obras, Meses y Semanas',
      icon: LayoutDashboard,
      bgActive: 'bg-[#0f1e36] text-white shadow-md ring-2 ring-slate-900/10',
      bgInactive: 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200/80',
      isActive: moduloActivo === 'costos' && !esInternos && (activeTab === 'dashboard' || activeTab === 'meses' || activeTab === 'semanas'),
      onClick: () => handleNav('dashboard', 'costos', 'externos')
    },
    {
      id: 'informe',
      label: 'Presentación Gerencial (PPT)',
      sublabel: 'Dossier de Láminas Ejecutivas',
      icon: Presentation,
      bgActive: 'bg-[#0f1e36] text-white shadow-md ring-2 ring-cyan-500/30',
      bgInactive: 'bg-cyan-50 text-cyan-700 hover:bg-cyan-100 border border-cyan-200/80',
      isActive: moduloActivo === 'costos' && !esInternos && activeTab === 'informe',
      onClick: () => handleNav('informe', 'costos', 'externos')
    },
    {
      id: 'proyectos',
      label: 'Matriz Proyectos & Categorías',
      sublabel: 'Cuentas Auxiliares y 5 Rubros',
      icon: TableProperties,
      bgActive: 'bg-[#0f1e36] text-white shadow-md ring-2 ring-teal-500/30',
      bgInactive: 'bg-teal-50 text-teal-700 hover:bg-teal-100 border border-teal-200/80',
      isActive: moduloActivo === 'costos' && !esInternos && (activeTab === 'proyectos' || activeTab === 'matriz-proyectos' || activeTab === 'categorias' || activeTab === 'desglose-partida'),
      onClick: () => handleNav('proyectos', 'costos', 'externos')
    },
    {
      id: 'mano-obra',
      label: 'Mano de Obra (MOD)',
      sublabel: 'Devengo 30/31 Días y Nómina RRHH',
      icon: Clock,
      bgActive: 'bg-[#0f1e36] text-white shadow-md ring-2 ring-emerald-500/30',
      bgInactive: 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200/80',
      isActive: moduloActivo === 'costos' && !esInternos && activeTab === 'mano-obra',
      onClick: () => handleNav('mano-obra', 'costos', 'externos')
    },
    {
      id: 'horas-maquina',
      label: 'Horas Máquina',
      sublabel: 'Equipos, Grúas y Horómetros',
      icon: Truck,
      bgActive: 'bg-[#0f1e36] text-white shadow-md ring-2 ring-purple-500/30',
      bgInactive: 'bg-purple-50 text-purple-700 hover:bg-purple-100 border border-purple-200/80',
      isActive: moduloActivo === 'costos' && !esInternos && activeTab === 'horas-maquina',
      onClick: () => handleNav('horas-maquina', 'costos', 'externos')
    },
    {
      id: 'costos-indirectos',
      label: 'Costos Indirectos',
      sublabel: '15 Rubros Oficiales y Prorrateo',
      icon: Layers,
      bgActive: 'bg-[#0f1e36] text-white shadow-md ring-2 ring-amber-500/30',
      bgInactive: 'bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200/80',
      isActive: moduloActivo === 'costos' && !esInternos && activeTab === 'costos-indirectos',
      onClick: () => handleNav('costos-indirectos', 'costos', 'externos')
    }
  ];

  // Menú completo de Daniela insertado en SIGMA bajo "Proyectos Internos"
  const PROYECTOS_INTERNOS_ITEMS = [
    {
      id: 'internos-dashboard',
      label: 'Resumen Ejecutivo',
      sublabel: 'CAPEX / OPEX • Variación',
      icon: PieChart,
      activeClass: 'bg-[#0f2952] text-white shadow-sm shadow-[#0f2952]/20',
      iconActiveClass: 'bg-white/15 text-white',
      iconInactiveClass: 'bg-[#0f2952]/10 text-[#0f2952]',
      isActive: moduloActivo === 'costos' && esInternos && (activeTab === 'internos-dashboard' || activeTab === 'dashboard'),
      onClick: () => handleNav('internos-dashboard', 'costos', 'internos')
    },
    {
      id: 'internos-ppt',
      label: 'Informes PPT',
      sublabel: 'Generador Mensual .pptx',
      badge: 'PPTX',
      icon: Presentation,
      activeClass: 'bg-gradient-to-r from-[#0f2952] to-[#1e4976] text-white shadow-sm shadow-[#0f2952]/20',
      iconActiveClass: 'bg-white/15 text-white',
      iconInactiveClass: 'bg-cyan-50 text-cyan-700 border border-cyan-100',
      isActive: moduloActivo === 'costos' && esInternos && (activeTab === 'internos-ppt' || activeTab === 'informe'),
      onClick: () => handleNav('internos-ppt', 'costos', 'internos')
    },
    {
      id: 'internos-capex',
      label: 'CAPEX',
      sublabel: 'Proyectos Int. & Activos',
      icon: FolderKanban,
      activeClass: 'bg-[#0f2952] text-white shadow-sm shadow-[#0f2952]/20',
      iconActiveClass: 'bg-white/15 text-white',
      iconInactiveClass: 'bg-cyan-50 text-cyan-800 border border-cyan-100',
      isActive: moduloActivo === 'costos' && esInternos && activeTab === 'internos-capex',
      onClick: () => handleNav('internos-capex', 'costos', 'internos')
    },
    {
      id: 'internos-activos',
      label: 'Mantto Activos (OPEX)',
      sublabel: 'Flota & Equipos Móviles',
      icon: Truck,
      activeClass: 'bg-[#0f2952] text-white shadow-sm shadow-[#0f2952]/20',
      iconActiveClass: 'bg-white/15 text-white',
      iconInactiveClass: 'bg-amber-50 text-amber-800 border border-amber-100',
      isActive: moduloActivo === 'costos' && esInternos && (activeTab === 'internos-activos' || activeTab === 'internos-flota'),
      onClick: () => handleNav('internos-activos', 'costos', 'internos')
    },
    {
      id: 'internos-gruas',
      label: 'Control Grúas (26)',
      sublabel: '26 Grúas Activas · OPEX',
      icon: Truck,
      activeClass: 'bg-[#0b2545] text-white shadow-sm shadow-[#0b2545]/20',
      iconActiveClass: 'bg-white/15 text-white',
      iconInactiveClass: 'bg-blue-50 text-blue-900 border border-blue-200',
      isActive: moduloActivo === 'costos' && esInternos && activeTab === 'internos-gruas',
      onClick: () => handleNav('internos-gruas', 'costos', 'internos')
    },
    {
      id: 'internos-infra',
      label: 'Mantto Infraestructura',
      sublabel: 'Galpones, HH & MOD',
      icon: Building2,
      activeClass: 'bg-[#0f2952] text-white shadow-sm shadow-[#0f2952]/20',
      iconActiveClass: 'bg-white/15 text-white',
      iconInactiveClass: 'bg-emerald-50 text-emerald-800 border border-emerald-100',
      isActive: moduloActivo === 'costos' && esInternos && activeTab === 'internos-infra',
      onClick: () => handleNav('internos-infra', 'costos', 'internos')
    },
    {
      id: 'internos-mod',
      label: 'Horas Hombre (MOD)',
      sublabel: 'HH, Categorías & Semanas',
      icon: HardHat,
      activeClass: 'bg-[#0f2952] text-white shadow-sm shadow-[#0f2952]/20',
      iconActiveClass: 'bg-white/15 text-white',
      iconInactiveClass: 'bg-sky-50 text-sky-800 border border-sky-100',
      isActive: moduloActivo === 'costos' && esInternos && (activeTab === 'internos-mod' || activeTab === 'internos-mdo-tabla'),
      onClick: () => handleNav('internos-mod', 'costos', 'internos')
    },
    {
      id: 'internos-admon',
      label: 'Gastos Admon (OPEX)',
      sublabel: 'Cuentas & Evolutivo',
      icon: Briefcase,
      activeClass: 'bg-[#4338ca] text-white shadow-sm shadow-[#4338ca]/25',
      iconActiveClass: 'bg-white/15 text-white',
      iconInactiveClass: 'bg-indigo-50 text-indigo-800 border border-indigo-100',
      isActive: moduloActivo === 'costos' && esInternos && activeTab === 'internos-admon',
      onClick: () => handleNav('internos-admon', 'costos', 'internos')
    }
  ];

  return (
    <>
      {/* Backdrop overlay para móviles */}
      {mobileOpen && (
        <div 
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-xs md:hidden"
        />
      )}

      {/* Sidebar Container: Fondo Blanco Limpio idéntico a Daniela Riveros */}
      <aside 
        className={`fixed md:sticky top-0 left-0 z-50 h-screen flex flex-col bg-white text-slate-800 border-r border-slate-200 transition-all duration-300 shadow-sm select-none ${
          isCollapsed ? 'w-[74px]' : 'w-[280px]'
        } ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
      >
        {/* ================= HEADER DEL SIDEBAR: BOTÓN COLAPSAR/EXPANDIR ================= */}
        <div className="h-14 border-b border-slate-100 flex items-center justify-between px-3.5 shrink-0">
          {!isCollapsed ? (
            <div className="flex items-center justify-between w-full">
              <span className="font-heading font-black text-xs uppercase tracking-wider text-slate-400">
                Menú de Navegación
              </span>
              <button
                onClick={() => setIsCollapsed(true)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                title="Comprimir menú lateral"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="w-full flex items-center justify-center">
              <button
                onClick={() => setIsCollapsed(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                title="Expandir menú lateral"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* ================= LISTADO DE MÓDULOS SQUIRCLE PASTEL ================= */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden p-2.5 space-y-2 scrollbar-thin scrollbar-thumb-slate-200">
          {/* ================= 0. MENÚ BASE SIP DE DANIELA (ARRIBA DE TODO) ================= */}
          <div className="space-y-1.5">
            {!isCollapsed ? (
              <button
                type="button"
                onClick={() => setSipBaseMenuOpen((prev) => !prev)}
                className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer text-left"
              >
                <div>
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-600">
                    Núcleo SIP
                  </div>
                  <div className="text-xs font-bold text-[#0f2952]">
                    Base SIP, MDO &amp; Precios
                  </div>
                </div>
                <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${sipBaseMenuOpen ? 'rotate-180' : ''}`} />
              </button>
            ) : (
              <div className="text-center text-[9px] font-extrabold uppercase tracking-wider text-indigo-600 py-1">
                SIP
              </div>
            )}

            {(sipBaseMenuOpen || isCollapsed) && (
              <div className="space-y-1.5">
                {DANIELA_SIP_BASE_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = item.isActive;
                  return (
                    <button
                      key={item.id}
                      onClick={item.onClick}
                      className={`w-full flex items-center rounded-2xl transition-all cursor-pointer group ${
                        isCollapsed ? 'justify-center p-1' : 'gap-2.5 p-2 text-left'
                      } ${
                        active
                          ? item.bgActive
                          : `${item.bgInactive} hover:scale-[1.01]`
                      }`}
                      title={item.label}
                    >
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-transform ${
                          active ? 'bg-white/10 text-white' : ''
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      {!isCollapsed && (
                        <div className="min-w-0 flex-1">
                          <span className={`font-bold text-xs block truncate ${active ? 'text-white' : 'text-slate-900'}`}>
                            {item.label}
                          </span>
                          <span className={`text-[10px] block truncate ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                            {item.sublabel}
                          </span>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* ================= 1. PROYECTOS EXTERNOS ================= */}
          {currentUser?.permisos?.ambitoEdicion !== 'internos' && (
            <div className="pt-2 mt-2 border-t border-slate-200/80 space-y-1.5">
              {!isCollapsed ? (
                <button
                  type="button"
                  onClick={() => setExternosMenuOpen((prev) => !prev)}
                  className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer text-left"
                >
                  <div>
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-blue-600">
                      Proyectos Externos
                    </div>
                    <div className="text-xs font-bold text-[#0f2952]">
                      Obras, MOD, HM &amp; Indirectos
                    </div>
                  </div>
                  <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${externosMenuOpen ? 'rotate-180' : ''}`} />
                </button>
              ) : (
                <div className="text-center text-[9px] font-extrabold uppercase tracking-wider text-blue-600 py-1">
                  EXT
                </div>
              )}

              {(externosMenuOpen || isCollapsed) && (
                <div className="space-y-1.5">
                  {PROYECTOS_EXTERNOS_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const active = item.isActive;
                    return (
                      <button
                        key={item.id}
                        onClick={item.onClick}
                        className={`w-full flex items-center rounded-2xl transition-all cursor-pointer group ${
                          isCollapsed ? 'justify-center p-1' : 'gap-2.5 p-2 text-left'
                        } ${
                          active
                            ? item.bgActive
                            : `${item.bgInactive} hover:scale-[1.01]`
                        }`}
                        title={item.label}
                      >
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-transform ${
                            active ? 'bg-white/10 text-white' : ''
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        {!isCollapsed && (
                          <div className="min-w-0 flex-1">
                            <span className={`font-bold text-xs block truncate ${active ? 'text-white' : 'text-slate-900'}`}>
                              {item.label}
                            </span>
                            <span className={`text-[10px] block truncate ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                              {item.sublabel}
                            </span>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ================= 2. PROYECTOS INTERNOS (MENÚ DANIELA) ================= */}
          {currentUser?.permisos?.ambitoEdicion !== 'externos' && (
            <div className="pt-2 mt-2 border-t border-slate-200/80 space-y-1.5">
              {!isCollapsed ? (
                <button
                  type="button"
                  onClick={() => setInternosMenuOpen((prev) => !prev)}
                  className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer text-left"
                >
                  <div>
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                      Proyectos Internos
                    </div>
                    <div className="text-xs font-bold text-[#0f2952]">
                      Módulos Gerenciales
                    </div>
                  </div>
                  <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${internosMenuOpen ? 'rotate-180' : ''}`} />
                </button>
              ) : (
                <div className="text-center text-[9px] font-extrabold uppercase tracking-wider text-slate-400 py-1">
                  INT
                </div>
              )}

              {(internosMenuOpen || isCollapsed) && (
                <div className="space-y-1.5">
                  {PROYECTOS_INTERNOS_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const active = item.isActive;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={item.onClick}
                        title={item.label}
                        className={`w-full flex items-center rounded-xl transition-all cursor-pointer ${
                          isCollapsed ? 'justify-center p-1.5' : 'gap-2.5 px-2.5 py-2 text-left'
                        } ${
                          active
                            ? item.activeClass
                            : 'text-slate-700 hover:bg-slate-100 border border-transparent hover:border-slate-200'
                        }`}
                      >
                        <div
                          className={`p-1.5 rounded-lg shrink-0 ${
                            active ? item.iconActiveClass : item.iconInactiveClass
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        {!isCollapsed && (
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold leading-tight truncate flex items-center justify-between gap-1">
                              <span className="truncate">{item.label}</span>
                              {item.badge && (
                                <span
                                  className={`text-[9px] px-1.5 py-0.5 rounded-full font-extrabold uppercase tracking-wide shrink-0 ${
                                    active ? 'bg-white/20 text-white' : 'bg-cyan-100 text-cyan-800'
                                  }`}
                                >
                                  {item.badge}
                                </span>
                              )}
                            </div>
                            <div
                              className={`text-[10px] leading-tight mt-0.5 truncate ${
                                active ? 'text-blue-100' : 'text-slate-500'
                              }`}
                            >
                              {item.sublabel}
                            </div>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* ================= FOOTER DEL SIDEBAR: USUARIO / SESIÓN ================= */}
        <div className="p-2.5 border-t border-slate-100 space-y-1 shrink-0">
          {/* Botón Perfil de Usuario */}
          <button
            onClick={() => handleNav('usuarios', 'costos')}
            className={`w-full flex items-center rounded-xl p-2 transition-all cursor-pointer hover:bg-slate-100 ${
              isCollapsed ? 'justify-center' : 'gap-2.5 text-left'
            } ${activeTab === 'usuarios' ? 'bg-slate-100 ring-1 ring-slate-300' : ''}`}
            title="Administración de Usuarios y Permisos"
          >
            <div className={`w-8 h-8 rounded-full ${currentUser.avatarColor || 'bg-blue-600'} text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs`}>
              {currentUser.nombre.slice(0, 1)}
            </div>
            {!isCollapsed && (
              <div className="min-w-0 flex-1">
                <span className="font-bold text-xs text-slate-800 block truncate">
                  {currentUser.nombre}
                </span>
                <span className="text-[10px] text-slate-400 block truncate">
                  {currentUser.rol}
                </span>
              </div>
            )}
          </button>

          {/* Botón Salir */}
          {onLogout && (
            <button
              onClick={onLogout}
              className={`w-full flex items-center rounded-xl p-2 text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer ${
                isCollapsed ? 'justify-center' : 'gap-2 text-xs font-semibold'
              }`}
              title="Cerrar sesión del sistema"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              {!isCollapsed && <span>Cerrar Sesión</span>}
            </button>
          )}
        </div>
      </aside>
    </>
  );
};
