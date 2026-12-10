import React from 'react';
import { UsuarioSistema } from '../types/usuarios';
import { Plus, Menu, LogOut, Eye, EyeOff } from 'lucide-react';
import { SuiteModulo } from '../types/suite';

interface HeaderProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onOpenNewSalida: () => void;
  onOpenImport: () => void;
  currentUser: UsuarioSistema;
  onLogout?: () => void;
  entornoActivo?: 'externos' | 'internos';
  onCambiarEntorno?: (entorno: 'externos' | 'internos') => void;
  moduloActivo?: SuiteModulo;
  onCambiarModulo?: (modulo: SuiteModulo) => void;
  onToggleMobileSidebar?: () => void;
  modoGerencia?: boolean;
  puedeVerComoGerencia?: boolean;
  vistaComoGerencia?: boolean;
  onToggleVistaGerencia?: () => void;
}

const TITULOS_SECCION: Record<string, { seccion: string; titulo: string }> = {
  'resumen-timaca': { seccion: 'SIGMA', titulo: 'Resumen TIMACA' },
  dashboard: { seccion: 'Proyectos Externos', titulo: 'Tablero Ejecutivo' },
  meses: { seccion: 'Proyectos Externos', titulo: 'Evolución Mes a Mes' },
  semanas: { seccion: 'Proyectos Externos', titulo: 'Control Semana a Semana' },
  'proyectos-timaca': { seccion: 'Proyectos Externos', titulo: 'Proyectos TIMACA' },
  proyectos: { seccion: 'Proyectos Externos', titulo: 'Proyectos TIMACA' },
  'matriz-proyectos': { seccion: 'Proyectos Externos', titulo: 'Proyectos TIMACA' },
  'analisis-categoria': { seccion: 'Proyectos Externos', titulo: 'Análisis por Categoría' },
  'cat-materiales': { seccion: 'Análisis por Categoría', titulo: 'Materiales Directos' },
  'cat-servicios': { seccion: 'Análisis por Categoría', titulo: 'Servicios Directos' },
  'mano-obra': { seccion: 'Análisis por Categoría', titulo: 'Mano de Obra (MOD)' },
  'horas-maquina': { seccion: 'Análisis por Categoría', titulo: 'Horas Máquina' },
  'costos-indirectos': { seccion: 'Análisis por Categoría', titulo: 'Costos Indirectos' },
  'internos-dashboard': { seccion: 'Proyectos Internos', titulo: 'Resumen CAPEX / OPEX' },
  'internos-capex': { seccion: 'Proyectos Internos', titulo: 'CAPEX' },
  'internos-activos': { seccion: 'Proyectos Internos', titulo: 'Mantenimiento de Flota (OPEX)' },
  'internos-gruas': { seccion: 'Proyectos Internos', titulo: 'Control de Grúas (OPEX)' },
  'internos-infra': { seccion: 'Proyectos Internos', titulo: 'Mantenimiento de Infraestructura' },
  'internos-admon': { seccion: 'Proyectos Internos', titulo: 'Gastos de Administración' },
  informe: { seccion: 'Informes de Gestión', titulo: 'Informe Externos (PPT)' },
  'internos-ppt': { seccion: 'Informes de Gestión', titulo: 'Informe Internos (PPT)' },
  'unificada-sip': { seccion: 'SIP · Uso interno', titulo: 'Sábana Master Unificado' },
  'cuentas-auxiliares': { seccion: 'SIP · Uso interno', titulo: 'Cuentas Auxiliares' },
  'unificada-consumos': { seccion: 'SIP · Uso interno', titulo: 'Monitor SIP: Consumos' },
  'unificada-compras': { seccion: 'SIP · Uso interno', titulo: 'Compras OC · Solicitud contra Compras' },
  'unificada-servicios': { seccion: 'SIP · Uso interno', titulo: 'Servicios Ejecutados' },
  'unificada-correcciones': { seccion: 'SIP · Uso interno', titulo: 'Correcciones' },
  'internos-mod': { seccion: 'SIP · Uso interno', titulo: 'HH ECO' },
  'catalogo-precios': { seccion: 'SIP · Uso interno', titulo: 'Catálogo de Precios SIP' },
  'internos-mdo-tabla': { seccion: 'SIP · Uso interno', titulo: 'Tarifas ECO · MDO y Horas Máquina' },
  importar: { seccion: 'SIP · Uso interno', titulo: 'Importaciones y Sincronización' },
  usuarios: { seccion: 'SIP · Uso interno', titulo: 'Usuarios y Permisos' },
};

export const Header: React.FC<HeaderProps> = ({
  activeTab = 'dashboard',
  setActiveTab,
  onOpenNewSalida,
  currentUser,
  onLogout,
  entornoActivo = 'externos',
  moduloActivo = 'costos',
  onToggleMobileSidebar,
  modoGerencia = false,
  puedeVerComoGerencia = false,
  vistaComoGerencia = false,
  onToggleVistaGerencia,
}) => {
  const esInternos = entornoActivo === 'internos';
  const info = TITULOS_SECCION[activeTab] || {
    seccion: 'SIGMA',
    titulo: 'Sistema de Gestión y Auditoría de Costos',
  };

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-slate-200 select-none">
      <div className="max-w-[1920px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-14 gap-3">
          {/* Izquierda: Menú móvil + Logo TIMACA + Sección activa */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onToggleMobileSidebar}
              className="md:hidden p-2 rounded-lg text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
              title="Abrir menú de navegación"
            >
              <Menu className="w-5 h-5" />
            </button>

            <img
              src="/timaca-logo.png"
              alt="TIMACA — Taller Industrial Metalúrgico Antonio, C.A."
              className="h-8 w-auto object-contain shrink-0"
            />
            <div className="hidden sm:block h-6 w-px bg-slate-200 shrink-0" />
            <div className="hidden sm:flex flex-col justify-center min-w-0">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 leading-none">
                {info.seccion}
              </span>
              <h1 className="text-sm font-bold text-slate-900 leading-tight mt-0.5">
                {info.titulo}
              </h1>
            </div>
          </div>

          {/* Derecha: Acciones sobrias (§4.7 — barra SIP movida a SIP · Uso interno) */}
          <div className="flex items-center gap-2 shrink-0">
            {puedeVerComoGerencia && onToggleVistaGerencia && (
              <button
                type="button"
                onClick={onToggleVistaGerencia}
                title={
                  vistaComoGerencia
                    ? 'Volver a tu rol normal con herramientas de edición y SIP'
                    : 'Previsualizar SIGMA exactamente como lo ve el rol Gerencia (solo lectura, sin SIP)'
                }
                className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                  vistaComoGerencia
                    ? 'bg-indigo-50 text-indigo-800 border-indigo-300 hover:bg-indigo-100'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 hover:border-slate-300'
                }`}
              >
                {vistaComoGerencia ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5" />
                    <span className="hidden md:inline">Volver a mi rol</span>
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5" />
                    <span className="hidden md:inline">Ver como Gerencia</span>
                  </>
                )}
              </button>
            )}

            {!modoGerencia &&
              currentUser.permisos.canCreateSalidas &&
              !esInternos &&
              moduloActivo === 'costos' &&
              !activeTab.startsWith('unificada') && (
                <button
                  type="button"
                  onClick={onOpenNewSalida}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#020C54] hover:bg-[#0C1B7A] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Nueva salida</span>
                </button>
              )}

            {modoGerencia ? (
              <div
                title={`${currentUser.nombre} · Vista Gerencia (solo lectura)`}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50/60 text-slate-800 text-xs"
              >
                <div
                  className={`w-6 h-6 rounded-full ${
                    currentUser.avatarColor || 'bg-[#020C54]'
                  } text-white flex items-center justify-center font-bold text-[11px]`}
                >
                  {currentUser.nombre.slice(0, 1)}
                </div>
                <span className="font-semibold hidden sm:inline">{currentUser.nombre}</span>
                <span className="hidden lg:inline px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                  Gerencia
                </span>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab('usuarios')}
                title="Ver perfil y permisos"
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs cursor-pointer transition-colors"
              >
                <div
                  className={`w-6 h-6 rounded-full ${
                    currentUser.avatarColor || 'bg-[#020C54]'
                  } text-white flex items-center justify-center font-bold text-[11px]`}
                >
                  {currentUser.nombre.slice(0, 1)}
                </div>
                <span className="font-semibold hidden sm:inline">{currentUser.nombre}</span>
              </button>
            )}

            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                title="Cerrar sesión"
                className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg text-slate-600 hover:text-rose-700 hover:bg-rose-50 border border-slate-200 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Salir</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
