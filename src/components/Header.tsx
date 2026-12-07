import React, { useState, useEffect } from 'react';
import { useCostos } from '../context/CostosContext';
import { exportSalidasToExcel } from '../utils/excelHandler';
import { UsuarioSistema } from '../types/usuarios';
import { 
  Plus, 
  Menu, 
  LogOut, 
  Building2, 
  BookOpen,
  Wrench, 
  ShieldCheck, 
  HardHat, 
  Award, 
  Users, 
  Clock, 
  Calendar, 
  ArrowLeft, 
  LayoutDashboard, 
  TableProperties, 
  Briefcase, 
  Layers, 
  FileText, 
  Truck, 
  Database, 
  DollarSign,
  Presentation,
  Boxes,
  ShoppingBag,
  ArrowRightLeft
} from 'lucide-react';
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
}

const MENU_DANIELA_TOP = [
  { id: 'unificada-sip', label: 'Sábana Master Unificado', icon: Database, title: 'Sábana Unificada SIP & ECO (Formato Oficial)', badge: '100.9k filas' },
  { id: 'cuentas-auxiliares', label: 'Cuentas Auxiliares', icon: BookOpen, title: 'Definiciones SIP: Cuentas Auxiliares Activas por Clasificación', badge: '472 activas', badgeTone: 'emerald' as const },
  { id: 'unificada-consumos', label: 'Monitor SIP: Consumos', icon: Boxes, title: 'Consumos de Almacén SIP 2026 (Externos e Internos)', badge: '69,713' },
  { id: 'unificada-compras', label: 'Solicitud contra Compras SIP', icon: ShoppingBag, title: 'SC vs OC y Recepciones SIP 2026', badge: '23,540' },
  { id: 'unificada-servicios', label: 'Servicios Ejecutados', icon: Wrench, title: 'Consulta Servicios Ejecutados SIP (Almacén ALMSE)', badge: '2,599', badgeTone: 'emerald' as const },
  { id: 'unificada-correcciones', label: 'Correcciones', icon: ArrowRightLeft, title: 'Auditoría y Reclasificaciones', badge: '427', badgeTone: 'purple' as const },
  { id: 'internos-mdo-tabla', label: 'MDO & Horas Máquina (Al Cierre)', icon: HardHat, title: 'Tabla MDO & Horas Máquina al Cierre' },
  { id: 'catalogo-precios', label: 'Catálogo de Precios SIP', icon: DollarSign, title: 'Auditoría OC vs Despachos', badge: 'Precios' }
];

export const Header: React.FC<HeaderProps> = ({
  activeTab = 'dashboard',
  setActiveTab,
  onOpenNewSalida,
  currentUser,
  onLogout,
  entornoActivo = 'externos',
  onCambiarEntorno,
  moduloActivo = 'costos',
  onCambiarModulo,
  onToggleMobileSidebar
}) => {
  const [currentDateTime, setCurrentDateTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setCurrentDateTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const formattedTime = currentDateTime.toLocaleTimeString('es-VE', { 
    hour: '2-digit', 
    minute: '2-digit', 
    second: '2-digit',
    hour12: true 
  });

  const formattedDate = currentDateTime.toLocaleDateString('es-VE', { 
    weekday: 'short', 
    day: '2-digit', 
    month: 'short', 
    year: 'numeric' 
  });

  const esInternos = entornoActivo === 'internos';

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-slate-200/90 shadow-xs select-none">
      {/* 1. FILA SUPERIOR: LOGO OFICIAL TIMACA + TÍTULO DEL SISTEMA (ESTILO DANIELA RIVEROS) */}
      <div className="max-w-[1920px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between py-2.5 gap-3">
          
          {/* LADO IZQUIERDO: LOGO INSTITUCIONAL AMPLIO + TÍTULO OFICIAL SIN SOLAPAMIENTO */}
          <div className="flex items-center gap-3 flex-1 min-w-0 overflow-hidden">
            {/* Botón menú móvil */}
            <button
              onClick={onToggleMobileSidebar}
              className="md:hidden p-2 rounded-xl text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
              title="Abrir menú de navegación"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 min-w-0 flex-1">
              <img
                src="/timaca-logo.png"
                alt="TIMACA — Taller Industrial Metalúrgico Antonio, C.A."
                className="h-8 sm:h-10 w-auto object-contain shrink-0 select-none"
              />
              <div className="hidden sm:block h-7 w-px bg-slate-200 shrink-0" />
              <div className="hidden sm:flex flex-col justify-center min-w-0 flex-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h1 className="text-xs xl:text-sm font-extrabold text-slate-900 tracking-tight leading-tight truncate">
                    SISTEMA DE GESTIÓN Y AUDITORÍA DE COSTOS
                  </h1>
                  <span className="text-[10px] font-bold font-mono px-1.5 py-0.5 rounded-full bg-blue-50 text-[#0f2952] border border-blue-200 shrink-0">
                    2026
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 font-medium leading-tight truncate">
                  Núcleo SIP • Consulta Rápida • Costos Externos e Internos
                </p>
              </div>
            </div>
          </div>

          {/* LADO DERECHO: ENTORNO + HORA/FECHA + NUEVA SALIDA + USUARIO */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Switch de Entorno: Externos vs Internos */}
            {onCambiarEntorno && (
              <div className="hidden xl:inline-flex bg-slate-100 p-0.5 rounded-xl border border-slate-200 text-[11px] font-bold shrink-0">
                <button
                  onClick={() => onCambiarEntorno('externos')}
                  className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                    !esInternos 
                      ? 'bg-white text-slate-900 shadow-xs font-black' 
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Proyectos Externos
                </button>
                <button
                  onClick={() => onCambiarEntorno('internos')}
                  className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                    esInternos 
                      ? 'bg-white text-slate-900 shadow-xs font-black' 
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Proyectos Internos
                </button>
              </div>
            )}

            {/* Reloj y Fecha */}
            <div 
              className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono text-slate-700 shadow-2xs select-none"
              title="Hora oficial de Venezuela y fecha actual"
            >
              <div className="flex items-center gap-1.5 font-bold text-blue-700">
                <Clock className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>{formattedTime}</span>
              </div>
              <span className="text-slate-300">|</span>
              <div className="flex items-center gap-1.5 font-semibold text-slate-600">
                <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span>{formattedDate}</span>
              </div>
            </div>

            {/* Botón Nueva Salida */}
            {currentUser.permisos.canCreateSalidas && !esInternos && moduloActivo === 'costos' && (
              <button
                onClick={onOpenNewSalida}
                className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-all shadow-xs whitespace-nowrap cursor-pointer active:scale-95"
              >
                <Plus className="w-3.5 h-3.5 text-white" />
                <span className="hidden sm:inline">Nueva Salida</span>
              </button>
            )}

            {/* Usuario Activo */}
            <button
              onClick={() => setActiveTab('usuarios')}
              title="Ver perfil y permisos"
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs cursor-pointer shadow-2xs transition-colors"
            >
              <div className={`w-6 h-6 rounded-full ${currentUser.avatarColor || 'bg-blue-600'} text-white flex items-center justify-center font-bold text-[10px]`}>
                {currentUser.nombre.slice(0, 1)}
              </div>
              <span className="font-semibold hidden sm:inline">{currentUser.nombre}</span>
              <span className="text-[10px] hidden md:inline text-slate-400">({currentUser.rol})</span>
            </button>

            {/* Cerrar Sesión */}
            {onLogout && (
              <button
                onClick={onLogout}
                title="Cerrar sesión"
                className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 shadow-2xs transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 text-rose-600" />
                <span className="hidden md:inline">Salir</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 2. FILA INFERIOR: SUBNAV TABS DE DANIELA COMPARTIDO (EXTERNOS E INTERNOS) */}
      {moduloActivo === 'costos' && (
        <div className="border-t border-slate-200 bg-white shadow-2xs">
          <div className="max-w-[1920px] mx-auto px-4 sm:px-6 lg:px-8 flex items-center gap-1 overflow-x-auto no-scrollbar scroll-smooth">
            {MENU_DANIELA_TOP.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;

              const badgeColor =
                item.badgeTone === 'emerald'
                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                  : item.badgeTone === 'purple'
                    ? 'bg-purple-100 text-purple-700 border border-purple-200'
                    : isActive
                      ? 'bg-blue-100 text-blue-800 border border-blue-200'
                      : 'bg-slate-100 text-slate-600 border border-slate-200';

              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`flex items-center gap-2 px-3.5 py-2.5 text-xs font-bold whitespace-nowrap transition-all border-b-2 cursor-pointer shrink-0 ${
                    isActive
                      ? 'border-blue-600 text-blue-700 bg-blue-50/50'
                      : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                  title={item.title}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-blue-600' : 'text-slate-400'}`} />
                  <span>{item.label}</span>
                  {item.badge && (
                    <span className={`text-[10px] font-mono font-bold px-1.5 py-0.2 rounded-full ${badgeColor}`}>
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </header>
  );
};
