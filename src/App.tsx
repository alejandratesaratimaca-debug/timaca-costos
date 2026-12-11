/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, Suspense, lazy } from 'react';
import { RecuperarClaveModal } from './components/RecuperarClaveModal';
import { CostosProvider, useCostos } from './context/CostosContext';
import { FiltrosGlobalesProvider, useFiltrosGlobales } from './context/FiltrosGlobalesContext';
import { ExploradorDetalleProvider } from './context/ExploradorDetalleContext';
import type { DanielaSubTab } from './components/daniela/InternosDanielaSuiteView';
import { ExploradorDetalle } from './components/ExploradorDetalle';
import { limpiarCacheCostosCentral } from './services/costosCentralService';
import { FiltrosGlobalesBar } from './components/FiltrosGlobalesBar';
import { Header } from './components/Header';
import { Sidebar, SIP_TAB_IDS } from './components/Sidebar';
import { LoginPortadaView } from './components/LoginPortadaView';
import { VersionUpdateNotifier } from './components/VersionUpdateNotifier';
import { SalidaCosto } from './types/costos';
import {
  UsuarioSistema,
  USUARIOS_INICIALES_TIMACA,
  esRolGerencia,
  puedeActivarVistaGerencia,
} from './types/usuarios';
import { SuiteModulo } from './types/suite';
import { 
  FolderCheck, 
  ArrowLeft, 
  AlertTriangle,
  LayoutDashboard,
  CalendarDays,
  CalendarRange,
  Briefcase,
  TableProperties,
  Layers,
  FileText,
  DollarSign,
  Clock,
  Eye,
  EyeOff
} from 'lucide-react';
import { restaurarSesion, cerrarSesion } from './lib/auth';
import {
  pullCloudCapexFlotaOverrides,
  pullCloudCorrecciones,
  pullCloudMdoAsignaciones,
  pullCloudPreciosManuales,
} from './services/costosCloudSync';

// Lazy loaded views for ultra-fast bundle load and isolated memory consumption
const ImportacionesSincronizacionView = lazy(() => import('./components/ImportacionesSincronizacionView').then(m => ({ default: m.ImportacionesSincronizacionView })));
const DashboardView = lazy(() => import('./components/DashboardView').then(m => ({ default: m.DashboardView })));
const ResumenTimacaView = lazy(() => import('./components/ResumenTimacaView').then(m => ({ default: m.ResumenTimacaView })));
const TableroEjecutivoExternosView = lazy(() => import('./components/TableroEjecutivoExternosView').then(m => ({ default: m.TableroEjecutivoExternosView })));
const InternosDanielaSuiteView = lazy(() => import('./components/daniela/InternosDanielaSuiteView').then(m => ({ default: m.InternosDanielaSuiteView })));
const InternosHubView = lazy(() => import('./components/internos/InternosHubView').then(m => ({ default: m.InternosHubView })));
const ProyectosView = lazy(() => import('./components/ProyectosView').then(m => ({ default: m.ProyectosView })));
const SemanaSemanaView = lazy(() => import('./components/SemanaSemanaView').then(m => ({ default: m.SemanaSemanaView })));
const MesMesView = lazy(() => import('./components/MesMesView').then(m => ({ default: m.MesMesView })));
const InformeMensualView = lazy(() => import('./components/InformeMensualView').then(m => ({ default: m.InformeMensualView })));
const InformeExternosSigmaView = lazy(() => import('./components/InformeExternosSigmaView').then(m => ({ default: m.InformeExternosSigmaView })));
const CategoriaDetalleView = lazy(() => import('./components/CategoriaDetalleView').then(m => ({ default: m.CategoriaDetalleView })));
const MatrizProyectosCategoriasView = lazy(() => import('./components/MatrizProyectosCategoriasView').then(m => ({ default: m.MatrizProyectosCategoriasView })));
const MatrizProyectosAnteriorView = lazy(() => import('./components/MatrizProyectosAnteriorView').then(m => ({ default: m.MatrizProyectosAnteriorView })));
const DesglosePartidaView = lazy(() => import('./components/DesglosePartidaView').then(m => ({ default: m.DesglosePartidaView })));
const ManoObraDiariaView = lazy(() => import('./components/ManoObraDiariaView').then(m => ({ default: m.ManoObraDiariaView })));
const ManoObraGerencialView = lazy(() => import('./components/ManoObraGerencialView').then(m => ({ default: m.ManoObraGerencialView })));
const UsuariosView = lazy(() => import('./components/UsuariosView').then(m => ({ default: m.UsuariosView })));
const MasterUnificadoSipView = lazy(() => import('./components/MasterUnificadoSipView').then(m => ({ default: m.MasterUnificadoSipView })));
const CatalogoPreciosView = lazy(() => import('./components/CatalogoPreciosView').then(m => ({ default: m.CatalogoPreciosView })));
const CatalogoPreciosAnteriorView = lazy(() => import('./components/CatalogoPreciosAnteriorView').then(m => ({ default: m.CatalogoPreciosAnteriorView })));
const HerramientasModuleView = lazy(() => import('./components/herramientas/HerramientasModuleView').then(m => ({ default: m.HerramientasModuleView })));
const CertificadosModuleView = lazy(() => import('./components/certificados/CertificadosModuleView').then(m => ({ default: m.CertificadosModuleView })));
const SIPPmhModuleView = lazy(() => import('./components/sip-pmh/SIPPmhModuleView').then(m => ({ default: m.SIPPmhModuleView })));
const RRHHModuleView = lazy(() => import('./components/rrhh/RRHHModuleView').then(m => ({ default: m.RRHHModuleView })));
const ImportModal = lazy(() => import('./components/ImportModal').then(m => ({ default: m.ImportModal })));
const SalidaFormModal = lazy(() => import('./components/SalidaFormModal').then(m => ({ default: m.SalidaFormModal })));

function ViewLoader({ message = 'Cargando módulo...' }: { message?: string }) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[380px] p-8 text-center animate-fadeIn">
      <div className="w-10 h-10 rounded-full border-3 border-blue-100 border-t-blue-600 animate-spin mb-3" />
      <p className="text-xs font-bold text-slate-700 tracking-tight">{message}</p>
      <p className="text-[11px] text-slate-400 mt-0.5">Preparando datos del sistema TIMACA</p>
    </div>
  );
}

interface ContentErrorBoundaryProps {
  children: React.ReactNode;
  activeKey: string;
  onResetToDashboard: () => void;
}

interface ContentErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  errorKey: string;
}

class ContentErrorBoundary extends React.Component<ContentErrorBoundaryProps, ContentErrorBoundaryState> {
  constructor(props: ContentErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null, errorKey: props.activeKey };
  }

  static getDerivedStateFromError(error: Error): Partial<ContentErrorBoundaryState> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('Error capturado en vista:', error, errorInfo);
  }

  componentDidUpdate(prevProps: ContentErrorBoundaryProps) {
    if (prevProps.activeKey !== this.props.activeKey && this.state.hasError) {
      this.setState({ hasError: false, error: null, errorKey: this.props.activeKey });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="bg-white rounded-2xl p-6 sm:p-8 border border-amber-200 shadow-sm max-w-2xl mx-auto my-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto border border-amber-200">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-900">Observación en la vista seleccionada</h3>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              Ocurrió un detalle al procesar los datos de esta sección. Puedes reintentar o regresar al menú principal; los demás módulos continúan operativos.
            </p>
          </div>
          {this.state.error && (
            <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl text-left text-xs font-mono text-slate-700 overflow-x-auto max-h-36 select-all">
              {this.state.error.message}
            </div>
          )}
          <div className="pt-2 flex flex-wrap justify-center gap-3">
            <button
              onClick={() => this.setState({ hasError: false, error: null })}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold transition-colors cursor-pointer border border-slate-300"
            >
              Reintentar Vista
            </button>
            <button
              onClick={() => {
                this.setState({ hasError: false, error: null });
                this.props.onResetToDashboard();
              }}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-colors shadow-xs cursor-pointer"
            >
              Volver al Dashboard Principal
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

const AUTH_STATE_STORAGE_KEY = 'TIMACA_AUTH_STATE_ACTIVE_V1';
const ACTIVE_USER_STORAGE_KEY = 'TIMACA_ACTIVE_USER_ID_V7_PERMISOS_HSE';
const ACTIVE_TAB_STORAGE_KEY = 'TIMACA_ACTIVE_TAB_NAV';
const ACTIVE_CAT_STORAGE_KEY = 'TIMACA_ACTIVE_CAT_NAV';
const ACTIVE_PARTIDA_STORAGE_KEY = 'TIMACA_ACTIVE_PARTIDA_NAV';
const ENTORNO_STORAGE_KEY = 'TIMACA_ENTORNO_ACTIVO';
const MODULO_STORAGE_KEY = 'TIMACA_MODULO_SUITE_ACTIVO';
const VISTA_GERENCIA_STORAGE_KEY = 'TIMACA_VISTA_COMO_GERENCIA_V1';

function AppContent() {
  const { filtros } = useFiltrosGlobales();
  const {
    setSelectedMes,
    setSelectedCuentaAuxiliar,
    setSelectedCategoria,
  } = useCostos();

  // Puente ligero: conecta los filtros globales (§4.1–§4.2) con CostosContext sin alterar sus consultas
  useEffect(() => {
    if (filtros.tipoPeriodo === 'acumulado') {
      setSelectedMes('all');
    } else if (filtros.tipoPeriodo === 'mes') {
      setSelectedMes(String(filtros.mes));
    } else {
      setSelectedMes('all');
    }
  }, [filtros.tipoPeriodo, filtros.mes, setSelectedMes]);

  useEffect(() => {
    if (filtros.cuentaAuxiliar) {
      setSelectedCuentaAuxiliar(filtros.cuentaAuxiliar);
    } else if (filtros.proyectos.length === 1) {
      setSelectedCuentaAuxiliar(filtros.proyectos[0]);
    } else {
      setSelectedCuentaAuxiliar('all');
    }
  }, [filtros.cuentaAuxiliar, filtros.proyectos, setSelectedCuentaAuxiliar]);

  useEffect(() => {
    setSelectedCategoria(filtros.categoria || 'all');
  }, [filtros.categoria, setSelectedCategoria]);

  // Estado del Menú Lateral (Sidebar): Expandido por defecto para mostrar Proyectos Externos y Proyectos Internos
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    const saved = localStorage.getItem('TIMACA_SIDEBAR_COLLAPSED');
    if (saved !== null) return saved === 'true';
    return false;
  });
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Modo «Ver como Gerencia» (D20): disponible para rol Administrador o permiso canViewAsGerencia.
  // Se persiste solo en sessionStorage para no alterar el rol real del usuario.
  const [vistaComoGerencia, setVistaComoGerencia] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(VISTA_GERENCIA_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  const handleToggleVistaGerencia = () => {
    setVistaComoGerencia((prev) => {
      const next = !prev;
      try {
        if (next) {
          sessionStorage.setItem(VISTA_GERENCIA_STORAGE_KEY, '1');
        } else {
          sessionStorage.removeItem(VISTA_GERENCIA_STORAGE_KEY);
        }
      } catch {}
      return next;
    });
  };

  const handleToggleSidebarCollapsed = (collapsed: boolean) => {
    localStorage.setItem('TIMACA_SIDEBAR_COLLAPSED', String(collapsed));
    setSidebarCollapsed(collapsed);
  };

  // Separador de Suite Macro (Costos, Herramientas, SIP PMH, Certificados)
  const [moduloActivo, setModuloActivoState] = useState<SuiteModulo>(() => {
    const saved = localStorage.getItem(MODULO_STORAGE_KEY) as SuiteModulo;
    if (saved === 'rrhh' || saved === 'dotacion' || saved === 'seguridad') {
      localStorage.setItem(MODULO_STORAGE_KEY, 'costos');
      return 'costos';
    }
    return saved || 'costos';
  });

  const handleCambiarModulo = (nuevoModulo: SuiteModulo) => {
    localStorage.setItem(MODULO_STORAGE_KEY, nuevoModulo);
    setModuloActivoState(nuevoModulo);
  };

  // Separación Primaria: Proyectos Externos (Obras/Clientes) vs Proyectos Internos (Planta/Flota)
  const [entornoActivo, setEntornoActivoState] = useState<'externos' | 'internos'>(() => {
    return (localStorage.getItem(ENTORNO_STORAGE_KEY) as 'externos' | 'internos') || 'externos';
  });

  const handleCambiarEntorno = (nuevoEntorno: 'externos' | 'internos') => {
    if (currentUser?.permisos?.ambitoEdicion === 'externos' && nuevoEntorno === 'internos') {
      return; // Bloqueado: acceso restringido a proyectos externos
    }
    if (currentUser?.permisos?.ambitoEdicion === 'internos' && nuevoEntorno === 'externos') {
      return; // Bloqueado: acceso restringido a proyectos internos
    }
    localStorage.setItem(ENTORNO_STORAGE_KEY, nuevoEntorno);
    setEntornoActivoState(nuevoEntorno);
    if (nuevoEntorno === 'internos') {
      setActiveTab('internos-dashboard');
    } else {
      setActiveTab('dashboard');
    }
  };

  // Subtabs para vistas agrupadas en Costos Externos
  const [dashboardSubTab, setDashboardSubTab] = useState<'resumen' | 'meses' | 'semanas'>(() => {
    const saved = localStorage.getItem(ACTIVE_TAB_STORAGE_KEY);
    if (saved === 'semanas') return 'semanas';
    if (saved === 'meses') return 'meses';
    return 'resumen';
  });

  const [proyectosSubTab, setProyectosSubTab] = useState<'cuentas' | 'matriz' | 'categorias' | 'desglose'>(() => {
    const saved = localStorage.getItem(ACTIVE_TAB_STORAGE_KEY);
    if (saved === 'categorias') return 'categorias';
    if (saved === 'desglose-partida') return 'desglose';
    if (saved === 'proyectos') return 'cuentas';
    return 'matriz';
  });

  const [informeSubTab, setInformeSubTab] = useState<'ppt' | 'catalogo'>(() => {
    const saved = localStorage.getItem(ACTIVE_TAB_STORAGE_KEY);
    if (saved === 'catalogo-precios') return 'catalogo';
    return 'ppt';
  });

  const [activeTab, setActiveTabState] = useState<string>(() => {
    // Redirección de ruta vieja en URL (ej. ?tab=matriz-proyectos o /matriz-proyectos) -> proyectos-timaca (D2)
    try {
      const params = new URLSearchParams(window.location.search);
      const urlTab = params.get('tab');
      if (urlTab === 'matriz-proyectos' || urlTab === 'proyectos') {
        params.set('tab', 'proyectos-timaca');
        const nextUrl = `${window.location.pathname}?${params.toString()}${window.location.hash}`;
        window.history.replaceState({}, '', nextUrl);
        return 'proyectos-timaca';
      }
      if (urlTab) return urlTab;
      if (window.location.pathname.includes('matriz-proyectos')) {
        window.history.replaceState({}, '', '/?tab=proyectos-timaca');
        return 'proyectos-timaca';
      }
    } catch {
      // ignore URL parse errors
    }

    const saved = localStorage.getItem(ACTIVE_TAB_STORAGE_KEY);
    const savedEntorno = localStorage.getItem(ENTORNO_STORAGE_KEY);
    if (saved && saved.startsWith('unificada')) return saved;
    if (savedEntorno === 'internos') {
      return saved && saved.startsWith('internos-') ? saved : 'internos-dashboard';
    }
    if (saved === 'hoja-motivos' || saved === 'sigma-sip') return 'unificada-sip';
    if (saved === 'semanas' || saved === 'meses') return 'dashboard';
    if (saved === 'matriz-proyectos' || saved === 'proyectos') return 'proyectos-timaca';
    if (saved === 'categorias' || saved === 'desglose-partida') return 'analisis-categoria';
    return saved || 'dashboard';
  });

  const setActiveTab = (tab: string) => {
    let resolvedTab = tab;
    if (tab === 'semanas') {
      resolvedTab = 'dashboard';
      setDashboardSubTab('semanas');
    } else if (tab === 'meses') {
      resolvedTab = 'dashboard';
      setDashboardSubTab('meses');
    } else if (tab === 'matriz-proyectos') {
      resolvedTab = 'proyectos-timaca';
      setProyectosSubTab('matriz');
    } else if (tab === 'proyectos') {
      resolvedTab = 'proyectos-timaca';
    } else if (tab === 'categorias') {
      resolvedTab = 'analisis-categoria';
    } else if (tab === 'cat-materiales') {
      setSelectedCategoriaParaDetalle('Materiales Directos');
      resolvedTab = 'cat-materiales';
    } else if (tab === 'cat-servicios') {
      setSelectedCategoriaParaDetalle('Servicios');
      resolvedTab = 'cat-servicios';
    } else if (tab === 'desglose-partida') {
      resolvedTab = 'proyectos-timaca';
      setProyectosSubTab('desglose');
    }

    localStorage.setItem(ACTIVE_TAB_STORAGE_KEY, resolvedTab);
    setActiveTabState(resolvedTab);

    // Mantener la pestaña activa sincronizada en la URL (y redirigir rutas viejas)
    try {
      const params = new URLSearchParams(window.location.search);
      params.set('tab', resolvedTab);
      const nextUrl = `${window.location.pathname}?${params.toString()}${window.location.hash}`;
      window.history.replaceState({}, '', nextUrl);
    } catch {
      // ignore
    }
  };

  const [selectedCategoriaParaDetalle, setSelectedCategoriaParaDetalleState] = useState<string>(() => {
    return localStorage.getItem(ACTIVE_CAT_STORAGE_KEY) || 'Materiales Directos';
  });

  const setSelectedCategoriaParaDetalle = (cat: string) => {
    localStorage.setItem(ACTIVE_CAT_STORAGE_KEY, cat);
    setSelectedCategoriaParaDetalleState(cat);
  };

  const [selectedPartidaDetalle, setSelectedPartidaDetalleState] = useState<{ concepto: string; categoria: string; proyectoCodigo?: string; mesNum?: number } | null>(() => {
    try {
      const saved = localStorage.getItem(ACTIVE_PARTIDA_STORAGE_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const setSelectedPartidaDetalle = (detalle: { concepto: string; categoria: string; proyectoCodigo?: string; mesNum?: number } | null) => {
    if (detalle) {
      localStorage.setItem(ACTIVE_PARTIDA_STORAGE_KEY, JSON.stringify(detalle));
    } else {
      localStorage.removeItem(ACTIVE_PARTIDA_STORAGE_KEY);
    }
    setSelectedPartidaDetalleState(detalle);
  };

  const [selectedProyectoParaDetalle, setSelectedProyectoParaDetalle] = useState<string>('TTE-C-0706');
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [suiteAnteriorSubTab, setSuiteAnteriorSubTab] = useState<DanielaSubTab>('resumen');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [salidaToEdit, setSalidaToEdit] = useState<SalidaCosto | null>(null);

  // Active User State
  const [currentUser, setCurrentUser] = useState<UsuarioSistema>(() => {
    const savedId = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
    if (savedId) {
      const found = USUARIOS_INICIALES_TIMACA.find(u => u.id === savedId);
      if (found) return found;
    }
    return USUARIOS_INICIALES_TIMACA[0];
  });

  // Authentication State
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return false;
  });

  // La sesión real la guarda Supabase Auth: al abrir SIGMA se valida y se carga el perfil.
  const [verificandoSesion, setVerificandoSesion] = useState(true);
  useEffect(() => {
    let activo = true;
    restaurarSesion()
      .then((usuario) => {
        if (activo && usuario) {
          setCurrentUser(usuario);
          setIsAuthenticated(true);
        }
      })
      .finally(() => {
        if (activo) setVerificandoSesion(false);
      });
    return () => {
      activo = false;
    };
  }, []);

  // Hidratar cambios compartidos desde Supabase (reclasificaciones, recepciones manuales, CAPEX/flota, MDO, precios)
  useEffect(() => {
    if (!isAuthenticated) return;
    try {
      if (currentUser) {
        localStorage.setItem('TIMACA_AUTH_USER', JSON.stringify(currentUser));
        localStorage.setItem('TIMACA_ACTIVE_USER_ID', currentUser.id);
      }
    } catch {}
    void Promise.all([
      pullCloudCorrecciones(true),
      pullCloudCapexFlotaOverrides(),
      pullCloudMdoAsignaciones(),
      pullCloudPreciosManuales(),
    ]);
  }, [isAuthenticated, currentUser]);

  const handleLoginSuccess = (
    user: UsuarioSistema, 
    entorno?: 'externos' | 'internos', 
    modulo?: SuiteModulo,
    targetTab?: string
  ) => {
    setCurrentUser(user);
    setIsAuthenticated(true);
    
    // Si el usuario seleccionó un módulo o departamento específico al iniciar sesión
    const chosenModulo = modulo || 'costos';
    setModuloActivoState(chosenModulo);
    localStorage.setItem(MODULO_STORAGE_KEY, chosenModulo);

    let chosen = entorno || entornoActivo;
    if (user.permisos?.ambitoEdicion === 'internos') {
      chosen = 'internos';
    } else if (user.permisos?.ambitoEdicion === 'externos') {
      chosen = 'externos';
    } else if (!entorno && user.rol === 'Analista de Costos Internos') {
      chosen = 'internos';
    }
    setEntornoActivoState(chosen);
    localStorage.setItem(ENTORNO_STORAGE_KEY, chosen);

    // Mantener menú lateral expandido por defecto para acceso directo a Externos e Internos
    setSidebarCollapsed(false);
    localStorage.setItem('TIMACA_SIDEBAR_COLLAPSED', 'false');

    if (targetTab) {
      setActiveTab(targetTab);
    } else if (esRolGerencia(user)) {
      setEntornoActivoState('externos');
      localStorage.setItem(ENTORNO_STORAGE_KEY, 'externos');
      setActiveTab('resumen-timaca');
    } else if (chosenModulo === 'costos') {
      setActiveTab(chosen === 'internos' ? 'internos-dashboard' : 'dashboard');
    }
  };

  const esGerenciaReal = esRolGerencia(currentUser);
  const puedeVerComoGerencia = puedeActivarVistaGerencia(currentUser);
  const modoGerenciaActivo = esGerenciaReal || (puedeVerComoGerencia && vistaComoGerencia);

  // Salvaguarda §9.3: en rol Gerencia (real o simulado) se ocultan y bloquean las rutas de SIP · Uso interno y modales de escritura
  useEffect(() => {
    if (!modoGerenciaActivo) return;
    if (moduloActivo !== 'costos') {
      setModuloActivoState('costos');
      localStorage.setItem(MODULO_STORAGE_KEY, 'costos');
    }
    if (SIP_TAB_IDS.has(activeTab)) {
      setEntornoActivoState('externos');
      localStorage.setItem(ENTORNO_STORAGE_KEY, 'externos');
      setActiveTab('resumen-timaca');
    }
    if (isFormOpen) setIsFormOpen(false);
    if (isImportOpen) setIsImportOpen(false);
  }, [modoGerenciaActivo, moduloActivo, activeTab, isFormOpen, isImportOpen]);

  // Salvaguarda: Bloquear acceso a internos si el usuario tiene ámbito restringido a externos
  useEffect(() => {
    if (modoGerenciaActivo) return;
    if (currentUser?.permisos?.ambitoEdicion === 'externos') {
      if (entornoActivo !== 'externos') {
        setEntornoActivoState('externos');
        localStorage.setItem(ENTORNO_STORAGE_KEY, 'externos');
      }
      if (activeTab.startsWith('internos-') || activeTab === 'usuarios') {
        setActiveTab('dashboard');
      }
    }
  }, [currentUser, entornoActivo, activeTab, modoGerenciaActivo]);

  const handleLogout = () => {
    void cerrarSesion();
    setIsAuthenticated(false);
    setVistaComoGerencia(false);
    try {
      sessionStorage.removeItem(VISTA_GERENCIA_STORAGE_KEY);
    } catch {}
    localStorage.removeItem(AUTH_STATE_STORAGE_KEY);
    setActiveTab('unificada-sip');
  };

  const handleOpenNewSalida = () => {
    setSalidaToEdit(null);
    setIsFormOpen(true);
  };

  const handleEditSalida = (salida: SalidaCosto) => {
    setSalidaToEdit(salida);
    setIsFormOpen(true);
  };

  if (verificandoSesion) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#020C54] text-white text-sm">
        Verificando sesión…
      </div>
    );
  }

  // Si no está autenticado, mostrar Portada con Separación Primaria
  if (!isAuthenticated) {
    return (
      <>
        <VersionUpdateNotifier />
        <LoginPortadaView 
          onLoginSuccess={handleLoginSuccess}
          entornoInicial={entornoActivo}
          moduloInicial={moduloActivo}
        />
      </>
    );
  }

  const esInternos = entornoActivo === 'internos';

  return (
    <div className={`min-h-screen font-sans antialiased flex flex-row transition-colors duration-500 text-[13px] ${
      activeTab.startsWith('unificada')
        ? 'bg-white text-[#1E293B] selection:bg-[#020C54] selection:text-white'
        : esInternos 
        ? 'bg-[#cbd5e1]/75 text-slate-900 selection:bg-sky-500 selection:text-white' 
        : 'bg-[#F8FAFC] text-[#1E293B] selection:bg-[#020C54] selection:text-white'
    }`}>
      <VersionUpdateNotifier />
      {/* Menú Lateral (Sidebar Empresarial TIMACA) */}
      <Sidebar
        moduloActivo={moduloActivo}
        onCambiarModulo={handleCambiarModulo}
        entornoActivo={entornoActivo}
        onCambiarEntorno={handleCambiarEntorno}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        currentUser={currentUser}
        onLogout={handleLogout}
        isCollapsed={sidebarCollapsed}
        setIsCollapsed={handleToggleSidebarCollapsed}
        mobileOpen={mobileSidebarOpen}
        setMobileOpen={setMobileSidebarOpen}
        modoGerencia={modoGerenciaActivo}
      />

      {/* Contenedor Principal (TopBar Header + Contenido + Footer) */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        {puedeVerComoGerencia && vistaComoGerencia && (
          <div className="bg-indigo-950 text-indigo-50 px-4 py-1.5 text-xs flex flex-wrap items-center justify-between gap-2 border-b border-indigo-800">
            <div className="flex items-center gap-2">
              <Eye className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
              <span>
                <strong>Vista Gerencia activa (solo lectura)</strong> · Estás viendo Resumen TIMACA, Proyectos Externos, Proyectos Internos e Informes de Gestión sin SIP · Uso interno. Tu rol de edición no ha cambiado.
              </span>
            </div>
            <button
              type="button"
              onClick={handleToggleVistaGerencia}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-white font-semibold transition-colors cursor-pointer shrink-0"
            >
              <EyeOff className="w-3.5 h-3.5" />
              Volver a mi rol
            </button>
          </div>
        )}
        <Header
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          onOpenNewSalida={handleOpenNewSalida}
          onOpenImport={() => setIsImportOpen(true)}
          currentUser={currentUser}
          onLogout={handleLogout}
          entornoActivo={entornoActivo}
          onCambiarEntorno={handleCambiarEntorno}
          moduloActivo={moduloActivo}
          onCambiarModulo={handleCambiarModulo}
          onToggleMobileSidebar={() => setMobileSidebarOpen(!mobileSidebarOpen)}
          modoGerencia={modoGerenciaActivo}
          puedeVerComoGerencia={puedeVerComoGerencia}
          vistaComoGerencia={vistaComoGerencia}
          onToggleVistaGerencia={handleToggleVistaGerencia}
        />

        {/* Barra unificada de filtros globales (§4.1, §4.2, §4.3, §4.4) */}
        {moduloActivo === 'costos' && (
          <FiltrosGlobalesBar activeTab={activeTab} entornoActivo={entornoActivo} />
        )}

        {/* Main Container */}
        <main
          data-decimales={filtros.mostrarDecimales ? '1' : '0'}
          className="flex-1 max-w-[1920px] w-full mx-auto px-3 sm:px-6 lg:px-8 py-5"
        >
          <ContentErrorBoundary
            activeKey={`${moduloActivo}-${entornoActivo}-${activeTab}-${dashboardSubTab}-${proyectosSubTab}-${informeSubTab}`}
            onResetToDashboard={() => {
              handleCambiarModulo('costos');
              handleCambiarEntorno('externos');
              setActiveTab('dashboard');
              setDashboardSubTab('resumen');
            }}
          >
            <Suspense fallback={<ViewLoader />}>
        
        {/* ================= MÓDULO 1: SISTEMA DE HERRAMIENTAS ================= */}
        {moduloActivo === 'herramientas' && (
          <HerramientasModuleView
            currentUser={currentUser}
            onVolver={() => handleCambiarModulo('costos')}
            onGoToCostosInternos={() => {
              handleCambiarModulo('costos');
              handleCambiarEntorno('internos');
              setActiveTab('internos-infra');
            }}
          />
        )}

        {/* ================= MÓDULO 3: SIP DE PMH EN CAMPO ================= */}
        {moduloActivo === 'sip-pmh' && (
          <SIPPmhModuleView
            currentUser={currentUser}
            onVolver={() => handleCambiarModulo('costos')}
            onGoToProyecto={(cuenta: string) => {
              handleCambiarModulo('costos');
              handleCambiarEntorno('externos');
              setSelectedProyectoParaDetalle(cuenta);
              setActiveTab('proyectos');
            }}
          />
        )}

        {/* ================= MÓDULO 6: CERTIFICADOS & CURSOS TÉCNICOS ================= */}
        {moduloActivo === 'certificados' && (
          <CertificadosModuleView
            currentUser={currentUser}
            onVolver={() => handleCambiarModulo('costos')}
            onGoToGruas={() => {
              handleCambiarModulo('costos');
              handleCambiarEntorno('internos');
              setActiveTab('internos-gruas');
            }}
          />
        )}

        {/* ================= MÓDULO 7: RECURSOS HUMANOS (TIMACA) ================= */}
        {moduloActivo === 'rrhh' && (
          <RRHHModuleView
            currentUser={currentUser}
            onVolver={() => handleCambiarModulo('costos')}
          />
        )}

        {/* ================= MÓDULO PRINCIPAL: DEPARTAMENTO DE COSTOS ================= */}
        {moduloActivo === 'costos' && (
          activeTab === 'unificada-sip' || activeTab === 'unificada-consumos' || activeTab === 'unificada-compras' || activeTab === 'unificada-servicios' || activeTab === 'unificada-correcciones' ? (
            <MasterUnificadoSipView
              currentUser={currentUser}
              initialSubTab={
                activeTab === 'unificada-consumos' ? 'consumos' :
                activeTab === 'unificada-compras' ? 'compras' :
                activeTab === 'unificada-servicios' ? 'servicios' :
                activeTab === 'unificada-correcciones' ? 'correcciones' : 'unificada'
              }
            />
          ) : activeTab === 'cuentas-auxiliares' || activeTab === 'internos-mdo-tabla' ? (
            <InternosDanielaSuiteView
              activeSubTab={activeTab === 'internos-mdo-tabla' ? 'mdo_tabla' : 'cuentas_auxiliares'}
              onSelectSubTab={(sub) => {
                if (sub === 'cuentas_auxiliares') {
                  setActiveTab('cuentas-auxiliares');
                  return;
                }
                if (sub === 'mdo_tabla') {
                  setActiveTab('internos-mdo-tabla');
                  return;
                }
                handleCambiarEntorno('internos');
                if (sub === 'resumen') setActiveTab('internos-dashboard');
                else if (sub === 'presentacion') setActiveTab('internos-ppt');
                else if (sub === 'horas_hombre') setActiveTab('internos-mod');
                else setActiveTab(`internos-${sub}`);
              }}
              currentUser={currentUser}
              onDrillDownToMaster={() => setActiveTab('unificada-sip')}
            />
          ) : activeTab === 'catalogo-precios' ? (
            <CatalogoPreciosView currentUser={currentUser} onVolver={() => setActiveTab('unificada-sip')} />
          ) : activeTab === 'catalogo-precios-anterior' ? (
            <CatalogoPreciosAnteriorView currentUser={currentUser} onVolver={() => setActiveTab('catalogo-precios')} />
          ) : esInternos ? (
          <>
            {activeTab === 'informe-internos' ? (
              <InformeExternosSigmaView initialTipoInforme="internos" soloLectura={modoGerenciaActivo} />
            ) : activeTab !== 'usuarios' &&
            (activeTab === 'internos-suite-anterior' ||
              activeTab === 'internos-mod' ||
              activeTab === 'internos-mdo-tabla' ||
              activeTab === 'internos-ppt' ||
              activeTab === 'informe') ? (
              <InternosDanielaSuiteView
                activeSubTab={
                  activeTab === 'internos-mod' ? 'horas_hombre' :
                  activeTab === 'internos-mdo-tabla' ? 'mdo_tabla' :
                  activeTab === 'internos-ppt' || activeTab === 'informe' ? 'presentacion' :
                  suiteAnteriorSubTab
                }
                onSelectSubTab={(newSubTab) => {
                  // La suite anterior navega dentro de sí misma: sus secciones (CAPEX, Flota, Grúas,
                  // Infraestructura, Administración) se conservan en SIP · Uso interno (§1.1).
                  if (newSubTab === 'cuentas_auxiliares') {
                    setActiveTab('cuentas-auxiliares');
                  } else if (newSubTab === 'presentacion') {
                    setActiveTab('internos-ppt');
                  } else if (newSubTab === 'horas_hombre') {
                    setActiveTab('internos-mod');
                  } else if (newSubTab === 'mdo_tabla') {
                    setActiveTab('internos-mdo-tabla');
                  } else {
                    setSuiteAnteriorSubTab(newSubTab);
                    setActiveTab('internos-suite-anterior');
                  }
                }}
                currentUser={currentUser}
                onDrillDownToMaster={() => setActiveTab('unificada-sip')}
              />
            ) : activeTab === 'internos-cat-materiales' ||
              activeTab === 'internos-cat-servicios' ||
              activeTab === 'internos-cat-mod' ? (
              <CategoriaDetalleView
                modoInternos
                initialCategoria={
                  activeTab === 'internos-cat-servicios'
                    ? 'Servicios Directos'
                    : activeTab === 'internos-cat-mod'
                    ? 'Mano de Obra Directa'
                    : 'Materiales Directos'
                }
              />
            ) : activeTab !== 'usuarios' ? (
              <InternosHubView
                activeTab={activeTab}
                setActiveTab={setActiveTab}
                currentUser={currentUser}
                onDrillDownToMaster={() => setActiveTab('unificada-sip')}
              />
            ) : null}

            {activeTab === 'usuarios' && (
              <UsuariosView
                currentUser={currentUser}
                setCurrentUser={setCurrentUser}
                onVolver={() => setActiveTab('internos-dashboard')}
              />
            )}
          </>
        ) : (
          /* ================= SECCIÓN PROYECTOS EXTERNOS (5 MÓDULOS CONSOLIDADOS) ================= */
          <>
            {/* 0. PANTALLA PRINCIPAL: RESUMEN TIMACA (§6 + Panel de Alertas §4.8) */}
            {activeTab === 'resumen-timaca' && (
              <ResumenTimacaView
                onAbrirProyectosTimaca={() => {
                  setProyectosSubTab('matriz');
                  setActiveTab('proyectos-timaca');
                }}
                onAbrirProyecto={(cuentaAux) => {
                  setSelectedProyectoParaDetalle(cuentaAux);
                  setProyectosSubTab('cuentas');
                  setActiveTab('proyectos-timaca');
                }}
              />
            )}

            {/* 1. MÓDULO TABLERO EJECUTIVO DE PROYECTOS EXTERNOS (§7.1 + Meses, Semanas) */}
            {activeTab === 'dashboard' && (
              <div className="space-y-4">
                <div className="bg-white border border-slate-200/90 rounded-2xl p-2 shadow-xs flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5 overflow-x-auto">
                    <button
                      onClick={() => setDashboardSubTab('resumen')}
                      className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        dashboardSubTab === 'resumen'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                      }`}
                    >
                      <LayoutDashboard className="w-3.5 h-3.5" />
                      <span>Tablero Ejecutivo</span>
                    </button>
                    <button
                      onClick={() => setDashboardSubTab('meses')}
                      className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        dashboardSubTab === 'meses'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                      }`}
                    >
                      <CalendarDays className="w-3.5 h-3.5" />
                      <span>Evolución Mes a Mes</span>
                    </button>
                    <button
                      onClick={() => setDashboardSubTab('semanas')}
                      className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        dashboardSubTab === 'semanas'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                      }`}
                    >
                      <CalendarRange className="w-3.5 h-3.5" />
                      <span>Control Semana a Semana</span>
                    </button>
                  </div>
                  <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500 font-mono pr-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                    <span>Proyectos Externos · SIGMA</span>
                  </div>
                </div>

                {dashboardSubTab === 'resumen' && (
                  <TableroEjecutivoExternosView
                    onAbrirProyectosTimaca={() => {
                      setProyectosSubTab('matriz');
                      setActiveTab('proyectos-timaca');
                    }}
                    onAbrirProyecto={(cuentaAux) => {
                      setSelectedProyectoParaDetalle(cuentaAux);
                      setProyectosSubTab('cuentas');
                      setActiveTab('proyectos-timaca');
                    }}
                    currentUser={currentUser}
                  />
                )}

                {dashboardSubTab === 'meses' && (
                  <MesMesView onVolver={() => setDashboardSubTab('resumen')} />
                )}

                {dashboardSubTab === 'semanas' && (
                  <SemanaSemanaView onVolver={() => setDashboardSubTab('resumen')} />
                )}
              </div>
            )}

            {/* 2. MÓDULO PROYECTOS TIMACA (antes Matriz Proyectos & Categorías — D2) */}
            {(activeTab === 'proyectos-timaca' || activeTab === 'proyectos') && (
              <div className="space-y-4">
                <div className="bg-white border border-slate-200/90 rounded-xl p-2 shadow-2xs flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5 overflow-x-auto">
                    <button
                      onClick={() => setProyectosSubTab('matriz')}
                      className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                        proyectosSubTab === 'matriz'
                          ? 'bg-[#020C54] text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                      }`}
                    >
                      <TableProperties className="w-3.5 h-3.5" />
                      <span>Proyectos TIMACA</span>
                    </button>
                    <button
                      onClick={() => setProyectosSubTab('cuentas')}
                      className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                        proyectosSubTab === 'cuentas'
                          ? 'bg-[#020C54] text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                      }`}
                    >
                      <Briefcase className="w-3.5 h-3.5" />
                      <span>Ficha de Proyectos y Presupuestos</span>
                    </button>
                    <button
                      onClick={() => setProyectosSubTab('categorias')}
                      className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                        proyectosSubTab === 'categorias' || proyectosSubTab === 'desglose'
                          ? 'bg-[#020C54] text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>Análisis por Categoría</span>
                    </button>
                  </div>
                </div>

                {proyectosSubTab === 'cuentas' && (
                  <ProyectosView 
                    initialCuentaCodigo={selectedProyectoParaDetalle}
                    onVolver={() => setActiveTab('dashboard')} 
                  />
                )}

                {proyectosSubTab === 'matriz' && (
                  <MatrizProyectosCategoriasView
                    initialPeriodo="octubre"
                    initialVista="mensual"
                    onVolver={() => setProyectosSubTab('cuentas')}
                    onSelectProyecto={(cuentaAux) => {
                      setSelectedProyectoParaDetalle(cuentaAux);
                      setProyectosSubTab('cuentas');
                    }}
                    onSelectCategoria={(cat) => {
                      setSelectedCategoriaParaDetalle(cat);
                      setProyectosSubTab('categorias');
                    }}
                  />
                )}

                {proyectosSubTab === 'categorias' && (
                  <CategoriaDetalleView 
                    initialCategoria={selectedCategoriaParaDetalle}
                    onVolver={() => setProyectosSubTab('cuentas')}
                    onOpenDesglosePartida={(concepto, categoria, proyectoCodigo, mesNum) => {
                      setSelectedPartidaDetalle({ concepto, categoria, proyectoCodigo, mesNum });
                      setProyectosSubTab('desglose');
                    }}
                  />
                )}

                {proyectosSubTab === 'desglose' && (
                  <DesglosePartidaView
                    concepto={selectedPartidaDetalle?.concepto || 'Planchas estructurales ASTM A36 / Hardox 400'}
                    categoria={selectedPartidaDetalle?.categoria || 'Materiales Directos'}
                    proyectoCodigo={selectedPartidaDetalle?.proyectoCodigo || 'TODOS'}
                    mesNum={selectedPartidaDetalle?.mesNum}
                    onVolver={() => setProyectosSubTab('categorias')}
                  />
                )}
              </div>
            )}

            {/* 2B. ANÁLISIS POR CATEGORÍA (accesos directos §3) */}
            {(activeTab === 'analisis-categoria' ||
              activeTab === 'cat-materiales' ||
              activeTab === 'cat-servicios') && (
              <CategoriaDetalleView
                key={activeTab}
                initialCategoria={
                  activeTab === 'cat-materiales'
                    ? 'Materiales Directos'
                    : activeTab === 'cat-servicios'
                    ? 'Servicios'
                    : selectedCategoriaParaDetalle
                }
                onVolver={() => setActiveTab('dashboard')}
                onOpenDesglosePartida={(concepto, categoria, proyectoCodigo, mesNum) => {
                  setSelectedPartidaDetalle({ concepto, categoria, proyectoCodigo, mesNum });
                  setProyectosSubTab('desglose');
                  setActiveTab('proyectos-timaca');
                }}
              />
            )}

            {/* 3. MÓDULO MANO DE OBRA (MOD) - VISTA GERENCIAL (§7.4) */}
            {activeTab === 'mano-obra' && (
              <ManoObraGerencialView
                onVolver={() => setActiveTab('dashboard')}
                soloLectura={modoGerenciaActivo}
              />
            )}

            {/* 3.1 MÓDULO MANO DE OBRA INTERNO (Devengo 30/31, Corte Semanal, Conciliación) */}
            {activeTab === 'mano-obra-interna' && (
              <ManoObraDiariaView onVolver={() => setActiveTab('mano-obra')} />
            )}

            {/* 3B. MÓDULO HORAS MÁQUINA */}
            {activeTab === 'horas-maquina' && (
              <CategoriaDetalleView
                initialCategoria="Horas Maquina"
                onVolver={() => setActiveTab('dashboard')}
                onOpenDesglosePartida={(concepto, categoria, proyectoCodigo, mesNum) => {
                  setSelectedPartidaDetalle({ concepto, categoria, proyectoCodigo, mesNum });
                  setProyectosSubTab('desglose');
                  setActiveTab('proyectos');
                }}
              />
            )}

            {/* 3C. MÓDULO COSTOS INDIRECTOS */}
            {activeTab === 'costos-indirectos' && (
              <CategoriaDetalleView
                initialCategoria="Costos Indirectos"
                onVolver={() => setActiveTab('dashboard')}
                onOpenDesglosePartida={(concepto, categoria, proyectoCodigo, mesNum) => {
                  setSelectedPartidaDetalle({ concepto, categoria, proyectoCodigo, mesNum });
                  setProyectosSubTab('desglose');
                  setActiveTab('proyectos');
                }}
              />
            )}

            {/* 4. MÓDULO PRESENTACIÓN EJECUTIVA (Etapa 8) */}
            {activeTab === 'informe' && <InformeExternosSigmaView soloLectura={modoGerenciaActivo} />}

            {/* Generador PPT anterior conservado intacto en SIP · Uso interno (§1.1) */}
            {activeTab === 'informe-anterior' && (
              <InformeMensualView 
                onVolver={() => setActiveTab('dashboard')} 
                onSwitchToInternos={() => {
                  handleCambiarEntorno('internos');
                  setActiveTab('internos-ppt');
                }}
              />
            )}

            {/* Fallbacks para compatibilidad con rutas o llamadas heredadas */}
            {activeTab === 'semanas' && (
              <SemanaSemanaView onVolver={() => setActiveTab('dashboard')} />
            )}
            {activeTab === 'meses' && (
              <MesMesView onVolver={() => setActiveTab('dashboard')} />
            )}
            {activeTab === 'matriz-proyectos' && (
              <MatrizProyectosCategoriasView
                initialPeriodo="octubre"
                initialVista="mensual"
                onVolver={() => setActiveTab('proyectos')}
                onSelectProyecto={(cuentaAux) => {
                  setSelectedProyectoParaDetalle(cuentaAux);
                  setActiveTab('proyectos');
                }}
                onSelectCategoria={(cat) => {
                  setSelectedCategoriaParaDetalle(cat);
                  setActiveTab('proyectos');
                }}
              />
            )}
            {activeTab === 'categorias' && (
              <CategoriaDetalleView 
                initialCategoria={selectedCategoriaParaDetalle}
                onVolver={() => setActiveTab('proyectos')}
                onOpenDesglosePartida={(concepto, categoria, proyectoCodigo, mesNum) => {
                  setSelectedPartidaDetalle({ concepto, categoria, proyectoCodigo, mesNum });
                  setActiveTab('proyectos');
                  setProyectosSubTab('desglose');
                }}
              />
            )}
            {activeTab === 'desglose-partida' && (
              <DesglosePartidaView
                concepto={selectedPartidaDetalle?.concepto || 'Planchas estructurales ASTM A36 / Hardox 400'}
                categoria={selectedPartidaDetalle?.categoria || 'Materiales Directos'}
                proyectoCodigo={selectedPartidaDetalle?.proyectoCodigo || 'TODOS'}
                mesNum={selectedPartidaDetalle?.mesNum}
                onVolver={() => setActiveTab('proyectos')}
              />
            )}

            {activeTab === 'tablero-anterior' && (
              <DashboardView
                onGoToProyectos={() => {
                  setProyectosSubTab('cuentas');
                  setActiveTab('proyectos-timaca');
                }}
                onGoToSemanas={() => {
                  setDashboardSubTab('semanas');
                  setActiveTab('dashboard');
                }}
                onGoToMeses={() => {
                  setDashboardSubTab('meses');
                  setActiveTab('dashboard');
                }}
                onGoToInforme={() => {
                  setInformeSubTab('ppt');
                  setActiveTab('informe');
                }}
                onOpenImport={() => setIsImportOpen(true)}
                onGoToManoObra={() => setActiveTab('mano-obra')}
                onGoToCategoria={(cat) => {
                  setSelectedCategoriaParaDetalle(cat);
                  setProyectosSubTab('categorias');
                  setActiveTab('proyectos-timaca');
                }}
                onOpenProyectosMatriz={() => {
                  setProyectosSubTab('matriz');
                  setActiveTab('proyectos-timaca');
                }}
                onSelectProyecto={(cuentaAux) => {
                  setSelectedProyectoParaDetalle(cuentaAux);
                  setProyectosSubTab('cuentas');
                  setActiveTab('proyectos-timaca');
                }}
                currentUser={currentUser}
              />
            )}

            {activeTab === 'matriz-anterior' && (
              <MatrizProyectosAnteriorView
                initialPeriodo="octubre"
                initialVista="mensual"
                onVolver={() => setActiveTab('proyectos-timaca')}
                onSelectProyecto={(cuentaAux) => {
                  setSelectedProyectoParaDetalle(cuentaAux);
                  setProyectosSubTab('cuentas');
                  setActiveTab('proyectos-timaca');
                }}
                onSelectCategoria={(cat) => {
                  setSelectedCategoriaParaDetalle(cat);
                  setProyectosSubTab('categorias');
                  setActiveTab('proyectos-timaca');
                }}
              />
            )}

            {activeTab === 'horas-maquina-anterior' && (
              <CategoriaDetalleView
                initialCategoria="Horas Maquina"
                soloVistaLegacyHM
                onVolver={() => setActiveTab('horas-maquina')}
                onOpenDesglosePartida={(concepto, categoria, proyectoCodigo, mesNum) => {
                  setSelectedPartidaDetalle({ concepto, categoria, proyectoCodigo, mesNum });
                  setProyectosSubTab('desglose');
                  setActiveTab('proyectos');
                }}
              />
            )}

            {activeTab === 'costos-indirectos-anterior' && (
              <CategoriaDetalleView
                initialCategoria="Costos Indirectos"
                soloVistaLegacyIndirectos
                onVolver={() => setActiveTab('costos-indirectos')}
                onOpenDesglosePartida={(concepto, categoria, proyectoCodigo, mesNum) => {
                  setSelectedPartidaDetalle({ concepto, categoria, proyectoCodigo, mesNum });
                  setProyectosSubTab('desglose');
                  setActiveTab('proyectos');
                }}
              />
            )}

            {activeTab === 'usuarios' && (
              <UsuariosView
                currentUser={currentUser}
                setCurrentUser={setCurrentUser}
                onVolver={() => setActiveTab('dashboard')}
              />
            )}

            {activeTab === 'importar' && (
              <ImportacionesSincronizacionView
                currentUser={currentUser}
                onBack={() => setActiveTab('dashboard')}
                onOpenImportModal={() => setIsImportOpen(true)}
                onSyncCompleted={() => {
                  limpiarCacheCostosCentral();
                }}
              />
            )}
          </>
        )
      )}
            </Suspense>
          </ContentErrorBoundary>
        </main>

        {/* Modals con carga diferida */}
        <Suspense fallback={null}>
          {isImportOpen && (
            <ImportModal
              isOpen={isImportOpen}
              onClose={() => setIsImportOpen(false)}
            />
          )}

          {isFormOpen && (
            <SalidaFormModal
              isOpen={isFormOpen}
              onClose={() => {
                setIsFormOpen(false);
                setSalidaToEdit(null);
              }}
              salidaToEdit={salidaToEdit}
            />
          )}
        </Suspense>

      {/* Footer Adaptativo */}
      <footer className={`py-3.5 mt-8 transition-colors duration-300 border-t ${
        esInternos 
          ? 'bg-slate-900 text-slate-400 border-slate-700/80' 
          : 'bg-white text-neutral-500 border-neutral-200'
      }`}>
        <div className="w-full px-4 sm:px-6 lg:px-8 flex flex-col xl:flex-row items-center justify-between gap-3 text-xs">
          {/* Izquierda: Empresa y RIF */}
          <div className="flex flex-wrap items-center justify-center xl:justify-start gap-2">
            <span className={`font-black tracking-tight ${esInternos ? 'text-white' : 'text-[#0b2545]'}`}>TIMACA</span>
            <span aria-hidden="true" className="text-slate-400">·</span>
            <span className="font-medium">Taller Industrial Metalúrgico Antonio, C.A.</span>
            <span aria-hidden="true" className="text-slate-400">·</span>
            <span className="font-mono text-[11px] font-semibold">RIF J-09500315-9</span>
            <span aria-hidden="true" className="text-slate-400">·</span>
            <span className={esInternos ? 'text-sky-300 font-medium' : 'text-slate-600 font-medium'}>
              {esInternos ? 'Gestión Interna · CAPEX & OPEX 2026' : 'Modelo Estrella de Costos Industriales 2026'}
            </span>
          </div>

          {/* Derecha: Sesión, Creadores y Ubicación aprovechando todo el ancho */}
          <div className="flex flex-wrap items-center justify-center xl:justify-end gap-x-4 gap-y-1.5 text-xs">
            <div className="flex items-center gap-1.5 text-slate-500">
              <span>Sesión:</span>
              <strong className={esInternos ? 'text-white' : 'text-neutral-900'}>{currentUser.nombre}</strong>
              <span className="text-slate-400">({currentUser.rol})</span>
            </div>
            <span aria-hidden="true" className="hidden sm:inline text-slate-300">|</span>
            <div className="flex items-center gap-1.5 text-slate-600">
              <span className="text-slate-500">Sistema creado por:</span>
              <strong className={esInternos ? 'text-slate-100 font-bold' : 'text-slate-800 font-bold'}>Alejandra Tesara</strong>
              <span className="text-slate-400">·</span>
              <strong className={esInternos ? 'text-slate-100 font-bold' : 'text-slate-800 font-bold'}>Daniela Riveros</strong>
              <span className="text-slate-400">·</span>
              <strong className={esInternos ? 'text-slate-100 font-bold' : 'text-slate-800 font-bold'}>Jessica Navarro</strong>
            </div>
            <span aria-hidden="true" className="hidden sm:inline text-slate-300">|</span>
            <span className="text-slate-400 text-[11px]">Ciudad Guayana, Venezuela</span>
          </div>
        </div>
      </footer>
      </div>
    </div>
  );
}

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('Error global capturado por ErrorBoundary:', error, errorInfo);
  }

  handleResetAndReload = () => {
    try {
      localStorage.removeItem('TIMACA_ACTIVE_TAB_NAV');
      localStorage.removeItem('TIMACA_ACTIVE_CAT_NAV');
      localStorage.removeItem('TIMACA_ACTIVE_PARTIDA_NAV');
      localStorage.removeItem('TIMACA_MODULO_SUITE_ACTIVO');
      localStorage.removeItem('TIMACA_ENTORNO_ACTIVO');
    } catch {
      // ignore
    }
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-8 max-w-lg w-full border border-slate-200 shadow-xl text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-bold text-slate-900">Se ha detectado una observación en el sistema</h2>
            <p className="text-sm text-slate-600">
              Ocurrió un error inesperado al renderizar la aplicación. Puedes reintentar o volver al inicio con la navegación restablecida.
            </p>
            {this.state.error && (
              <div className="bg-slate-100 p-3 rounded-lg text-left text-xs font-mono text-slate-700 overflow-x-auto max-h-32 select-all">
                {this.state.error.message}
              </div>
            )}
            <div className="pt-2 flex flex-wrap justify-center gap-3">
              <button
                onClick={() => this.setState({ hasError: false, error: null })}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm font-semibold transition-colors cursor-pointer border border-slate-300"
              >
                Reintentar
              </button>
              <button
                onClick={this.handleResetAndReload}
                className="px-4 py-2 bg-blue-600 text-white rounded-xl text-sm font-bold hover:bg-blue-700 transition-colors shadow-xs cursor-pointer"
              >
                Volver al Inicio y Recargar
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export function App() {
  return (
    <ErrorBoundary>
      <FiltrosGlobalesProvider>
        <ExploradorDetalleProvider>
          <CostosProvider>
            <AppContent />
            <ExploradorDetalle />
            <RecuperarClaveModal />
          </CostosProvider>
        </ExploradorDetalleProvider>
      </FiltrosGlobalesProvider>
    </ErrorBoundary>
  );
}

export default App;
