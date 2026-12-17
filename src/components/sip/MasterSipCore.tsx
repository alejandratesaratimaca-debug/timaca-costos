import { sipApiFetch, clearSipLiveCache } from '../../lib/sipStaticApi';
import { getActiveCostosUsername, pullCloudCorrecciones } from '../../services/costosCloudSync';
import { ServiciosEjecutadosModule } from './ServiciosEjecutadosModule';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import * as XLSX from 'xlsx';
import ResumenEjecutivo, { ResumenEjecutivoData } from './ResumenEjecutivo';
import CapexModule, { CapexModuleData } from './CapexModule';
import ManttoActivosModule, { ManttoActivosData } from './ManttoActivosModule';
import ManttoGruasModule, { ManttoGruasData } from './ManttoGruasModule';
import ManttoInfraModule, { ManttoInfraData } from './ManttoInfraModule';
import HorasHombreModule, { HorasHombreData } from './HorasHombreModule';
import AdmonModule, { AdmonModuleData } from './AdmonModule';
import EcoImportPanel from './EcoImportPanel';
import MdoTablaModule from './MdoTablaModule';
import PresentacionModule from './PresentacionModule';
import CuentasAuxiliaresModule, { CuentasAuxiliaresDefinicionesData } from './CuentasAuxiliaresModule';
import MultiSelectDropdown from './MultiSelectDropdown';
import { 
  BookOpen,
  Briefcase,
  Building2, 
  Presentation,
  RefreshCw, 
  Search, 
  Filter, 
  CheckCircle2, 
  Clock, 
  ArrowUpDown, 
  Edit3, 
  FileSpreadsheet, 
  FileText, 
  TrendingUp, 
  Layers, 
  DollarSign, 
  ShoppingBag, 
  Boxes, 
  ChevronRight, 
  ChevronLeft,
  ChevronsLeft,
  ChevronsRight,
  ChevronDown,
  ChevronUp,
  Download, 
  AlertCircle,
  HardHat,
  Cpu,
  User,
  Save,
  X,
  Database,
  Calendar,
  PieChart,
  FolderKanban,
  Truck,
  ListFilter,
  Check,
  ArrowRight,
  ArrowRightLeft,
  RotateCcw,
  CheckCircle,
  ShieldAlert,
  Wrench,
  Lock
} from 'lucide-react';

interface Proyecto {
  codigo: string;
  nombre: string;
  tipoCosto: string;
  cliente: string;
  materialesDirectos?: number;
  servicios?: number;
  totalUSD?: number;
  totalItemsConsumos?: number;
  totalItemsCompras?: number;
}

interface Consumo {
  id: string;
  almacen: string;
  numero: string;
  fecha: string;
  codigo: string;
  descripcion: string;
  cantidad: number;
  unidad: string;
  cuentaAuxiliar: string;
  cuentaAuxiliarOriginal: string;
  esReclasificado: boolean;
  ceco: string;
  solicitante: string;
  motivo: string;
  categoria?: string;
  costoUnitario: number;
  totalUSD: number;
  estatus: string;
}

interface Compra {
  id: string;
  almacen: string;
  solicitudCompra: string;
  fechaSolicitud: string;
  estatusSC: string;
  fechaAprobacion?: string;
  ordenCompra: string;
  fechaOC?: string;
  estatusOC?: string;
  recepcion?: string;
  fechaRecepcion: string;
  recepcionManual?: boolean;
  codigo: string;
  descripcion: string;
  categoria?: string;
  cantidadSolicitada: number;
  cantidadOC: number;
  cantidadRecepcionada: number;
  cantidadPendiente?: number;
  unidad: string;
  cuentaAuxiliar: string;
  cuentaAuxiliarOriginal?: string;
  esReclasificado: boolean;
  solicitante?: string;
  comprador: string;
  proveedor: string;
  precioBs?: number;
  precioUnitario: number;
  totalUSD: number;
  motivo?: string;
  administracion?: string;
  condicion?: string;
  montoOrden?: number;
  monedaOrden?: string;
  pagosRealizados?: number;
  cantidadPagos?: number;
  anticipoPorcentaje?: number | null;
  nombre_mes?: string;
  tipo: string;
}

interface Status {
  sipConnected: boolean;
  sipHost: string;
  sipUser: string;
  lastSync: string | null;
  totalConsumos: number;
  totalCompras: number;
  totalProyectos: number;
  totalReclasificaciones: number;
}

interface MasterRow {
  id: number;
  tipo: string;
  almacen: string;
  fecha: string;
  numero: string;
  pedido: string;
  cuenta_aux: string;
  ceco: string;
  codigo: string;
  descripcion: string;
  cantidad: number;
  unidad: string;
  solicitante: string;
  motivo: string;
  ajuste: string;
  categoria: string;
  precio_final: number;
  total_usd: number;
  precio_dolar: number;
  semana: number;
  fecha_hasta: string;
  apellidos_nombres: string;
  cargo: string;
  supervisor: string;
  area_ubicacion: string;
  tarifa: number;
  actividad: string;
  tiempo_total: string;
  equipo: string;
  posesion: string;
  tipo_equipo: string;
  linea_prod_desc: string;
  agrupador_linea: string;
  linea_produccion: string;
  datos_descripcion: string;
  datos_tipo_costo: string;
  datos_tipo_equipo: string;
  datos_codigo_sysman: string;
  datos_zona: string;
  ano: number;
  nombre_mes: string;
  sc: string;
  oc: string;
  recepcion?: string;
  horas_intervencion?: number;
}

const MESES_LIST = [
  { key: 'todos', label: 'Todos', num: '00', lastDay: 0, nombre: 'Todos' },
  { key: 'enero', label: 'Ene', num: '01', lastDay: 31, nombre: 'Enero' },
  { key: 'febrero', label: 'Feb', num: '02', lastDay: 28, nombre: 'Febrero' },
  { key: 'marzo', label: 'Mar', num: '03', lastDay: 31, nombre: 'Marzo' },
  { key: 'abril', label: 'Abr', num: '04', lastDay: 30, nombre: 'Abril' },
  { key: 'mayo', label: 'May', num: '05', lastDay: 31, nombre: 'Mayo' },
  { key: 'junio', label: 'Jun', num: '06', lastDay: 30, nombre: 'Junio' },
  { key: 'julio', label: 'Jul', num: '07', lastDay: 31, nombre: 'Julio' },
  { key: 'agosto', label: 'Ago', num: '08', lastDay: 31, nombre: 'Agosto' },
  { key: 'septiembre', label: 'Sep', num: '09', lastDay: 30, nombre: 'Septiembre' },
  { key: 'octubre', label: 'Oct', num: '10', lastDay: 31, nombre: 'Octubre' },
  { key: 'noviembre', label: 'Nov', num: '11', lastDay: 30, nombre: 'Noviembre' },
  { key: 'diciembre', label: 'Dic', num: '12', lastDay: 31, nombre: 'Diciembre' },
];

// CORTAR ACCESO Y ACTIVAR MODO MANTENIMIENTO
const MAINTENANCE_MODE = false;

export function MasterSipCore({
  embeddedInSigma = false,
  initialSubTab,
  currentUser,
}: {
  embeddedInSigma?: boolean;
  initialSubTab?: 'unificada' | 'consumos' | 'compras' | 'servicios' | 'correcciones';
  currentUser?: any;
}) {
  const activeUsername = currentUser?.usuario || currentUser?.correo || getActiveCostosUsername();
  const [activeTab, setActiveTabState] = useState<'resumen' | 'presentacion' | 'capex' | 'mantto_activos' | 'gruas' | 'mantto_infra' | 'horas_hombre' | 'admon' | 'cuentas_auxiliares' | 'unificada' | 'matriz' | 'consumos' | 'compras' | 'servicios' | 'correcciones' | 'cargas'>(() => {
    if (initialSubTab) return initialSubTab;
    try {
      const p = new URLSearchParams(window.location.search).get('tab');
      if (p) return (p === 'matriz' ? 'cuentas_auxiliares' : p) as any;
      const saved = localStorage.getItem('TIMACA_ACTIVE_TAB');
      if (saved) return (saved === 'matriz' ? 'cuentas_auxiliares' : saved) as any;
    } catch {}
    return 'unificada';
  });
  useEffect(() => {
    if (initialSubTab) {
      setActiveTabState(initialSubTab);
    }
  }, [initialSubTab]);
  const setActiveTab = (tab: any) => {
    setActiveTabState(tab);
    try { localStorage.setItem('TIMACA_ACTIVE_TAB', tab); } catch {}
  };
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [resumenData, setResumenData] = useState<ResumenEjecutivoData | null>(null);
  const [isLoadingResumen, setIsLoadingResumen] = useState(false);
  const [capexData, setCapexData] = useState<CapexModuleData | null>(null);
  const [isLoadingCapex, setIsLoadingCapex] = useState(false);
  const [togglingCapexCuenta, setTogglingCapexCuenta] = useState<string | null>(null);
  const [manttoActivosData, setManttoActivosData] = useState<ManttoActivosData | null>(null);
  const [isLoadingManttoActivos, setIsLoadingManttoActivos] = useState(false);
  const [manttoGruasData, setManttoGruasData] = useState<ManttoGruasData | null>(null);
  const [isLoadingManttoGruas, setIsLoadingManttoGruas] = useState(false);
  const [manttoInfraData, setManttoInfraData] = useState<ManttoInfraData | null>(null);
  const [isLoadingManttoInfra, setIsLoadingManttoInfra] = useState(false);
  const [horasHombreData, setHorasHombreData] = useState<HorasHombreData | null>(null);
  const [isLoadingHorasHombre, setIsLoadingHorasHombre] = useState(false);
  const [admonData, setAdmonData] = useState<AdmonModuleData | null>(null);
  const [isLoadingAdmon, setIsLoadingAdmon] = useState(false);
  const [cuentasAuxDefData, setCuentasAuxDefData] = useState<CuentasAuxiliaresDefinicionesData | null>(null);
  const [isLoadingCuentasAuxDef, setIsLoadingCuentasAuxDef] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  // Data states
  const [proyectos, setProyectos] = useState<Proyecto[]>([]);
  const [consumos, setConsumos] = useState<Consumo[]>([]);
  const [compras, setCompras] = useState<Compra[]>([]);
  const [reclasificaciones, setReclasificaciones] = useState<any[]>([]);
  const [matrizData, setMatrizData] = useState<{
    periodo: string;
    totalMateriales: number;
    totalServicios: number;
    granTotal: number;
    proyectos: Proyecto[];
  } | null>(null);

  // MASTER UNIFICADO STATE
  const [selectedAno, setSelectedAnoState] = useState<string>(() => {
    try {
      return localStorage.getItem('TIMACA_MASTER_SELECTED_ANO') || '2026';
    } catch {
      return '2026';
    }
  });
  const setSelectedAno = (ano: string) => {
    setSelectedAnoState(ano);
    try { localStorage.setItem('TIMACA_MASTER_SELECTED_ANO', ano); } catch {}
  };

  const [selectedMes, setSelectedMesState] = useState<string>(() => {
    try {
      return localStorage.getItem('TIMACA_MASTER_SELECTED_MES') || 'octubre';
    } catch {
      return 'octubre';
    }
  });
  const setSelectedMes = (mes: string) => {
    setSelectedMesState(mes);
    try { localStorage.setItem('TIMACA_MASTER_SELECTED_MES', mes); } catch {}
  };
  const [fechaDesde, setFechaDesde] = useState<string>('');
  const [fechaHasta, setFechaHasta] = useState<string>('');

  const formatDateDisplay = (isoStr: string) => {
    if (!isoStr) return '';
    const parts = isoStr.split('-');
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return isoStr;
  };

  const getRangeDisplay = () => {
    if (fechaDesde && fechaHasta) {
      return `${formatDateDisplay(fechaDesde)} al ${formatDateDisplay(fechaHasta)}`;
    } else if (fechaDesde) {
      return `Desde ${formatDateDisplay(fechaDesde)}`;
    } else if (fechaHasta) {
      return `Hasta ${formatDateDisplay(fechaHasta)}`;
    }
    return '';
  };
  const [selectedCta, setSelectedCtaState] = useState<string>(() => {
    try {
      return localStorage.getItem('TIMACA_MASTER_SELECTED_CTA') || 'TODAS';
    } catch {
      return 'TODAS';
    }
  });
  const setSelectedCta = (cta: string) => {
    setSelectedCtaState(cta);
    try { if (typeof window !== 'undefined') localStorage.setItem('TIMACA_MASTER_SELECTED_CTA', cta); } catch {}
  };

  const [selectedTipo, setSelectedTipoState] = useState<string>(() => {
    try {
      return localStorage.getItem('TIMACA_MASTER_SELECTED_TIPO') || 'TODOS';
    } catch {
      return 'TODOS';
    }
  });
  const setSelectedTipo = (tipo: string) => {
    setSelectedTipoState(tipo);
    try { if (typeof window !== 'undefined') localStorage.setItem('TIMACA_MASTER_SELECTED_TIPO', tipo); } catch {}
  };

  const [selectedClasificacion, setSelectedClasificacionState] = useState<string>(() => {
    try {
      const saved = typeof window !== 'undefined' ? localStorage.getItem('TIMACA_MASTER_SELECTED_CLASIFICACION') : null;
      if (!saved) return 'TODAS';
      if (saved.toUpperCase() === 'INTERNOS' || saved.toUpperCase() === 'INTERNO') return 'Interno';
      if (saved.toUpperCase() === 'EXTERNOS' || saved.toUpperCase() === 'EXTERNO') return 'Externo';
      return saved;
    } catch {
      return 'TODAS';
    }
  });
  const setSelectedClasificacion = (cl: string) => {
    let norm = cl;
    if (cl && (cl.toUpperCase() === 'INTERNOS' || cl.toUpperCase() === 'INTERNO')) norm = 'Interno';
    if (cl && (cl.toUpperCase() === 'EXTERNOS' || cl.toUpperCase() === 'EXTERNO')) norm = 'Externo';
    setSelectedClasificacionState(norm);
    try { if (typeof window !== 'undefined') localStorage.setItem('TIMACA_MASTER_SELECTED_CLASIFICACION', norm); } catch {}
  };

  const [selectedCategoria, setSelectedCategoriaState] = useState<string>(() => {
    try {
      return localStorage.getItem('TIMACA_MASTER_SELECTED_CATEGORIA') || 'TODAS';
    } catch {
      return 'TODAS';
    }
  });
  const setSelectedCategoria = (cat: string) => {
    setSelectedCategoriaState(cat);
    try { if (typeof window !== 'undefined') localStorage.setItem('TIMACA_MASTER_SELECTED_CATEGORIA', cat); } catch {}
  };

  const [selectedTipoEquipo, setSelectedTipoEquipoState] = useState<string>(() => {
    try {
      return localStorage.getItem('TIMACA_MASTER_SELECTED_TIPO_EQUIPO') || 'TODOS';
    } catch {
      return 'TODOS';
    }
  });
  const setSelectedTipoEquipo = (te: string) => {
    setSelectedTipoEquipoState(te);
    try { if (typeof window !== 'undefined') localStorage.setItem('TIMACA_MASTER_SELECTED_TIPO_EQUIPO', te); } catch {}
  };

  const [inputProyecto, setInputProyecto] = useState<string>('');
  const [showProjectSuggestions, setShowProjectSuggestions] = useState<boolean>(false);
  const [searchMaster, setSearchMaster] = useState<string>('');
  const [pageMaster, setPageMaster] = useState<number>(1);
  const [limitMaster, setLimitMaster] = useState<number>(100);
  const [sortMasterBy, setSortMasterBy] = useState<string>('total_usd');
  const [sortMasterOrder, setSortMasterOrder] = useState<'asc' | 'desc'>('desc');

  const [masterRows, setMasterRows] = useState<MasterRow[]>([]);
  const [masterTotales, setMasterTotales] = useState<{
    total_count: number;
    gran_total: number;
    mat_total: number;
    serv_total: number;
    mdo_total: number;
    mod_ext_total?: number;
    hm_total: number;
    ind_total: number;
    ext_total?: number;
    int_total?: number;
    opex_total?: number;
    horas_total?: number;
  }>({
    total_count: 0,
    gran_total: 0,
    mat_total: 0,
    serv_total: 0,
    mdo_total: 0,
    mod_ext_total: 0,
    hm_total: 0,
    ind_total: 0,
    ext_total: 0,
    int_total: 0,
    opex_total: 0,
    horas_total: 0
  });
  const [topCuentas, setTopCuentas] = useState<Array<{ cuenta_aux: string; datos_descripcion: string; total: number; rows: number }>>([]);
  const [catalogFiltros, setCatalogFiltros] = useState<{
    anos: number[];
    meses: Array<{ nombre_mes: string; count: number; total: number }>;
    tipos: string[];
    clasificaciones: string[];
    cuentas: Array<{ cuenta_aux: string; datos_descripcion: string; datos_tipo_costo?: string; count: number; total: number }>;
    categorias?: Array<{ categoria: string; count: number; total: number }>;
    categorias_consumos?: string[];
    categorias_compras?: string[];
    tipos_equipo?: string[];
  }>({
    anos: [2026, 2025, 2024],
    meses: [],
    tipos: [],
    clasificaciones: [],
    cuentas: [],
    categorias: [],
    categorias_consumos: [],
    categorias_compras: [],
    tipos_equipo: []
  });
  const [isLoadingMaster, setIsLoadingMaster] = useState(false);
  const [masterError, setMasterError] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  // Filters for Consumos SIP
  const [searchConsumos, setSearchConsumos] = useState('');
  const [filterMesConsumos, setFilterMesConsumos] = useState('todos');
  const [filterCatConsumos, setFilterCatConsumos] = useState('TODAS');
  const [filterCtaConsumos, setFilterCtaConsumos] = useState('TODAS');
  const [pageConsumos, setPageConsumos] = useState(1);
  const [totalConsumosCount, setTotalConsumosCount] = useState(0);
  const [totalConsumosUSD, setTotalConsumosUSD] = useState(0);
  const [isLoadingConsumos, setIsLoadingConsumos] = useState(false);

  // Filters for Compras y Servicios SIP (string[] where [] = TODOS / TODAS)
  const [searchCompras, setSearchCompras] = useState('');
  const [filterMesCompras, setFilterMesCompras] = useState<string[]>([]);
  const [filterCatCompras, setFilterCatCompras] = useState<string[]>([]);
  const [filterTipoCompras, setFilterTipoCompras] = useState<string[]>([]);
  const [sortComprasBy, setSortComprasBy] = useState<string>('fecha');
  const [sortComprasOrder, setSortComprasOrder] = useState<'asc' | 'desc'>('desc');
  const [pageCompras, setPageCompras] = useState(1);
  const [totalComprasCount, setTotalComprasCount] = useState(0);
  const [totalComprasUSD, setTotalComprasUSD] = useState(0);
  const [isLoadingCompras, setIsLoadingCompras] = useState(false);
  const [isExportingCompras, setIsExportingCompras] = useState(false);
  const [filterCtaCompras, setFilterCtaCompras] = useState<string[]>([]);
  const [filterEstadoKpiCompras, setFilterEstadoKpiCompras] = useState<string[]>([]);
  const [comprasKpis, setComprasKpis] = useState<{
    total_count: number;
    gran_total: number;
    recep_count: number;
    recep_total: number;
    sin_recep_count: number;
    sin_recep_total: number;
    sin_recep_con_oc_count: number;
    sin_recep_sin_oc_count: number;
    serv_ejecutados_count: number;
    serv_ejecutados_total: number;
    serv_no_ejecutados_count: number;
    serv_no_ejecutados_total: number;
    serv_total: number;
    mat_total: number;
  }>({
    total_count: 0,
    gran_total: 0,
    recep_count: 0,
    recep_total: 0,
    sin_recep_count: 0,
    sin_recep_total: 0,
    sin_recep_con_oc_count: 0,
    sin_recep_sin_oc_count: 0,
    serv_ejecutados_count: 0,
    serv_ejecutados_total: 0,
    serv_no_ejecutados_count: 0,
    serv_no_ejecutados_total: 0,
    serv_total: 0,
    mat_total: 0,
  });
  const [comprasCuentasDesglose, setComprasCuentasDesglose] = useState<Array<{
    cuenta_aux: string;
    descripcion_cuenta: string;
    tipo_costo: string;
    total_count: number;
    total_usd: number;
    recep_count: number;
    recep_total: number;
    sin_recep_count: number;
    sin_recep_total: number;
    serv_ejecutados_count: number;
    serv_ejecutados_total: number;
    serv_no_ejecutados_count: number;
    serv_no_ejecutados_total: number;
  }>>([]);
  const [showComprasDesgloseCta, setShowComprasDesgloseCta] = useState(true);
  const [searchDesgloseCta, setSearchDesgloseCta] = useState('');
  const [filterEstatusSCCompras, setFilterEstatusSCCompras] = useState<string[]>([]);
  const [filterEstatusOCCompras, setFilterEstatusOCCompras] = useState<string[]>([]);
  const [filterAdminCompras, setFilterAdminCompras] = useState<string[]>([]);
  const [filterCondicionCompras, setFilterCondicionCompras] = useState<string[]>([]);
  const [filterClasifCompras, setFilterClasifCompras] = useState<string[]>([]);
  const [comprasClasificacionesOptions, setComprasClasificacionesOptions] = useState<Array<{ clasificacion: string; count: number; total_usd: number }>>([]);

  // Informe Mensual de Correcciones States
  const [informeCorreccionesData, setInformeCorreccionesData] = useState<{
    resumen: { total: number; porTipo: Record<string, number>; totalUsdImpactado: number };
    items: any[];
  } | null>(null);
  const [isLoadingInformeCorr, setIsLoadingInformeCorr] = useState(false);
  const [informeCorrAno, setInformeCorrAno] = useState<string>('2026');
  const [informeCorrMes, setInformeCorrMes] = useState<string>('noviembre');
  const [informeCorrTipo, setInformeCorrTipo] = useState<string>('todos');
  const [revertingCorrId, setRevertingCorrId] = useState<string | null>(null);

  // Modal editar Condición de Pago y % Anticipo en Compras
  const [pagoEditTarget, setPagoEditTarget] = useState<Compra | null>(null);
  const [pagoEditCondicion, setPagoEditCondicion] = useState('');
  const [pagoEditAnticipo, setPagoEditAnticipo] = useState('');
  const [pagoEditAplicarOC, setPagoEditAplicarOC] = useState(true);
  const [isSavingPagoEdit, setIsSavingPagoEdit] = useState(false);
  const [pagoEditError, setPagoEditError] = useState<string | null>(null);

  const [recepcionEditTarget, setRecepcionEditTarget] = useState<Compra | null>(null);
  const [recepcionEditEstado, setRecepcionEditEstado] = useState('RECEPCIONADA');
  const [recepcionEditFecha, setRecepcionEditFecha] = useState('');
  const [recepcionEditMotivo, setRecepcionEditMotivo] = useState('');
  const [recepcionEditAplicarOC, setRecepcionEditAplicarOC] = useState(true);
  const [isSavingRecepcionEdit, setIsSavingRecepcionEdit] = useState(false);
  const [recepcionEditError, setRecepcionEditError] = useState<string | null>(null);

  const [searchMatriz, setSearchMatriz] = useState('');

  // Módulo de Correcciones States
  const [searchMovimiento, setSearchMovimiento] = useState('');
  const [filtroEstadoCorreccion, setFiltroEstadoCorreccion] = useState<'todos' | 'pendientes' | 'corregidos' | 'consumos' | 'compras'>('todos');
  const [selectedMovimiento, setSelectedMovimiento] = useState<{
    id: string;
    tipo: 'consumo' | 'compra';
    documento: string;
    dp?: string;
    pa?: string;
    sc?: string;
    oc?: string;
    fecha: string;
    codigo: string;
    descripcion: string;
    categoria: string;
    cantidad?: number;
    unidad?: string;
    costoUnitario?: number;
    totalUSD: number;
    cuentaAuxiliar: string;
    cuentaAuxiliarOriginal: string;
    esReclasificado: boolean;
    infoReclasificacion?: any;
    solicitante?: string;
    solicitanteOComprador?: string;
    motivo: string;
  } | null>(null);
  const [correccionNuevaCuenta, setCorreccionNuevaCuenta] = useState('');
  const [correccionNuevoProyecto, setCorreccionNuevoProyecto] = useState('');
  const [correccionMotivo, setCorreccionMotivo] = useState('');
  const [candidateMovimientos, setCandidateMovimientos] = useState<any[]>([]);
  const [isSearchingMovimientos, setIsSearchingMovimientos] = useState(false);
  const [isSavingCorreccion, setIsSavingCorreccion] = useState(false);
  const [correccionMessage, setCorreccionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isCorreccionModalOpen, setIsCorreccionModalOpen] = useState(false);
  const [globalToast, setGlobalToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const CUENTAS_CONOCIDAS_MAP: Record<string, string> = {
    'TTI-C-0113': 'Construcción Nuevos Galpones ECO',
    'TTI-C-0095': 'Obra civil Edificio Administrativo',
    'TTI-C-0097': 'Desarrollo de centro de visualización de información (Galpón 11)',
    'TTI-C-0098': 'Adquisición, instalación y puesta en marcha de gruas puente',
    'TTI-C-0099': 'Adquisición, instalación y puesta en marcha de pantografos',
    'TTI-C-0100': 'Adquisicion de proyectadoras y mezcladoras de refractario',
    'TTI-C-0101': 'Adquisición de maquinas vulcanizadoras en caliente',
    'TTI-C-0102': 'Renovación garita de acceso Timaca',
    'TTI-C-0103': 'Fabricación de banco de pruebas de válvulas de derivación',
    'TTI-C-0104': 'Reacondicionamiento Grúas Torres Liebherr (Pellas 2)',
    'TTI-C-0105': 'Adecuación patio externo Timaca',
    'TTI-C-0106': 'Adecuación área de lavado equipos móviles',
    'TTI-C-0107': 'Fabricación de zona de resguardo de equipos móviles (Patio almacén central)',
    'TTI-C-0108': 'Adecuación de banco de pruebas de motores eléctricos 440v',
    'TTI-C-0109': 'Adquisición de máquinas balanceadoras',
    'TTI-C-0111': 'Montaje y puesta en marcha de 2 bancos de prueba para motores, bombas y reductores.',
    'TSI-T-0108': 'Construcción Galpones TIMACA Cant. 04'
  };

  const todasLasCuentasDisponibles = useMemo(() => {
    const map = new Map<string, string>();
    for (const [code, desc] of Object.entries(CUENTAS_CONOCIDAS_MAP)) {
      map.set(code.toUpperCase(), desc);
    }
    for (const p of proyectos) {
      const code = (p.codigo || '').toUpperCase().trim();
      if (code && p.nombre) map.set(code, p.nombre);
    }
    if (catalogFiltros?.cuentas) {
      for (const c of catalogFiltros.cuentas) {
        const code = (c.cuenta_aux || '').toUpperCase().trim();
        if (code && c.datos_descripcion && !/^\d+$/.test(c.datos_descripcion)) {
          if (!map.has(code) || (map.get(code)?.length || 0) < c.datos_descripcion.length) {
            map.set(code, c.datos_descripcion);
          }
        }
      }
    }
    return Array.from(map.entries())
      .map(([codigo, nombre]) => ({ codigo, nombre }))
      .sort((a, b) => a.codigo.localeCompare(b.codigo));
  }, [proyectos, catalogFiltros]);

  const handleNuevaCuentaChange = (rawVal: string) => {
    let code = rawVal;
    if (rawVal.includes(' - ')) {
      code = rawVal.split(' - ')[0].trim();
    }
    code = code.trim().toUpperCase();
    setCorreccionNuevaCuenta(code);

    if (CUENTAS_CONOCIDAS_MAP[code]) {
      setCorreccionNuevoProyecto(CUENTAS_CONOCIDAS_MAP[code]);
      return;
    }
    const found = todasLasCuentasDisponibles.find(c => c.codigo.toUpperCase() === code);
    if (found && found.nombre && !/^\d+$/.test(found.nombre)) {
      setCorreccionNuevoProyecto(found.nombre);
    }
  };

  const resumenAbortRef = useRef<AbortController | null>(null);
  const capexAbortRef = useRef<AbortController | null>(null);
  const manttoActivosAbortRef = useRef<AbortController | null>(null);
  const manttoGruasAbortRef = useRef<AbortController | null>(null);
  const manttoInfraAbortRef = useRef<AbortController | null>(null);
  const horasHombreAbortRef = useRef<AbortController | null>(null);
  const admonAbortRef = useRef<AbortController | null>(null);
  const cuentasAuxDefAbortRef = useRef<AbortController | null>(null);
  const masterAbortRef = useRef<AbortController | null>(null);
  const consumosAbortRef = useRef<AbortController | null>(null);
  const comprasAbortRef = useRef<AbortController | null>(null);
  const didInitSearchConsumosRef = useRef(false);
  const didInitSearchComprasRef = useRef(false);
  const didInitSearchMasterRef = useRef(false);
  const didInitAnoRef = useRef(false);

  // Initial loads
  useEffect(() => {
    fetchStatus();
    fetchProyectos();
    fetchMatriz();
    fetchCatalogFiltros();
  }, []);

  // Fetch Resumen Ejecutivo / CAPEX / Mantto Activos / Mantto Infra / Admon when tab, year, or month changes
  useEffect(() => {
    if (activeTab === 'resumen') {
      fetchResumenEjecutivo();
    } else if (activeTab === 'presentacion') {
      fetchResumenEjecutivo();
      fetchCapex();
      fetchManttoActivos();
      fetchManttoInfra();
      fetchAdmon();
    } else if (activeTab === 'capex') {
      fetchCapex();
    } else if (activeTab === 'mantto_activos') {
      fetchManttoActivos();
    } else if (activeTab === 'gruas') {
      fetchManttoGruas();
    } else if (activeTab === 'mantto_infra') {
      fetchManttoInfra();
    } else if (activeTab === 'horas_hombre' || activeTab === 'cargas') {
      fetchHorasHombre();
    } else if (activeTab === 'admon') {
      fetchAdmon();
    }
  }, [activeTab, selectedAno, selectedMes]);

  // Fetch non-filter tabs on switch (unificada/consumos/compras are loaded once via their filter effects below)
  useEffect(() => {
    if (activeTab === 'correcciones') {
      fetchReclasificaciones();
      fetchInformeCorrecciones();
    }
    if (activeTab === 'compras') {
      void pullCloudCorrecciones(true).catch(() => {});
    }
    if (activeTab === 'matriz') fetchMatriz();
    if (activeTab === 'cuentas_auxiliares') fetchCuentasAuxDef(false, false);
  }, [activeTab]);

  useEffect(() => {
    if (activeTab === 'correcciones') {
      fetchInformeCorrecciones();
    }
  }, [informeCorrAno, informeCorrMes, informeCorrTipo]);

  // Refrescar Compras e Informe de Correcciones cuando termine la sincronización desde Supabase
  useEffect(() => {
    const onCloudSync = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (detail?.source !== 'supabase_pull') return;
      fetchInformeCorrecciones(true);
      if (activeTab === 'compras') fetchCompras(true);
    };
    window.addEventListener('timaca:correccion-aplicada', onCloudSync);
    return () => window.removeEventListener('timaca:correccion-aplicada', onCloudSync);
  }, [activeTab, informeCorrAno, informeCorrMes, informeCorrTipo]);

  // Refetch consumos whenever tab or filters change
  useEffect(() => {
    if (activeTab === 'consumos') {
      fetchConsumos();
    }
  }, [activeTab, filterMesConsumos, filterCatConsumos, filterCtaConsumos, fechaDesde, fechaHasta, pageConsumos]);

  useEffect(() => {
    if (!didInitSearchConsumosRef.current) {
      didInitSearchConsumosRef.current = true;
      return;
    }
    if (activeTab !== 'consumos') return;
    const timer = setTimeout(() => {
      fetchConsumos();
    }, 300);
  return () => clearTimeout(timer);
  }, [searchConsumos]);

  // Refetch compras whenever tab or filters change
  useEffect(() => {
    if (activeTab === 'compras') {
      fetchCompras();
    }
  }, [activeTab, filterMesCompras, filterCatCompras, filterTipoCompras, filterCtaCompras, filterClasifCompras, filterEstadoKpiCompras, filterEstatusSCCompras, filterEstatusOCCompras, filterAdminCompras, filterCondicionCompras, fechaDesde, fechaHasta, pageCompras, sortComprasBy, sortComprasOrder]);

  useEffect(() => {
    if (!didInitSearchComprasRef.current) {
      didInitSearchComprasRef.current = true;
      return;
    }
    if (activeTab !== 'compras') return;
    const timer = setTimeout(() => {
      fetchCompras();
    }, 300);
  return () => clearTimeout(timer);
  }, [searchCompras]);

  // Refetch master unificado whenever tab or filters change
  useEffect(() => {
    if (activeTab === 'unificada') {
      fetchMasterData();
    }
  }, [activeTab, selectedAno, selectedMes, selectedCta, selectedTipo, selectedClasificacion, selectedCategoria, selectedTipoEquipo, fechaDesde, fechaHasta, sortMasterBy, sortMasterOrder, pageMaster, limitMaster]);

  // Refetch filter catalogs when selected year changes
  useEffect(() => {
    if (!didInitAnoRef.current) {
      didInitAnoRef.current = true;
      return;
    }
    fetchCatalogFiltros(selectedAno);
  }, [selectedAno]);

  // Polling automático silencioso en tiempo real cada 30 segundos (sin parpadeo de carga)
  useEffect(() => {
    const liveInterval = setInterval(() => {
      fetchStatus();
      if (activeTab === 'resumen' || activeTab === 'presentacion') fetchResumenEjecutivo(true);
      else if (activeTab === 'capex') fetchCapex(true);
      else if (activeTab === 'mantto_activos') fetchManttoActivos(true);
      else if (activeTab === 'gruas') fetchManttoGruas(true);
      else if (activeTab === 'mantto_infra') fetchManttoInfra(true);
      else if (activeTab === 'horas_hombre' || activeTab === 'cargas') fetchHorasHombre(true);
      else if (activeTab === 'admon') fetchAdmon(true);
      else if (activeTab === 'cuentas_auxiliares') fetchCuentasAuxDef(true, false);
      else if (activeTab === 'consumos') fetchConsumos(true);
      else if (activeTab === 'compras') fetchCompras(true);
      else if (activeTab === 'unificada') fetchMasterData(true);
      else if (activeTab === 'correcciones') fetchInformeCorrecciones(true);
    }, 30000);
  return () => clearInterval(liveInterval);
  }, [activeTab, filterMesConsumos, filterCatConsumos, filterCtaConsumos, pageConsumos, searchConsumos, filterMesCompras, filterCatCompras, filterTipoCompras, filterCtaCompras, filterClasifCompras, filterEstadoKpiCompras, filterEstatusSCCompras, filterEstatusOCCompras, filterAdminCompras, filterCondicionCompras, pageCompras, searchCompras, sortComprasBy, sortComprasOrder, selectedAno, selectedMes, selectedCta, selectedTipo, selectedClasificacion, selectedCategoria, selectedTipoEquipo, fechaDesde, fechaHasta, sortMasterBy, sortMasterOrder, pageMaster, limitMaster, searchMaster, inputProyecto, informeCorrAno, informeCorrMes, informeCorrTipo]);

  // Debounced search for Master Unificado (text and project)
  useEffect(() => {
    if (!didInitSearchMasterRef.current) {
      didInitSearchMasterRef.current = true;
      return;
    }
    if (activeTab !== 'unificada') return;
    const timer = setTimeout(() => {
      fetchMasterData();
    }, 300);
  return () => clearTimeout(timer);
  }, [searchMaster, inputProyecto]);

  const handleSortMaster = (colKey: string) => {
    if (sortMasterBy === colKey) {
      setSortMasterOrder(prev => prev === 'desc' ? 'asc' : 'desc');
    } else {
      setSortMasterBy(colKey);
      setSortMasterOrder('desc'); // default mayor a menor
    }
    setPageMaster(1);
  };

  const handleSortCompras = (colKey: string) => {
    if (sortComprasBy === colKey) {
      setSortComprasOrder(prev => prev === 'desc' ? 'asc' : 'desc');
    } else {
      setSortComprasBy(colKey);
      setSortComprasOrder('desc'); // default mayor a menor / más reciente
    }
    setPageCompras(1);
  };

  const fetchStatus = async () => {
    try {
      const res = await sipApiFetch('/api/status');
      if (res.ok) setStatus(await res.json());
    } catch (e) {
      console.error(e);
    }
  };

  const fetchCatalogFiltros = async (targetAno?: string) => {
    try {
      const a = targetAno || selectedAno || '2026';
      const res = await sipApiFetch(`/api/filtros?ano=${encodeURIComponent(a)}`);
      if (res.ok) {
        const data = await res.json();
        setCatalogFiltros(data);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchMasterData = async (silent = false) => {
    masterAbortRef.current?.abort();
    const ctrl = new AbortController();
    masterAbortRef.current = ctrl;
    if (!silent) {
      setIsLoadingMaster(true);
      setMasterError(null);
    }
    try {
      const params = new URLSearchParams({
        ano: selectedAno,
        mes: selectedMes,
        cta: selectedCta,
        tipo: selectedTipo,
        clasificacion: selectedClasificacion,
        categoria: selectedCategoria,
        tipo_equipo: selectedTipoEquipo,
        proyecto: inputProyecto,
        search: searchMaster,
        sort_by: sortMasterBy,
        order: sortMasterOrder,
        page: pageMaster.toString(),
        limit: limitMaster.toString()
      });
      if (fechaDesde) params.set('fecha_desde', fechaDesde);
      if (fechaHasta) params.set('fecha_hasta', fechaHasta);
      const res = await sipApiFetch(`/api/unificada?${params.toString()}`, { signal: ctrl.signal });
      if (!res.ok) {
        if (!silent) setMasterError(`No se pudo consultar el Master (HTTP ${res.status}). Verifica que el servicio esté activo.`);
        return;
      }
      const data = await res.json();
      setMasterError(null);
      setMasterRows(data.items || []);
      if (data.totales) setMasterTotales(data.totales);
      if (data.top_cuentas) setTopCuentas(data.top_cuentas);
    } catch (e: any) {
      if (e?.name === 'AbortError') return;
      console.error('Error fetching master unificado:', e);
      if (!silent) setMasterError('No se pudo conectar con el servidor al actualizar los filtros. Haz clic en Reintentar.');
    } finally {
      if (masterAbortRef.current === ctrl) {
        setIsLoadingMaster(false);
      }
    }
  };

  /** Resets all Master Unificado filters (optionally restoring default year). */
  const clearMasterFilters = (resetAno = false) => {
    if (resetAno) setSelectedAno('2026');
    setSelectedMes('todos');
    setSelectedCta('TODAS');
    setSelectedTipo('TODOS');
    setSelectedClasificacion('TODAS');
    setSelectedCategoria('TODAS');
    setSelectedTipoEquipo('TODOS');
    setFechaDesde('');
    setFechaHasta('');
    setInputProyecto('');
    setSearchMaster('');
    setShowProjectSuggestions(false);
    setPageMaster(1);
  };

  const handleExportExcel = async () => {
    setIsExporting(true);
    try {
      const params = new URLSearchParams({
        ano: selectedAno,
        mes: selectedMes,
        cta: selectedCta,
        tipo: selectedTipo,
        clasificacion: selectedClasificacion,
        categoria: selectedCategoria,
        tipo_equipo: selectedTipoEquipo,
        proyecto: inputProyecto,
        search: searchMaster,
        sort_by: sortMasterBy,
        order: sortMasterOrder,
        limit: '150000'
      });
      if (fechaDesde) params.set('fecha_desde', fechaDesde);
      if (fechaHasta) params.set('fecha_hasta', fechaHasta);
      const res = await sipApiFetch(`/api/unificada/export?${params.toString()}`);
      const data = await res.json();
      const rows = data.items || [];

      if (rows.length === 0) {
        alert('No hay registros con los filtros seleccionados para exportar.');
        return;
      }

      // Map to exact 35 columns matching Daniela's official specification
      const excelData = rows.map((r: MasterRow) => ({
        'Tipo': r.tipo,
        'Almacen': r.almacen,
        'Fecha': r.fecha,
        'Numero': r.numero, // Despacho DP
        'Pedido': r.pedido, // Pedido PA
        'SC': r.sc || '',
        'OC': r.oc || '',
        'Recepción': r.recepcion || '',
        'Cuenta-Aux': r.cuenta_aux,
        'Ceco': r.ceco,
        'Codigo': r.codigo,
        'Descripcion': r.descripcion,
        'Cantidad': r.cantidad,
        'Horas de Intervención': r.horas_intervencion !== undefined && r.horas_intervencion !== null && r.horas_intervencion !== 0 
          ? r.horas_intervencion 
          : (r.tipo?.includes('Mano de Obra') ? r.cantidad : 0),
        'Unidad': r.unidad,
        'solicitante': r.solicitante,
        'motivo': r.motivo,
        'Ajuste': r.ajuste,
        'Categoria': r.categoria,
        'Precio Final': r.precio_final,
        'Total USD': r.total_usd,
        'Precio$': r.precio_dolar || r.precio_final,
        'Semana': r.semana,
        'Fecha Hasta': r.fecha_hasta,
        'Cargo': r.cargo,
        'Supervisor': r.supervisor,
        'Area / Ubicación': r.area_ubicacion,
        'Tarifa': r.tarifa,
        'Actividad': r.actividad,
        'Linea de Produccion': r.linea_produccion,
        'Datos.Descripción': r.datos_descripcion,
        'Datos.Tipo Costo': r.datos_tipo_costo,
        'Datos.Tipo de Equipo': r.datos_tipo_equipo,
        'Datos.Codigo Sysman': r.datos_codigo_sysman,
        'Datos.Zona': r.datos_zona,
        'Año': r.ano,
        'Nombre del mes': r.nombre_mes
      }));

      const ws = XLSX.utils.json_to_sheet(excelData);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Unificada');
      const filename = `Master_Unificado_${selectedAno}_${selectedMes}_${selectedCta !== 'TODAS' ? selectedCta : 'TODAS'}.xlsx`;
      XLSX.writeFile(wb, filename);
    } catch (e: any) {
      console.error('Error exportando Excel:', e);
      alert(`Error al generar Excel: ${e.message}`);
    } finally {
      setIsExporting(false);
    }
  };

  const buildComprasParams = (pageNum: number, limitNum: number) => {
    const params = new URLSearchParams({
      ano: '2026',
      search: searchCompras,
      sort_by: sortComprasBy,
      order: sortComprasOrder,
      page: pageNum.toString(),
      limit: limitNum.toString(),
    });
    const appendMulti = (key: string, values: string[], emptySentinel?: string) => {
      if (values.length === 0) {
        if (emptySentinel) params.append(key, emptySentinel);
      } else {
        for (const v of values) params.append(key, v);
      }
    };
    appendMulti('mes', filterMesCompras, 'todos');
    appendMulti('categoria', filterCatCompras, 'TODAS');
    appendMulti('tipo', filterTipoCompras, 'TODOS');
    appendMulti('cta', filterCtaCompras, 'TODAS');
    appendMulti('estado_kpi', filterEstadoKpiCompras, 'TODOS');
    appendMulti('estatus_sc', filterEstatusSCCompras, 'TODOS');
    appendMulti('estatus_oc', filterEstatusOCCompras, 'TODOS');
    appendMulti('administracion', filterAdminCompras, 'TODOS');
    appendMulti('condicion', filterCondicionCompras, 'TODAS');
    appendMulti('clasificacion', filterClasifCompras, 'TODAS');
    if (fechaDesde) params.set('fecha_desde', fechaDesde);
    if (fechaHasta) params.set('fecha_hasta', fechaHasta);
    return params;
  };

  const handleExportComprasExcel = async () => {
    setIsExportingCompras(true);
    try {
      const params = buildComprasParams(1, 150000);
      const res = await sipApiFetch(`/api/compras?${params.toString()}`);
      const data = await res.json();
      const rows = data.items || [];

      if (rows.length === 0) {
        alert('No hay registros de compras con los filtros seleccionados para exportar.');
        return;
      }

      const excelData = rows.map((c: any) => ({
        'Almacén': c.almacen || '',
        'Nro-SC': c.solicitudCompra || '',
        'Fecha Solicitud': c.fechaSolicitud || '',
        'Estatus SC': c.estatusSC || '',
        'Nro-OC': c.ordenCompra || '',
        'Fecha OC': c.fechaOC || '',
        'Estatus OC': c.estatusOC || '',
        'Recepción': (c.recepcion && c.recepcion !== '-' && c.recepcion !== 'null' ? c.recepcion.trim() : ''),
        'Fecha Recepción': c.fechaRecepcion || '',
        'Administración': c.administracion || '',
        'Condición de Pago': c.condicion || '',
        'Código': c.codigo || '',
        'Descripción': c.descripcion || '',
        'Categoría': c.categoria || '',
        'Cant. SC': c.cantidadSolicitada ?? 0,
        'Cant. OC': c.cantidadOC ?? 0,
        'Cant. Recibida': c.cantidadRecepcionada ?? 0,
        'Cant. Pendiente': c.cantidadPendiente ?? Math.max(0, (c.cantidadOC || c.cantidadSolicitada || 0) - (c.cantidadRecepcionada || 0)),
        'Unidad': c.unidad || 'UND',
        'Cuenta Auxiliar': c.cuentaAuxiliar || '',
        'Solicitado por': c.solicitante || '',
        'Comprador': c.comprador || '',
        'Proveedor': c.proveedor || '',
        'Precio $': c.precioUnitario ?? 0,
        'Total US$': c.totalUSD ?? 0,
        'Monto de la Orden (OC)': c.montoOrden ?? 0,
        'Moneda Orden': c.monedaOrden || '',
        'Pagos Realizados (OC)': c.pagosRealizados ?? 0,
        'Cant. Pagos': c.cantidadPagos ?? 0,
        '% Anticipo': c.anticipoPorcentaje !== null && c.anticipoPorcentaje !== undefined ? c.anticipoPorcentaje : '',
        'Motivo': c.motivo || '',
        'Mes': c.nombre_mes || '',
        'Tipo': c.tipo || ''
      }));

      const ws = XLSX.utils.json_to_sheet(excelData);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Solicitud_contra_Compras');
      const mesSlug = filterMesCompras.length === 0 ? 'todos' : filterMesCompras.join('_');
      const filename = `Solicitud_contra_Compras_SIP_${mesSlug}_2026.xlsx`;
      XLSX.writeFile(wb, filename);
    } catch (e: any) {
      console.error('Error exportando Excel de compras:', e);
      alert(`Error al generar Excel: ${e.message}`);
    } finally {
      setIsExportingCompras(false);
    }
  };

  const handleExportDesgloseCtaComprasExcel = () => {
    if (!comprasCuentasDesglose || comprasCuentasDesglose.length === 0) {
      alert('No hay datos de desglose por Cuenta Auxiliar para exportar.');
      return;
    }
    const excelData = comprasCuentasDesglose.map((row) => ({
      'Cuenta Auxiliar': row.cuenta_aux === 'STOCK_ALMACEN' ? 'STOCK ALMACÉN (Reposición)' : row.cuenta_aux === 'SIN_ASIGNAR' ? 'SIN CUENTA EN SIP' : row.cuenta_aux,
      'Descripción / Proyecto': row.descripcion_cuenta || '',
      'Clasificación Costo': row.tipo_costo || 'Otros',
      'Total Ítems': row.total_count ?? 0,
      'Total US$': row.total_usd ?? 0,
      'Mat. Recepcionados (Cant.)': row.recep_count ?? 0,
      'Mat. Recepcionados (US$)': row.recep_total ?? 0,
      'Mat. Sin Recepción (Cant.)': row.sin_recep_count ?? 0,
      'Mat. Sin Recepción (US$)': row.sin_recep_total ?? 0,
      'Servicios Ejecutados (Cant.)': row.serv_ejecutados_count ?? 0,
      'Servicios Ejecutados (US$)': row.serv_ejecutados_total ?? 0,
      'Servicios No Ejecutados (Cant.)': row.serv_no_ejecutados_count ?? 0,
      'Servicios No Ejecutados (US$)': row.serv_no_ejecutados_total ?? 0,
    }));
    const ws = XLSX.utils.json_to_sheet(excelData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Desglose_Cuenta_Aux');
    const mesSlug = filterMesCompras.length === 0 ? 'todos' : filterMesCompras.join('_');
    XLSX.writeFile(wb, `Desglose_Compras_Por_Cuenta_${mesSlug}_2026.xlsx`);
  };

  const fetchProyectos = async () => {
    try {
      const res = await sipApiFetch('/api/proyectos');
      if (res.ok) setProyectos(await res.json());
    } catch (e) {
      console.error(e);
    }
  };

  const fetchMatriz = async () => {
    try {
      const res = await sipApiFetch('/api/matriz');
      if (res.ok) setMatrizData(await res.json());
    } catch (e) {
      console.error(e);
    }
  };

  const fetchModuloEndpoint = async <T,>(
    endpoint: string,
    abortRef: React.MutableRefObject<AbortController | null>,
    setLoading: React.Dispatch<React.SetStateAction<boolean>>,
    setData: React.Dispatch<React.SetStateAction<T | null>>,
    silent = false
  ) => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    if (!silent) setLoading(true);
    try {
      const mesQuery = selectedMes && selectedMes !== 'todos' ? selectedMes : 'octubre';
      const anoQuery = selectedAno && selectedAno !== 'todos' ? selectedAno : '2026';
      const res = await sipApiFetch(`${endpoint}?ano=${encodeURIComponent(anoQuery)}&mes=${encodeURIComponent(mesQuery)}`, {
        signal: ctrl.signal
      });
      if (res.ok) {
        setData(await res.json());
      }
    } catch (e: any) {
      if (e?.name !== 'AbortError') console.error(e);
    } finally {
      if (abortRef.current === ctrl && !silent) setLoading(false);
    }
  };

  const fetchResumenEjecutivo = (silent = false) =>
    fetchModuloEndpoint('/api/resumen-ejecutivo', resumenAbortRef, setIsLoadingResumen, setResumenData, silent);

  const fetchCapex = (silent = false) =>
    fetchModuloEndpoint('/api/capex', capexAbortRef, setIsLoadingCapex, setCapexData, silent);

  const fetchManttoActivos = (silent = false) =>
    fetchModuloEndpoint('/api/mantto-activos', manttoActivosAbortRef, setIsLoadingManttoActivos, setManttoActivosData, silent);

  const fetchManttoGruas = (silent = false) =>
    fetchModuloEndpoint('/api/mantto-gruas', manttoGruasAbortRef, setIsLoadingManttoGruas, setManttoGruasData, silent);

  const fetchManttoInfra = (silent = false) =>
    fetchModuloEndpoint('/api/mantto-infra', manttoInfraAbortRef, setIsLoadingManttoInfra, setManttoInfraData, silent);

  const fetchHorasHombre = (silent = false) =>
    fetchModuloEndpoint('/api/horas-hombre', horasHombreAbortRef, setIsLoadingHorasHombre, setHorasHombreData, silent);

  const fetchAdmon = (silent = false) =>
    fetchModuloEndpoint('/api/admon', admonAbortRef, setIsLoadingAdmon, setAdmonData, silent);

  const fetchCuentasAuxDef = async (silent = false, force = false) => {
    if (cuentasAuxDefAbortRef.current) cuentasAuxDefAbortRef.current.abort();
    const controller = new AbortController();
    cuentasAuxDefAbortRef.current = controller;
    if (!silent) setIsLoadingCuentasAuxDef(true);
    try {
      const qs = force ? '?refresh=1' : '';
      const res = await sipApiFetch(`/api/cuentas-auxiliares-definiciones${qs}`, { signal: controller.signal });
      if (res.ok) {
        const json = await res.json();
        setCuentasAuxDefData(json);
      }
    } catch (e: any) {
      if (e.name !== 'AbortError') console.error('Error fetching cuentas auxiliares definiciones:', e);
    } finally {
      if (!silent && cuentasAuxDefAbortRef.current === controller) {
        setIsLoadingCuentasAuxDef(false);
      }
    }
  };

  const handleEcoImported = (res: { ano: number; mes: string; horasHombre?: HorasHombreData }) => {
    setSelectedAno(String(res.ano));
    setSelectedMes(res.mes);
    if (res.horasHombre) setHorasHombreData(res.horasHombre);
    fetchStatus();
  };

  const handleToggleCapexFlota = async (cuentaAux: string, esCapex: boolean, motivo: string) => {
    setTogglingCapexCuenta(cuentaAux);
    try {
      const fallbackMes = selectedMes && selectedMes !== 'todos' ? selectedMes : 'octubre';
      const mesQuery =
        (activeTab === 'capex'
          ? capexData?.selectedMes
          : activeTab === 'mantto_activos'
          ? manttoActivosData?.selectedMes
          : resumenData?.selectedMes) || fallbackMes;
      const anoQuery = Number(selectedAno && selectedAno !== 'todos' ? selectedAno : 2026);
      const res = await sipApiFetch('/api/capex/flota', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ano: anoQuery, mes: mesQuery, cuentaAux, esCapex, motivo, usuario: activeUsername })
      });
      const payload = await res.json();
      if (res.ok && payload.success) {
        if (payload.resumen) setResumenData(payload.resumen);
        if (payload.capex) setCapexData(payload.capex);
        if (payload.manttoActivos) setManttoActivosData(payload.manttoActivos);
        const mesLabel =
          payload.capex?.selectedMesNombre ||
          payload.manttoActivos?.selectedMesNombre ||
          payload.resumen?.selectedMesNombre ||
          mesQuery;
        setGlobalToast({
          type: 'success',
          message: esCapex
            ? `✓ ${cuentaAux} movido a Activos Productivos (CAPEX) en ${mesLabel}`
            : `✓ ${cuentaAux} devuelto a Mantto. Activos Productivos (OPEX) en ${mesLabel}`
        });
        setTimeout(() => setGlobalToast(null), 4000);
      }
    } catch (e: any) {
      setGlobalToast({ type: 'error', message: `Error guardando CAPEX de flota: ${e.message}` });
      setTimeout(() => setGlobalToast(null), 4000);
    } finally {
      setTogglingCapexCuenta(null);
    }
  };

  const handleResumenDrillDown = (opts: { mes?: string; clasificacion?: string; tipo?: string; cta?: string; tipoEquipo?: string }) => {
    if (opts.mes) setSelectedMes(opts.mes);
    setFechaDesde('');
    setFechaHasta('');
    setSelectedTipo(opts.tipo || 'TODOS');
    setSelectedCategoria('TODAS');
    setSelectedTipoEquipo(opts.tipoEquipo || 'TODOS');
    setSearchMaster('');
    if (opts.cta) {
      setSelectedCta(opts.cta);
      setInputProyecto(opts.cta);
      setSelectedClasificacion(opts.clasificacion || 'TODAS');
    } else if (opts.clasificacion) {
      setSelectedClasificacion(opts.clasificacion);
      setSelectedCta('TODAS');
      setInputProyecto('');
    } else {
      setSelectedClasificacion('TODAS');
      setSelectedCta('TODAS');
      setInputProyecto('');
    }
    setPageMaster(1);
    setActiveTab('unificada');
  };

  const fetchConsumos = async (silent = false) => {
    consumosAbortRef.current?.abort();
    const ctrl = new AbortController();
    consumosAbortRef.current = ctrl;
    if (!silent) setIsLoadingConsumos(true);
    try {
      const params = new URLSearchParams({
        ano: '2026',
        mes: filterMesConsumos,
        categoria: filterCatConsumos,
        search: searchConsumos,
        cta: filterCtaConsumos,
        page: pageConsumos.toString(),
        limit: '100'
      });
      if (fechaDesde) params.set('fecha_desde', fechaDesde);
      if (fechaHasta) params.set('fecha_hasta', fechaHasta);
      const res = await sipApiFetch(`/api/consumos?${params.toString()}`, { signal: ctrl.signal });
      if (res.ok) {
        const data = await res.json();
        setConsumos(data.items || []);
        setTotalConsumosCount(data.totalCount || 0);
        setTotalConsumosUSD(data.totalMontoUSD || 0);
      }
    } catch (e: any) {
      if (e?.name === 'AbortError') return;
      console.error(e);
    } finally {
      if (consumosAbortRef.current === ctrl) {
        setIsLoadingConsumos(false);
      }
    }
  };

  const fetchCompras = async (silent = false) => {
    comprasAbortRef.current?.abort();
    const ctrl = new AbortController();
    comprasAbortRef.current = ctrl;
    if (!silent) setIsLoadingCompras(true);
    try {
      const params = buildComprasParams(pageCompras, 100);
      const res = await sipApiFetch(`/api/compras?${params.toString()}`, { signal: ctrl.signal });
      if (res.ok) {
        const data = await res.json();
        setCompras(data.items || []);
        setTotalComprasCount(data.totalCount || 0);
        setTotalComprasUSD(data.totalMontoUSD || 0);
        if (data.totales) {
          setComprasKpis({
            total_count: data.totales.total_count ?? 0,
            gran_total: data.totales.gran_total ?? 0,
            recep_count: data.totales.recep_count ?? 0,
            recep_total: data.totales.recep_total ?? 0,
            sin_recep_count: data.totales.sin_recep_count ?? 0,
            sin_recep_total: data.totales.sin_recep_total ?? 0,
            sin_recep_con_oc_count: data.totales.sin_recep_con_oc_count ?? 0,
            sin_recep_sin_oc_count: data.totales.sin_recep_sin_oc_count ?? 0,
            serv_ejecutados_count: data.totales.serv_ejecutados_count ?? 0,
            serv_ejecutados_total: data.totales.serv_ejecutados_total ?? 0,
            serv_no_ejecutados_count: data.totales.serv_no_ejecutados_count ?? 0,
            serv_no_ejecutados_total: data.totales.serv_no_ejecutados_total ?? 0,
            serv_total: data.totales.serv_total ?? 0,
            mat_total: data.totales.mat_total ?? 0,
          });
        }
        if (Array.isArray(data.cuentasDesglose)) {
          setComprasCuentasDesglose(data.cuentasDesglose);
        }
        if (Array.isArray(data.clasificacionesProyecto)) {
          setComprasClasificacionesOptions(data.clasificacionesProyecto);
        }
      }
    } catch (e: any) {
      if (e?.name === 'AbortError') return;
      console.error(e);
    } finally {
      if (comprasAbortRef.current === ctrl) {
        setIsLoadingCompras(false);
      }
    }
  };

  const fetchInformeCorrecciones = async (silent = false) => {
    if (!silent) {
      setIsLoadingInformeCorr(true);
      await pullCloudCorrecciones(false).catch(() => {});
    }
    try {
      const qs = new URLSearchParams({
        ano: informeCorrAno,
        mes: informeCorrMes,
        tipo: informeCorrTipo,
      });
      const res = await sipApiFetch(`/api/informe-correcciones?${qs.toString()}`);
      if (res.ok) {
        const json = await res.json();
        setInformeCorreccionesData(json);
      }
    } catch (e) {
      console.error('Error cargando informe de correcciones:', e);
    } finally {
      if (!silent) setIsLoadingInformeCorr(false);
    }
  };

  const handleExportInformeCorreccionesExcel = (onlyRecepcionManual = false) => {
    const allItems = informeCorreccionesData?.items || [];
    const items = onlyRecepcionManual
      ? allItems.filter((it: any) => it.tipoCorreccion === 'recepcion_manual')
      : allItems;
    const resumen = informeCorreccionesData?.resumen;
    const wb = XLSX.utils.book_new();

    const tipoLabel = (t: string) =>
      t === 'cuenta_aux'
        ? 'Cuenta Auxiliar (Consumos/Compras)'
        : t === 'pago'
        ? 'Condición de Pago / % Anticipo'
        : t === 'horas_hombre'
        ? 'Cuenta Auxiliar (Horas Hombre ECO)'
        : t === 'capex_flota'
        ? 'Reclasificación CAPEX Flota'
        : t === 'recepcion_manual'
        ? 'Recepción Manual (Compras)'
        : t;

    const summaryRows = onlyRecepcionManual
      ? [
          { Concepto: 'Reporte', Valor: 'Recepciones Manuales (Compras sin RC en SIP)' },
          { Concepto: 'Año', Valor: informeCorrAno === 'todos' ? 'Todos' : informeCorrAno },
          { Concepto: 'Mes', Valor: informeCorrMes === 'todos' ? 'Todos' : informeCorrMes.toUpperCase() },
          { Concepto: 'Total Recepciones Manuales', Valor: items.length },
          {
            Concepto: 'Monto USD Impactado',
            Valor: Math.round(items.reduce((acc: number, x: any) => acc + Number(x.montoUSD || 0), 0) * 100) / 100,
          },
        ]
      : [
          { Concepto: 'Año', Valor: informeCorrAno === 'todos' ? 'Todos' : informeCorrAno },
          { Concepto: 'Mes', Valor: informeCorrMes === 'todos' ? 'Todos' : informeCorrMes.toUpperCase() },
          { Concepto: 'Total Correcciones', Valor: resumen?.total || 0 },
          { Concepto: 'Cuentas Auxiliares (Consumos/Compras)', Valor: resumen?.porTipo?.cuenta_aux || 0 },
          { Concepto: 'Condición de Pago / % Anticipo', Valor: resumen?.porTipo?.pago || 0 },
          { Concepto: 'Horas Hombre (ECO)', Valor: resumen?.porTipo?.horas_hombre || 0 },
          { Concepto: 'Reclasificación CAPEX Flota', Valor: resumen?.porTipo?.capex_flota || 0 },
          { Concepto: 'Recepciones Manuales (Compras)', Valor: resumen?.porTipo?.recepcion_manual || 0 },
          { Concepto: 'Monto USD Impactado', Valor: resumen?.totalUsdImpactado || 0 },
        ];
    const wsRes = XLSX.utils.json_to_sheet(summaryRows);
    wsRes['!cols'] = [{ wch: 42 }, { wch: 24 }];
    XLSX.utils.book_append_sheet(wb, wsRes, 'Resumen Mensual');

    const detRows = (items.length > 0 ? items : [{
      fechaCorreccion: '',
      nombreMes: informeCorrMes,
      ano: informeCorrAno,
      tipoCorreccion: onlyRecepcionManual ? 'recepcion_manual' : '',
      modulo: 'Sin registros',
      documento: '',
      codigo: '',
      descripcion: '',
      valorAnterior: '',
      valorNuevo: '',
      montoUSD: 0,
      motivo: '',
      usuario: '',
    }]).map((it: any) => ({
      'Fecha Corrección': it.fechaCorreccion || '',
      'Fecha Movimiento': it.fechaMovimiento || '',
      'Mes': (it.nombreMes || '').toUpperCase(),
      'Año': it.ano || '',
      'Tipo Corrección': tipoLabel(it.tipoCorreccion),
      'Módulo': it.modulo || '',
      'Documento': it.documento || '',
      'Código': it.codigo || '',
      'Descripción': it.descripcion || '',
      'Valor Anterior': it.valorAnterior || '',
      'Valor Nuevo': it.valorNuevo || '',
      'Monto USD': it.montoUSD ?? 0,
      'Motivo': it.motivo || '',
      'Usuario': it.usuario || activeUsername,
    }));
    const wsDet = XLSX.utils.json_to_sheet(detRows);
    wsDet['!cols'] = [
      { wch: 20 }, { wch: 14 }, { wch: 12 }, { wch: 8 },
      { wch: 30 }, { wch: 26 }, { wch: 22 }, { wch: 14 },
      { wch: 42 }, { wch: 24 }, { wch: 30 }, { wch: 14 },
      { wch: 36 }, { wch: 12 },
    ];
    XLSX.utils.book_append_sheet(wb, wsDet, onlyRecepcionManual ? 'Recepciones Manuales' : 'Detalle Correcciones');

    const slug = `${informeCorrAno}_${informeCorrMes}`;
    XLSX.writeFile(wb, onlyRecepcionManual ? `Recepciones_Manuales_${slug}.xlsx` : `Informe_Mensual_Correcciones_${slug}.xlsx`);
  };

  const fetchReclasificaciones = async () => {
    try {
      const res = await sipApiFetch('/api/reclasificaciones');
      if (res.ok) setReclasificaciones(await res.json());
    } catch (e) {
      console.error(e);
    }
  };

  const handleSyncSIP = async (mesTarget?: unknown) => {
    setIsSyncing(true);
    const now = new Date();
    const currentMonthObj = MESES_LIST.find(x => Number(x.num) === now.getMonth() + 1) || MESES_LIST[MESES_LIST.length - 1];
    const explicitKey = typeof mesTarget === 'string' && mesTarget.trim() !== '' ? mesTarget : '';
    const targetKey = explicitKey || (selectedMes === 'todos' ? currentMonthObj.key : selectedMes);
    const m = MESES_LIST.find(x => x.key === targetKey) || currentMonthObj;
    const ano = selectedAno !== 'todos' ? selectedAno : String(now.getFullYear());
    const inicio = `01/${m.num}/${ano}`;
    const isCurrentMonth = Number(ano) === now.getFullYear() && Number(m.num) === now.getMonth() + 1;
    const endDay = isCurrentMonth ? String(now.getDate()).padStart(2, '0') : m.lastDay;
    const hasta = `${endDay}/${m.num}/${ano}`;

    setSyncMessage(`Conectando a SIP para corte mensual del ${inicio} al ${hasta} (Cierre al ${endDay} de ${m.nombre})...`);
    try {
      const res = await sipApiFetch('/api/sip/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ inicio, hasta })
      });
      const data = await res.json();
      if (data.success) {
        clearSipLiveCache();
        const salidasCount = data.sync?.salidas_obtenidas ?? data.consumos?.total ?? 0;
        const comprasCount = data.sync?.compras_obtenidas ?? data.compras?.total ?? 0;
        const dur = data.sync?.duracion_segundos ? ` en ${data.sync.duracion_segundos}s` : '';
        setSyncMessage(`✓ Sincronización en vivo exitosa con Núcleo/SIP${dur}: ${salidasCount} salidas y ${comprasCount} compras absorbidas directamente.`);
        fetchStatus();
        fetchCatalogFiltros();
        fetchMatriz();
        if (activeTab === 'resumen') fetchResumenEjecutivo(true);
        if (activeTab === 'capex') fetchCapex(true);
        if (activeTab === 'mantto_activos') fetchManttoActivos(true);
        if (activeTab === 'mantto_infra') fetchManttoInfra(true);
        if (activeTab === 'horas_hombre') fetchHorasHombre(true);
        if (activeTab === 'consumos') fetchConsumos();
        if (activeTab === 'compras') fetchCompras();
        if (activeTab === 'unificada') fetchMasterData();
      } else {
        setSyncMessage(`Error sincronizando con SIP: ${data.error || 'Respuesta fallida'}`);
      }
    } catch (e: any) {
      setSyncMessage(`Error de red: ${e.message}`);
    } finally {
      setIsSyncing(false);
      setTimeout(() => setSyncMessage(null), 12000);
    }
  };

  // Buscador de Movimientos para el Módulo de Correcciones (Consulta directa a toda la base de datos sin límite de 50)
  useEffect(() => {
    const q = searchMovimiento.trim();
    if (q.length < 2) {
      setCandidateMovimientos([]);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearchingMovimientos(true);
      try {
        const res = await sipApiFetch(`/api/correcciones/buscar?q=${encodeURIComponent(q)}&estado=${filtroEstadoCorreccion}`);
        if (res.ok) {
          const data = await res.json();
          setCandidateMovimientos(data);
        }
      } catch (e) {
        console.error('Error buscando movimientos:', e);
      } finally {
        setIsSearchingMovimientos(false);
      }
    }, 150);

  return () => clearTimeout(timer);
  }, [searchMovimiento, filtroEstadoCorreccion]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isCorreccionModalOpen && !isSavingCorreccion) {
        setIsCorreccionModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
  return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isCorreccionModalOpen, isSavingCorreccion]);

  const handleOpenCorreccionFromItem = (item: any, source: 'unificada' | 'consumos' | 'compras') => {
    const rawId = item.id != null ? item.id : `${source}-${item.numero || ''}-${item.codigo || ''}`;
    const mov = {
      id: rawId,
      recordId: item.id != null ? item.id : undefined,
      source,
      tipo: item.tipo || (source === 'consumos' ? 'consumo' : source === 'compras' ? 'compra' : (item.tipo || 'consumo')),
      fecha: item.fecha || '',
      numero: item.numero || item.ordenCompra || item.dp || item.sc || '',
      pedido: item.pedido || item.pa || '',
      dp: item.numero || item.dp || '',
      pa: item.pedido || item.pa || '',
      sc: item.sc || (item.tipo === 'servicio' ? item.numero : '') || '',
      oc: item.oc || item.ordenCompra || '',
      cuentaAuxiliar: item.cuenta_aux || item.cuentaAuxiliar || '',
      cuentaAuxiliarOriginal: item.cuenta_aux || item.cuentaAuxiliar || '',
      codigo: item.codigo || '',
      descripcion: item.descripcion || '',
      cantidad: item.cantidad != null ? item.cantidad : 1,
      unidad: item.unidad || 'UND',
      costoUnitario: item.precio_final || item.costoUnitario || item.precio_dolar || (item.cantidad ? ((item.total_usd ?? item.totalUSD ?? 0) / item.cantidad) : 0),
      totalUSD: item.total_usd != null ? item.total_usd : (item.totalUSD != null ? item.totalUSD : 0),
      solicitante: item.solicitante || item.solicitanteOComprador || item.apellidos_nombres || '',
      solicitanteOComprador: item.solicitante || item.solicitanteOComprador || item.apellidos_nombres || '',
      motivo: item.motivo || '',
      categoria: item.categoria || item.linea_prod_desc || item.tipo || '',
      esReclasificado: !!(item.ajuste && String(item.ajuste).includes('CORREGIDO')) || !!item.esReclasificado,
      infoReclasificacion: item.infoReclasificacion || null
    };

    setSelectedMovimiento(mov);
    const initCta = mov.esReclasificado ? mov.cuentaAuxiliar : '';
    setCorreccionNuevaCuenta(initCta);
    let initDesc = mov.esReclasificado && mov.infoReclasificacion?.nuevoProyecto ? mov.infoReclasificacion.nuevoProyecto : '';
    if (!initDesc || initDesc.trim() === '113' || /^\d+$/.test(initDesc.trim())) {
      initDesc = CUENTAS_CONOCIDAS_MAP[initCta] || todasLasCuentasDisponibles.find(c => c.codigo.toUpperCase() === initCta.toUpperCase())?.nombre || '';
    }
    setCorreccionNuevoProyecto(initDesc);
    setCorreccionMotivo(mov.esReclasificado && mov.infoReclasificacion?.motivo ? mov.infoReclasificacion.motivo : '');
    setCorreccionMessage(null);
    setIsCorreccionModalOpen(true);
  };

  const handleSelectMovimiento = (m: any) => {
    setSelectedMovimiento(m);
    const initCta = m.esReclasificado ? m.cuentaAuxiliar : '';
    setCorreccionNuevaCuenta(initCta);
    let initDesc = m.esReclasificado && m.infoReclasificacion?.nuevoProyecto ? m.infoReclasificacion.nuevoProyecto : '';
    if (!initDesc || initDesc.trim() === '113' || /^\d+$/.test(initDesc.trim())) {
      initDesc = CUENTAS_CONOCIDAS_MAP[initCta] || todasLasCuentasDisponibles.find(c => c.codigo.toUpperCase() === initCta.toUpperCase())?.nombre || '';
    }
    setCorreccionNuevoProyecto(initDesc);
    setCorreccionMotivo(m.esReclasificado && m.infoReclasificacion?.motivo ? m.infoReclasificacion.motivo : '');
    setCorreccionMessage(null);
  };

  const handleAplicarCorreccion = async () => {
    if (!selectedMovimiento || !correccionNuevaCuenta.trim()) {
      alert('Por favor indica la nueva cuenta auxiliar a la que se imputará.');
      return;
    }
    setIsSavingCorreccion(true);
    setCorreccionMessage(null);
    try {
      const docNum = selectedMovimiento.dp || selectedMovimiento.oc || selectedMovimiento.sc || selectedMovimiento.numero || '';
      const res = await sipApiFetch('/api/reclasificar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recordId: selectedMovimiento.id,
          source: selectedMovimiento.source || '',
          nuevaCuenta: correccionNuevaCuenta.trim().toUpperCase(),
          nuevoProyecto: correccionNuevoProyecto.trim(),
          motivo: correccionMotivo.trim() || 'Corrección de imputación contable',
          numero: selectedMovimiento.numero || selectedMovimiento.dp || selectedMovimiento.sc || '',
          codigo: selectedMovimiento.codigo || '',
          documento: docNum || '-',
          descripcion: selectedMovimiento.descripcion || '',
          totalUSD: selectedMovimiento.totalUSD ?? 0,
          fechaMovimiento: selectedMovimiento.fecha || '',
          cuentaAnterior: selectedMovimiento.cuentaAuxiliarOriginal || selectedMovimiento.cuentaAuxiliar || 'S/A',
          tipoItem: selectedMovimiento.tipo === 'compra' ? 'compra' : 'consumo',
          usuario: 'drivero'
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const docRef = selectedMovimiento.dp || selectedMovimiento.sc || selectedMovimiento.numero || selectedMovimiento.codigo;
        const successMsg = `✓ Ítem [${docRef}] re-imputado exitosamente a la cuenta ${correccionNuevaCuenta.toUpperCase()}`;

        setGlobalToast({
          type: 'success',
          message: successMsg
        });
        setTimeout(() => setGlobalToast(null), 5000);

        setCorreccionMessage({
          type: 'success',
          text: successMsg
        });

        // Close floating modal
        setIsCorreccionModalOpen(false);

        // Silently refresh active table without clearing month, filters, or flashing spinner
        if (activeTab === 'resumen') {
          fetchResumenEjecutivo(true);
        } else if (activeTab === 'capex') {
          fetchCapex(true);
        } else if (activeTab === 'mantto_activos') {
          fetchManttoActivos(true);
        } else if (activeTab === 'gruas') {
          fetchManttoGruas(true);
        } else if (activeTab === 'mantto_infra') {
          fetchManttoInfra(true);
        } else if (activeTab === 'horas_hombre') {
          fetchHorasHombre(true);
        } else if (activeTab === 'admon') {
          fetchAdmon(true);
        } else if (activeTab === 'unificada') {
          fetchMasterData(true);
        } else if (activeTab === 'consumos') {
          fetchConsumos(true);
        } else if (activeTab === 'compras') {
          fetchCompras(true);
        } else if (activeTab === 'correcciones') {
          fetchReclasificaciones();
        }
        fetchStatus();
      } else {
        setCorreccionMessage({ type: 'error', text: data.error || 'Error al guardar la corrección' });
      }
    } catch (e: any) {
      setCorreccionMessage({ type: 'error', text: `Error de red: ${e.message}` });
    } finally {
      setIsSavingCorreccion(false);
    }
  };

  const handleRevertirCorreccion = async (recordId: string) => {
    if (!window.confirm('¿Deseas revertir esta corrección y restaurar la imputación original de SIP?')) return;
    try {
      const res = await sipApiFetch('/api/reclasificar/revertir', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recordId })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        fetchStatus();
        fetchMatriz();
        if (activeTab === 'resumen') fetchResumenEjecutivo(true);
        if (activeTab === 'capex') fetchCapex(true);
        if (activeTab === 'mantto_activos') fetchManttoActivos(true);
        if (activeTab === 'mantto_infra') fetchManttoInfra(true);
        if (activeTab === 'horas_hombre') fetchHorasHombre(true);
        fetchConsumos();
        fetchCompras();
        fetchReclasificaciones();
        fetchMasterData();
      } else {
        alert(data.error || 'Error al revertir corrección');
      }
    } catch (e: any) {
      alert(`Error de red: ${e.message}`);
    }
  };

  const openPagoEditModal = (c: Compra) => {
    setPagoEditTarget(c);
    setPagoEditCondicion((c.condicion || '').trim());
    setPagoEditAnticipo(c.anticipoPorcentaje !== null && c.anticipoPorcentaje !== undefined ? String(c.anticipoPorcentaje) : '');
    setPagoEditAplicarOC(Boolean(c.ordenCompra && c.ordenCompra.trim() && c.ordenCompra !== '-'));
    setPagoEditError(null);
  };

  const handleSavePagoEdit = async () => {
    if (!pagoEditTarget) return;
    setIsSavingPagoEdit(true);
    setPagoEditError(null);
    try {
      const res = await sipApiFetch('/api/compras/editar-pago', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recordId: pagoEditTarget.id,
          oc: pagoEditTarget.ordenCompra || '',
          condicion: pagoEditCondicion.trim(),
          anticipoPorcentaje: pagoEditAnticipo.trim(),
          aplicarATodaOC: pagoEditAplicarOC,
          usuario: activeUsername,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setPagoEditError(data.error || 'No se pudo guardar el cambio.');
        return;
      }
      const refDoc = pagoEditAplicarOC && pagoEditTarget.ordenCompra ? `OC ${pagoEditTarget.ordenCompra}` : `SC ${pagoEditTarget.solicitudCompra || pagoEditTarget.id}`;
      setGlobalToast({
        type: 'success',
        message: `✓ Condición de pago y % anticipo actualizados para ${refDoc} (${data.updatedRows || 1} fila(s))`,
      });
      setTimeout(() => setGlobalToast(null), 4500);
      setPagoEditTarget(null);
      fetchCompras(true);
    } catch (e: any) {
      setPagoEditError(`Error de red: ${e.message}`);
    } finally {
      setIsSavingPagoEdit(false);
    }
  };

  const openRecepcionEditModal = (c: Compra) => {
    const todayIso = new Date().toISOString().slice(0, 10);
    setRecepcionEditTarget(c);
    setRecepcionEditEstado((c.recepcion && c.recepcion.trim() && c.recepcion !== '-') ? c.recepcion.trim() : 'RECEPCIONADA');
    setRecepcionEditFecha((c.fechaRecepcion && c.fechaRecepcion.trim() && c.fechaRecepcion !== '-') ? c.fechaRecepcion.trim().slice(0, 10) : todayIso);
    setRecepcionEditMotivo('');
    setRecepcionEditAplicarOC(Boolean(c.ordenCompra && c.ordenCompra.trim() && c.ordenCompra !== '-'));
    setRecepcionEditError(null);
  };

  const handleSaveRecepcionEdit = async (limpiar = false) => {
    if (!recepcionEditTarget) return;
    if (!limpiar && !recepcionEditFecha.trim()) {
      setRecepcionEditError('Debe seleccionar la fecha de recepción.');
      return;
    }
    setIsSavingRecepcionEdit(true);
    setRecepcionEditError(null);
    try {
      const res = await sipApiFetch('/api/compras/editar-recepcion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recordId: recepcionEditTarget.id,
          oc: recepcionEditTarget.ordenCompra || '',
          recepcion: limpiar ? '' : (recepcionEditEstado.trim() || 'RECEPCIONADA'),
          fechaRecepcion: limpiar ? '' : recepcionEditFecha.trim(),
          motivo: recepcionEditMotivo.trim(),
          aplicarATodaOC: recepcionEditAplicarOC,
          limpiar,
          usuario: activeUsername,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setRecepcionEditError(data.error || 'No se pudo guardar la recepción.');
        return;
      }
      const refDoc = recepcionEditAplicarOC && recepcionEditTarget.ordenCompra
        ? `OC ${recepcionEditTarget.ordenCompra}`
        : `SC ${recepcionEditTarget.solicitudCompra || recepcionEditTarget.id}`;
      setGlobalToast({
        type: 'success',
        message: limpiar
          ? `✓ Recepción manual revertida para ${refDoc} (${data.updatedRows || 1} fila(s))`
          : `✓ Recepción registrada (${data.recepcion || 'RECEPCIONADA'} · ${data.fechaRecepcion}) para ${refDoc} (${data.updatedRows || 1} fila(s))`,
      });
      setTimeout(() => setGlobalToast(null), 4500);
      setRecepcionEditTarget(null);
      fetchCompras(true);
      if (activeTab === 'correcciones') fetchInformeCorrecciones(true);
    } catch (e: any) {
      setRecepcionEditError(`Error de red: ${e.message}`);
    } finally {
      setIsSavingRecepcionEdit(false);
    }
  };

  const handleRevertirInformeCorreccion = async (it: any) => {
    const labelDoc = it.documento || it.codigo || it.id;
    const confirmed = window.confirm(
      `¿Seguro que deseas revertir esta corrección?\n\nDocumento: ${labelDoc}\nCambio actual: ${it.valorNuevo || '-'}\nVolverá a: ${it.valorAnterior || 'Original'}`
    );
    if (!confirmed) return;

    setRevertingCorrId(String(it.id));
    try {
      let res: Response;
      if (it.tipoCorreccion === 'recepcion_manual' && it.recordId) {
        res = await sipApiFetch('/api/compras/editar-recepcion', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            recordId: it.recordId,
            limpiar: true,
            aplicarATodaOC: false,
          }),
        });
      } else if (it.tipoCorreccion === 'cuenta_aux' && it.recordId) {
        res = await sipApiFetch('/api/reclasificar/revertir', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ recordId: it.recordId }),
        });
      } else {
        res = await sipApiFetch('/api/correcciones/revertir', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: it.id,
            tipoCorreccion: it.tipoCorreccion,
            recordId: it.recordId,
            ano: it.ano,
            nombreMes: it.nombreMes,
            codigo: it.codigo,
          }),
        });
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setGlobalToast({
          type: 'error',
          message: data.error || 'No se pudo revertir esta corrección.',
        });
        setTimeout(() => setGlobalToast(null), 5000);
        return;
      }

      setGlobalToast({
        type: 'success',
        message: `✓ Corrección revertida para ${labelDoc}`,
      });
      setTimeout(() => setGlobalToast(null), 4000);
      fetchInformeCorrecciones(true);
      if (it.tipoCorreccion === 'recepcion_manual' || it.tipoCorreccion === 'pago') {
        fetchCompras(true);
      }
    } catch (e: any) {
      setGlobalToast({
        type: 'error',
        message: `Error al revertir: ${e.message}`,
      });
      setTimeout(() => setGlobalToast(null), 4500);
    } finally {
      setRevertingCorrId(null);
    }
  };

  // Filtered consumos & compras for monitoring tabs (ordenados de mayor a menor)
  const filteredConsumos = useMemo(() => {
    return consumos
      .filter(c => {
        const q = searchConsumos.toLowerCase().trim();
        const matchesSearch = !q || 
          c.numero.toLowerCase().includes(q) ||
          c.codigo.toLowerCase().includes(q) ||
          c.descripcion.toLowerCase().includes(q) ||
          (c.cuentaAuxiliar && c.cuentaAuxiliar.toLowerCase().includes(q)) ||
          (c.motivo && c.motivo.toLowerCase().includes(q)) ||
          c.solicitante.toLowerCase().includes(q);
        const matchesCta = filterCtaConsumos === 'TODAS' || c.cuentaAuxiliar.toUpperCase() === filterCtaConsumos.toUpperCase() || c.cuentaAuxiliar.toUpperCase().includes(filterCtaConsumos.toUpperCase());
        return matchesSearch && matchesCta;
      })
      .sort((a, b) => (b.totalUSD || 0) - (a.totalUSD || 0));
  }, [consumos, searchConsumos, filterCtaConsumos]);

  const filteredCompras = useMemo(() => {
    return compras
      .filter(c => {
        const q = searchCompras.toLowerCase().trim();
        const matchesSearch = !q || 
          c.solicitudCompra.toLowerCase().includes(q) ||
          (c.ordenCompra && c.ordenCompra.toLowerCase().includes(q)) ||
          c.codigo.toLowerCase().includes(q) ||
          c.descripcion.toLowerCase().includes(q) ||
          (c.cuentaAuxiliar && c.cuentaAuxiliar.toLowerCase().includes(q)) ||
          (c.motivo && c.motivo.toLowerCase().includes(q)) ||
          c.proveedor.toLowerCase().includes(q);
        const matchesTipo = filterTipoCompras.length === 0 || filterTipoCompras.includes(c.tipo);
        return matchesSearch && matchesTipo;
      })
      .sort((a, b) => (b.totalUSD || 0) - (a.totalUSD || 0));
  }, [compras, searchCompras, filterTipoCompras]);

  const filteredProyectosMatriz = useMemo(() => {
    if (!matrizData) return [];
    return matrizData.proyectos.filter(p => 
      !searchMatriz ||
      p.codigo.toLowerCase().includes(searchMatriz.toLowerCase()) ||
      p.nombre.toLowerCase().includes(searchMatriz.toLowerCase()) ||
      (p.cliente && p.cliente.toLowerCase().includes(searchMatriz.toLowerCase()))
    );
  }, [matrizData, searchMatriz]);

  const formatUSD = (val: number) => {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(val || 0);
  };

  const formatNumber = (val: number) => {
    return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(val || 0);
  };

  const totalPagesMaster = Math.ceil((masterTotales.total_count || 0) / limitMaster) || 1;

  // Helper for Tipo de Costo badge color (Light Theme)
  const getTipoBadge = (tipo: string) => {
    switch (tipo) {
      case 'Materiales Directos':
        return 'bg-blue-50 text-blue-700 border border-blue-200 font-medium';
      case 'Servicios':
        return 'bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium';
      case 'Mano de Obra Directa':
      case 'Mano de Obra Directa ECO':
        return 'bg-amber-50 text-amber-800 border border-amber-200 font-medium';
      case 'Horas Maquina':
        return 'bg-purple-50 text-purple-700 border border-purple-200 font-medium';
      case 'Costos Indirectos':
        return 'bg-rose-50 text-rose-700 border border-rose-200 font-medium';
      default:
        return 'bg-slate-100 text-slate-700 border border-slate-200 font-medium';
    }
  };

  // Live matching projects when typing in the project search box
  const matchingProyectos = useMemo(() => {
    if (!inputProyecto.trim()) return [];
    const q = inputProyecto.toLowerCase().trim();
    return catalogFiltros.cuentas
      .filter(c => 
        (c.cuenta_aux && c.cuenta_aux.toLowerCase().includes(q)) || 
        (c.datos_descripcion && c.datos_descripcion.toLowerCase().includes(q))
      )
      .slice(0, 10);
  }, [catalogFiltros.cuentas, inputProyecto]);

  const isLocalhost = typeof window !== 'undefined' && (
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    window.location.hostname.startsWith('192.168.')
  );

  const isBypassed = typeof window !== 'undefined' && (
    isLocalhost ||
    new URLSearchParams(window.location.search).get('secret') === 'timaca2026' ||
    localStorage.getItem('TIMACA_MAINTENANCE_BYPASS') === 'true'
  );

  if (MAINTENANCE_MODE && !isBypassed) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-slate-100 flex flex-col justify-between items-center p-6 sm:p-12 font-sans select-none relative overflow-hidden">
        {/* Glows decorativos de fondo */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[34rem] h-[34rem] bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-10 right-10 w-80 h-80 bg-rose-500/5 rounded-full blur-3xl pointer-events-none" />

        {/* Cabecera Superior Corporativa */}
        <header className="w-full max-w-4xl flex flex-col sm:flex-row items-center justify-between border-b border-slate-800/80 pb-6 gap-4 z-10">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-amber-600 to-amber-400 flex items-center justify-center text-slate-950 font-black text-2xl shadow-lg shadow-amber-500/20">
              T
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold tracking-wider text-base text-slate-100">TIMACA</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 font-semibold border border-slate-700">
                  C.A. Talleres Industriales Monaca
                </span>
              </div>
              <div className="text-xs text-slate-400">Sistema de Control y Gestión de Costos Operativos</div>
            </div>
          </div>
          <div className="flex items-center gap-2.5 bg-rose-500/10 border border-rose-500/30 text-rose-400 px-3.5 py-1.5 rounded-full text-xs font-semibold shadow-inner">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping inline-block" />
            <span>Acceso Bloqueado • Mantenimiento Activo</span>
          </div>
        </header>

        {/* Tarjeta Central de Mantenimiento */}
        <main className="w-full max-w-2xl bg-slate-900/90 backdrop-blur-2xl border border-slate-800 rounded-3xl p-8 sm:p-12 shadow-2xl z-10 text-center my-8 flex flex-col items-center">
          <div className="w-20 h-20 rounded-2xl bg-gradient-to-tr from-amber-500/20 via-amber-500/10 to-transparent border border-amber-500/40 flex items-center justify-center mb-6 shadow-xl shadow-amber-500/10">
            <ShieldAlert className="w-10 h-10 text-amber-400" />
          </div>

          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-bold uppercase tracking-widest mb-4">
            <Wrench className="w-3.5 h-3.5" />
            Mantenimiento Técnico en Progreso
          </div>

          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight mb-3">
            Sistema Temporalmente Fuera de Servicio
          </h1>

          <p className="text-slate-300 text-sm sm:text-base leading-relaxed max-w-lg mb-8">
            El acceso a la plataforma se encuentra temporalmente suspendido por labores de mantenimiento programado, auditoría de conciliación general y optimización de bases de datos.
          </p>

          {/* Cuadro Informativo de Seguridad */}
          <div className="w-full bg-slate-950/70 border border-slate-800/90 rounded-2xl p-5 text-left space-y-3 mb-6 text-xs font-mono">
            <div className="flex justify-between items-center border-b border-slate-800/80 pb-2.5">
              <span className="text-slate-400 font-sans">Estado de la Plataforma:</span>
              <span className="text-rose-400 font-bold flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" /> Acceso Cortado / Restringido
              </span>
            </div>
            <div className="flex justify-between items-center border-b border-slate-800/80 pb-2.5">
              <span className="text-slate-400 font-sans">Módulos Afectados:</span>
              <span className="text-slate-200">Sábana Master, Compras SIP, Consumos, Resumen</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-400 font-sans">Motivo:</span>
              <span className="text-amber-400 font-bold">Mantenimiento de Servidores y Auditoría Interna</span>
            </div>
          </div>

          <div className="text-xs text-slate-400 flex items-center gap-2">
            <Clock className="w-4 h-4 text-slate-400 shrink-0" />
            <span>Por favor, intente ingresar más tarde o comuníquese con el Departamento de Costos y Presupuestos.</span>
          </div>
        </main>

        {/* Pie de Página */}
        <footer className="w-full max-w-4xl text-center text-xs text-slate-500 border-t border-slate-800/80 pt-4 z-10 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>© 2026 C.A. Talleres Industriales Monaca (TIMACA) — Todos los derechos reservados.</span>
          <span className="text-slate-400 font-mono text-[11px]">Control de Seguridad Operativa</span>
        </footer>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen bg-slate-50 text-slate-900 font-sans relative">
      {/* TOAST FLOTANTE GLOBAL */}
      {globalToast && (
        <div className="fixed top-5 right-5 z-50 animate-in fade-in slide-in-from-top-4 duration-200 shadow-2xl rounded-xl overflow-hidden border border-emerald-300 bg-white">
          <div className="flex items-center gap-3 px-4 py-3 bg-emerald-600 text-white">
            <CheckCircle2 className="w-5 h-5 text-white shrink-0" />
            <span className="text-xs font-bold">{globalToast.message}</span>
            <button 
              onClick={() => setGlobalToast(null)}
              className="ml-2 text-white/80 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* MODAL FLOTANTE DE CORRECCIÓN / RECLASIFICACIÓN DIRECTA */}
      {isCorreccionModalOpen && selectedMovimiento && (
        <div 
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSavingCorreccion) {
              setIsCorreccionModalOpen(false);
            }
          }}
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="p-4 bg-gradient-to-r from-purple-700 via-indigo-700 to-purple-800 text-white flex items-center justify-between shadow-md">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center">
                  <Edit3 className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h3 className="text-sm font-bold tracking-tight">Corrección e Imputación Directa de Cuenta</h3>
                  <p className="text-[11px] text-purple-100/90">
                    Modifica la imputación SIP en 1 clic sin perder tus filtros ni cambiar de pestaña
                  </p>
                </div>
              </div>
              <button
                onClick={() => !isSavingCorreccion && setIsCorreccionModalOpen(false)}
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors cursor-pointer"
                title="Cerrar ventana"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              {correccionMessage && (
                <div className={`p-3 rounded-xl border flex items-center gap-2 ${
                  correccionMessage.type === 'success' 
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800' 
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}>
                  {correccionMessage.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> : <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />}
                  <span className="font-semibold text-xs">{correccionMessage.text}</span>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-11 gap-4 items-center">
                {/* PANEL IZQUIERDO: IMPUTACIÓN ACTUAL EN SIP */}
                <div className="lg:col-span-5 bg-rose-50/50 border border-rose-200 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-rose-800 flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                      Imputación Actual en SIP
                    </span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-rose-100 text-rose-800">
                      Origen
                    </span>
                  </div>

                  <div className="space-y-2 text-xs">
                    {/* 1. Cuenta Actual */}
                    <div className="p-2.5 bg-white rounded-lg border border-slate-200 shadow-2xs">
                      <span className="text-[10px] uppercase font-bold text-slate-500 block mb-0.5">Cuenta Auxiliar Imputada:</span>
                      <span className="font-mono text-xs font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200 inline-block">
                        {selectedMovimiento.cuentaAuxiliar || 'S/A'}
                      </span>
                      {selectedMovimiento.esReclasificado && (
                        <span className="ml-2 text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded font-bold">
                          ✓ Ya corregido antes
                        </span>
                      )}
                    </div>

                    {/* 2. Solicitante */}
                    <div className="p-2.5 bg-white rounded-lg border border-slate-200 shadow-2xs">
                      <span className="text-[10px] uppercase font-bold text-slate-500 block mb-0.5">Solicitante / Persona:</span>
                      <div className="text-xs font-bold text-slate-900">
                        {selectedMovimiento.solicitante || selectedMovimiento.solicitanteOComprador || 'S/D'}
                      </div>
                    </div>

                    {/* 3. Documento Oficial SIP */}
                    <div className="p-2.5 bg-white rounded-lg border border-slate-200 shadow-2xs">
                      <span className="text-[10px] uppercase font-bold text-slate-500 block mb-0.5">Documento Oficial SIP:</span>
                      <div className="font-mono text-xs font-semibold text-slate-800">
                        {selectedMovimiento.tipo === 'consumo' 
                          ? `Despacho (DP): ${selectedMovimiento.dp || selectedMovimiento.numero || '-'}  •  Pedido (PA): ${selectedMovimiento.pa || selectedMovimiento.pedido || '-'}`
                          : `Solicitud / Orden: ${selectedMovimiento.sc || selectedMovimiento.numero || '-'}  •  OC: ${selectedMovimiento.oc || '-'}`}
                        <span className="text-slate-400 font-normal ml-2">({selectedMovimiento.fecha})</span>
                      </div>
                    </div>

                    {/* 4. Código y Descripción Imputada */}
                    <div className="p-2.5 bg-white rounded-lg border border-rose-200 shadow-2xs space-y-1">
                      <span className="text-[10px] uppercase font-bold text-slate-500 block">Ítem / Servicio Imputado:</span>
                      <div className="text-xs font-semibold text-slate-900 whitespace-normal break-words leading-snug">
                        <span className="font-mono font-bold text-slate-500 mr-1.5">[{selectedMovimiento.codigo}]</span>
                        {selectedMovimiento.descripcion}
                      </div>
                      {selectedMovimiento.categoria && (
                        <div className="text-[11px] text-slate-500 font-mono">
                          Categoría: {selectedMovimiento.categoria}
                        </div>
                      )}
                    </div>

                    {/* 5. Cantidad, Unidad y Montos */}
                    <div className="grid grid-cols-2 gap-2">
                      <div className="p-2.5 bg-white rounded-lg border border-slate-200 shadow-2xs">
                        <span className="text-[10px] uppercase font-bold text-slate-500 block mb-0.5">Cantidad y Unidad:</span>
                        <div className="text-xs font-mono font-bold text-slate-900">
                          {selectedMovimiento.cantidad != null ? selectedMovimiento.cantidad : 1} {selectedMovimiento.unidad || 'UND'}
                        </div>
                      </div>
                      <div className="p-2.5 bg-white rounded-lg border border-slate-200 shadow-2xs">
                        <span className="text-[10px] uppercase font-bold text-slate-500 block mb-0.5">Precio Unitario ($):</span>
                        <div className="text-xs font-mono font-semibold text-slate-800">
                          {formatUSD(selectedMovimiento.costoUnitario || 0)}
                        </div>
                      </div>
                    </div>

                    {/* 6. Motivo registrado en SIP */}
                    <div className="p-2.5 bg-amber-50 rounded-lg border border-amber-200 shadow-2xs">
                      <span className="text-[10px] uppercase font-bold text-amber-900 block mb-0.5">Motivo registrado en SIP:</span>
                      <div className="text-xs italic text-amber-950 whitespace-normal break-words leading-relaxed font-sans">
                        "{selectedMovimiento.motivo || 'Sin motivo registrado'}"
                      </div>
                    </div>

                    {/* 7. Monto Total USD */}
                    <div className="pt-2 border-t border-rose-200/80 flex items-center justify-between">
                      <span className="text-slate-700 font-bold text-xs uppercase tracking-wide">Monto Total USD:</span>
                      <span className="font-mono text-base font-black text-rose-950">
                        {formatUSD(selectedMovimiento.totalUSD || 0)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* FLECHA CENTRAL */}
                <div className="lg:col-span-1 flex justify-center py-2 lg:py-0">
                  <div className="w-10 h-10 rounded-full bg-purple-100 border border-purple-300 flex items-center justify-center text-purple-700 shadow-2xs">
                    <ArrowRight className="w-5 h-5" />
                  </div>
                </div>

                {/* PANEL DERECHO: NUEVA IMPUTACIÓN DESTINO */}
                <div className="lg:col-span-5 bg-emerald-50/50 border border-emerald-200 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      ¿A dónde se imputará ahora? (Nueva Cuenta)
                    </span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                      Destino Contable
                    </span>
                  </div>

                  <div className="space-y-3 text-xs">
                    {/* Selector / Input Nueva Cuenta Auxiliar */}
                    <div>
                      <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                        Nueva Cuenta Auxiliar SIP: <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="text"
                        list="cuentas-auxiliares-modal-list"
                        placeholder="Escribe o selecciona la cuenta (ej: TTE-C-0706)..."
                        value={correccionNuevaCuenta}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCorreccionNuevaCuenta(val);
                          const found = proyectos.find(p => p.codigo.toUpperCase() === val.trim().toUpperCase());
                          if (found && !correccionNuevoProyecto) {
                            setCorreccionNuevoProyecto(found.nombre);
                          }
                        }}
                        autoFocus
                        className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-xs text-slate-900 font-mono font-bold focus:outline-none focus:border-emerald-500 shadow-2xs"
                      />
                      <datalist id="cuentas-auxiliares-modal-list">
                        {proyectos.map((p) => (
                          <option key={p.codigo} value={p.codigo}>
                            {p.codigo} - {p.nombre}
                          </option>
                        ))}
                      </datalist>
                      <p className="text-[10px] text-slate-500 mt-1">
                        Puedes seleccionar una existente o escribir directamente la <strong>nueva cuenta auxiliar que creaste en SIP</strong>.
                      </p>
                    </div>

                    {/* Nombre del Proyecto */}
                    <div>
                      <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                        Nombre / Descripción del Proyecto:
                      </label>
                      <input
                        type="text"
                        placeholder="Ej: Mantenimiento Mayor Planta de Pellas..."
                        value={correccionNuevoProyecto}
                        onChange={(e) => setCorreccionNuevoProyecto(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500 shadow-2xs font-sans"
                      />
                    </div>

                    {/* Motivo de la Corrección */}
                    <div>
                      <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                        Motivo de la Corrección / Justificación:
                      </label>
                      <input
                        type="text"
                        placeholder="Ej: Ítem imputado por error al proyecto anterior, corresponde a..."
                        value={correccionMotivo}
                        onChange={(e) => setCorreccionMotivo(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500 shadow-2xs font-sans"
                      />
                    </div>

                    <div className="p-3 bg-white rounded-lg border border-slate-200 text-[11px] text-slate-600 space-y-1">
                      <div className="font-semibold text-slate-800">Impacto inmediato:</div>
                      <div className="text-slate-500">
                        Al confirmar, se re-imputará contablemente este costo a la nueva cuenta en el Master Unificado, Consumos/Compras y la Matriz de Costos, manteniendo intactos todos tus filtros y búsquedas activas.
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <span className="text-[11px] text-slate-500">
                Registro: <strong className="font-mono text-slate-700">{selectedMovimiento.dp || selectedMovimiento.sc || selectedMovimiento.numero || selectedMovimiento.id}</strong>
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setIsCorreccionModalOpen(false)}
                  disabled={isSavingCorreccion}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleAplicarCorreccion}
                  disabled={isSavingCorreccion || !correccionNuevaCuenta.trim()}
                  className="flex items-center gap-2 px-5 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-600/20 disabled:opacity-50 transition-all cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  {isSavingCorreccion ? 'Aplicando e Imputando...' : 'Aplicar Corrección e Imputar'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL EDITAR CONDICIÓN DE PAGO Y % ANTICIPO (COMPRAS SIP) */}
      {pagoEditTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-fadeIn"
          onClick={() => !isSavingPagoEdit && setPagoEditTarget(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-gradient-to-r from-[#0f2952] to-[#1a4380] px-5 py-3.5 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-cyan-300" />
                <h3 className="text-sm font-extrabold tracking-tight">
                  Editar Condición de Pago y % Anticipo
                </h3>
              </div>
              <button
                type="button"
                onClick={() => !isSavingPagoEdit && setPagoEditTarget(null)}
                className="text-white/70 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1">
                <div className="flex items-center justify-between gap-2 font-mono">
                  <span className="font-bold text-blue-700">SC: {pagoEditTarget.solicitudCompra || '-'}</span>
                  <span className="font-bold text-slate-800">OC: {pagoEditTarget.ordenCompra || 'Sin OC'}</span>
                </div>
                <div className="text-slate-700 font-semibold truncate" title={pagoEditTarget.proveedor}>
                  {pagoEditTarget.proveedor || 'Sin proveedor'}
                </div>
                <div className="text-slate-500 line-clamp-2" title={pagoEditTarget.descripcion}>
                  {pagoEditTarget.descripcion}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-600 mb-1.5">
                  Condición de Pago
                </label>
                <input
                  type="text"
                  value={pagoEditCondicion}
                  onChange={(e) => setPagoEditCondicion(e.target.value)}
                  placeholder="Ej. CONTADO, CREDITO, 50% ANTICIPO..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 font-medium text-slate-900"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {['CONTADO', 'CREDITO', 'ANTICIPO', '50% ANTICIPO', '30% ANTICIPO'].map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setPagoEditCondicion(opt)}
                      className={`px-2 py-1 rounded-lg text-[10.5px] font-bold border transition-colors cursor-pointer ${
                        pagoEditCondicion.trim().toUpperCase() === opt
                          ? 'bg-[#0f2952] text-white border-[#0f2952]'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-600 mb-1.5">
                  % de Anticipo (0 – 100)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.01"
                    value={pagoEditAnticipo}
                    onChange={(e) => setPagoEditAnticipo(e.target.value)}
                    placeholder="Vacío = sin anticipo (—)"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500 font-mono font-bold text-slate-900"
                  />
                  {pagoEditAnticipo !== '' && (
                    <button
                      type="button"
                      onClick={() => setPagoEditAnticipo('')}
                      className="px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-semibold cursor-pointer"
                      title="Dejar sin % anticipo"
                    >
                      Limpiar
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {['0', '30', '40', '50', '70', '100'].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setPagoEditAnticipo(pct)}
                      className={`px-2.5 py-1 rounded-lg text-[10.5px] font-mono font-bold border transition-colors cursor-pointer ${
                        pagoEditAnticipo.trim() === pct
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-sky-50 hover:bg-sky-100 text-sky-800 border-sky-200'
                      }`}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              </div>

              {pagoEditTarget.ordenCompra && pagoEditTarget.ordenCompra.trim() !== '-' && (
                <label className="flex items-center gap-2 bg-blue-50/70 border border-blue-200 rounded-xl px-3 py-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={pagoEditAplicarOC}
                    onChange={(e) => setPagoEditAplicarOC(e.target.checked)}
                    className="rounded border-blue-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span className="text-[11px] font-semibold text-blue-950">
                    Aplicar a todos los renglones de la OC <strong className="font-mono">{pagoEditTarget.ordenCompra}</strong>
                  </span>
                </label>
              )}

              {pagoEditError && (
                <div className="bg-rose-50 border border-rose-200 text-rose-800 px-3 py-2 rounded-xl text-xs font-semibold">
                  {pagoEditError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setPagoEditTarget(null)}
                  disabled={isSavingPagoEdit}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleSavePagoEdit}
                  disabled={isSavingPagoEdit}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  {isSavingPagoEdit ? 'Guardando...' : 'Guardar Cambios'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL PARA REGISTRAR RECEPCIÓN MANUAL EN COMPRAS SIP */}
      {recepcionEditTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden">
            <div className="bg-gradient-to-r from-[#0f2952] to-[#1a407a] px-5 py-3.5 flex items-center justify-between text-white">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                <h3 className="text-sm font-bold">Registrar Recepción Manual (Compras SIP)</h3>
              </div>
              <button
                type="button"
                onClick={() => setRecepcionEditTarget(null)}
                className="text-white/75 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>SC: <strong className="text-slate-800 font-mono">{recepcionEditTarget.solicitudCompra || '-'}</strong></span>
                  <span>OC: <strong className="text-blue-800 font-mono">{recepcionEditTarget.ordenCompra || 'Sin OC'}</strong></span>
                </div>
                <div className="font-semibold text-slate-800 line-clamp-2">{recepcionEditTarget.descripcion}</div>
                <div className="flex items-center justify-between text-[11px] text-slate-600 pt-1">
                  <span>Código: <strong className="font-mono">{recepcionEditTarget.codigo || '-'}</strong></span>
                  <span className="font-mono font-bold text-slate-900">{formatUSD(recepcionEditTarget.totalUSD || 0)}</span>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Estado / Número de Recepción
                </label>
                <input
                  type="text"
                  value={recepcionEditEstado}
                  onChange={(e) => setRecepcionEditEstado(e.target.value)}
                  placeholder="RECEPCIONADA (o número RC si existe)"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-800 uppercase focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  <button
                    type="button"
                    onClick={() => setRecepcionEditEstado('RECEPCIONADA')}
                    className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold border transition-colors cursor-pointer ${
                      recepcionEditEstado.trim().toUpperCase() === 'RECEPCIONADA'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                    }`}
                  >
                    RECEPCIONADA (Sin N° RC)
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Fecha de Recepción <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  value={recepcionEditFecha}
                  onChange={(e) => setRecepcionEditFecha(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Observación / Motivo (Opcional)
                </label>
                <input
                  type="text"
                  value={recepcionEditMotivo}
                  onChange={(e) => setRecepcionEditMotivo(e.target.value)}
                  placeholder="Ej: Confirmado en grupo OC, pendiente ejecución en SIP"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              {recepcionEditTarget.ordenCompra && recepcionEditTarget.ordenCompra.trim() !== '-' && (
                <label className="flex items-center gap-2 bg-emerald-50/70 border border-emerald-200 rounded-xl px-3 py-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={recepcionEditAplicarOC}
                    onChange={(e) => setRecepcionEditAplicarOC(e.target.checked)}
                    className="rounded border-emerald-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span className="text-[11px] font-semibold text-emerald-950">
                    Aplicar a todos los renglones de la OC <strong className="font-mono">{recepcionEditTarget.ordenCompra}</strong>
                  </span>
                </label>
              )}

              {recepcionEditError && (
                <div className="bg-rose-50 border border-rose-200 text-rose-800 px-3 py-2 rounded-xl text-xs font-semibold">
                  {recepcionEditError}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <div>
                  {recepcionEditTarget.recepcion && recepcionEditTarget.recepcion.trim() && (
                    <button
                      type="button"
                      onClick={() => handleSaveRecepcionEdit(true)}
                      disabled={isSavingRecepcionEdit}
                      className="px-3 py-2 rounded-xl text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 cursor-pointer disabled:opacity-50"
                      title="Quitar recepción manual y devolver a Sin Recepción"
                    >
                      Quitar Recepción
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRecepcionEditTarget(null)}
                    disabled={isSavingRecepcionEdit}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveRecepcionEdit(false)}
                    disabled={isSavingRecepcionEdit}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm disabled:opacity-50 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {isSavingRecepcionEdit ? 'Guardando...' : 'Guardar Recepción'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* 1. TOP HEADER */}
      {!embeddedInSigma && (
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 px-6 py-3 flex items-center justify-between shadow-xs gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="shrink-0 bg-white rounded-md px-1 py-0.5 flex items-center">
              <img
                src="/timaca-logo.png"
                alt="TIMACA — Taller Industrial Metalúrgico Antonio, C.A."
                className="h-9 sm:h-10 w-auto object-contain select-none"
              />
            </div>
            <div className="hidden sm:block h-8 w-px bg-slate-200 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight truncate">
                  SISTEMA DE GESTIÓN Y AUDITORÍA DE COSTOS
                </h1>
                <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-blue-50 text-[#0f2952] border border-blue-200 shrink-0">
                  2026
                </span>
              </div>
              <p className="text-xs text-slate-500 truncate">Master Unificado • Consulta Rápida en Vivo • Sin congelamientos de Excel</p>
            </div>
          </div>
        </div>

        {/* SIP Live Indicator & Sync Action */}
        <div className="flex items-center gap-3">
          <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-50/70 border border-emerald-200 text-xs text-slate-700">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-600"></span>
            </span>
            <span className="text-emerald-800 font-semibold">Núcleo / SIP En Vivo</span>
            <span className="text-emerald-300">|</span>
            <span className="text-slate-600">Auto-absorción activa</span>
          </div>

          <button
            onClick={handleSyncSIP}
            disabled={isSyncing}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-xs tracking-wide shadow-md transition-all ${
              isSyncing 
                ? 'bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200' 
                : 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-600/20 active:scale-95'
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            {isSyncing ? 'Sincronizando SIP...' : 'Sincronizar SIP en Vivo'}
          </button>

          <div className="flex items-center gap-2.5 pl-3 border-l border-slate-200">
            <div className="w-8 h-8 rounded-full bg-purple-100 border border-purple-200 flex items-center justify-center text-purple-700 font-bold text-xs">
              DR
            </div>
            <div className="text-left hidden sm:block">
              <div className="text-xs font-semibold text-slate-800">Daniela Riveros</div>
              <div className="text-[10px] text-slate-500">Analista de Costos</div>
            </div>
          </div>
        </div>
      </header>
      )}

      {/* SYNC NOTIFICATION BANNER */}
      {syncMessage && (
        <div className="bg-blue-50 border-b border-blue-200 px-6 py-2.5 text-xs text-blue-900 flex items-center justify-between animate-fadeIn">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-blue-600" />
            <span>{syncMessage}</span>
          </div>
          <button onClick={() => setSyncMessage(null)} className="text-blue-600 hover:text-blue-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 2. SUBNAV TABS (Módulos Operativos Existentes Arriba) */}
      {!embeddedInSigma && (
      <nav className="bg-white border-b border-slate-200 px-6 flex items-center gap-1 overflow-x-auto shadow-2xs">
        <button
          onClick={() => setActiveTab('unificada')}
          className={`flex items-center gap-2 px-4 py-3 text-xs font-semibold border-b-2 transition-all whitespace-nowrap cursor-pointer ${
            activeTab === 'unificada'
              ? 'border-blue-600 text-blue-600 bg-blue-50/60 font-bold'
              : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <Database className="w-4 h-4 text-blue-600" />
          Sábana Master Unificado
          <span className="px-1.5 py-0.2 rounded-full bg-blue-100 text-blue-700 text-[10px] font-semibold">
            147.5k filas
          </span>
        </button>

        <button
          onClick={() => setActiveTab('cuentas_auxiliares')}
          title="Definiciones SIP: Cuentas Auxiliares Activas por Clasificación"
          className={`flex items-center gap-2 px-4 py-3 text-xs font-semibold border-b-2 transition-all whitespace-nowrap cursor-pointer ${
            activeTab === 'cuentas_auxiliares'
              ? 'border-teal-600 text-teal-700 bg-teal-50/70 font-bold'
              : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <BookOpen className="w-4 h-4 text-teal-600" />
          Cuentas Auxiliares
          <span className="px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
            {cuentasAuxDefData?.totalActivas ? `${cuentasAuxDefData.totalActivas} activas` : 'SIP'}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('consumos')}
          className={`flex items-center gap-2 px-4 py-3 text-xs font-semibold border-b-2 transition-all whitespace-nowrap cursor-pointer ${
            activeTab === 'consumos'
              ? 'border-blue-600 text-blue-600 bg-blue-50/60 font-bold'
              : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <Boxes className="w-4 h-4" />
          Monitor SIP: Consumos ({status?.totalConsumos || 3976})
        </button>

        <button
          onClick={() => setActiveTab('compras')}
          className={`flex items-center gap-2 px-4 py-3 text-xs font-semibold border-b-2 transition-all whitespace-nowrap cursor-pointer ${
            activeTab === 'compras'
              ? 'border-blue-600 text-blue-600 bg-blue-50/60 font-bold'
              : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <ShoppingBag className="w-4 h-4" />
          Solicitud contra Compras SIP ({status?.totalCompras ? Number(status.totalCompras).toLocaleString() : '19,217'})
        </button>

        <button
          onClick={() => {
            if (informeCorrTipo === 'recepcion_manual') setInformeCorrTipo('todos');
            setActiveTab('correcciones');
          }}
          className={`flex items-center gap-2 px-4 py-3 text-xs font-semibold border-b-2 transition-all whitespace-nowrap cursor-pointer ${
            activeTab === 'correcciones' && informeCorrTipo !== 'recepcion_manual'
              ? 'border-blue-600 text-blue-600 bg-blue-50/60 font-bold'
              : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <ArrowRightLeft className="w-4 h-4 text-purple-600" />
          Correcciones
          {status?.totalReclasificaciones ? (
            <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-purple-100 text-purple-700 font-bold">
              {status.totalReclasificaciones}
            </span>
          ) : null}
        </button>

        <button
          onClick={() => {
            setInformeCorrTipo('recepcion_manual');
            setInformeCorrMes('todos');
            setActiveTab('correcciones');
          }}
          title="Ver materiales recepcionados manualmente sin número RC en SIP y descargar Excel"
          className={`flex items-center gap-2 px-4 py-3 text-xs font-semibold border-b-2 transition-all whitespace-nowrap cursor-pointer ${
            activeTab === 'correcciones' && informeCorrTipo === 'recepcion_manual'
              ? 'border-emerald-600 text-emerald-700 bg-emerald-50/70 font-bold'
              : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          Recepciones Manuales
          {informeCorreccionesData?.resumen?.porTipo?.recepcion_manual ? (
            <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-emerald-100 text-emerald-800 font-bold">
              {informeCorreccionesData.resumen.porTipo.recepcion_manual}
            </span>
          ) : null}
        </button>

        <button
          onClick={() => setActiveTab('cargas')}
          className={`flex items-center gap-2 px-4 py-3 text-xs font-semibold border-b-2 transition-all whitespace-nowrap cursor-pointer ${
            activeTab === 'cargas'
              ? 'border-blue-600 text-blue-600 bg-blue-50/60 font-bold'
              : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <HardHat className="w-4 h-4" />
          MDO & Horas Máquina (Al Cierre)
        </button>
      </nav>
      )}

      {/* 3. WORKSPACE CON SIDEBAR LATERAL (MÓDULOS DE INFORME) + ÁREA PRINCIPAL */}
      <div className="flex-1 flex flex-col lg:flex-row min-w-0">
        {!embeddedInSigma && (
        <aside
          className={`bg-white border-b lg:border-b-0 lg:border-r border-slate-200 shrink-0 transition-all duration-200 ${
            sidebarCollapsed ? 'lg:w-16' : 'lg:w-64'
          }`}
        >
          <div className="lg:sticky lg:top-[76px] p-3 lg:py-4 flex lg:flex-col gap-2 overflow-x-auto lg:overflow-x-visible">
            <div
              className={`hidden lg:flex items-center ${
                sidebarCollapsed ? 'justify-center' : 'justify-between px-2'
              } pb-2 mb-1 border-b border-slate-100`}
            >
              {!sidebarCollapsed && (
                <div>
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    Informe de Costos
                  </div>
                  <div className="text-xs font-bold text-[#0f2952]">
                    Módulos Gerenciales
                  </div>
                </div>
              )}
              <button
                type="button"
                onClick={() => setSidebarCollapsed((prev) => !prev)}
                title={sidebarCollapsed ? 'Expandir menú lateral' : 'Colapsar menú lateral'}
                className="p-1.5 rounded-lg text-slate-400 hover:text-[#0f2952] hover:bg-slate-100 transition-colors cursor-pointer"
              >
                {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
              </button>
            </div>

            <button
              type="button"
              onClick={() => setActiveTab('resumen')}
              title="Resumen Ejecutivo (CAPEX/OPEX)"
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-all cursor-pointer shrink-0 lg:w-full ${
                sidebarCollapsed ? 'lg:justify-center lg:px-2' : ''
              } ${
                activeTab === 'resumen'
                  ? 'bg-[#0f2952] text-white shadow-sm shadow-[#0f2952]/20'
                  : 'text-slate-700 hover:bg-slate-100 border border-transparent hover:border-slate-200'
              }`}
            >
              <div
                className={`p-1.5 rounded-lg shrink-0 ${
                  activeTab === 'resumen' ? 'bg-white/15 text-white' : 'bg-[#0f2952]/10 text-[#0f2952]'
                }`}
              >
                <PieChart className="w-4 h-4" />
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold leading-tight truncate">Resumen Ejecutivo</div>
                  <div
                    className={`text-[10px] leading-tight mt-0.5 truncate ${
                      activeTab === 'resumen' ? 'text-blue-100' : 'text-slate-500'
                    }`}
                  >
                    CAPEX / OPEX • Variación
                  </div>
                </div>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('presentacion')}
              title="Generador de Presentaciones PowerPoint (.pptx)"
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-all cursor-pointer shrink-0 lg:w-full ${
                sidebarCollapsed ? 'lg:justify-center lg:px-2' : ''
              } ${
                activeTab === 'presentacion'
                  ? 'bg-gradient-to-r from-[#0f2952] to-[#1e4976] text-white shadow-sm shadow-[#0f2952]/20'
                  : 'text-slate-700 hover:bg-slate-100 border border-transparent hover:border-slate-200'
              }`}
            >
              <div
                className={`p-1.5 rounded-lg shrink-0 ${
                  activeTab === 'presentacion' ? 'bg-white/15 text-white' : 'bg-cyan-50 text-cyan-800 border border-cyan-100'
                }`}
              >
                <Presentation className="w-4 h-4 text-cyan-500" />
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold leading-tight truncate flex items-center justify-between">
                    <span>Informes PPT</span>
                    <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-cyan-100 text-cyan-800 font-extrabold uppercase tracking-wide">
                      PPTX
                    </span>
                  </div>
                  <div
                    className={`text-[10px] leading-tight mt-0.5 truncate ${
                      activeTab === 'presentacion' ? 'text-blue-100' : 'text-slate-500'
                    }`}
                  >
                    Generador Mensual .pptx
                  </div>
                </div>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('capex')}
              title="CAPEX (Proyectos Internos & Activos Productivos)"
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-all cursor-pointer shrink-0 lg:w-full ${
                sidebarCollapsed ? 'lg:justify-center lg:px-2' : ''
              } ${
                activeTab === 'capex'
                  ? 'bg-[#0f2952] text-white shadow-sm shadow-[#0f2952]/20'
                  : 'text-slate-700 hover:bg-slate-100 border border-transparent hover:border-slate-200'
              }`}
            >
              <div
                className={`p-1.5 rounded-lg shrink-0 ${
                  activeTab === 'capex' ? 'bg-white/15 text-white' : 'bg-cyan-50 text-cyan-800 border border-cyan-100'
                }`}
              >
                <FolderKanban className="w-4 h-4" />
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold leading-tight truncate">CAPEX</div>
                  <div
                    className={`text-[10px] leading-tight mt-0.5 truncate ${
                      activeTab === 'capex' ? 'text-blue-100' : 'text-slate-500'
                    }`}
                  >
                    Proyectos Int. &amp; Activos
                  </div>
                </div>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('mantto_activos')}
              title="Mantto Activos Productivos (OPEX)"
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-all cursor-pointer shrink-0 lg:w-full ${
                sidebarCollapsed ? 'lg:justify-center lg:px-2' : ''
              } ${
                activeTab === 'mantto_activos'
                  ? 'bg-[#0f2952] text-white shadow-sm shadow-[#0f2952]/20'
                  : 'text-slate-700 hover:bg-slate-100 border border-transparent hover:border-slate-200'
              }`}
            >
              <div
                className={`p-1.5 rounded-lg shrink-0 ${
                  activeTab === 'mantto_activos' ? 'bg-white/15 text-white' : 'bg-amber-50 text-amber-800 border border-amber-100'
                }`}
              >
                <Truck className="w-4 h-4" />
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold leading-tight truncate">Mantto Activos (OPEX)</div>
                  <div
                    className={`text-[10px] leading-tight mt-0.5 truncate ${
                      activeTab === 'mantto_activos' ? 'text-blue-100' : 'text-slate-500'
                    }`}
                  >
                    Flota &amp; Equipos Móviles
                  </div>
                </div>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('gruas')}
              title="Control y Mantenimiento de Grúas (26 Activas)"
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-all cursor-pointer shrink-0 lg:w-full ${
                sidebarCollapsed ? 'lg:justify-center lg:px-2' : ''
              } ${
                activeTab === 'gruas'
                  ? 'bg-[#0b2545] text-white shadow-sm shadow-[#0b2545]/20'
                  : 'text-slate-700 hover:bg-slate-100 border border-transparent hover:border-slate-200'
              }`}
            >
              <div
                className={`p-1.5 rounded-lg shrink-0 ${
                  activeTab === 'gruas' ? 'bg-white/15 text-white' : 'bg-blue-50 text-blue-900 border border-blue-200'
                }`}
              >
                <Truck className="w-4 h-4" />
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold leading-tight truncate">Control Grúas (26)</div>
                  <div
                    className={`text-[10px] leading-tight mt-0.5 truncate ${
                      activeTab === 'gruas' ? 'text-blue-100' : 'text-slate-500'
                    }`}
                  >
                    26 Grúas Activas · OPEX
                  </div>
                </div>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('mantto_infra')}
              title="Mantto Infraestructura (OPEX)"
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-all cursor-pointer shrink-0 lg:w-full ${
                sidebarCollapsed ? 'lg:justify-center lg:px-2' : ''
              } ${
                activeTab === 'mantto_infra'
                  ? 'bg-[#0f2952] text-white shadow-sm shadow-[#0f2952]/20'
                  : 'text-slate-700 hover:bg-slate-100 border border-transparent hover:border-slate-200'
              }`}
            >
              <div
                className={`p-1.5 rounded-lg shrink-0 ${
                  activeTab === 'mantto_infra' ? 'bg-white/15 text-white' : 'bg-emerald-50 text-emerald-800 border border-emerald-100'
                }`}
              >
                <Building2 className="w-4 h-4" />
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold leading-tight truncate">Mantto Infraestructura</div>
                  <div
                    className={`text-[10px] leading-tight mt-0.5 truncate ${
                      activeTab === 'mantto_infra' ? 'text-blue-100' : 'text-slate-500'
                    }`}
                  >
                    Galpones, HH &amp; MOD
                  </div>
                </div>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('horas_hombre')}
              title="Mano de Obra Directa (Horas Hombre)"
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-all cursor-pointer shrink-0 lg:w-full ${
                sidebarCollapsed ? 'lg:justify-center lg:px-2' : ''
              } ${
                activeTab === 'horas_hombre'
                  ? 'bg-[#0f2952] text-white shadow-sm shadow-[#0f2952]/20'
                  : 'text-slate-700 hover:bg-slate-100 border border-transparent hover:border-slate-200'
              }`}
            >
              <div
                className={`p-1.5 rounded-lg shrink-0 ${
                  activeTab === 'horas_hombre' ? 'bg-white/15 text-white' : 'bg-sky-50 text-sky-800 border border-sky-100'
                }`}
              >
                <HardHat className="w-4 h-4" />
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold leading-tight truncate">Horas Hombre (MOD)</div>
                  <div
                    className={`text-[10px] leading-tight mt-0.5 truncate ${
                      activeTab === 'horas_hombre' ? 'text-blue-100' : 'text-slate-500'
                    }`}
                  >
                    HH, Categorías &amp; Semanas
                  </div>
                </div>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('admon')}
              title="Gastos de Administración (Admon)"
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-all cursor-pointer shrink-0 lg:w-full ${
                sidebarCollapsed ? 'lg:justify-center lg:px-2' : ''
              } ${
                activeTab === 'admon'
                  ? 'bg-[#4338ca] text-white shadow-sm shadow-[#4338ca]/25'
                  : 'text-slate-700 hover:bg-slate-100 border border-transparent hover:border-slate-200'
              }`}
            >
              <div
                className={`p-1.5 rounded-lg shrink-0 ${
                  activeTab === 'admon' ? 'bg-white/15 text-white' : 'bg-indigo-50 text-indigo-800 border border-indigo-100'
                }`}
              >
                <Briefcase className="w-4 h-4" />
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold leading-tight truncate">Gastos Admon (OPEX)</div>
                  <div
                    className={`text-[10px] leading-tight mt-0.5 truncate ${
                      activeTab === 'admon' ? 'text-indigo-100' : 'text-slate-500'
                    }`}
                  >
                    Cuentas &amp; Evolutivo
                  </div>
                </div>
              )}
            </button>
          </div>
        </aside>
        )}

        {/* 4. MAIN WORKSPACE */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 space-y-6">

        {/* TAB GENERADOR DE PRESENTACIONES POWERPOINT (.pptx) */}
        {activeTab === 'presentacion' && (
          <PresentacionModule
            resumenData={resumenData}
            capexData={capexData}
            manttoActivosData={manttoActivosData}
            manttoInfraData={manttoInfraData}
            admonData={admonData}
            selectedAno={selectedAno}
            selectedMes={selectedMes === 'todos' ? 'noviembre' : selectedMes}
            onChangeAno={(ano) => setSelectedAno(ano)}
            onChangeMes={(mes) => setSelectedMes(mes)}
            onRefresh={() => fetchResumenEjecutivo()}
          />
        )}

        {/* TAB RESUMEN EJECUTIVO */}
        {activeTab === 'resumen' && (
          <ResumenEjecutivo
            data={resumenData}
            loading={isLoadingResumen}
            togglingCuenta={togglingCapexCuenta}
            selectedAno={selectedAno}
            selectedMes={selectedMes === 'todos' ? 'noviembre' : selectedMes}
            onChangeAno={(ano) => setSelectedAno(ano)}
            onChangeMes={(mes) => setSelectedMes(mes)}
            onRefresh={() => fetchResumenEjecutivo()}
            onToggleCapexFlota={handleToggleCapexFlota}
            onDrillDown={handleResumenDrillDown}
          />
        )}

        {/* TAB CAPEX: PROYECTOS INTERNOS + ACTIVOS PRODUCTIVOS */}
        {activeTab === 'capex' && (
          <CapexModule
            data={capexData}
            loading={isLoadingCapex}
            togglingCuenta={togglingCapexCuenta}
            selectedAno={selectedAno}
            selectedMes={selectedMes === 'todos' ? 'octubre' : selectedMes}
            onChangeAno={(ano) => setSelectedAno(ano)}
            onChangeMes={(mes) => setSelectedMes(mes)}
            onRefresh={() => fetchCapex()}
            onToggleCapexFlota={handleToggleCapexFlota}
            onDrillDown={handleResumenDrillDown}
          />
        )}

        {/* TAB MANTTO ACTIVOS PRODUCTIVOS (OPEX) */}
        {activeTab === 'mantto_activos' && (
          <ManttoActivosModule
            data={manttoActivosData}
            loading={isLoadingManttoActivos}
            togglingCuenta={togglingCapexCuenta}
            selectedAno={selectedAno}
            selectedMes={selectedMes === 'todos' ? 'octubre' : selectedMes}
            onChangeAno={(ano) => setSelectedAno(ano)}
            onChangeMes={(mes) => setSelectedMes(mes)}
            onRefresh={() => fetchManttoActivos()}
            onToggleCapexFlota={handleToggleCapexFlota}
            onDrillDown={handleResumenDrillDown}
            onNavigateToGruas={() => setActiveTab('gruas')}
          />
        )}

        {/* TAB CONTROL DE GRÚAS (26 ACTIVAS) */}
        {activeTab === 'gruas' && (
          <ManttoGruasModule
            data={manttoGruasData}
            loading={isLoadingManttoGruas}
            selectedAno={selectedAno}
            selectedMes={selectedMes === 'todos' ? 'octubre' : selectedMes}
            onChangeAno={(ano) => setSelectedAno(ano)}
            onChangeMes={(mes) => setSelectedMes(mes)}
            onRefresh={() => fetchManttoGruas()}
            onDrillDown={handleResumenDrillDown}
            onNavigateToActivos={() => setActiveTab('mantto_activos')}
          />
        )}

        {/* TAB MANTTO INFRAESTRUCTURA (OPEX) */}
        {activeTab === 'mantto_infra' && (
          <ManttoInfraModule
            data={manttoInfraData}
            loading={isLoadingManttoInfra}
            selectedAno={selectedAno}
            selectedMes={selectedMes === 'todos' ? 'octubre' : selectedMes}
            onChangeAno={(ano) => setSelectedAno(ano)}
            onChangeMes={(mes) => setSelectedMes(mes)}
            onRefresh={() => fetchManttoInfra()}
            onDrillDown={handleResumenDrillDown}
          />
        )}

        {/* TAB HORAS HOMBRE (MANO DE OBRA DIRECTA) */}
        {activeTab === 'horas_hombre' && (
          <HorasHombreModule
            data={horasHombreData}
            loading={isLoadingHorasHombre}
            selectedAno={selectedAno}
            selectedMes={selectedMes === 'todos' ? 'octubre' : selectedMes}
            onChangeAno={(ano) => setSelectedAno(ano)}
            onChangeMes={(mes) => setSelectedMes(mes)}
            onRefresh={() => fetchHorasHombre()}
            onDrillDown={handleResumenDrillDown}
            onEcoImported={handleEcoImported}
            onGoToCargas={() => setActiveTab('cargas')}
          />
        )}

        {/* TAB GASTOS DE ADMINISTRACIÓN (ADMON) */}
        {activeTab === 'admon' && (
          <AdmonModule
            data={admonData}
            loading={isLoadingAdmon}
            selectedAno={selectedAno}
            selectedMes={selectedMes === 'todos' ? 'noviembre' : selectedMes}
            onChangeAno={(ano) => setSelectedAno(ano)}
            onChangeMes={(mes) => setSelectedMes(mes)}
            onRefresh={() => fetchAdmon()}
            onDrillDown={handleResumenDrillDown}
          />
        )}

        {/* TAB CUENTAS AUXILIARES ACTIVAS (DEFINICIONES SIP) */}
        {activeTab === 'cuentas_auxiliares' && (
          <CuentasAuxiliaresModule
            data={cuentasAuxDefData}
            loading={isLoadingCuentasAuxDef}
            onRefresh={(force) => fetchCuentasAuxDef(false, !!force)}
          />
        )}

        {/* TAB 0: SABANA MASTER UNIFICADO (40 COLUMNAS EXACTAS DE EXCEL + FILTROS DINAMICOS) */}
        {activeTab === 'unificada' && (
          <div className="space-y-5 animate-fadeIn">
            {/* BARRA DE FILTROS PRINCIPAL */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-3 border-b border-slate-200">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-lg bg-blue-50 text-blue-600 border border-blue-200">
                    <ListFilter className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      Filtros Multidimensionales del Master Unificado
                    </h2>
                    <p className="text-xs text-slate-500">
                      Filtra por Mes, Proyecto, Tipo de Insumo o Clasificación para recalcular totales al instante
                    </p>
                  </div>
                </div>

                {/* Acciones Rápidas */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleSyncSIP()}
                    disabled={isSyncing}
                    title="Conecta al SIP en vivo (túnel) y descarga los movimientos del mes seleccionado"
                    className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold shadow-xs transition-all cursor-pointer ${
                      isSyncing
                        ? 'bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200'
                        : 'bg-[#0f2952] hover:bg-[#1a3a6e] text-white'
                    }`}
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                    {isSyncing ? 'Sincronizando SIP...' : 'Sincronizar SIP en Vivo'}
                  </button>

                  <button
                    onClick={() => clearMasterFilters(true)}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition-all"
                  >
                    Limpiar Filtros
                  </button>

                  <button
                    onClick={handleExportExcel}
                    disabled={isExporting}
                    className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-all disabled:opacity-50"
                  >
                    <Download className={`w-3.5 h-3.5 ${isExporting ? 'animate-bounce' : ''}`} />
                    {isExporting ? 'Exportando Excel...' : 'Exportar Vista a Excel (.xlsx)'}
                  </button>
                </div>
              </div>

              {/* Controles de Filtro Multidimensional */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-7 gap-3">
                {/* 1. Selector de Año */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 uppercase tracking-wider mb-1">
                    1. Año Contable
                  </label>
                  <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200">
                    {['2026', '2025', '2024', 'todos'].map((ano) => (
                      <button
                        key={ano}
                        onClick={() => {
                          setSelectedAno(ano);
                          setPageMaster(1);
                        }}
                        className={`flex-1 py-1 text-xs font-semibold rounded transition-all capitalize ${
                          selectedAno === ano
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                        }`}
                      >
                        {ano}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 2. Filtro Interactivo de Proyecto (Escribe Cuenta Auxiliar o Nombre) */}
                <div className="relative">
                  <label className="block text-[11px] font-semibold text-emerald-700 uppercase tracking-wider mb-1 flex items-center justify-between">
                    <span>2. Proyecto (Cuenta / Nombre)</span>
                    {inputProyecto && (
                      <button
                        onClick={() => {
                          setInputProyecto('');
                          setSelectedCta('TODAS');
                          setPageMaster(1);
                        }}
                        className="text-[10px] text-slate-500 hover:text-slate-800"
                        title="Borrar filtro de proyecto"
                      >
                        Limpiar ×
                      </button>
                    )}
                  </label>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Ej: 0706, TTE-C-0671, Pellas..."
                      value={inputProyecto}
                      onFocus={() => setShowProjectSuggestions(true)}
                      onChange={(e) => {
                        setInputProyecto(e.target.value);
                        setSelectedCta('TODAS');
                        setPageMaster(1);
                        setShowProjectSuggestions(true);
                      }}
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg pl-8 pr-7 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-emerald-600 font-mono font-medium"
                    />
                    {inputProyecto && (
                      <button
                        onClick={() => {
                          setInputProyecto('');
                          setSelectedCta('TODAS');
                          setPageMaster(1);
                        }}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 text-xs font-bold"
                      >
                        ×
                      </button>
                    )}
                  </div>

                  {/* Dropdown de Sugerencias de Proyectos al Escribir */}
                  {showProjectSuggestions && matchingProyectos.length > 0 && (
                    <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-white border border-slate-200 rounded-lg shadow-xl max-h-60 overflow-y-auto divide-y divide-slate-100">
                      <div className="p-1.5 bg-slate-50 text-[10px] text-slate-500 font-semibold uppercase flex justify-between items-center border-b border-slate-200">
                        <span>Proyectos coincidentes ({matchingProyectos.length})</span>
                        <button
                          onClick={() => setShowProjectSuggestions(false)}
                          className="hover:text-slate-800 text-slate-400 font-bold"
                        >
                          Cerrar ×
                        </button>
                      </div>
                      {matchingProyectos.map((p) => (
                        <div
                          key={p.cuenta_aux}
                          onClick={() => {
                            setInputProyecto(p.cuenta_aux);
                            setSelectedCta(p.cuenta_aux);
                            setShowProjectSuggestions(false);
                            setPageMaster(1);
                          }}
                          className="p-2 hover:bg-blue-50/70 cursor-pointer transition-colors text-xs flex items-center justify-between"
                        >
                          <div>
                            <div className="font-mono font-bold text-emerald-700 flex items-center gap-2">
                              {p.cuenta_aux}
                              {p.datos_tipo_costo && (
                                <span className="px-1.5 py-0.2 rounded text-[9px] bg-slate-100 text-slate-700 font-sans border border-slate-200">
                                  {p.datos_tipo_costo}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-600 truncate max-w-xs" title={p.datos_descripcion}>
                              {p.datos_descripcion}
                            </div>
                          </div>
                          <span className="font-mono text-xs font-bold text-slate-800 ml-2">
                            {formatUSD(p.total)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 3. Selector de Tipo de Insumo (Elemento de Costo) */}
                <div>
                  <label className="block text-[11px] font-semibold text-blue-700 uppercase tracking-wider mb-1">
                    3. Tipo de Insumo (Elemento)
                  </label>
                  <select
                    value={selectedTipo}
                    onChange={(e) => {
                      setSelectedTipo(e.target.value);
                      setPageMaster(1);
                    }}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 focus:bg-white focus:outline-none focus:border-blue-600"
                  >
                    <option value="TODOS">TODOS LOS INSUMOS</option>
                    {catalogFiltros.tipos.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 4. Selector de Clasificación (datos_tipo_costo: Externo, Interno, OPEX) */}
                <div>
                  <label className="block text-[11px] font-semibold text-purple-700 uppercase tracking-wider mb-1">
                    4. Clasificación Proyecto
                  </label>
                  <select
                    value={selectedClasificacion}
                    onChange={(e) => {
                      setSelectedClasificacion(e.target.value);
                      setPageMaster(1);
                    }}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 focus:bg-white focus:outline-none focus:border-purple-600"
                  >
                    <option value="TODAS">TODAS (EXTERNO / INTERNO / OPEX)</option>
                    <option value="Interno">Interno (Proyectos Internos / Planta)</option>
                    <option value="Externo">Externo (Clientes / Obras)</option>
                    <option value="Mantto Flota (OPEX)">Mantto Flota (OPEX)</option>
                    <option value="Mantto Infraestructura (OPEX)">Mantto Infraestructura (OPEX)</option>
                    <option value="Admon">Admon (Administración)</option>
                    <option value="Socio">Socio</option>
                    <option value="Otros-Otros">Otros-Otros</option>
                    {(catalogFiltros.clasificaciones || [])
                      .filter(cl => !['Interno', 'Externo', 'Mantto Flota (OPEX)', 'Mantto Infraestructura (OPEX)', 'Admon', 'Socio', 'Otros-Otros'].includes(cl))
                      .map((cl) => (
                        <option key={cl} value={cl}>
                          {cl}
                        </option>
                      ))}
                  </select>
                </div>

                {/* 5. Selector de Categoría Catálogo (Mecánicos, Eléctricos, Ferretería, etc.) */}
                <div>
                  <label className="block text-[11px] font-semibold text-emerald-700 uppercase tracking-wider mb-1">
                    5. Categoría Catálogo
                  </label>
                  <select
                    value={selectedCategoria}
                    onChange={(e) => {
                      setSelectedCategoria(e.target.value);
                      setPageMaster(1);
                    }}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 focus:bg-white focus:outline-none focus:border-emerald-600 truncate"
                  >
                    <option value="TODAS">TODAS LAS CATEGORÍAS</option>
                    {(catalogFiltros.categorias || []).map((cat) => (
                      <option key={cat.categoria} value={cat.categoria}>
                        {cat.categoria} ({cat.count})
                      </option>
                    ))}
                  </select>
                </div>

                {/* 6. Selector de Tipo de Equipo / Flota (Tornos, Prensas, Pantógrafos, Gruas, etc.) */}
                <div>
                  <label className="block text-[11px] font-semibold text-amber-700 uppercase tracking-wider mb-1">
                    6. Tipo de Equipo / Flota
                  </label>
                  <select
                    value={selectedTipoEquipo}
                    onChange={(e) => {
                      setSelectedTipoEquipo(e.target.value);
                      setPageMaster(1);
                    }}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 focus:bg-white focus:outline-none focus:border-amber-600 truncate"
                  >
                    <option value="TODOS">TODOS LOS EQUIPOS</option>
                    {(catalogFiltros.tipos_equipo || []).map((te) => (
                      <option key={te} value={te}>
                        {te}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 7. Buscador Global */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 uppercase tracking-wider mb-1">
                    7. Buscador General
                  </label>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Vale, SC/OC, cédula, trabajador..."
                      value={searchMaster}
                      onChange={(e) => {
                        setSearchMaster(e.target.value);
                        setPageMaster(1);
                      }}
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>
              </div>

              {/* Selector de Rango de Fechas con Calendario Desde - Hasta */}
              <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/80 p-2 rounded-lg border border-slate-200">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1.5 text-slate-700 font-bold text-xs uppercase tracking-wider">
                    <Calendar className="w-4 h-4 text-blue-600" />
                    <span>Filtro de Fecha:</span>
                  </div>

                  <div className="flex items-center gap-1 bg-white border border-slate-300 rounded-lg px-2 py-1 shadow-2xs">
                    <span className="text-[11px] font-semibold text-slate-500">Desde:</span>
                    <input
                      type="date"
                      value={fechaDesde}
                      onChange={(e) => {
                        setFechaDesde(e.target.value);
                        setPageMaster(1);
                        setPageConsumos(1);
                        setPageCompras(1);
                      }}
                      className="bg-transparent text-xs text-slate-900 font-semibold focus:outline-none cursor-pointer"
                    />
                    <span className="text-slate-400 font-bold px-1">—</span>
                    <span className="text-[11px] font-semibold text-slate-500">Hasta:</span>
                    <input
                      type="date"
                      value={fechaHasta}
                      onChange={(e) => {
                        setFechaHasta(e.target.value);
                        setPageMaster(1);
                        setPageConsumos(1);
                        setPageCompras(1);
                      }}
                      className="bg-transparent text-xs text-slate-900 font-semibold focus:outline-none cursor-pointer"
                    />
                    {(fechaDesde || fechaHasta) && (
                      <button
                        onClick={() => {
                          setFechaDesde('');
                          setFechaHasta('');
                          setPageMaster(1);
                          setPageConsumos(1);
                          setPageCompras(1);
                        }}
                        title="Limpiar rango de fechas"
                        className="text-slate-400 hover:text-red-600 ml-1 p-0.5 rounded transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Mostrar la fecha que se filtró */}
                {(fechaDesde || fechaHasta) ? (
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-100 text-blue-900 border border-blue-300 text-xs font-bold shadow-2xs">
                      <Calendar className="w-3.5 h-3.5 text-blue-700" />
                      Filtrando: {getRangeDisplay()}
                    </span>
                    <button
                      onClick={() => {
                        setFechaDesde('');
                        setFechaHasta('');
                        setPageMaster(1);
                        setPageConsumos(1);
                        setPageCompras(1);
                      }}
                      className="text-xs font-semibold text-red-600 hover:text-red-800 hover:underline flex items-center gap-1"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Limpiar
                    </button>
                  </div>
                ) : (
                  <span className="text-[11px] text-slate-500 italic">
                    Selecciona fechas con el calendario para filtrar por período exacto (días o semanas)
                  </span>
                )}
              </div>

              {/* Selector de Meses en Barra Horizontal de Clic Directo */}
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px]">
                  <span className="font-semibold text-slate-700 uppercase tracking-wider">
                    Selección de Mes de Cierre:
                  </span>
                  {selectedMes !== 'todos' ? (
                    <span className="font-semibold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-200">
                      Cierre de Mes: 01/{MESES_LIST.find(x => x.key === selectedMes)?.num}/{selectedAno !== 'todos' ? selectedAno : '2026'} al {MESES_LIST.find(x => x.key === selectedMes)?.lastDay}/{MESES_LIST.find(x => x.key === selectedMes)?.num}/{selectedAno !== 'todos' ? selectedAno : '2026'} (Corte al {MESES_LIST.find(x => x.key === selectedMes)?.lastDay} de {MESES_LIST.find(x => x.key === selectedMes)?.nombre})
                    </span>
                  ) : (
                    <span className="text-slate-500 font-medium">
                      Mostrando consolidado acumulado de todos los meses ({selectedAno})
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1.5 rounded-lg border border-slate-200">
                  {MESES_LIST.map((m) => {
                    const isSelected = selectedMes === m.key;
                  return (
                      <button
                        key={m.key}
                        onClick={() => {
                          setSelectedMes(m.key);
                          setPageMaster(1);
                        }}
                        className={`px-3 py-1.5 rounded text-xs font-semibold transition-all ${
                          isSelected
                            ? 'bg-blue-600 text-white shadow-xs font-bold'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                        }`}
                      >
                        {m.label} {m.lastDay ? `(al ${m.lastDay})` : ''}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Selector Rápido de Clasificación (Externo / Interno / OPEX) */}
              <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-1.5 text-purple-700 font-bold uppercase tracking-wider">
                  <PieChart className="w-3.5 h-3.5" />
                  <span>Tipo de Costo / Clasificación:</span>
                </div>
                <div className="flex flex-wrap items-center gap-1 bg-purple-50 p-1 rounded-lg border border-purple-200">
                  {[
                    { key: 'TODAS', label: 'Todas' },
                    { key: 'Interno', label: 'Internos (Planta / Talleres)' },
                    { key: 'Externo', label: 'Externos (Clientes)' },
                    { key: 'Mantto Flota (OPEX)', label: 'Mantto Flota (OPEX)' },
                    { key: 'Mantto Infraestructura (OPEX)', label: 'Mantto Infraestructura (OPEX)' },
                    { key: 'Admon', label: 'Admon' }
                  ].map((btn) => {
                    const isSelected = selectedClasificacion === btn.key;
                  return (
                      <button
                        key={btn.key}
                        type="button"
                        onClick={() => {
                          setSelectedClasificacion(btn.key);
                          setPageMaster(1);
                        }}
                        className={`px-2.5 py-1 rounded text-xs font-semibold transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-purple-600 text-white shadow-xs font-bold'
                            : 'text-purple-900 hover:bg-white hover:text-purple-950'
                        }`}
                      >
                        {btn.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* BARRA DE FILTROS ACTIVOS CON UN CLIC PARA QUITAR */}
              {(inputProyecto || selectedCta !== 'TODAS' || selectedMes !== 'todos' || selectedTipo !== 'TODOS' || selectedClasificacion !== 'TODAS' || selectedCategoria !== 'TODAS' || selectedTipoEquipo !== 'TODOS' || searchMaster || fechaDesde || fechaHasta) && (
                <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-bold text-slate-700 flex items-center gap-1">
                    <Filter className="w-3.5 h-3.5 text-blue-600" />
                    Filtros aplicados:
                  </span>

                  {(fechaDesde || fechaHasta) && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-100 text-indigo-900 border border-indigo-300 font-bold">
                      <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                      Fechas: {getRangeDisplay()}
                      <button
                        onClick={() => {
                          setFechaDesde('');
                          setFechaHasta('');
                          setPageMaster(1);
                          setPageConsumos(1);
                          setPageCompras(1);
                        }}
                        className="hover:text-indigo-700 ml-1 font-bold text-sm"
                      >
                        ×
                      </button>
                    </span>
                  )}

                  {(inputProyecto || selectedCta !== 'TODAS') && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-900 border border-emerald-300 font-mono font-bold">
                      Proyecto: {inputProyecto || selectedCta}
                      <button
                        onClick={() => {
                          setInputProyecto('');
                          setSelectedCta('TODAS');
                          setPageMaster(1);
                        }}
                        className="hover:text-emerald-700 ml-1 font-bold text-sm"
                      >
                        ×
                      </button>
                    </span>
                  )}

                  {selectedMes !== 'todos' && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-100 text-blue-900 border border-blue-300 font-semibold">
                      Mes: {MESES_LIST.find(x => x.key === selectedMes)?.nombre} (al {MESES_LIST.find(x => x.key === selectedMes)?.lastDay})
                      <button
                        onClick={() => {
                          setSelectedMes('todos');
                          setPageMaster(1);
                        }}
                        className="hover:text-blue-700 ml-1 font-bold text-sm"
                      >
                        ×
                      </button>
                    </span>
                  )}

                  {selectedTipo !== 'TODOS' && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 border border-slate-300">
                      Insumo: {selectedTipo}
                      <button onClick={() => { setSelectedTipo('TODOS'); setPageMaster(1); }} className="hover:text-slate-900 ml-1 font-bold">×</button>
                    </span>
                  )}

                  {selectedCategoria !== 'TODAS' && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 border border-slate-300">
                      Categoría: {selectedCategoria}
                      <button onClick={() => { setSelectedCategoria('TODAS'); setPageMaster(1); }} className="hover:text-slate-900 ml-1 font-bold">×</button>
                    </span>
                  )}

                  {selectedTipoEquipo !== 'TODOS' && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 border border-amber-300 font-semibold">
                      Equipo: {selectedTipoEquipo}
                      <button onClick={() => { setSelectedTipoEquipo('TODOS'); setPageMaster(1); }} className="hover:text-amber-950 ml-1 font-bold">×</button>
                    </span>
                  )}

                  {selectedClasificacion !== 'TODAS' && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 border border-slate-300">
                      Clasificación: {selectedClasificacion}
                      <button onClick={() => { setSelectedClasificacion('TODAS'); setPageMaster(1); }} className="hover:text-slate-900 ml-1 font-bold">×</button>
                    </span>
                  )}

                  {searchMaster && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 border border-amber-300">
                      Búsqueda: "{searchMaster}"
                      <button onClick={() => { setSearchMaster(''); setPageMaster(1); }} className="hover:text-amber-700 ml-1 font-bold">×</button>
                    </span>
                  )}

                  <button
                    onClick={() => clearMasterFilters(false)}
                    className="text-xs text-blue-600 hover:text-blue-800 underline ml-auto font-semibold"
                  >
                    Borrar todos los filtros
                  </button>
                </div>
              )}
            </div>

            {masterError && (
              <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-red-800 shadow-xs">
                <div className="flex items-center gap-2 font-medium">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>{masterError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => fetchMasterData()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold transition-all cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Reintentar
                </button>
              </div>
            )}

            {/* DYNAMIC KPI METRICS BANNER (TOTALES CALCULADOS EN TIEMPO REAL) */}
            <div className="grid grid-cols-2 md:grid-cols-5 lg:grid-cols-10 gap-2.5">
              {/* Gran Total USD */}
              <div className="col-span-2 bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800 text-white rounded-xl p-4 shadow-md relative overflow-hidden">
                <div className="text-[10px] font-semibold text-blue-100 uppercase tracking-wider">
                  Gran Total Filtrado (USD)
                </div>
                <div className="text-xl lg:text-2xl font-black text-white mt-1">
                  {formatUSD(masterTotales.gran_total)}
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-blue-100 mt-1.5 font-mono">
                  <span>{formatNumber(masterTotales.total_count)} filas</span>
                  <span>•</span>
                  <span className="capitalize">{selectedMes} {selectedAno !== 'todos' ? selectedAno : ''}</span>
                </div>
                <div className="absolute right-2 top-2 text-white/10 pointer-events-none">
                  <DollarSign className="w-14 h-14" />
                </div>
              </div>

              {/* Materiales Directos */}
              <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-xs">
                <div className="text-[10px] font-semibold text-blue-600 uppercase tracking-wider flex items-center justify-between">
                  <span>Materiales Dir.</span>
                  <Boxes className="w-3.5 h-3.5 text-blue-500" />
                </div>
                <div className="text-sm font-bold text-slate-900 mt-1 font-mono">
                  {formatUSD(masterTotales.mat_total)}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  {masterTotales.gran_total > 0 
                    ? `${((masterTotales.mat_total / masterTotales.gran_total) * 100).toFixed(1)}%` 
                    : '0%'}
                </div>
              </div>

              {/* Servicios */}
              <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-xs">
                <div className="text-[10px] font-semibold text-emerald-600 uppercase tracking-wider flex items-center justify-between">
                  <span>Servicios</span>
                  <ShoppingBag className="w-3.5 h-3.5 text-emerald-500" />
                </div>
                <div className="text-sm font-bold text-slate-900 mt-1 font-mono">
                  {formatUSD(masterTotales.serv_total)}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  {masterTotales.gran_total > 0 
                    ? `${((masterTotales.serv_total / masterTotales.gran_total) * 100).toFixed(1)}%` 
                    : '0%'}
                </div>
              </div>

              {/* Mano de Obra */}
              <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-xs">
                <div className="text-[10px] font-semibold text-amber-600 uppercase tracking-wider flex items-center justify-between">
                  <span>Mano de Obra ECO</span>
                  <HardHat className="w-3.5 h-3.5 text-amber-500" />
                </div>
                <div className="text-sm font-bold text-slate-900 mt-1 font-mono">
                  {formatUSD(masterTotales.mdo_total)}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5 flex items-center justify-between gap-1">
                  <span>
                    {masterTotales.gran_total > 0 
                      ? `${((masterTotales.mdo_total / masterTotales.gran_total) * 100).toFixed(1)}%` 
                      : '0%'}
                  </span>
                  {masterTotales.horas_total ? (
                    <span className="font-mono bg-amber-50 px-1 py-0.2 rounded text-amber-800 font-bold border border-amber-200" title="Total Horas de Intervención">
                      {Number(masterTotales.horas_total).toLocaleString('es-VE', { minimumFractionDigits: 1, maximumFractionDigits: 2 })} hrs
                    </span>
                  ) : null}
                </div>
              </div>

              {/* MOD Externos */}
              <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-xs">
                <div className="text-[10px] font-semibold text-orange-600 uppercase tracking-wider flex items-center justify-between">
                  <span>MOD Externos</span>
                  <Briefcase className="w-3.5 h-3.5 text-orange-500" />
                </div>
                <div className="text-sm font-bold text-slate-900 mt-1 font-mono">
                  {formatUSD(masterTotales.mod_ext_total || 0)}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  {masterTotales.gran_total > 0
                    ? `${(((masterTotales.mod_ext_total || 0) / masterTotales.gran_total) * 100).toFixed(1)}%`
                    : '0%'}
                </div>
              </div>

              {/* Horas Máquina */}
              <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-xs">
                <div className="text-[10px] font-semibold text-purple-600 uppercase tracking-wider flex items-center justify-between">
                  <span>Horas Máquina</span>
                  <Cpu className="w-3.5 h-3.5 text-purple-500" />
                </div>
                <div className="text-sm font-bold text-slate-900 mt-1 font-mono">
                  {formatUSD(masterTotales.hm_total)}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  {masterTotales.gran_total > 0 
                    ? `${((masterTotales.hm_total / masterTotales.gran_total) * 100).toFixed(1)}%` 
                    : '0%'}
                </div>
              </div>

              {/* Costos Indirectos */}
              <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-xs">
                <div className="text-[10px] font-semibold text-indigo-600 uppercase tracking-wider flex items-center justify-between">
                  <span>Costos Indirectos</span>
                  <Layers className="w-3.5 h-3.5 text-indigo-500" />
                </div>
                <div className="text-sm font-bold text-slate-900 mt-1 font-mono">
                  {formatUSD(masterTotales.ind_total || 0)}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  {masterTotales.gran_total > 0
                    ? `${(((masterTotales.ind_total || 0) / masterTotales.gran_total) * 100).toFixed(1)}%`
                    : '0%'}
                </div>
              </div>

              {/* Proyectos Externos (datos_tipo_costo) */}
              <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-xs">
                <div className="text-[10px] font-semibold text-teal-600 uppercase tracking-wider flex items-center justify-between">
                  <span>Clasif: Externo</span>
                  <Building2 className="w-3.5 h-3.5 text-teal-500" />
                </div>
                <div className="text-sm font-bold text-teal-800 mt-1 font-mono">
                  {formatUSD(masterTotales.ext_total || 0)}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  {masterTotales.gran_total > 0 
                    ? `${(((masterTotales.ext_total || 0) / masterTotales.gran_total) * 100).toFixed(1)}%` 
                    : '0%'}
                </div>
              </div>

              {/* Interno & OPEX */}
              <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-xs">
                <div className="text-[10px] font-semibold text-rose-600 uppercase tracking-wider flex items-center justify-between">
                  <span>CAPEX / OPEX</span>
                  <PieChart className="w-3.5 h-3.5 text-rose-500" />
                </div>
                <div className="text-sm font-bold text-rose-800 mt-1 font-mono">
                  {formatUSD((masterTotales.int_total || 0) + (masterTotales.opex_total || 0))}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  Flota + Planta + Admon
                </div>
              </div>
            </div>

            {/* TOP CUENTAS EN ESTE FILTRO */}
            {topCuentas.length > 0 && selectedCta === 'TODAS' && (
              <div className="flex flex-wrap items-center gap-2 bg-white border border-slate-200 p-3 rounded-xl text-xs shadow-xs">
                <span className="text-slate-600 font-semibold flex items-center gap-1.5 pl-1">
                  <TrendingUp className="w-3.5 h-3.5 text-blue-600" />
                  Top Proyectos en esta vista:
                </span>
                {topCuentas.map((tc) => (
                  <button
                    key={tc.cuenta_aux}
                    onClick={() => {
                      setSelectedCta(tc.cuenta_aux);
                      setInputProyecto(tc.cuenta_aux);
                      setPageMaster(1);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 text-slate-700 hover:text-blue-700 transition-all flex items-center gap-1.5 font-mono text-[11px]"
                  >
                    <strong className="text-blue-700">{tc.cuenta_aux}</strong>
                    <span className="text-emerald-700 font-bold">{formatUSD(tc.total)}</span>
                    <span className="text-[10px] text-slate-400">({tc.rows})</span>
                  </button>
                ))}
              </div>
            )}
            {/* TABLA PRINCIPAL DEL MASTER UNIFICADO (40 COLUMNAS EXACTAS DE EXCEL) */}
            <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden flex flex-col">
              {/* Barra superior de la tabla */}
              <div className="p-3.5 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                    Sábana Unificada (Formato Oficial)
                  </span>
                  <span className="text-xs text-slate-500">
                    • Mostrando filas {((pageMaster - 1) * limitMaster) + 1} a {Math.min(pageMaster * limitMaster, masterTotales.total_count)} de {formatNumber(masterTotales.total_count)}
                  </span>
                  {isLoadingMaster && (
                    <span className="flex items-center gap-1 text-[11px] text-blue-600 ml-2 animate-pulse">
                      <RefreshCw className="w-3 h-3 animate-spin" /> Cargando...
                    </span>
                  )}
                </div>

                {/* Controles de Paginación */}
                <div className="flex items-center gap-3 text-xs w-full sm:w-auto justify-between sm:justify-end">
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-500 text-[11px]">Filas/pág:</span>
                    <select
                      value={limitMaster}
                      onChange={(e) => {
                        setLimitMaster(parseInt(e.target.value));
                        setPageMaster(1);
                      }}
                      className="bg-white border border-slate-300 rounded px-2 py-1 text-xs text-slate-800"
                    >
                      <option value="50">50</option>
                      <option value="100">100</option>
                      <option value="250">250</option>
                      <option value="500">500</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-100 border border-slate-200 text-slate-700 text-[11px]">
                      <ArrowUpDown className="w-3 h-3 text-blue-600" />
                      <span>Ordenado: <strong className="text-blue-700">{sortMasterOrder === 'desc' ? 'Mayor a menor' : 'Menor a mayor'}</strong> ({sortMasterBy.toUpperCase().replace('_', ' ')})</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setPageMaster(1)}
                      disabled={pageMaster <= 1 || isLoadingMaster}
                      className="p-1.5 rounded bg-white hover:bg-slate-100 border border-slate-200 disabled:opacity-30 text-slate-700 shadow-2xs"
                      title="Primera página"
                    >
                      <ChevronsLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setPageMaster(p => Math.max(1, p - 1))}
                      disabled={pageMaster <= 1 || isLoadingMaster}
                      className="p-1.5 rounded bg-white hover:bg-slate-100 border border-slate-200 disabled:opacity-30 text-slate-700 shadow-2xs"
                      title="Página anterior"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-2 text-[11px] font-mono text-slate-700 font-semibold">
                      Pág {pageMaster} de {totalPagesMaster}
                    </span>
                    <button
                      onClick={() => setPageMaster(p => Math.min(totalPagesMaster, p + 1))}
                      disabled={pageMaster >= totalPagesMaster || isLoadingMaster}
                      className="p-1.5 rounded bg-white hover:bg-slate-100 border border-slate-200 disabled:opacity-30 text-slate-700 shadow-2xs"
                      title="Página siguiente"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setPageMaster(totalPagesMaster)}
                      disabled={pageMaster >= totalPagesMaster || isLoadingMaster}
                      className="p-1.5 rounded bg-white hover:bg-slate-100 border border-slate-200 disabled:opacity-30 text-slate-700 shadow-2xs"
                      title="Última página"
                    >
                      <ChevronsRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
              {/* Contenedor de la Tabla con Scroll Horizontal y Vertical */}
              <div className="overflow-x-auto max-h-[600px] overflow-y-auto">
                <table className="w-full text-left text-xs border-collapse font-sans whitespace-nowrap">
                  <thead className="sticky top-0 z-20 bg-slate-100 text-slate-700 uppercase font-semibold text-[10px] tracking-wider border-b border-slate-200 shadow-2xs">
                    <tr>
                      <th onClick={() => handleSortMaster('tipo')} className="py-2.5 px-3 border-r border-slate-200 cursor-pointer hover:bg-slate-200 transition-colors select-none">
                        Tipo {sortMasterBy === 'tipo' && (sortMasterOrder === 'desc' ? '↓' : '↑')}
                      </th>
                      <th className="py-2.5 px-3 border-r border-slate-200">Almacén</th>
                      <th onClick={() => handleSortMaster('fecha')} className="py-2.5 px-3 border-r border-slate-200 cursor-pointer hover:bg-slate-200 transition-colors select-none">
                        Fecha {sortMasterBy === 'fecha' && (sortMasterOrder === 'desc' ? '↓' : '↑')}
                      </th>
                      <th onClick={() => handleSortMaster('numero')} className="py-2.5 px-3 border-r border-slate-200 cursor-pointer hover:bg-slate-200 transition-colors select-none" title="Número de Despacho (DP) para consumos, o Solicitud de Compra (SC) para compras/servicios">
                        Número {sortMasterBy === 'numero' && (sortMasterOrder === 'desc' ? '↓' : '↑')}
                      </th>
                      <th onClick={() => handleSortMaster('pedido')} className="py-2.5 px-3 border-r border-slate-200 cursor-pointer hover:bg-slate-200 transition-colors select-none" title="Número de Pedido de Almacén (PA) para consumos, u Orden de Compra (OC) para compras/servicios">
                        Pedido {sortMasterBy === 'pedido' && (sortMasterOrder === 'desc' ? '↓' : '↑')}
                      </th>
                      <th onClick={() => handleSortMaster('sc')} className="py-2.5 px-3 border-r border-slate-200 cursor-pointer hover:bg-slate-200 transition-colors select-none bg-blue-50/50 text-blue-900 font-semibold" title="Solicitud de Compra SIP">
                        SC {sortMasterBy === 'sc' && (sortMasterOrder === 'desc' ? '↓' : '↑')}
                      </th>
                      <th onClick={() => handleSortMaster('oc')} className="py-2.5 px-3 border-r border-slate-200 cursor-pointer hover:bg-slate-200 transition-colors select-none bg-blue-50/50 text-blue-900 font-semibold" title="Orden de Compra SIP">
                        OC {sortMasterBy === 'oc' && (sortMasterOrder === 'desc' ? '↓' : '↑')}
                      </th>
                      <th onClick={() => handleSortMaster('recepcion')} className="py-2.5 px-3 border-r border-slate-200 cursor-pointer hover:bg-emerald-100 transition-colors select-none bg-emerald-100/70 text-emerald-950 font-bold" title="Número de Recepción SIP (Solo compras/servicios recepcionadas)">
                        REC {sortMasterBy === 'recepcion' && (sortMasterOrder === 'desc' ? '↓' : '↑')}
                      </th>
                      <th onClick={() => handleSortMaster('cuenta_aux')} className="py-2.5 px-3 border-r border-slate-200 bg-purple-50 text-purple-900 cursor-pointer hover:bg-purple-100 transition-colors select-none" title="Cuenta Auxiliar (Haz clic en cualquier celda para corregir e imputar directamente)">
                        Cuenta-Aux ✎ {sortMasterBy === 'cuenta_aux' && (sortMasterOrder === 'desc' ? '↓' : '↑')}
                      </th>
                      <th className="py-2.5 px-3 border-r border-slate-200">Ceco</th>
                      <th onClick={() => handleSortMaster('codigo')} className="py-2.5 px-3 border-r border-slate-200 cursor-pointer hover:bg-slate-200 transition-colors select-none">
                        Código {sortMasterBy === 'codigo' && (sortMasterOrder === 'desc' ? '↓' : '↑')}
                      </th>
                      <th onClick={() => handleSortMaster('descripcion')} className="py-2.5 px-3 border-r border-slate-200 min-w-[280px] cursor-pointer hover:bg-slate-200 transition-colors select-none">
                        Descripción {sortMasterBy === 'descripcion' && (sortMasterOrder === 'desc' ? '↓' : '↑')}
                      </th>
                      <th onClick={() => handleSortMaster('cantidad')} className="py-2.5 px-3 border-r border-slate-200 text-right cursor-pointer hover:bg-slate-200 transition-colors select-none">
                        Cantidad {sortMasterBy === 'cantidad' && (sortMasterOrder === 'desc' ? '↓' : '↑')}
                      </th>
                      <th onClick={() => handleSortMaster('horas_intervencion')} className="py-2.5 px-3 border-r border-slate-200 text-right cursor-pointer hover:bg-slate-200 transition-colors select-none bg-blue-50/60 text-blue-900 font-bold" title="Horas de Intervención (Mano de Obra ECO / Equipos)">
                        Horas Intervención {sortMasterBy === 'horas_intervencion' && (sortMasterOrder === 'desc' ? '↓' : '↑')}
                      </th>
                      <th className="py-2.5 px-3 border-r border-slate-200">Unidad</th>
                      <th className="py-2.5 px-3 border-r border-slate-200 min-w-[150px]">Solicitante</th>
                      <th className="py-2.5 px-3 border-r border-slate-200 min-w-[280px] bg-amber-50/50 text-amber-950 font-bold">Motivo</th>
                      <th className="py-2.5 px-3 border-r border-slate-200">Ajuste</th>
                      <th onClick={() => handleSortMaster('categoria')} className="py-2.5 px-3 border-r border-slate-200 min-w-[180px] cursor-pointer hover:bg-slate-200 transition-colors select-none">
                        Categoría {sortMasterBy === 'categoria' && (sortMasterOrder === 'desc' ? '↓' : '↑')}
                      </th>
                      <th onClick={() => handleSortMaster('precio_final')} className="py-2.5 px-3 border-r border-slate-200 text-right cursor-pointer hover:bg-slate-200 transition-colors select-none" title="Precio Unitario en USD ($)">
                        Precio Final ($) {sortMasterBy === 'precio_final' && (sortMasterOrder === 'desc' ? '↓' : '↑')}
                      </th>
                      <th onClick={() => handleSortMaster('total_usd')} className="py-2.5 px-3 border-r border-slate-200 text-right font-bold text-slate-900 bg-slate-100 cursor-pointer hover:bg-slate-200 transition-colors select-none">
                        Total USD ($) {sortMasterBy === 'total_usd' ? (sortMasterOrder === 'desc' ? '▼ (Mayor a menor)' : '▲ (Menor a mayor)') : '↕'}
                      </th>
                      <th onClick={() => handleSortMaster('precio_dolar')} className="py-2.5 px-3 border-r border-slate-200 text-right cursor-pointer hover:bg-slate-200 transition-colors select-none" title="Precio Unitario en USD ($)">
                        Precio$ ($) {sortMasterBy === 'precio_dolar' && (sortMasterOrder === 'desc' ? '↓' : '↑')}
                      </th>
                      <th className="py-2.5 px-3 border-r border-slate-200 text-center">Semana</th>
                      <th className="py-2.5 px-3 border-r border-slate-200">Fecha Hasta</th>
                      <th className="py-2.5 px-3 border-r border-slate-200">Cargo</th>
                      <th className="py-2.5 px-3 border-r border-slate-200">Supervisor</th>
                      <th className="py-2.5 px-3 border-r border-slate-200">Área / Ubicación</th>
                      <th className="py-2.5 px-3 border-r border-slate-200 text-right">Tarifa</th>
                      <th className="py-2.5 px-3 border-r border-slate-200 min-w-[150px]">Actividad</th>
                      <th className="py-2.5 px-3 border-r border-slate-200">Línea de Producción</th>
                      <th className="py-2.5 px-3 border-r border-slate-200 min-w-[280px]">Datos.Descripción</th>
                      <th className="py-2.5 px-3 border-r border-slate-200">Datos.Tipo Costo</th>
                      <th className="py-2.5 px-3 border-r border-slate-200">Datos.Tipo de Equipo</th>
                      <th className="py-2.5 px-3 border-r border-slate-200">Datos.Código Sysman</th>
                      <th className="py-2.5 px-3 border-r border-slate-200">Datos.Zona</th>
                      <th className="py-2.5 px-3 border-r border-slate-200 text-center">Año</th>
                      <th className="py-2.5 px-3 text-center">Nombre del Mes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                    {masterRows.map((r, idx) => (
                      <tr key={r.id || idx} className="hover:bg-blue-50/40 transition-colors">
                        <td className="py-2 px-3 border-r border-slate-100 font-sans text-slate-900 font-medium whitespace-nowrap">
                          {r.tipo}
                        </td>
                        <td className="py-2 px-3 text-slate-500 border-r border-slate-100">
                          {r.almacen}
                        </td>
                        <td className="py-2 px-3 text-slate-600 border-r border-slate-100">
                          {r.fecha}
                        </td>
                        <td className="py-2 px-3 text-blue-600 font-bold border-r border-slate-100">
                          {r.numero}
                        </td>
                        <td className="py-2 px-3 text-slate-600 border-r border-slate-100">
                          {r.pedido}
                        </td>
                        <td className="py-2 px-3 text-slate-700 font-mono border-r border-slate-100">
                          {r.sc || <span className="text-slate-300">-</span>}
                        </td>
                        <td className="py-2 px-3 text-slate-800 font-mono font-medium border-r border-slate-100">
                          {r.oc || <span className="text-slate-300">-</span>}
                        </td>
                        <td className="py-2 px-3 border-r border-slate-100">
                          {r.recepcion ? (
                            <span className="px-1.5 py-0.5 rounded text-[10px] bg-emerald-100 text-emerald-800 font-mono font-bold border border-emerald-300">
                              {r.recepcion}
                            </span>
                          ) : (
                            <span className="text-slate-300 font-mono">-</span>
                          )}
                        </td>
                        <td className="py-2 px-3 border-r border-slate-100">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <button
                              onClick={() => handleOpenCorreccionFromItem(r, 'unificada')}
                              className="group inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-50 hover:bg-purple-100 border border-purple-200 hover:border-purple-300 text-purple-800 hover:text-purple-900 transition-all font-mono font-bold text-xs cursor-pointer shadow-2xs"
                              title="Clic para corregir / re-imputar esta cuenta auxiliar"
                            >
                              <span>{r.cuenta_aux || 'S/A'}</span>
                              <Edit3 className="w-3 h-3 text-purple-400 group-hover:text-purple-700 transition-colors" />
                            </button>
                            {r.ajuste && r.ajuste.includes('CORREGIDO') && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] bg-emerald-100 text-emerald-800 font-bold border border-emerald-300" title={r.ajuste}>
                                ✓ Corregido
                              </span>
                            )}
                            <button
                              onClick={() => {
                                setSelectedCta(r.cuenta_aux);
                                setInputProyecto(r.cuenta_aux);
                                setPageMaster(1);
                              }}
                              className="text-slate-400 hover:text-slate-700 p-0.5 rounded hover:bg-slate-100 transition-colors cursor-pointer"
                              title="Filtrar tabla por esta cuenta"
                            >
                              <Filter className="w-3 h-3" />
                            </button>
                          </div>
                        </td>
                        <td className="py-2 px-3 text-slate-500 border-r border-slate-100">
                          {r.ceco}
                        </td>
                        <td className="py-2 px-3 text-slate-500 border-r border-slate-100">
                          {r.codigo}
                        </td>
                        <td className="py-2 px-3 text-slate-800 border-r border-slate-100 font-sans min-w-[280px] whitespace-normal break-words leading-snug" title={r.descripcion}>
                          {r.descripcion}
                        </td>
                        <td className="py-2 px-3 text-right text-slate-700 border-r border-slate-100">
                          {formatNumber(r.cantidad)}
                        </td>
                        <td className="py-2 px-3 text-right text-blue-700 font-mono font-medium border-r border-slate-100 bg-blue-50/20">
                          {r.horas_intervencion ? Number(r.horas_intervencion).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : (r.tipo?.includes('Mano de Obra') ? Number(r.cantidad || 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '-')}
                        </td>
                        <td className="py-2 px-3 text-slate-500 border-r border-slate-100">
                          {r.unidad}
                        </td>
                        <td className="py-2 px-3 text-slate-700 border-r border-slate-100 font-sans min-w-[150px] whitespace-normal break-words leading-snug" title={r.solicitante}>
                          {r.solicitante}
                        </td>
                        <td className="py-2 px-3 text-slate-800 border-r border-slate-100 font-sans bg-amber-50/20 min-w-[280px] whitespace-normal break-words leading-snug" title={r.motivo}>
                          {r.motivo || <span className="text-slate-400 italic font-mono">-</span>}
                        </td>
                        <td className="py-2 px-3 text-slate-500 border-r border-slate-100">
                          {r.ajuste}
                        </td>
                        <td className="py-2 px-3 border-r border-slate-100 font-sans min-w-[180px] text-slate-800 whitespace-normal">
                          {r.categoria || '-'}
                        </td>
                        <td className="py-2 px-3 text-right text-slate-700 border-r border-slate-100 font-medium">
                          {formatUSD(r.precio_final)}
                        </td>
                        <td className="py-2 px-3 text-right font-bold text-slate-900 bg-slate-50/60 border-r border-slate-100">
                          <span className={r.total_usd > 0 ? 'text-emerald-600 font-bold' : 'text-slate-400'}>
                            {formatUSD(r.total_usd)}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-right text-slate-700 border-r border-slate-100 font-medium">
                          {formatUSD(r.precio_dolar || r.precio_final)}
                        </td>
                        <td className="py-2 px-3 text-center text-slate-500 border-r border-slate-100">
                          {r.semana}
                        </td>
                        <td className="py-2 px-3 text-slate-500 border-r border-slate-100">
                          {r.fecha_hasta}
                        </td>
                        <td className="py-2 px-3 text-slate-600 border-r border-slate-100 font-sans">
                          {r.cargo}
                        </td>
                        <td className="py-2 px-3 text-slate-600 border-r border-slate-100 font-sans">
                          {r.supervisor}
                        </td>
                        <td className="py-2 px-3 text-slate-600 border-r border-slate-100 font-sans">
                          {r.area_ubicacion}
                        </td>
                        <td className="py-2 px-3 text-right text-slate-600 border-r border-slate-100">
                          {r.tarifa ? formatUSD(r.tarifa) : ''}
                        </td>
                        <td className="py-2 px-3 text-slate-600 border-r border-slate-100 font-sans min-w-[150px] whitespace-normal break-words leading-snug" title={r.actividad}>
                          {r.actividad}
                        </td>
                        <td className="py-2 px-3 text-slate-600 border-r border-slate-100 font-sans">
                          {r.linea_produccion}
                        </td>
                        <td className="py-2 px-3 text-slate-800 border-r border-slate-100 font-sans min-w-[280px] whitespace-normal break-words leading-snug" title={r.datos_descripcion}>
                          {r.datos_descripcion}
                        </td>
                        <td className="py-2 px-3 text-slate-600 border-r border-slate-100 font-sans">
                          {r.datos_tipo_costo}
                        </td>
                        <td className="py-2 px-3 text-slate-600 border-r border-slate-100 font-sans">
                          {r.datos_tipo_equipo}
                        </td>
                        <td className="py-2 px-3 text-slate-500 border-r border-slate-100">
                          {r.datos_codigo_sysman}
                        </td>
                        <td className="py-2 px-3 text-slate-500 border-r border-slate-100">
                          {r.datos_zona}
                        </td>
                        <td className="py-2 px-3 text-center text-slate-700 border-r border-slate-100">
                          {r.ano}
                        </td>
                        <td className="py-2 px-3 text-center text-blue-600 font-semibold capitalize">
                          {r.nombre_mes}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Barra inferior de paginación */}
              <div className="p-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
                <span>
                  Base Unificada SQLite • <strong>{formatNumber(masterTotales.total_count)}</strong> filas coincidentes • Gran Total: <strong className="text-slate-900 font-mono">{formatUSD(masterTotales.gran_total)}</strong>
                </span>

                <div className="flex items-center gap-1 font-mono">
                  <button
                    onClick={() => setPageMaster(1)}
                    disabled={pageMaster <= 1}
                    className="px-2.5 py-1 rounded bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-30 transition-colors"
                  >
                    Inicio
                  </button>
                  <button
                    onClick={() => setPageMaster(p => Math.max(1, p - 1))}
                    disabled={pageMaster <= 1}
                    className="px-2.5 py-1 rounded bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-30 transition-colors"
                  >
                    Ant
                  </button>
                  <span className="px-2 text-slate-700 font-semibold">
                    {pageMaster} / {totalPagesMaster}
                  </span>
                  <button
                    onClick={() => setPageMaster(p => Math.min(totalPagesMaster, p + 1))}
                    disabled={pageMaster >= totalPagesMaster}
                    className="px-2.5 py-1 rounded bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-30 transition-colors"
                  >
                    Sig
                  </button>
                  <button
                    onClick={() => setPageMaster(totalPagesMaster)}
                    disabled={pageMaster >= totalPagesMaster}
                    className="px-2.5 py-1 rounded bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-30 transition-colors"
                  >
                    Fin
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 1: MATRIZ Y CIERRE OCTUBRE */}
        {activeTab === 'matriz' && (
          <div className="space-y-6 animate-fadeIn">
            {/* KPI STATS CARDS */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs relative overflow-hidden">
                <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Gran Total Costos Octubre</div>
                <div className="text-2xl font-black text-slate-900 mt-1 font-mono">{formatUSD(matrizData?.granTotal || 0)}</div>
                <div className="flex items-center gap-1.5 text-xs text-emerald-600 mt-2 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Sincronizado directo de SIP
                </div>
                <div className="absolute right-3 top-3 text-slate-100">
                  <DollarSign className="w-16 h-16" />
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
                <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Materiales Directos (Consumos)</div>
                <div className="text-2xl font-black text-emerald-600 mt-1 font-mono">{formatUSD(matrizData?.totalMateriales || 0)}</div>
                <div className="text-xs text-slate-500 mt-2">{status?.totalConsumos || 3976} vales procesados sin duplicados</div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
                <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Servicios & Contratistas</div>
                <div className="text-2xl font-black text-blue-600 mt-1 font-mono">{formatUSD(matrizData?.totalServicios || 0)}</div>
                <div className="text-xs text-slate-500 mt-2">{status?.totalCompras || 1594} órdenes de compra auditadas</div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
                <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Proyectos con Movimiento</div>
                <div className="text-2xl font-black text-purple-600 mt-1 font-mono">{matrizData?.proyectos.length || 0}</div>
                <div className="text-xs text-slate-500 mt-2">De {status?.totalProyectos || 1578} cuentas activas en catálogo</div>
              </div>
            </div>

            {/* TABLA MATRIZ DE PROYECTOS */}
            <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
              <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-slate-50/50">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Layers className="w-4 h-4 text-blue-600" />
                    Matriz de Costos por Proyecto (Corte 01 al 21 Octubre 2026)
                  </h2>
                  <p className="text-xs text-slate-500">Consolidación automática en dólares sin intervención manual de Excel</p>
                </div>

                <div className="flex items-center gap-3 w-full sm:w-auto">
                  <div className="relative flex-1 sm:w-64">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Buscar por cuenta o cliente..."
                      value={searchMatriz}
                      onChange={(e) => setSearchMatriz(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700 uppercase font-semibold border-b border-slate-200 text-[10px] tracking-wider">
                    <tr>
                      <th className="py-2.5 px-4">Cuenta Auxiliar</th>
                      <th className="py-2.5 px-4">Descripción del Proyecto</th>
                      <th className="py-2.5 px-4">Cliente / Tipo</th>
                      <th className="py-2.5 px-4 text-right">Materiales Directos</th>
                      <th className="py-2.5 px-4 text-right">Servicios</th>
                      <th className="py-2.5 px-4 text-right font-bold text-slate-900">Total USD</th>
                      <th className="py-2.5 px-4 text-center">Movimientos</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredProyectosMatriz.map((p, idx) => (
                      <tr key={p.codigo || idx} className="hover:bg-blue-50/40 transition-colors">
                        <td className="py-2.5 px-4 font-mono font-bold text-blue-600">
                          {p.codigo}
                        </td>
                        <td className="py-2.5 px-4 text-slate-800 font-medium min-w-[280px] whitespace-normal break-words leading-snug">
                          {p.nombre}
                        </td>
                        <td className="py-2.5 px-4 text-slate-600 font-sans text-xs">
                          {p.cliente || p.tipoCosto || 'N/A'}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-emerald-600">
                          {formatUSD(p.materialesDirectos || 0)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-blue-600">
                          {formatUSD(p.servicios || 0)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-900">
                          {formatUSD(p.totalUSD || 0)}
                        </td>
                        <td className="py-2.5 px-4 text-center text-slate-600 font-mono text-[11px]">
                          <span className="text-emerald-600 font-semibold" title="Consumos">{p.totalItemsConsumos} C</span> + <span className="text-blue-600 font-semibold" title="Compras">{p.totalItemsCompras} O</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: MONITOR CONSUMOS SIP (TODOS LOS MESES) */}
        {activeTab === 'consumos' && (
          <div className="space-y-4 animate-fadeIn">
            <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 shadow-xs">
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Boxes className="w-4 h-4 text-emerald-600" />
                  Salidas de Almacén SIP (Consumos de Materiales)
                </h2>
                <p className="text-xs text-slate-500">Histórico completo de salidas de almacén por mes con extracción directa de SIP</p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
                {/* Selector de Mes */}
                <select
                  value={filterMesConsumos}
                  onChange={(e) => {
                    setFilterMesConsumos(e.target.value);
                    setPageConsumos(1);
                  }}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 font-semibold focus:outline-none focus:border-blue-500"
                >
                  <option value="todos">📅 Todos los Meses</option>
                  <option value="enero">Enero</option>
                  <option value="febrero">Febrero</option>
                  <option value="marzo">Marzo</option>
                  <option value="abril">Abril</option>
                  <option value="mayo">Mayo</option>
                  <option value="junio">Junio</option>
                  <option value="julio">Julio</option>
                  <option value="agosto">Agosto</option>
                  <option value="septiembre">Septiembre</option>
                  <option value="octubre">Octubre</option>
                  <option value="noviembre">Noviembre</option>
                  <option value="diciembre">Diciembre</option>
                </select>

                {/* Filtro Calendario Desde - Hasta */}
                <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-xs shadow-2xs">
                  <Calendar className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                  <span className="text-[11px] font-semibold text-slate-500">Desde:</span>
                  <input
                    type="date"
                    value={fechaDesde}
                    onChange={(e) => {
                      setFechaDesde(e.target.value);
                      setPageMaster(1);
                      setPageConsumos(1);
                      setPageCompras(1);
                    }}
                    className="bg-transparent text-xs text-slate-900 font-semibold focus:outline-none cursor-pointer"
                  />
                  <span className="text-slate-400 font-bold px-0.5">—</span>
                  <span className="text-[11px] font-semibold text-slate-500">Hasta:</span>
                  <input
                    type="date"
                    value={fechaHasta}
                    onChange={(e) => {
                      setFechaHasta(e.target.value);
                      setPageMaster(1);
                      setPageConsumos(1);
                      setPageCompras(1);
                    }}
                    className="bg-transparent text-xs text-slate-900 font-semibold focus:outline-none cursor-pointer"
                  />
                  {(fechaDesde || fechaHasta) && (
                    <button
                      onClick={() => {
                        setFechaDesde('');
                        setFechaHasta('');
                        setPageMaster(1);
                        setPageConsumos(1);
                        setPageCompras(1);
                      }}
                      title="Limpiar fechas"
                      className="text-slate-400 hover:text-red-600 p-0.5 rounded transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Selector de Categoría */}
                <select
                  value={filterCatConsumos}
                  onChange={(e) => {
                    setFilterCatConsumos(e.target.value);
                    setPageConsumos(1);
                  }}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-blue-500 max-w-[190px]"
                >
                  <option value="TODAS">🏷️ Todas las Categorías</option>
                  {(catalogFiltros.categorias_consumos || []).map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>

                {/* Selector de Cuenta */}
                <select
                  value={filterCtaConsumos}
                  onChange={(e) => {
                    setFilterCtaConsumos(e.target.value);
                    setPageConsumos(1);
                  }}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                >
                  <option value="TODAS">🏛️ Todas las Cuentas</option>
                  <option value="TTE-C-0706">TTE-C-0706 (Pellas)</option>
                  <option value="TTE-C-0693">TTE-C-0693 (PMH Muelle)</option>
                  <option value="TTE-C-0671">TTE-C-0671 (2da Línea PMH)</option>
                  <option value="TTE-C-0678">TTE-C-0678 (Pila HA/HB)</option>
                  <option value="TT-I-C-033">TT-I-C-033 (Contenedores)</option>
                  <option value="TTI-C-0105">TTI-C-0105 (Patio)</option>
                </select>

                {/* Búsqueda General */}
                <div className="relative flex-1 md:w-64">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Búsqueda general (DP, PA, código, motivo, solicitante)..."
                    value={searchConsumos}
                    onChange={(e) => {
                      setSearchConsumos(e.target.value);
                      setPageConsumos(1);
                    }}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>
            </div>

            {/* Banner de Rango de Fechas Activo en Consumos */}
            {(fechaDesde || fechaHasta) && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs shadow-2xs">
                <div className="flex items-center gap-2 text-emerald-950 font-semibold">
                  <Calendar className="w-4 h-4 text-emerald-600" />
                  <span>Filtrando salidas de almacén: <strong className="font-bold underline">{getRangeDisplay()}</strong> ({totalConsumosCount} movimientos)</span>
                </div>
                <button
                  onClick={() => {
                    setFechaDesde('');
                    setFechaHasta('');
                    setPageMaster(1);
                    setPageConsumos(1);
                    setPageCompras(1);
                  }}
                  className="text-xs font-bold text-emerald-700 hover:text-red-600 hover:underline flex items-center gap-1"
                >
                  <X className="w-3.5 h-3.5" />
                  Quitar filtro de fecha
                </button>
              </div>
            )}

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs whitespace-nowrap">
                  <thead className="bg-slate-100 text-slate-700 uppercase font-semibold border-b border-slate-200 text-[10px] tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3 border-r border-slate-200">Vale (DP)</th>
                      <th className="py-2.5 px-3 border-r border-slate-200">Pedido (PA)</th>
                      <th className="py-2.5 px-3 border-r border-slate-200">Fecha</th>
                      <th className="py-2.5 px-3 border-r border-slate-200 text-center">Mes</th>
                      <th className="py-2.5 px-3 border-r border-slate-200 bg-purple-50 text-purple-900" title="Haz clic en cualquier cuenta para corregir e imputar directamente">Cuenta Auxiliar ✎</th>
                      <th className="py-2.5 px-3 border-r border-slate-200">Código</th>
                      <th className="py-2.5 px-3 border-r border-slate-200 min-w-[220px]">Descripción</th>
                      <th className="py-2.5 px-3 border-r border-slate-200 min-w-[150px]">Categoría</th>
                      <th className="py-2.5 px-3 border-r border-slate-200 min-w-[280px] max-w-[440px] bg-amber-50/50 text-amber-950 font-bold">Motivo</th>
                      <th className="py-2.5 px-3 border-r border-slate-200 text-right">Cantidad</th>
                      <th className="py-2.5 px-3 border-r border-slate-200 text-right">Costo Unit $</th>
                      <th className="py-2.5 px-3 border-r border-slate-200 text-right font-bold text-slate-900 bg-slate-50">Total USD</th>
                      <th className="py-2.5 px-3 min-w-[140px]">Solicitante</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-[11px]">
                    {isLoadingConsumos && consumos.length === 0 ? (
                      <tr>
                        <td colSpan={13} className="py-12 text-center text-slate-400">
                          <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-emerald-600" />
                          Cargando consumos de almacén...
                        </td>
                      </tr>
                    ) : consumos.length === 0 ? (
                      <tr>
                        <td colSpan={13} className="py-12 text-center text-slate-400 italic">
                          No se encontraron consumos con los filtros seleccionados.
                        </td>
                      </tr>
                    ) : (
                      consumos.map((c) => (
                        <tr key={c.id} className="hover:bg-blue-50/40 transition-colors">
                          <td className="py-2 px-3 font-mono font-bold text-emerald-600 border-r border-slate-100">
                            {c.numero}
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-700 border-r border-slate-100">
                            {c.pedido || '-'}
                          </td>
                          <td className="py-2 px-3 text-slate-600 font-mono text-[11px] border-r border-slate-100">
                            {c.fecha}
                          </td>
                          <td className="py-2 px-3 text-slate-500 font-mono uppercase text-[10px] font-bold text-center border-r border-slate-100">
                            {c.nombre_mes || '-'}
                          </td>
                          <td className="py-2 px-3 border-r border-slate-100">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <button
                                onClick={() => handleOpenCorreccionFromItem(c, 'consumos')}
                                className="group inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-50 hover:bg-purple-100 border border-purple-200 hover:border-purple-300 text-purple-800 hover:text-purple-900 transition-all font-mono font-bold text-xs cursor-pointer shadow-2xs"
                                title="Clic para corregir / re-imputar esta cuenta auxiliar"
                              >
                                <span>{c.cuentaAuxiliar || 'S/A'}</span>
                                <Edit3 className="w-3 h-3 text-purple-400 group-hover:text-purple-700 transition-colors" />
                              </button>
                              {c.esReclasificado && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] bg-emerald-100 text-emerald-800 font-bold border border-emerald-300" title="Reclasificado">
                                  ✓ Corregido
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-500 text-[11px] border-r border-slate-100">
                            {c.codigo}
                          </td>
                          <td className="py-2 px-3 text-slate-800 min-w-[220px] whitespace-normal break-words leading-snug border-r border-slate-100 font-sans">
                            {c.descripcion}
                          </td>
                          <td className="py-2 px-3 font-sans min-w-[150px] text-slate-800 border-r border-slate-100">
                            {c.categoria || 'Materiales Directos'}
                          </td>
                          <td className="py-2 px-3 text-slate-800 bg-amber-50/20 min-w-[280px] max-w-[440px] whitespace-normal break-words leading-snug border-r border-slate-100 font-sans">
                            {c.motivo || <span className="text-slate-400 italic font-mono">-</span>}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-slate-700 border-r border-slate-100">
                            {c.cantidad} {c.unidad}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-slate-600 border-r border-slate-100">
                            {formatUSD(c.costoUnitario)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-emerald-600 bg-slate-50/40 border-r border-slate-100">
                            {formatUSD(c.totalUSD)}
                          </td>
                          <td className="py-2 px-3 text-slate-600 text-xs min-w-[140px] whitespace-normal break-words leading-snug">
                            {c.solicitante}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Paginación y Totales */}
              <div className="p-3 bg-slate-50 border-t border-slate-200 text-xs text-slate-600 flex flex-col sm:flex-row justify-between items-center gap-3">
                <div className="flex items-center gap-3">
                  <span>Página <strong className="text-slate-900">{pageConsumos}</strong> de <strong className="text-slate-900">{Math.max(1, Math.ceil(totalConsumosCount / 100))}</strong> ({totalConsumosCount.toLocaleString()} consumos)</span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setPageConsumos(p => Math.max(1, p - 1))}
                      disabled={pageConsumos <= 1 || isLoadingConsumos}
                      className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 text-slate-700 font-bold"
                    >
                      ← Anterior
                    </button>
                    <button
                      onClick={() => setPageConsumos(p => (p * 100 < totalConsumosCount ? p + 1 : p))}
                      disabled={pageConsumos * 100 >= totalConsumosCount || isLoadingConsumos}
                      className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 text-slate-700 font-bold"
                    >
                      Siguiente →
                    </button>
                  </div>
                </div>
                <div className="font-semibold text-emerald-700 font-mono text-xs bg-emerald-50 px-3 py-1 rounded-lg border border-emerald-200">
                  Total USD Filtrado: {formatUSD(totalConsumosUSD)}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: MONITOR COMPRAS Y SERVICIOS SIP (TODOS LOS MESES) */}
        {activeTab === 'servicios' && <ServiciosEjecutadosModule />}

        {activeTab === 'compras' && (
          <div className="space-y-4 animate-fadeIn">
            <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 shadow-xs">
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-blue-600" />
                  Solicitud contra Compras (Consultas SIP 17:9)
                </h2>
                <p className="text-xs text-slate-500">Módulo oficial de Solicitud contra Compras en SIP con trazabilidad de SC, OC, Recepción, Cantidades y Precios</p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
                {/* Botón Exportar Vista de Compras a Excel */}
                <button
                  onClick={handleExportComprasExcel}
                  disabled={isExportingCompras}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs transition-all disabled:opacity-50 cursor-pointer"
                  title="Exportar listado actual de Solicitud contra Compras a Excel (.xlsx)"
                >
                  <Download className={`w-3.5 h-3.5 ${isExportingCompras ? 'animate-bounce' : ''}`} />
                  {isExportingCompras ? 'Exportando...' : 'Exportar a Excel'}
                </button>
                {/* Selector de Mes (Múltiple) */}
                <MultiSelectDropdown
                  allLabel="📅 Todos los Meses"
                  title="Meses"
                  accentColor="blue"
                  selected={filterMesCompras}
                  onChange={(next) => {
                    setFilterMesCompras(next);
                    setPageCompras(1);
                  }}
                  options={[
                    { value: 'enero', label: 'Enero' },
                    { value: 'febrero', label: 'Febrero' },
                    { value: 'marzo', label: 'Marzo' },
                    { value: 'abril', label: 'Abril' },
                    { value: 'mayo', label: 'Mayo' },
                    { value: 'junio', label: 'Junio' },
                    { value: 'julio', label: 'Julio' },
                    { value: 'agosto', label: 'Agosto' },
                    { value: 'septiembre', label: 'Septiembre' },
                    { value: 'octubre', label: 'Octubre' },
                    { value: 'noviembre', label: 'Noviembre' },
                    { value: 'diciembre', label: 'Diciembre' },
                  ]}
                />

                {/* Filtro Calendario Desde - Hasta */}
                <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-xs shadow-2xs">
                  <Calendar className="w-3.5 h-3.5 text-blue-600 flex-shrink-0" />
                  <span className="text-[11px] font-semibold text-slate-500">Desde:</span>
                  <input
                    type="date"
                    value={fechaDesde}
                    onChange={(e) => {
                      setFechaDesde(e.target.value);
                      setPageMaster(1);
                      setPageConsumos(1);
                      setPageCompras(1);
                    }}
                    className="bg-transparent text-xs text-slate-900 font-semibold focus:outline-none cursor-pointer"
                  />
                  <span className="text-slate-400 font-bold px-0.5">—</span>
                  <span className="text-[11px] font-semibold text-slate-500">Hasta:</span>
                  <input
                    type="date"
                    value={fechaHasta}
                    onChange={(e) => {
                      setFechaHasta(e.target.value);
                      setPageMaster(1);
                      setPageConsumos(1);
                      setPageCompras(1);
                    }}
                    className="bg-transparent text-xs text-slate-900 font-semibold focus:outline-none cursor-pointer"
                  />
                  {(fechaDesde || fechaHasta) && (
                    <button
                      onClick={() => {
                        setFechaDesde('');
                        setFechaHasta('');
                        setPageMaster(1);
                        setPageConsumos(1);
                        setPageCompras(1);
                      }}
                      title="Limpiar fechas"
                      className="text-slate-400 hover:text-red-600 p-0.5 rounded transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Selector de Categoría (Múltiple) */}
                <MultiSelectDropdown
                  allLabel="🏷️ Todas las Categorías"
                  title="Categorías"
                  accentColor="blue"
                  searchable
                  searchPlaceholder="Buscar categoría..."
                  menuWidthClass="min-w-[270px] max-w-[340px]"
                  selected={filterCatCompras}
                  onChange={(next) => {
                    setFilterCatCompras(next);
                    setPageCompras(1);
                  }}
                  options={(catalogFiltros.categorias_compras || ['SERVICIOS']).map((cat) => ({
                    value: cat,
                    label: cat,
                  }))}
                />

                {/* Selector de Tipo (Múltiple) */}
                <MultiSelectDropdown
                  allLabel="Todos los Tipos"
                  title="Tipos"
                  accentColor="blue"
                  selected={filterTipoCompras}
                  onChange={(next) => {
                    setFilterTipoCompras(next);
                    setPageCompras(1);
                  }}
                  options={[
                    { value: 'Servicios', label: 'Solo Servicios' },
                    { value: 'Compras / Materiales', label: 'Compras / Materiales' },
                  ]}
                />

                {/* Selector de Clasificación Proyecto (Múltiple) */}
                <MultiSelectDropdown
                  allLabel="🏗️ Todas las Clasificaciones de Proyecto"
                  title="Clasificación Proyecto"
                  accentColor="purple"
                  menuWidthClass="min-w-[270px] max-w-[340px]"
                  selected={filterClasifCompras}
                  onChange={(next) => {
                    setFilterClasifCompras(next);
                    setPageCompras(1);
                  }}
                  options={(comprasClasificacionesOptions.length > 0
                    ? comprasClasificacionesOptions
                    : [
                        { clasificacion: 'Proyectos Externos', count: 0, total_usd: 0 },
                        { clasificacion: 'Proyectos Internos', count: 0, total_usd: 0 },
                        { clasificacion: 'Estructura', count: 0, total_usd: 0 },
                        { clasificacion: 'Operativo', count: 0, total_usd: 0 },
                        { clasificacion: 'Stock Almacén', count: 0, total_usd: 0 },
                        { clasificacion: 'Sin Asignar', count: 0, total_usd: 0 },
                      ]
                  ).map((opt) => ({
                    value: opt.clasificacion,
                    label: opt.count > 0
                      ? `${opt.clasificacion} (${opt.count.toLocaleString()}) — $${Number(opt.total_usd || 0).toLocaleString('en-US', { maximumFractionDigits: 0 })}`
                      : opt.clasificacion,
                  }))}
                />

                {/* Búsqueda General */}
                <div className="relative flex-1 md:w-64">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Búsqueda general (SC, OC, Recepción, código, descripción, motivo, solicitante)..."
                    value={searchCompras}
                    onChange={(e) => {
                      setSearchCompras(e.target.value);
                      setPageCompras(1);
                    }}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>
            </div>

            {/* Banner de Rango de Fechas Activo en Compras */}
            {(fechaDesde || fechaHasta) && (
              <div className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs shadow-2xs">
                <div className="flex items-center gap-2 text-blue-950 font-semibold">
                  <Calendar className="w-4 h-4 text-blue-600" />
                  <span>Filtrando compras y servicios: <strong className="font-bold underline">{getRangeDisplay()}</strong> ({totalComprasCount} movimientos)</span>
                </div>
                <button
                  onClick={() => {
                    setFechaDesde('');
                    setFechaHasta('');
                    setPageMaster(1);
                    setPageConsumos(1);
                    setPageCompras(1);
                  }}
                  className="text-xs font-bold text-blue-700 hover:text-red-600 hover:underline flex items-center gap-1"
                >
                  <X className="w-3.5 h-3.5" />
                  Quitar filtro de fecha
                </button>
              </div>
            )}

            {/* TARJETAS DE KPI DE SOLICITUD CONTRA COMPRAS Y SERVICIOS */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
              {/* KPI 1: Materiales Recepcionados (Sin códigos SE) */}
              <button
                type="button"
                onClick={() => {
                  setFilterEstadoKpiCompras(prev => prev.includes('RECEPCIONADAS') ? prev.filter(x => x !== 'RECEPCIONADAS') : [...prev, 'RECEPCIONADAS']);
                  setPageCompras(1);
                }}
                className={`text-left rounded-xl p-4 border transition-all cursor-pointer shadow-xs relative overflow-hidden ${
                  filterEstadoKpiCompras.includes('RECEPCIONADAS')
                    ? 'bg-emerald-50 border-emerald-500 ring-2 ring-emerald-500/30'
                    : 'bg-white border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/30'
                }`}
                title="Clic para filtrar solo MATERIALES RECEPCIONADOS (excluye códigos SE de servicios)"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      Recepcionadas (Mat.)
                    </p>
                    <p className="text-2xl font-extrabold text-slate-900 mt-1 font-mono">
                      {(comprasKpis.recep_count || 0).toLocaleString()}
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                    {((comprasKpis.recep_count || 0) + (comprasKpis.sin_recep_count || 0)) > 0
                      ? `${((comprasKpis.recep_count / ((comprasKpis.recep_count || 0) + (comprasKpis.sin_recep_count || 0))) * 100).toFixed(1)}%`
                      : '0%'}
                  </span>
                </div>
                <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="text-slate-500 font-medium">Sin códigos SE:</span>
                  <span className="font-mono font-bold text-emerald-700">{formatUSD(comprasKpis.recep_total || 0)}</span>
                </div>
                {filterEstadoKpiCompras.includes('RECEPCIONADAS') && (
                  <div className="mt-1.5 text-[10px] font-bold text-emerald-700 flex items-center justify-between">
                    <span>✓ Filtro activo en tabla</span>
                    <span className="underline">Clic para quitar</span>
                  </div>
                )}
              </button>

              {/* KPI 2: Materiales Sin Recepción (Sin códigos SE) */}
              <button
                type="button"
                onClick={() => {
                  setFilterEstadoKpiCompras(prev => prev.includes('SIN_RECEPCION') ? prev.filter(x => x !== 'SIN_RECEPCION') : [...prev, 'SIN_RECEPCION']);
                  setPageCompras(1);
                }}
                className={`text-left rounded-xl p-4 border transition-all cursor-pointer shadow-xs relative overflow-hidden ${
                  filterEstadoKpiCompras.includes('SIN_RECEPCION')
                    ? 'bg-amber-50 border-amber-500 ring-2 ring-amber-500/30'
                    : 'bg-white border-slate-200 hover:border-amber-300 hover:bg-amber-50/30'
                }`}
                title="Clic para filtrar solo MATERIALES SIN RECEPCIÓN (excluye códigos SE de servicios)"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-amber-600" />
                      Sin Recepción (Mat.)
                    </p>
                    <p className="text-2xl font-extrabold text-slate-900 mt-1 font-mono">
                      {(comprasKpis.sin_recep_count || 0).toLocaleString()}
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                    {((comprasKpis.recep_count || 0) + (comprasKpis.sin_recep_count || 0)) > 0
                      ? `${((comprasKpis.sin_recep_count / ((comprasKpis.recep_count || 0) + (comprasKpis.sin_recep_count || 0))) * 100).toFixed(1)}%`
                      : '0%'}
                  </span>
                </div>
                <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="text-slate-500 font-medium">
                    Con OC: <strong className="text-slate-800">{(comprasKpis.sin_recep_con_oc_count || 0).toLocaleString()}</strong> • Sin OC: <strong className="text-slate-800">{(comprasKpis.sin_recep_sin_oc_count || 0).toLocaleString()}</strong>
                  </span>
                  <span className="font-mono font-bold text-amber-700">{formatUSD(comprasKpis.sin_recep_total || 0)}</span>
                </div>
                {filterEstadoKpiCompras.includes('SIN_RECEPCION') && (
                  <div className="mt-1.5 text-[10px] font-bold text-amber-800 flex items-center justify-between">
                    <span>✓ Filtro activo en tabla</span>
                    <span className="underline">Clic para quitar</span>
                  </div>
                )}
              </button>

              {/* KPI 3: Servicios Ejecutados */}
              <button
                type="button"
                onClick={() => {
                  setFilterEstadoKpiCompras(prev => prev.includes('SERVICIOS_EJECUTADOS') ? prev.filter(x => x !== 'SERVICIOS_EJECUTADOS') : [...prev, 'SERVICIOS_EJECUTADOS']);
                  setPageCompras(1);
                }}
                className={`text-left rounded-xl p-4 border transition-all cursor-pointer shadow-xs relative overflow-hidden ${
                  filterEstadoKpiCompras.includes('SERVICIOS_EJECUTADOS')
                    ? 'bg-blue-50 border-blue-500 ring-2 ring-blue-500/30'
                    : 'bg-white border-slate-200 hover:border-blue-300 hover:bg-blue-50/30'
                }`}
                title="Clic para ver los SERVICIOS EJECUTADOS (con recepción registrada en SIP)"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-blue-700 flex items-center gap-1.5">
                      <Wrench className="w-3.5 h-3.5 text-blue-600" />
                      Servicios Ejecutados
                    </p>
                    <p className="text-2xl font-extrabold text-slate-900 mt-1 font-mono">
                      {(comprasKpis.serv_ejecutados_count || 0).toLocaleString()}
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                    {((comprasKpis.serv_ejecutados_count || 0) + (comprasKpis.serv_no_ejecutados_count || 0)) > 0
                      ? `${((comprasKpis.serv_ejecutados_count / ((comprasKpis.serv_ejecutados_count || 0) + (comprasKpis.serv_no_ejecutados_count || 0))) * 100).toFixed(1)}%`
                      : '0%'}
                  </span>
                </div>
                <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="text-slate-500 font-medium">Monto Ejecutado:</span>
                  <span className="font-mono font-bold text-blue-700">{formatUSD(comprasKpis.serv_ejecutados_total || 0)}</span>
                </div>
                {filterEstadoKpiCompras.includes('SERVICIOS_EJECUTADOS') && (
                  <div className="mt-1.5 text-[10px] font-bold text-blue-700 flex items-center justify-between">
                    <span>✓ Filtro activo en tabla</span>
                    <span className="underline">Clic para quitar</span>
                  </div>
                )}
              </button>

              {/* KPI 4: Servicios No Ejecutados */}
              <button
                type="button"
                onClick={() => {
                  setFilterEstadoKpiCompras(prev => prev.includes('SERVICIOS_NO_EJECUTADOS') ? prev.filter(x => x !== 'SERVICIOS_NO_EJECUTADOS') : [...prev, 'SERVICIOS_NO_EJECUTADOS']);
                  setPageCompras(1);
                }}
                className={`text-left rounded-xl p-4 border transition-all cursor-pointer shadow-xs relative overflow-hidden ${
                  filterEstadoKpiCompras.includes('SERVICIOS_NO_EJECUTADOS')
                    ? 'bg-rose-50 border-rose-500 ring-2 ring-rose-500/30'
                    : 'bg-white border-slate-200 hover:border-rose-300 hover:bg-rose-50/30'
                }`}
                title="Clic para ver los SERVICIOS NO EJECUTADOS (pendientes de recepción / ejecución)"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-rose-700 flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                      Servicios No Ejecutados
                    </p>
                    <p className="text-2xl font-extrabold text-slate-900 mt-1 font-mono">
                      {(comprasKpis.serv_no_ejecutados_count || 0).toLocaleString()}
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                    {((comprasKpis.serv_ejecutados_count || 0) + (comprasKpis.serv_no_ejecutados_count || 0)) > 0
                      ? `${((comprasKpis.serv_no_ejecutados_count / ((comprasKpis.serv_ejecutados_count || 0) + (comprasKpis.serv_no_ejecutados_count || 0))) * 100).toFixed(1)}%`
                      : '0%'}
                  </span>
                </div>
                <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="text-slate-500 font-medium">Monto Pendiente:</span>
                  <span className="font-mono font-bold text-rose-700">{formatUSD(comprasKpis.serv_no_ejecutados_total || 0)}</span>
                </div>
                {filterEstadoKpiCompras.includes('SERVICIOS_NO_EJECUTADOS') && (
                  <div className="mt-1.5 text-[10px] font-bold text-rose-700 flex items-center justify-between">
                    <span>✓ Filtro activo en tabla</span>
                    <span className="underline">Clic para quitar</span>
                  </div>
                )}
              </button>
            </div>

            {/* Banner de Filtros Activos (KPI / Cuenta Auxiliar) */}
            {(filterEstadoKpiCompras.length > 0 || filterCtaCompras.length > 0) && (
              <div className="bg-purple-50 border border-purple-200 rounded-xl px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs shadow-2xs">
                <div className="flex flex-wrap items-center gap-2 text-purple-950 font-semibold">
                  <Filter className="w-3.5 h-3.5 text-purple-600" />
                  <span>Filtros activos:</span>
                  {filterCtaCompras.map((ctaVal) => (
                    <span key={ctaVal} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-600 text-white font-mono text-[11px] font-bold">
                      Cuenta: {ctaVal === 'STOCK_ALMACEN' ? 'STOCK ALMACÉN (Reposición)' : ctaVal === 'SIN_ASIGNAR' ? 'SIN CUENTA EN SIP' : ctaVal}
                      <button
                        type="button"
                        onClick={() => {
                          setFilterCtaCompras(prev => prev.filter(x => x !== ctaVal));
                          setPageCompras(1);
                        }}
                        className="hover:text-purple-200 cursor-pointer ml-1"
                        title="Quitar filtro de cuenta"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  {filterEstadoKpiCompras.map((kpiVal) => (
                    <span key={kpiVal} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-800 text-white text-[11px] font-bold">
                      Estado: {kpiVal.replace(/_/g, ' ')}
                      <button
                        type="button"
                        onClick={() => {
                          setFilterEstadoKpiCompras(prev => prev.filter(x => x !== kpiVal));
                          setPageCompras(1);
                        }}
                        className="hover:text-slate-300 cursor-pointer ml-1"
                        title="Quitar filtro de estado KPI"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  <span className="text-slate-600 ml-1">({totalComprasCount.toLocaleString()} registros • {formatUSD(totalComprasUSD)})</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setFilterCtaCompras([]);
                    setFilterClasifCompras([]);
                    setFilterEstadoKpiCompras([]);
                    setPageCompras(1);
                  }}
                  className="text-xs font-bold text-purple-700 hover:text-red-600 hover:underline cursor-pointer"
                >
                  Mostrar todos
                </button>
              </div>
            )}

            {/* DESGLOSE POR CUENTA AUXILIAR (RECEPCIONES Y SERVICIOS) */}
            <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
              <div className="px-4 py-3 bg-slate-50/80 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowComprasDesgloseCta(prev => !prev)}
                  className="flex items-center gap-2 text-left cursor-pointer group"
                >
                  <Layers className="w-4 h-4 text-purple-600" />
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                      Desglose por Cuenta Auxiliar ({comprasCuentasDesglose.length} cuentas)
                      {showComprasDesgloseCta ? <ChevronUp className="w-3.5 h-3.5 text-slate-500" /> : <ChevronDown className="w-3.5 h-3.5 text-slate-500" />}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Haz clic en cualquier Cuenta Auxiliar para filtrar las tarjetas KPI y la tabla de detalle por esa cuenta
                    </p>
                  </div>
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  {showComprasDesgloseCta && (
                    <div className="relative">
                      <Search className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        placeholder="Buscar cuenta o proyecto..."
                        value={searchDesgloseCta}
                        onChange={(e) => setSearchDesgloseCta(e.target.value)}
                        className="bg-white border border-slate-300 rounded-lg pl-7 pr-2.5 py-1 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-purple-500 w-48"
                      />
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={handleExportDesgloseCtaComprasExcel}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 transition-colors cursor-pointer"
                    title="Descargar tabla de desglose por Cuenta Auxiliar en Excel"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    Exportar Desglose
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowComprasDesgloseCta(prev => !prev)}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 transition-colors cursor-pointer"
                  >
                    {showComprasDesgloseCta ? 'Ocultar' : 'Ver Desglose'}
                  </button>
                </div>
              </div>

              {showComprasDesgloseCta && (
                <div className="max-h-[320px] overflow-auto">
                  <table className="w-full text-left text-xs whitespace-nowrap">
                    <thead className="bg-slate-100 text-slate-700 uppercase font-semibold border-b border-slate-200 text-[10px] tracking-wider sticky top-0 z-10">
                      <tr>
                        <th className="py-2 px-3 border-r border-slate-200">Cuenta Auxiliar</th>
                        <th className="py-2 px-3 border-r border-slate-200 min-w-[200px]">Descripción / Clasificación</th>
                        <th className="py-2 px-3 border-r border-slate-200 text-right">Total Solicitudes</th>
                        <th className="py-2 px-3 border-r border-slate-200 text-right bg-emerald-50/70 text-emerald-900">Mat. Recepcionados</th>
                        <th className="py-2 px-3 border-r border-slate-200 text-right bg-amber-50/70 text-amber-900">Mat. Sin Recepción</th>
                        <th className="py-2 px-3 border-r border-slate-200 text-right bg-blue-50/70 text-blue-900">Serv. Ejecutados</th>
                        <th className="py-2 px-3 border-r border-slate-200 text-right bg-rose-50/70 text-rose-900">Serv. No Ejecutados</th>
                        <th className="py-2 px-3 text-center min-w-[110px]">% Avance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-[11px]">
                      {comprasCuentasDesglose
                        .filter((r) => {
                          const q = searchDesgloseCta.trim().toLowerCase();
                          if (!q) return true;
                          return (
                            r.cuenta_aux.toLowerCase().includes(q) ||
                            (r.descripcion_cuenta || '').toLowerCase().includes(q) ||
                            (r.tipo_costo || '').toLowerCase().includes(q)
                          );
                        })
                        .map((row) => {
                          const isSelected = filterCtaCompras.includes(row.cuenta_aux);
                          const pctRec = row.total_count > 0 ? Math.round((((row.recep_count || 0) + (row.serv_ejecutados_count || 0)) / row.total_count) * 100) : 0;
                          return (
                            <tr
                              key={row.cuenta_aux}
                              onClick={() => {
                                setFilterCtaCompras(prev =>
                                  prev.includes(row.cuenta_aux)
                                    ? prev.filter(x => x !== row.cuenta_aux)
                                    : [...prev, row.cuenta_aux]
                                );
                                setPageCompras(1);
                              }}
                              className={`cursor-pointer transition-colors ${
                                isSelected
                                  ? 'bg-purple-100/80 hover:bg-purple-100 font-semibold'
                                  : 'hover:bg-blue-50/50'
                              }`}
                              title="Clic para filtrar KPIs y tabla por esta Cuenta Auxiliar"
                            >
                              <td className="py-2 px-3 border-r border-slate-100 font-mono font-bold">
                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] ${
                                  isSelected
                                    ? 'bg-purple-600 text-white border-purple-700'
                                    : row.cuenta_aux === 'STOCK_ALMACEN'
                                    ? 'bg-sky-50 text-sky-800 border-sky-200'
                                    : row.cuenta_aux === 'SIN_ASIGNAR'
                                    ? 'bg-slate-100 text-slate-600 border-slate-300'
                                    : 'bg-purple-50 text-purple-800 border-purple-200'
                                }`}>
                                  {row.cuenta_aux === 'STOCK_ALMACEN' ? 'STOCK ALMACÉN' : row.cuenta_aux === 'SIN_ASIGNAR' ? 'SIN CUENTA EN SIP' : row.cuenta_aux}
                                </span>
                              </td>
                              <td className="py-2 px-3 border-r border-slate-100 max-w-[280px] truncate" title={row.descripcion_cuenta || row.tipo_costo}>
                                <span className="text-slate-800 font-medium">{row.descripcion_cuenta || 'Sin descripción'}</span>
                                <span className="ml-1.5 text-[10px] px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 border border-slate-200">
                                  {row.tipo_costo || 'Otros'}
                                </span>
                              </td>
                              <td className="py-2 px-3 border-r border-slate-100 text-right font-mono">
                                <div className="font-bold text-slate-900">{row.total_count.toLocaleString()} ítems</div>
                                <div className="text-[10px] text-slate-500">{formatUSD(row.total_usd || 0)}</div>
                              </td>
                              <td className="py-2 px-3 border-r border-slate-100 text-right font-mono bg-emerald-50/20">
                                <div className="font-bold text-emerald-700">{(row.recep_count || 0).toLocaleString()}</div>
                                <div className="text-[10px] text-emerald-600">{formatUSD(row.recep_total || 0)}</div>
                              </td>
                              <td className="py-2 px-3 border-r border-slate-100 text-right font-mono bg-amber-50/20">
                                <div className="font-bold text-amber-700">{(row.sin_recep_count || 0).toLocaleString()}</div>
                                <div className="text-[10px] text-amber-600">{formatUSD(row.sin_recep_total || 0)}</div>
                              </td>
                              <td className="py-2 px-3 border-r border-slate-100 text-right font-mono bg-blue-50/20">
                                <div className="font-bold text-blue-700">{(row.serv_ejecutados_count || 0).toLocaleString()}</div>
                                <div className="text-[10px] text-blue-600">{formatUSD(row.serv_ejecutados_total || 0)}</div>
                              </td>
                              <td className="py-2 px-3 border-r border-slate-100 text-right font-mono bg-rose-50/20">
                                <div className="font-bold text-rose-700">{(row.serv_no_ejecutados_count || 0).toLocaleString()}</div>
                                <div className="text-[10px] text-rose-600">{formatUSD(row.serv_no_ejecutados_total || 0)}</div>
                              </td>
                              <td className="py-2 px-3">
                                <div className="flex items-center gap-1.5">
                                  <div className="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden min-w-[55px]">
                                    <div
                                      className="h-full bg-emerald-500 rounded-full transition-all"
                                      style={{ width: `${pctRec}%` }}
                                    />
                                  </div>
                                  <span className="font-mono font-bold text-[10px] text-slate-700 w-8 text-right">{pctRec}%</span>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Barra de Filtros de Estatus / Administración / Condición de Pago y Ordenamiento en Compras */}
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3 shadow-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-slate-700 flex items-center gap-1.5 uppercase text-[11px] tracking-wider mr-1">
                  <Filter className="w-3.5 h-3.5 text-blue-600" />
                  Filtrar:
                </span>

                {/* Filtro Estatus SC (Múltiple, sin ANULADO) */}
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-slate-500 font-semibold">Estatus SC:</span>
                  <MultiSelectDropdown
                    allLabel="Todos"
                    title="Estatus SC"
                    accentColor="blue"
                    selected={filterEstatusSCCompras}
                    onChange={(next) => {
                      setFilterEstatusSCCompras(next);
                      setPageCompras(1);
                    }}
                    options={[
                      { value: 'APROBADO', label: 'APROBADO' },
                      { value: 'FINALIZADO', label: 'FINALIZADO' },
                      { value: 'SIN_ESTATUS', label: 'Sin Estatus SC' },
                    ]}
                  />
                </div>

                {/* Filtro Estatus OC (Múltiple) */}
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-slate-500 font-semibold">Estatus OC:</span>
                  <MultiSelectDropdown
                    allLabel="Todos"
                    title="Estatus OC"
                    accentColor="emerald"
                    selected={filterEstatusOCCompras}
                    onChange={(next) => {
                      setFilterEstatusOCCompras(next);
                      setPageCompras(1);
                    }}
                    options={[
                      { value: 'RECEPCIONADA', label: 'RECEPCIONADA' },
                      { value: 'APROBADO', label: 'APROBADO' },
                      { value: 'POR APROBAR LA ORDEN', label: 'POR APROBAR LA ORDEN' },
                      { value: 'NO RECEPCIONADO', label: 'NO RECEPCIONADO' },
                      { value: 'RECEPCION PARCIAL', label: 'RECEPCION PARCIAL' },
                      { value: 'CONFORMADA', label: 'CONFORMADA' },
                      { value: 'FINALIZADO', label: 'FINALIZADO' },
                      { value: 'NO FINALIZADO', label: 'NO FINALIZADO' },
                      { value: 'SIN_ESTATUS', label: 'Sin Estatus OC' },
                    ]}
                  />
                </div>

                {/* Filtro Administración (Múltiple) */}
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-slate-500 font-semibold">Administración:</span>
                  <MultiSelectDropdown
                    allLabel="Todos"
                    title="Administración"
                    accentColor="indigo"
                    selected={filterAdminCompras}
                    onChange={(next) => {
                      setFilterAdminCompras(next);
                      setPageCompras(1);
                    }}
                    options={[
                      { value: 'RECIBIDA', label: 'Recibida (con fecha)' },
                      { value: 'NO HA LLEGADO', label: 'No ha llegado' },
                      { value: 'POR DECIDIR', label: 'Por decidir' },
                      { value: 'NO ACEPTADA', label: 'No aceptada' },
                      { value: 'SIN_REGISTRO', label: 'Sin registro' },
                    ]}
                  />
                </div>

                {/* Filtro Condición de Pago (Múltiple) */}
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-slate-500 font-semibold">Condición Pago:</span>
                  <MultiSelectDropdown
                    allLabel="Todas"
                    title="Condición de Pago"
                    accentColor="amber"
                    selected={filterCondicionCompras}
                    onChange={(next) => {
                      setFilterCondicionCompras(next);
                      setPageCompras(1);
                    }}
                    options={[
                      { value: 'CONTADO', label: 'CONTADO' },
                      { value: 'CREDITO', label: 'CREDITO' },
                      { value: 'SIN_CONDICION', label: 'Sin condición' },
                    ]}
                  />
                </div>

                {(filterEstatusSCCompras.length > 0 || filterEstatusOCCompras.length > 0 || filterAdminCompras.length > 0 || filterCondicionCompras.length > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      setFilterEstatusSCCompras([]);
                      setFilterEstatusOCCompras([]);
                      setFilterAdminCompras([]);
                      setFilterCondicionCompras([]);
                      setPageCompras(1);
                    }}
                    className="px-2.5 py-1 rounded-lg text-xs font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition-colors cursor-pointer flex items-center gap-1"
                    title="Limpiar filtros de estatus, administración y condición de pago"
                  >
                    <X className="w-3 h-3" />
                    Limpiar
                  </button>
                )}
              </div>

              {/* Selector detallado de columna y alternar dirección */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-slate-700 flex items-center gap-1 uppercase text-[11px] tracking-wider">
                  <ArrowUpDown className="w-3.5 h-3.5 text-blue-600" />
                  Ordenar:
                </span>
                <select
                  value={sortComprasBy}
                  onChange={(e) => {
                    setSortComprasBy(e.target.value);
                    setPageCompras(1);
                  }}
                  className="bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1 text-xs text-slate-800 font-medium focus:outline-none focus:border-blue-500"
                >
                  <option value="total_usd">Total US$ (Monto línea)</option>
                  <option value="monto_orden">Monto de la Orden (OC)</option>
                  <option value="pagos_realizados">Pagos Realizados (OC)</option>
                  <option value="anticipo_porcentaje">% Anticipo</option>
                  <option value="fecha">Fecha General</option>
                  <option value="fecha_oc">Fecha OC</option>
                  <option value="fecha_solicitud">Fecha Solicitud</option>
                  <option value="fecha_recepcion">Fecha Recepción</option>
                  <option value="administracion">Administración</option>
                  <option value="condicion">Condición de Pago</option>
                  <option value="precio_unitario">Precio Unitario ($)</option>
                  <option value="cantidad_oc">Cantidad OC</option>
                  <option value="cantidad_solicitada">Cantidad SC</option>
                  <option value="sc">Nro-SC</option>
                  <option value="oc">Nro-OC</option>
                  <option value="recepcion">Recepción</option>
                  <option value="proveedor">Proveedor</option>
                  <option value="comprador">Comprador</option>
                  <option value="solicitante">Solicitante</option>
                  <option value="descripcion">Descripción</option>
                  <option value="categoria">Categoría</option>
                  <option value="cuenta_aux">Cuenta Auxiliar</option>
                </select>

                <button
                  type="button"
                  onClick={() => {
                    setSortComprasOrder(prev => prev === 'desc' ? 'asc' : 'desc');
                    setPageCompras(1);
                  }}
                  className="px-3 py-1 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
                  title="Alternar entre orden ascendente o descendente"
                >
                  <span>{sortComprasOrder === 'desc' ? '▼ Mayor a menor' : '▲ Menor a mayor'}</span>
                </button>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs whitespace-nowrap">
                  <thead className="bg-slate-100 text-slate-700 uppercase font-semibold border-b border-slate-200 text-[10px] tracking-wider select-none">
                    <tr>
                      <th onClick={() => handleSortCompras('almacen')} className="py-2.5 px-3 border-r border-slate-200 text-center cursor-pointer hover:bg-slate-200 transition-colors">
                        Almacén {sortComprasBy === 'almacen' && (sortComprasOrder === 'desc' ? '▼' : '▲')}
                      </th>
                      <th onClick={() => handleSortCompras('sc')} className="py-2.5 px-3 border-r border-slate-200 cursor-pointer hover:bg-slate-200 transition-colors">
                        Nro-SC {sortComprasBy === 'sc' && (sortComprasOrder === 'desc' ? '▼' : '▲')}
                      </th>
                      <th onClick={() => handleSortCompras('fecha_solicitud')} className="py-2.5 px-3 border-r border-slate-200 cursor-pointer hover:bg-slate-200 transition-colors">
                        Fecha Sol. {sortComprasBy === 'fecha_solicitud' && (sortComprasOrder === 'desc' ? '▼' : '▲')}
                      </th>
                      <th onClick={() => handleSortCompras('estatus_sc')} className="py-2.5 px-3 border-r border-slate-200 text-center cursor-pointer hover:bg-slate-200 transition-colors">
                        Estatus SC {sortComprasBy === 'estatus_sc' && (sortComprasOrder === 'desc' ? '▼' : '▲')}
                      </th>
                      <th onClick={() => handleSortCompras('oc')} className="py-2.5 px-3 border-r border-slate-200 cursor-pointer hover:bg-slate-200 transition-colors">
                        Nro-OC {sortComprasBy === 'oc' && (sortComprasOrder === 'desc' ? '▼' : '▲')}
                      </th>
                      <th onClick={() => handleSortCompras('fecha_oc')} className="py-2.5 px-3 border-r border-slate-200 cursor-pointer hover:bg-slate-200 transition-colors">
                        Fecha OC {sortComprasBy === 'fecha_oc' && (sortComprasOrder === 'desc' ? '▼' : '▲')}
                      </th>
                      <th onClick={() => handleSortCompras('estatus_oc')} className="py-2.5 px-3 border-r border-slate-200 text-center cursor-pointer hover:bg-slate-200 transition-colors">
                        Estatus OC {sortComprasBy === 'estatus_oc' && (sortComprasOrder === 'desc' ? '▼' : '▲')}
                      </th>
                      <th onClick={() => handleSortCompras('recepcion')} className="py-2.5 px-3 border-r border-slate-200 bg-blue-50/70 text-blue-900 font-bold text-center cursor-pointer hover:bg-blue-100 transition-colors" title="Número de Recepción SIP">
                        Recepción {sortComprasBy === 'recepcion' && (sortComprasOrder === 'desc' ? '▼' : '▲')}
                      </th>
                      <th onClick={() => handleSortCompras('fecha_recepcion')} className="py-2.5 px-3 border-r border-slate-200 cursor-pointer hover:bg-slate-200 transition-colors">
                        Fecha Rec. {sortComprasBy === 'fecha_recepcion' && (sortComprasOrder === 'desc' ? '▼' : '▲')}
                      </th>
                      <th onClick={() => handleSortCompras('administracion')} className="py-2.5 px-3 border-r border-slate-200 min-w-[140px] cursor-pointer hover:bg-slate-200 transition-colors" title="Estado / Fecha en Administración">
                        Administración {sortComprasBy === 'administracion' && (sortComprasOrder === 'desc' ? '▼' : '▲')}
                      </th>
                      <th onClick={() => handleSortCompras('condicion')} className="py-2.5 px-3 border-r border-slate-200 min-w-[130px] cursor-pointer hover:bg-slate-200 transition-colors" title="Condición de Pago SIP (clic en celda para editar)">
                        Condición de Pago ✎ {sortComprasBy === 'condicion' && (sortComprasOrder === 'desc' ? '▼' : '▲')}
                      </th>
                      <th onClick={() => handleSortCompras('codigo')} className="py-2.5 px-3 border-r border-slate-200 cursor-pointer hover:bg-slate-200 transition-colors">
                        Código {sortComprasBy === 'codigo' && (sortComprasOrder === 'desc' ? '▼' : '▲')}
                      </th>
                      <th onClick={() => handleSortCompras('descripcion')} className="py-2.5 px-3 border-r border-slate-200 min-w-[220px] cursor-pointer hover:bg-slate-200 transition-colors">
                        Descripción {sortComprasBy === 'descripcion' && (sortComprasOrder === 'desc' ? '▼' : '▲')}
                      </th>
                      <th onClick={() => handleSortCompras('categoria')} className="py-2.5 px-3 border-r border-slate-200 min-w-[140px] cursor-pointer hover:bg-slate-200 transition-colors">
                        Categoría {sortComprasBy === 'categoria' && (sortComprasOrder === 'desc' ? '▼' : '▲')}
                      </th>
                      <th onClick={() => handleSortCompras('cantidad_solicitada')} className="py-2.5 px-3 border-r border-slate-200 text-right cursor-pointer hover:bg-slate-200 transition-colors">
                        Cant. SC {sortComprasBy === 'cantidad_solicitada' && (sortComprasOrder === 'desc' ? '▼' : '▲')}
                      </th>
                      <th onClick={() => handleSortCompras('cantidad_oc')} className="py-2.5 px-3 border-r border-slate-200 text-right cursor-pointer hover:bg-slate-200 transition-colors">
                        Cant. OC {sortComprasBy === 'cantidad_oc' && (sortComprasOrder === 'desc' ? '▼' : '▲')}
                      </th>
                      <th onClick={() => handleSortCompras('cantidad_recibida')} className="py-2.5 px-3 border-r border-slate-200 text-right cursor-pointer hover:bg-slate-200 transition-colors">
                        Cant. Rec. {sortComprasBy === 'cantidad_recibida' && (sortComprasOrder === 'desc' ? '▼' : '▲')}
                      </th>
                      <th onClick={() => handleSortCompras('cantidad_pendiente')} className="py-2.5 px-3 border-r border-slate-200 text-right cursor-pointer hover:bg-slate-200 transition-colors">
                        Cant. Pend. {sortComprasBy === 'cantidad_pendiente' && (sortComprasOrder === 'desc' ? '▼' : '▲')}
                      </th>
                      <th className="py-2.5 px-3 border-r border-slate-200 text-center">Und</th>
                      <th onClick={() => handleSortCompras('cuenta_aux')} className="py-2.5 px-3 border-r border-slate-200 bg-purple-50 text-purple-900 cursor-pointer hover:bg-purple-100 transition-colors" title="Haz clic en cualquier cuenta para corregir e imputar directamente">
                        Cuenta Auxiliar ✎ {sortComprasBy === 'cuenta_aux' && (sortComprasOrder === 'desc' ? '▼' : '▲')}
                      </th>
                      <th onClick={() => handleSortCompras('solicitante')} className="py-2.5 px-3 border-r border-slate-200 min-w-[140px] cursor-pointer hover:bg-slate-200 transition-colors">
                        Solicitado por {sortComprasBy === 'solicitante' && (sortComprasOrder === 'desc' ? '▼' : '▲')}
                      </th>
                      <th onClick={() => handleSortCompras('comprador')} className="py-2.5 px-3 border-r border-slate-200 min-w-[130px] cursor-pointer hover:bg-slate-200 transition-colors">
                        Comprador {sortComprasBy === 'comprador' && (sortComprasOrder === 'desc' ? '▼' : '▲')}
                      </th>
                      <th onClick={() => handleSortCompras('proveedor')} className="py-2.5 px-3 border-r border-slate-200 min-w-[180px] cursor-pointer hover:bg-slate-200 transition-colors">
                        Proveedor {sortComprasBy === 'proveedor' && (sortComprasOrder === 'desc' ? '▼' : '▲')}
                      </th>
                      <th onClick={() => handleSortCompras('precio_unitario')} className="py-2.5 px-3 border-r border-slate-200 text-right cursor-pointer hover:bg-slate-200 transition-colors">
                        Precio $ {sortComprasBy === 'precio_unitario' && (sortComprasOrder === 'desc' ? '▼' : '▲')}
                      </th>
                      <th onClick={() => handleSortCompras('total_usd')} className="py-2.5 px-3 border-r border-slate-200 text-right font-bold text-slate-900 bg-emerald-50 hover:bg-emerald-100 cursor-pointer transition-colors shadow-2xs select-none" title="Monto individual de esta línea (SC/renglón). Clic para ordenar">
                        Total US$ {sortComprasBy === 'total_usd' ? (sortComprasOrder === 'desc' ? '▼ (Mayor a menor)' : '▲ (Menor a mayor)') : '↕'}
                      </th>
                      <th onClick={() => handleSortCompras('monto_orden')} className="py-2.5 px-3 border-r border-slate-200 text-right cursor-pointer hover:bg-slate-200 transition-colors" title="Monto total de toda la Orden de Compra (se repite en cada SC perteneciente a la misma OC)">
                        Monto Orden {sortComprasBy === 'monto_orden' && (sortComprasOrder === 'desc' ? '▼' : '▲')}
                      </th>
                      <th onClick={() => handleSortCompras('pagos_realizados')} className="py-2.5 px-3 border-r border-slate-200 text-right cursor-pointer hover:bg-slate-200 transition-colors" title="Total pagado hasta la fecha sobre toda la Orden de Compra">
                        Pagos Realizados {sortComprasBy === 'pagos_realizados' && (sortComprasOrder === 'desc' ? '▼' : '▲')}
                      </th>
                      <th onClick={() => handleSortCompras('anticipo_porcentaje')} className="py-2.5 px-3 border-r border-slate-200 text-right cursor-pointer hover:bg-slate-200 transition-colors" title="Porcentaje de anticipo (clic en celda para editar)">
                        % Anticipo ✎ {sortComprasBy === 'anticipo_porcentaje' && (sortComprasOrder === 'desc' ? '▼' : '▲')}
                      </th>
                      <th onClick={() => handleSortCompras('motivo')} className="py-2.5 px-3 min-w-[280px] max-w-[450px] bg-amber-50/50 text-amber-950 font-bold cursor-pointer hover:bg-amber-100 transition-colors">
                        Motivo {sortComprasBy === 'motivo' && (sortComprasOrder === 'desc' ? '▼' : '▲')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-[11px] font-sans">
                    {isLoadingCompras && compras.length === 0 ? (
                      <tr>
                        <td colSpan={29} className="py-12 text-center text-slate-400">
                          <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-600" />
                          Cargando Solicitud contra Compras SIP...
                        </td>
                      </tr>
                    ) : compras.length === 0 ? (
                      <tr>
                        <td colSpan={29} className="py-12 text-center text-slate-400 italic">
                          No se encontraron compras ni servicios con los filtros seleccionados.
                        </td>
                      </tr>
                    ) : (
                      compras.map((c) => (
                        <tr key={c.id} className="hover:bg-blue-50/40 transition-colors">
                          {/* 1. Almacén */}
                          <td className="py-2 px-3 text-slate-600 font-mono text-center border-r border-slate-100">
                            {c.almacen || '-'}
                          </td>

                          {/* 2. Nro-SC */}
                          <td className="py-2 px-3 font-mono font-bold text-blue-600 border-r border-slate-100">
                            {c.solicitudCompra || '-'}
                          </td>

                          {/* 3. Fecha Solicitud */}
                          <td className="py-2 px-3 text-slate-600 font-mono text-[11px] border-r border-slate-100">
                            {c.fechaSolicitud || '-'}
                          </td>

                          {/* 4. Estatus SC */}
                          <td className="py-2 px-3 border-r border-slate-100 text-center">
                            {c.estatusSC ? (
                              <span className="inline-block px-1.5 py-0.5 rounded text-[9.5px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                                {c.estatusSC}
                              </span>
                            ) : '-'}
                          </td>

                          {/* 5. Nro-OC */}
                          <td className="py-2 px-3 font-mono font-bold text-slate-800 border-r border-slate-100">
                            {c.ordenCompra || '-'}
                          </td>

                          {/* 6. Fecha OC */}
                          <td className="py-2 px-3 text-slate-600 font-mono text-[11px] border-r border-slate-100">
                            {c.fechaOC || '-'}
                          </td>

                          {/* 7. Estatus OC */}
                          <td className="py-2 px-3 border-r border-slate-100 text-center">
                            {c.estatusOC ? (
                              <span className={`inline-block px-1.5 py-0.5 rounded text-[9.5px] font-semibold border ${
                                c.estatusOC.includes('APROB') || c.estatusOC.includes('RECEP') || c.estatusOC.includes('FINALIZ') || c.estatusOC.includes('CONFORM')
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                  : c.estatusOC.includes('POR APROBAR')
                                  ? 'bg-amber-100 text-amber-800 border-amber-300'
                                  : 'bg-slate-100 text-slate-700 border-slate-200'
                              }`}>
                                {c.estatusOC}
                              </span>
                            ) : '-'}
                          </td>

                          {/* 8. Recepción */}
                          <td className="py-2 px-3 font-mono font-bold text-slate-800 border-r border-slate-100 text-center">
                            <button
                              type="button"
                              onClick={() => openRecepcionEditModal(c)}
                              className={`group inline-flex items-center gap-1 px-2 py-0.5 rounded-md border transition-all text-[10.5px] font-bold cursor-pointer ${
                                c.recepcion && c.recepcion.trim() && c.recepcion !== '-' && c.recepcion !== 'N/A' && c.recepcion !== 'null'
                                  ? c.recepcionManual || c.recepcion.trim().toUpperCase() === 'RECEPCIONADA'
                                    ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300'
                                    : 'bg-slate-100 hover:bg-blue-50 text-slate-800 border-slate-200 hover:border-blue-300'
                                  : 'bg-amber-50/70 hover:bg-emerald-50 text-amber-800 hover:text-emerald-800 border-amber-200 hover:border-emerald-300 font-semibold'
                              }`}
                              title="Clic para registrar o editar Recepción Manual y Fecha"
                            >
                              <span>
                                {c.recepcion && c.recepcion.trim() && c.recepcion !== '-' && c.recepcion !== 'N/A' && c.recepcion !== 'null'
                                  ? c.recepcion.trim()
                                  : '+ Recepcionar'}
                              </span>
                              <Edit3 className="w-3 h-3 opacity-60 group-hover:opacity-100 transition-opacity" />
                            </button>
                          </td>

                          {/* 9. Fecha Recepción */}
                          <td className="py-2 px-3 text-slate-600 font-mono text-[11px] border-r border-slate-100">
                            <button
                              type="button"
                              onClick={() => openRecepcionEditModal(c)}
                              className="hover:text-emerald-700 hover:underline cursor-pointer text-left"
                              title="Clic para editar Fecha de Recepción"
                            >
                              {c.fechaRecepcion && c.fechaRecepcion !== '-' ? c.fechaRecepcion : <span className="text-slate-300">—</span>}
                            </button>
                          </td>

                          {/* 9b. Administración */}
                          <td className="py-2 px-3 text-slate-700 text-[11px] border-r border-slate-100 whitespace-nowrap">
                            {c.administracion && c.administracion.trim() && c.administracion !== '-' && c.administracion !== 'null' ? (
                              <span className="inline-block px-1.5 py-0.5 rounded text-[10px] bg-indigo-50 text-indigo-800 border border-indigo-200 font-medium">
                                {c.administracion.trim()}
                              </span>
                            ) : '-'}
                          </td>

                          {/* 9c. Condición de Pago */}
                          <td className="py-2 px-3 text-slate-700 text-[11px] border-r border-slate-100 whitespace-nowrap font-medium">
                            <button
                              type="button"
                              onClick={() => openPagoEditModal(c)}
                              className="group inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 text-slate-800 hover:text-blue-900 transition-all text-[10.5px] font-semibold cursor-pointer"
                              title="Clic para editar Condición de Pago y % Anticipo"
                            >
                              <span>{c.condicion && c.condicion.trim() && c.condicion !== '-' && c.condicion !== 'null' ? c.condicion.trim() : 'Sin condición'}</span>
                              <Edit3 className="w-3 h-3 text-slate-400 group-hover:text-blue-600 transition-colors" />
                            </button>
                          </td>

                          {/* 10. Código */}
                          <td className="py-2 px-3 font-mono text-slate-600 border-r border-slate-100">
                            {c.codigo || '-'}
                          </td>

                          {/* 11. Descripción */}
                          <td className="py-2 px-3 text-slate-800 border-r border-slate-100 font-sans min-w-[220px] whitespace-normal break-words leading-snug" title={c.descripcion}>
                            {c.descripcion}
                          </td>

                          {/* 12. Categoría */}
                          <td className="py-2 px-3 border-r border-slate-100 font-sans min-w-[140px] text-slate-700">
                            {c.categoria || (c.tipo === 'Servicios' ? 'SERVICIOS' : 'Materiales Directos')}
                          </td>

                          {/* 13. Cantidad SC */}
                          <td className="py-2 px-3 text-right font-mono text-slate-700 border-r border-slate-100">
                            {formatNumber(c.cantidadSolicitada ?? 0)}
                          </td>

                          {/* 14. Cantidad OC */}
                          <td className="py-2 px-3 text-right font-mono text-slate-800 font-semibold border-r border-slate-100">
                            {formatNumber(c.cantidadOC ?? 0)}
                          </td>

                          {/* 15. Cantidad Recibida */}
                          <td className="py-2 px-3 text-right font-mono text-slate-700 border-r border-slate-100">
                            {formatNumber(c.cantidadRecepcionada ?? 0)}
                          </td>

                          {/* 16. Cantidad Pendiente */}
                          <td className="py-2 px-3 text-right font-mono text-slate-700 border-r border-slate-100">
                            {formatNumber(c.cantidadPendiente ?? Math.max(0, (c.cantidadOC || c.cantidadSolicitada || 0) - (c.cantidadRecepcionada || 0)))}
                          </td>

                          {/* 17. Unidad */}
                          <td className="py-2 px-3 text-slate-500 font-mono text-center text-[10.5px] border-r border-slate-100">
                            {c.unidad || 'UND'}
                          </td>

                          {/* 18. Cuenta Auxiliar */}
                          <td className="py-2 px-3 border-r border-slate-100">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <button
                                onClick={() => handleOpenCorreccionFromItem(c, 'compras')}
                                className="group inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-50 hover:bg-purple-100 border border-purple-200 hover:border-purple-300 text-purple-800 hover:text-purple-900 transition-all font-mono font-bold text-xs cursor-pointer shadow-2xs"
                                title="Clic para corregir / re-imputar esta cuenta auxiliar"
                              >
                                <span>{c.cuentaAuxiliar || 'S/A'}</span>
                                <Edit3 className="w-3 h-3 text-purple-400 group-hover:text-purple-700 transition-colors" />
                              </button>
                              {c.esReclasificado && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] bg-emerald-100 text-emerald-800 font-bold border border-emerald-300" title="Reclasificado">
                                  ✓ Corregido
                                </span>
                              )}
                            </div>
                          </td>

                          {/* 19. Solicitado por */}
                          <td className="py-2 px-3 text-slate-700 min-w-[140px] whitespace-normal break-words leading-snug border-r border-slate-100" title={c.solicitante}>
                            {c.solicitante || '-'}
                          </td>

                          {/* 20. Comprador */}
                          <td className="py-2 px-3 text-slate-700 min-w-[130px] whitespace-normal break-words leading-snug border-r border-slate-100" title={c.comprador}>
                            {c.comprador || '-'}
                          </td>

                          {/* 21. Proveedor */}
                          <td className="py-2 px-3 text-slate-700 min-w-[180px] whitespace-normal break-words leading-snug border-r border-slate-100" title={c.proveedor}>
                            {c.proveedor || '-'}
                          </td>

                          {/* 23. Precio $ */}
                          <td className="py-2 px-3 text-right font-mono text-slate-700 border-r border-slate-100">
                            {formatUSD(c.precioUnitario)}
                          </td>

                          {/* 24. Total US$ */}
                          <td className="py-2 px-3 text-right font-mono font-bold text-slate-900 bg-slate-50/50 border-r border-slate-100">
                            <span className={c.totalUSD > 0 ? 'text-emerald-600 font-bold' : 'text-slate-400'}>
                              {formatUSD(c.totalUSD)}
                            </span>
                          </td>

                          {/* 24b. Monto de la Orden (OC completa) */}
                          <td
                            className="py-2 px-3 text-right font-mono text-slate-700 border-r border-slate-100"
                            title={c.montoOrden ? `${c.monedaOrden || 'USD'} · Total completo de la OC (suma de renglones sin impuesto)` : 'Sin OC o monto'}
                          >
                            {c.montoOrden && c.montoOrden > 0 ? (
                              <span>
                                {c.monedaOrden && c.monedaOrden !== 'USD' ? `${c.monedaOrden} ${formatNumber(c.montoOrden)}` : formatUSD(c.montoOrden)}
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>

                          {/* 24c. Pagos Realizados */}
                          <td
                            className="py-2 px-3 text-right font-mono text-slate-700 border-r border-slate-100"
                            title={c.pagosRealizados && c.pagosRealizados > 0 ? `${c.cantidadPagos || 0} pago(s) · ${c.monedaOrden || 'USD'}` : 'Sin pagos registrados'}
                          >
                            {c.pagosRealizados && c.pagosRealizados > 0 ? (
                              <span className="text-blue-700 font-semibold">
                                {c.monedaOrden && c.monedaOrden !== 'USD' ? `${c.monedaOrden} ${formatNumber(c.pagosRealizados)}` : formatUSD(c.pagosRealizados)}
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>

                          {/* 24d. % de Anticipo */}
                          <td className="py-2 px-3 text-right font-mono text-slate-700 border-r border-slate-100">
                            <button
                              type="button"
                              onClick={() => openPagoEditModal(c)}
                              className={`group inline-flex items-center gap-1 px-2 py-0.5 rounded-md border transition-all text-[10.5px] font-semibold cursor-pointer ${
                                c.anticipoPorcentaje !== null && c.anticipoPorcentaje !== undefined
                                  ? 'bg-sky-50 hover:bg-sky-100 text-sky-800 border-sky-200 hover:border-sky-300'
                                  : 'bg-slate-50 hover:bg-sky-50 text-slate-400 hover:text-sky-700 border-slate-200 hover:border-sky-200'
                              }`}
                              title="Clic para editar % de Anticipo y Condición de Pago"
                            >
                              <span>
                                {c.anticipoPorcentaje !== null && c.anticipoPorcentaje !== undefined
                                  ? `${c.anticipoPorcentaje}%`
                                  : '—'}
                              </span>
                              <Edit3 className="w-3 h-3 opacity-60 group-hover:opacity-100 transition-opacity" />
                            </button>
                          </td>

                          {/* 25. Motivo */}
                          <td className="py-2 px-3 text-slate-800 bg-amber-50/20 min-w-[280px] max-w-[450px] whitespace-normal break-words leading-relaxed text-[12px] font-medium" title={c.motivo || 'Sin motivo'}>
                            {c.motivo || <span className="text-slate-400 italic">Sin motivo registrado</span>}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Paginación y Totales Compras */}
              <div className="p-3 bg-slate-50 border-t border-slate-200 text-xs text-slate-600 flex flex-col sm:flex-row justify-between items-center gap-3">
                <div className="flex items-center gap-3">
                  <span>Página <strong className="text-slate-900">{pageCompras}</strong> de <strong className="text-slate-900">{Math.max(1, Math.ceil(totalComprasCount / 100))}</strong> ({totalComprasCount.toLocaleString()} compras/servicios)</span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setPageCompras(p => Math.max(1, p - 1))}
                      disabled={pageCompras <= 1 || isLoadingCompras}
                      className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 text-slate-700 font-bold"
                    >
                      ← Anterior
                    </button>
                    <button
                      onClick={() => setPageCompras(p => (p * 100 < totalComprasCount ? p + 1 : p))}
                      disabled={pageCompras * 100 >= totalComprasCount || isLoadingCompras}
                      className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 text-slate-700 font-bold"
                    >
                      Siguiente →
                    </button>
                  </div>
                </div>
                <div className="font-semibold text-blue-700 font-mono text-xs bg-blue-50 px-3 py-1 rounded-lg border border-blue-200">
                  Total USD Filtrado: {formatUSD(totalComprasUSD)}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: MÓDULO DE CORRECCIONES CONTABLES (SUSTITUTO OFICIAL DE CORRECCIONES.XLSX) */}
        {activeTab === 'correcciones' && (
          <div className="space-y-6 animate-fadeIn">
            {/* Header Card */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <ArrowRightLeft className="w-5 h-5 text-purple-600" />
                  Módulo de Correcciones Contables
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Reemplazo oficial y centralizado de <code className="text-slate-700 font-mono font-semibold">Correcciones.xlsx</code>. Permite re-imputar consumos y servicios/compras a las cuentas auxiliares creadas en SIP con auditoría completa y sincronización en vivo.
                </p>
              </div>

              {status?.totalReclasificaciones ? (
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-purple-50 border border-purple-200 text-purple-800 text-xs font-semibold">
                  <CheckCircle2 className="w-4 h-4 text-purple-600" />
                  <span>{status.totalReclasificaciones} correcciones activas</span>
                </div>
              ) : null}
            </div>

            {/* Notification message */}
            {correccionMessage && (
              <div className={`p-4 rounded-xl border flex items-center justify-between text-xs font-semibold ${
                correccionMessage.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}>
                <div className="flex items-center gap-2">
                  {correccionMessage.type === 'success' ? (
                    <CheckCircle className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-600" />
                  )}
                  <span>{correccionMessage.text}</span>
                </div>
                <button
                  onClick={() => setCorreccionMessage(null)}
                  className="text-slate-400 hover:text-slate-700 font-bold ml-4"
                >
                  ✕
                </button>
              </div>
            )}

            {/* INFORME MENSUAL DE CORRECCIONES (CUENTAS AUXILIARES, CONDICIÓN DE PAGO, ANTICIPO, HORAS HOMBRE, CAPEX) */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-sm font-extrabold text-[#0f2952] flex items-center gap-2">
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                    Informe Mensual de Correcciones Realizadas
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Consolida por mes todas las ediciones realizadas: cuentas auxiliares (consumos, compras, horas hombre), condición de pago, % anticipo y reclasificaciones CAPEX de flota.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={informeCorrAno}
                    onChange={(e) => setInformeCorrAno(e.target.value)}
                    className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-800 cursor-pointer"
                  >
                    <option value="2026">2026</option>
                    <option value="2025">2025</option>
                    <option value="todos">Todos los años</option>
                  </select>

                  <select
                    value={informeCorrMes}
                    onChange={(e) => setInformeCorrMes(e.target.value)}
                    className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-800 cursor-pointer"
                  >
                    <option value="todos">Todos los meses</option>
                    {MESES_LIST.filter((m) => m.key !== 'todos').map((m) => (
                      <option key={m.key} value={m.key}>
                        {m.nombre}
                      </option>
                    ))}
                  </select>

                  <select
                    value={informeCorrTipo}
                    onChange={(e) => setInformeCorrTipo(e.target.value)}
                    className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 cursor-pointer"
                  >
                    <option value="todos">Todos los tipos</option>
                    <option value="cuenta_aux">Cuenta Auxiliar (Consumos/Compras)</option>
                    <option value="pago">Condición de Pago / % Anticipo</option>
                    <option value="horas_hombre">Horas Hombre (ECO)</option>
                    <option value="capex_flota">CAPEX Flota</option>
                    <option value="recepcion_manual">Recepción Manual (Compras)</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => fetchInformeCorrecciones(false)}
                    disabled={isLoadingInformeCorr}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold border border-slate-200 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isLoadingInformeCorr ? 'animate-spin' : ''}`} />
                    Actualizar
                  </button>

                  <button
                    type="button"
                    onClick={() => handleExportInformeCorreccionesExcel(informeCorrTipo === 'recepcion_manual')}
                    disabled={!informeCorreccionesData || isLoadingInformeCorr}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {informeCorrTipo === 'recepcion_manual'
                      ? 'Descargar Recepciones Manuales (.xlsx)'
                      : 'Descargar Informe Mensual (.xlsx)'}
                  </button>
                </div>
              </div>

              {informeCorreccionesData && (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2.5">
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                    <div className="text-[10px] font-bold uppercase text-slate-500">Total Período</div>
                    <div className="text-lg font-black text-[#0f2952]">{informeCorreccionesData.resumen.total}</div>
                  </div>
                  <div className="bg-purple-50/70 border border-purple-200 rounded-xl p-2.5">
                    <div className="text-[10px] font-bold uppercase text-purple-700">Ctas. Auxiliares</div>
                    <div className="text-lg font-black text-purple-900">{informeCorreccionesData.resumen.porTipo?.cuenta_aux || 0}</div>
                  </div>
                  <div className="bg-sky-50/70 border border-sky-200 rounded-xl p-2.5">
                    <div className="text-[10px] font-bold uppercase text-sky-700">Pago / Anticipo</div>
                    <div className="text-lg font-black text-sky-900">{informeCorreccionesData.resumen.porTipo?.pago || 0}</div>
                  </div>
                  <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-2.5">
                    <div className="text-[10px] font-bold uppercase text-amber-700">Horas Hombre</div>
                    <div className="text-lg font-black text-amber-900">{informeCorreccionesData.resumen.porTipo?.horas_hombre || 0}</div>
                  </div>
                  <div className="bg-cyan-50/70 border border-cyan-200 rounded-xl p-2.5">
                    <div className="text-[10px] font-bold uppercase text-cyan-700">CAPEX Flota</div>
                    <div className="text-lg font-black text-cyan-900">{informeCorreccionesData.resumen.porTipo?.capex_flota || 0}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInformeCorrTipo(informeCorrTipo === 'recepcion_manual' ? 'todos' : 'recepcion_manual')}
                    className={`text-left rounded-xl p-2.5 border transition-all cursor-pointer ${
                      informeCorrTipo === 'recepcion_manual'
                        ? 'bg-teal-100 border-teal-500 ring-2 ring-teal-300'
                        : 'bg-teal-50/70 border-teal-200 hover:bg-teal-100/70'
                    }`}
                    title="Clic para filtrar solo Recepciones Manuales"
                  >
                    <div className="text-[10px] font-bold uppercase text-teal-700">Recep. Manual</div>
                    <div className="text-lg font-black text-teal-900">{informeCorreccionesData.resumen.porTipo?.recepcion_manual || 0}</div>
                  </button>
                  <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-2.5">
                    <div className="text-[10px] font-bold uppercase text-emerald-700">USD Impactado</div>
                    <div className="text-lg font-black text-emerald-900 font-mono">{formatUSD(informeCorreccionesData.resumen.totalUsdImpactado || 0)}</div>
                  </div>
                </div>
              )}

              <div className="overflow-auto max-h-[340px] border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-100 text-slate-700 uppercase font-bold text-[10px] tracking-wider sticky top-0 z-10 border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3 border-r border-slate-200 whitespace-nowrap">Fecha</th>
                      <th className="py-2 px-3 border-r border-slate-200 whitespace-nowrap">Mes</th>
                      <th className="py-2 px-3 border-r border-slate-200 whitespace-nowrap">Tipo</th>
                      <th className="py-2 px-3 border-r border-slate-200 whitespace-nowrap">Documento</th>
                      <th className="py-2 px-3 border-r border-slate-200 whitespace-nowrap">Código</th>
                      <th className="py-2 px-3 border-r border-slate-200 min-w-[200px]">Descripción</th>
                      <th className="py-2 px-3 border-r border-slate-200 whitespace-nowrap">Valor Anterior</th>
                      <th className="py-2 px-3 border-r border-slate-200 whitespace-nowrap">Valor Nuevo</th>
                      <th className="py-2 px-3 border-r border-slate-200 text-right whitespace-nowrap">Monto USD</th>
                      <th className="py-2 px-3 border-r border-slate-200 min-w-[180px]">Motivo</th>
                      <th className="py-2 px-3 border-r border-slate-200 whitespace-nowrap">Usuario</th>
                      <th className="py-2 px-3 text-center whitespace-nowrap">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-[11px]">
                    {isLoadingInformeCorr && !informeCorreccionesData ? (
                      <tr>
                        <td colSpan={12} className="py-8 text-center text-slate-400">
                          <RefreshCw className="w-4 h-4 animate-spin mx-auto mb-1 text-blue-600" />
                          Cargando informe mensual...
                        </td>
                      </tr>
                    ) : !informeCorreccionesData || informeCorreccionesData.items.length === 0 ? (
                      <tr>
                        <td colSpan={12} className="py-8 text-center text-slate-400 italic">
                          <div>No hay correcciones registradas para el período y filtro seleccionado.</div>
                          {informeCorrMes !== 'todos' && (
                            <button
                              type="button"
                              onClick={() => setInformeCorrMes('todos')}
                              className="mt-2 inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold not-italic cursor-pointer"
                            >
                              Ver todos los meses ({informeCorrAno})
                            </button>
                          )}
                        </td>
                      </tr>
                    ) : (
                      informeCorreccionesData.items.slice(0, 150).map((it: any) => (
                        <tr key={it.id} className="hover:bg-slate-50">
                          <td className="py-2 px-3 border-r border-slate-100 font-mono text-[10.5px] text-slate-600 whitespace-nowrap">
                            {it.fechaCorreccion || it.fechaMovimiento || '-'}
                          </td>
                          <td className="py-2 px-3 border-r border-slate-100 uppercase font-bold text-[10px] text-slate-600 whitespace-nowrap">
                            {it.nombreMes || '-'}
                          </td>
                          <td className="py-2 px-3 border-r border-slate-100 whitespace-nowrap">
                            <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                              it.tipoCorreccion === 'pago'
                                ? 'bg-sky-50 text-sky-800 border-sky-200'
                                : it.tipoCorreccion === 'horas_hombre'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : it.tipoCorreccion === 'capex_flota'
                                ? 'bg-cyan-50 text-cyan-800 border-cyan-200'
                                : it.tipoCorreccion === 'recepcion_manual'
                                ? 'bg-teal-50 text-teal-800 border-teal-200'
                                : 'bg-purple-50 text-purple-800 border-purple-200'
                            }`}>
                              {it.modulo || it.tipoCorreccion}
                            </span>
                          </td>
                          <td className="py-2 px-3 border-r border-slate-100 font-mono font-semibold text-blue-700 whitespace-nowrap">
                            {it.documento}
                          </td>
                          <td className="py-2 px-3 border-r border-slate-100 font-mono text-slate-600 whitespace-nowrap">
                            {it.codigo || '-'}
                          </td>
                          <td className="py-2 px-3 border-r border-slate-100 text-slate-800 max-w-[260px] truncate" title={it.descripcion}>
                            {it.descripcion || '-'}
                          </td>
                          <td className="py-2 px-3 border-r border-slate-100 font-mono text-rose-700 whitespace-nowrap">
                            {it.valorAnterior || '-'}
                          </td>
                          <td className="py-2 px-3 border-r border-slate-100 font-mono font-bold text-emerald-700 whitespace-nowrap">
                            {it.valorNuevo || '-'}
                          </td>
                          <td className="py-2 px-3 border-r border-slate-100 text-right font-mono font-semibold text-slate-800 whitespace-nowrap">
                            {formatUSD(it.montoUSD || 0)}
                          </td>
                          <td className="py-2 px-3 border-r border-slate-100 text-slate-600 max-w-[240px] truncate" title={it.motivo}>
                            {it.motivo || '-'}
                          </td>
                          <td className="py-2 px-3 border-r border-slate-100 font-mono text-slate-600 whitespace-nowrap">
                            {it.usuario || 'drivero'}
                          </td>
                          <td className="py-2 px-3 text-center whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleRevertirInformeCorreccion(it)}
                              disabled={revertingCorrId === String(it.id)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10.5px] font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 cursor-pointer disabled:opacity-50"
                              title="Revertir esta corrección"
                            >
                              <RotateCcw className={`w-3 h-3 ${revertingCorrId === String(it.id) ? 'animate-spin' : ''}`} />
                              {revertingCorrId === String(it.id) ? 'Revirtiendo...' : 'Revertir'}
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {informeCorreccionesData && informeCorreccionesData.items.length > 150 && (
                <div className="text-[11px] text-slate-500 text-right">
                  Mostrando los últimos 150 registros en vista previa. Descarga el Excel para ver los {informeCorreccionesData.items.length} completos.
                </div>
              )}
            </div>

            {/* SECCIÓN 1: BUSCADOR DEL MOVIMIENTO A CORREGIR */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-2">
                    <Search className="w-4 h-4 text-blue-600" />
                    1. Buscar Movimiento de SIP a Corregir
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Busca por número de Vale/Despacho (DP...), Pedido (PA...), Solicitud (SC...), Orden de Compra (OC...), código, descripción, motivo o solicitante.
                  </p>
                </div>
                {selectedMovimiento && (
                  <button
                    onClick={() => setSelectedMovimiento(null)}
                    className="text-xs text-blue-600 hover:text-blue-800 font-semibold underline"
                  >
                    Buscar otro movimiento
                  </button>
                )}
              </div>

              {!selectedMovimiento ? (
                <div className="space-y-3">
                  {/* Píldoras de Filtro Rápido por Estado de Corrección */}
                  <div className="flex flex-wrap items-center gap-2 pt-1 pb-0.5">
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mr-1">Ver:</span>
                    <button
                      onClick={() => setFiltroEstadoCorreccion('todos')}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                        filtroEstadoCorreccion === 'todos'
                          ? 'bg-purple-600 text-white shadow-xs'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      Todos
                    </button>
                    <button
                      onClick={() => setFiltroEstadoCorreccion('pendientes')}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
                        filtroEstadoCorreccion === 'pendientes'
                          ? 'bg-amber-600 text-white shadow-xs'
                          : 'bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100'
                      }`}
                    >
                      <span>⏳ Solo Pendientes (Sin corregir)</span>
                    </button>
                    <button
                      onClick={() => setFiltroEstadoCorreccion('corregidos')}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
                        filtroEstadoCorreccion === 'corregidos'
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'bg-emerald-50 text-emerald-900 border border-emerald-200 hover:bg-emerald-100'
                      }`}
                    >
                      <span>✓ Solo Ya Corregidos ({reclasificaciones.length})</span>
                    </button>
                    <button
                      onClick={() => setFiltroEstadoCorreccion('consumos')}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                        filtroEstadoCorreccion === 'consumos'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      Solo Consumos (DP / PA)
                    </button>
                    <button
                      onClick={() => setFiltroEstadoCorreccion('compras')}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                        filtroEstadoCorreccion === 'compras'
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      Solo Servicios / Compras (SC / OC)
                    </button>
                  </div>

                  <div className="relative">
                    <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Ej: DP0041717, PA43600, SC26724, OC23572, FLETE, CEMENTO, JESUS VALDEZ..."
                      value={searchMovimiento}
                      onChange={(e) => setSearchMovimiento(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 shadow-2xs font-mono"
                    />
                  </div>

                  {/* Resultados candidatos */}
                  {candidateMovimientos.length > 0 ? (
                    <div className="border border-slate-200 rounded-xl overflow-hidden max-h-80 overflow-y-auto divide-y divide-slate-100 bg-white shadow-2xs">
                      {candidateMovimientos.map((m) => (
                        <div
                          key={m.id}
                          onClick={() => handleSelectMovimiento(m)}
                          className={`p-3.5 transition-colors cursor-pointer flex flex-col md:flex-row items-start md:items-center justify-between gap-3 text-xs ${
                            m.esReclasificado 
                              ? 'bg-emerald-50/30 hover:bg-emerald-50/70 border-l-4 border-l-emerald-500' 
                              : 'hover:bg-blue-50/60 border-l-4 border-l-slate-200'
                          }`}
                        >
                          <div className="space-y-1.5 flex-1">
                            {/* Barra de Tipo y Estado */}
                            <div className="flex flex-wrap items-center gap-2">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                m.tipo === 'consumo' ? 'bg-blue-100 text-blue-800' : 'bg-indigo-100 text-indigo-800'
                              }`}>
                                {m.tipo === 'consumo' ? 'Consumo de Almacén' : 'Compra / Servicio'}
                              </span>

                              {m.esReclasificado ? (
                                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1 shadow-2xs">
                                  ✓ YA CORREGIDO
                                </span>
                              ) : (
                                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-300 flex items-center gap-1 shadow-2xs">
                                  ⏳ PENDIENTE
                                </span>
                              )}

                              {/* Identificadores oficiales: DP y PA para consumos, SC y OC para compras */}
                              {m.tipo === 'consumo' ? (
                                <div className="flex items-center gap-1.5 font-mono text-[11px] text-slate-700 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                                  <span>Despacho: <strong className="text-blue-700">{m.dp || '-'}</strong></span>
                                  <span>•</span>
                                  <span>Pedido: <strong className="text-slate-900">{m.pa || '-'}</strong></span>
                                </div>
                              ) : (
                                <div className="flex items-center gap-1.5 font-mono text-[11px] text-slate-700 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                                  <span>SC: <strong className="text-indigo-700">{m.sc || '-'}</strong></span>
                                  <span>•</span>
                                  <span>OC: <strong className="text-indigo-700">{m.oc || '-'}</strong></span>
                                </div>
                              )}

                              <span className="text-slate-400">•</span>
                              <span className="text-slate-500 font-mono text-[11px]">{m.fecha}</span>
                            </div>

                            {/* Persona Solicitante */}
                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                              <span className="inline-flex items-center gap-1.5 text-xs bg-blue-50 text-blue-900 border border-blue-200 px-2 py-0.5 rounded font-medium">
                                <User className="w-3.5 h-3.5 text-blue-600" />
                                Solicitante: <strong className="font-semibold text-slate-900">{m.solicitante || m.solicitanteOComprador || 'S/D'}</strong>
                              </span>

                              <span className="font-mono text-slate-700 bg-slate-100 px-2 py-0.5 rounded border border-slate-200 text-[11px]">
                                Cantidad: <strong className="text-slate-900">{m.cantidad} {m.unidad || 'UND'}</strong>
                              </span>

                              {m.costoUnitario > 0 && (
                                <span className="font-mono text-slate-600 text-[11px] bg-slate-50 px-2 py-0.5 rounded border border-slate-200">
                                  Precio Unit: <strong>{formatUSD(m.costoUnitario)}</strong>
                                </span>
                              )}
                            </div>

                            {/* Descripción del ítem */}
                            <div className="font-sans text-slate-900 font-bold text-xs whitespace-normal break-words leading-snug">
                              <span className="text-slate-500 font-mono font-normal mr-2">[{m.codigo}]</span>
                              {m.descripcion}
                            </div>

                            {/* Motivo original de SIP */}
                            {m.motivo && (
                              <div className="text-[11px] text-slate-700 bg-amber-50/70 border border-amber-200/80 rounded px-2.5 py-1.5 font-sans whitespace-normal break-words leading-snug">
                                <strong className="text-amber-900 mr-1.5">Motivo SIP:</strong>
                                <span className="italic">{m.motivo}</span>
                              </div>
                            )}

                            {/* Cuentas contables */}
                            <div className="text-[11px] flex flex-wrap items-center gap-3 pt-0.5">
                              {m.esReclasificado ? (
                                <div className="flex items-center gap-1.5">
                                  <span className="text-emerald-700 font-bold">Imputado actualmente a:</span>
                                  <span className="font-mono font-bold text-emerald-900 bg-emerald-100 px-1.5 py-0.5 rounded border border-emerald-200">{m.cuentaAuxiliar}</span>
                                  <span className="text-slate-400 font-mono line-through text-[10px]">Antes: {m.cuentaAuxiliarOriginal || 'S/A'}</span>
                                  {m.infoReclasificacion?.motivo && (
                                    <span className="text-slate-500 italic text-[10px] ml-1">({m.infoReclasificacion.motivo})</span>
                                  )}
                                </div>
                              ) : (
                                <div className="flex items-center gap-1.5">
                                  <span className="text-slate-500 font-medium">Cuenta actual SIP:</span>
                                  <span className="font-mono font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">{m.cuentaAuxiliar}</span>
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-3 self-end md:self-center shrink-0">
                            <div className="text-right">
                              <div className="font-mono font-black text-sm text-slate-900">
                                {formatUSD(m.totalUSD)}
                              </div>
                              <div className="text-[10px] text-slate-400">Total USD</div>
                            </div>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSelectMovimiento(m);
                              }}
                              className={`px-3.5 py-1.5 rounded-lg font-bold text-xs transition-all shadow-xs flex items-center gap-1 cursor-pointer ${
                                m.esReclasificado 
                                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white' 
                                  : 'bg-blue-600 hover:bg-blue-700 text-white'
                              }`}
                            >
                              {m.esReclasificado ? '✓ Modificar' : 'Corregir'}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : isSearchingMovimientos ? (
                    <div className="p-5 text-center text-blue-600 text-xs bg-blue-50/50 rounded-xl border border-blue-200 flex items-center justify-center gap-2">
                      <RefreshCw className="w-4 h-4 animate-spin text-blue-600" />
                      <span>Buscando en toda la base de datos de SIP...</span>
                    </div>
                  ) : searchMovimiento.trim().length >= 2 ? (
                    <div className="p-4 text-center text-slate-400 text-xs bg-slate-50 rounded-xl border border-dashed border-slate-200">
                      No se encontraron consumos ni compras que coincidan con "{searchMovimiento}".
                    </div>
                  ) : (
                    <div className="p-4 text-center text-slate-400 text-xs bg-slate-50/50 rounded-xl border border-slate-100">
                      Escribe el número de Despacho (DP), Pedido (PA), Solicitud (SC), Orden (OC), Descripción o Motivo para encontrar el movimiento.
                    </div>
                  )}
                </div>
              ) : null}
            </div>

            {/* SECCIÓN 2: CUADRO COMPARATIVO ANTES VS DESPUÉS */}
            {selectedMovimiento && (
              <div className="bg-white border-2 border-purple-200 rounded-xl p-5 shadow-xs space-y-5 animate-scaleIn">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-purple-900 flex items-center gap-2">
                    <ArrowRightLeft className="w-4 h-4 text-purple-600" />
                    2. Cuadro Comparativo de Imputación (Antes vs Después)
                  </h3>
                  <button
                    onClick={() => setSelectedMovimiento(null)}
                    className="text-xs text-slate-500 hover:text-slate-800"
                  >
                    ✕ Cancelar selección
                  </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-11 gap-4 items-center">
                  {/* PANEL IZQUIERDO: IMPUTACIÓN ANTERIOR (ORIGINAL SIP) */}
                  <div className="lg:col-span-5 bg-rose-50/50 border border-rose-200 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between pb-2 border-b border-rose-200/60">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700 flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5" />
                        ¿Dónde estaba imputada anteriormente? (SIP)
                      </span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-rose-100 text-rose-800">
                        {selectedMovimiento.tipo === 'consumo' ? 'Consumo de Almacén' : 'Compra / Servicio'}
                      </span>
                    </div>

                    <div className="space-y-2.5 text-xs">
                      {/* 1. Cuenta Auxiliar Anterior */}
                      <div className="p-2.5 bg-rose-100/70 rounded-lg border border-rose-300">
                        <span className="text-[10px] uppercase font-bold text-rose-800 block">Cuenta Auxiliar Anterior (SIP):</span>
                        <div className="font-mono text-base font-black text-rose-950 mt-0.5">
                          {selectedMovimiento.esReclasificado 
                            ? selectedMovimiento.cuentaAuxiliarOriginal 
                            : (selectedMovimiento.cuentaAuxiliar || 'SIN-ASIGNAR')}
                        </div>
                        {selectedMovimiento.esReclasificado && (
                          <div className="text-[11px] text-emerald-800 font-medium mt-1 bg-emerald-50 p-1.5 rounded border border-emerald-200">
                            ✓ Este movimiento ya fue corregido a <strong className="font-mono">{selectedMovimiento.cuentaAuxiliar}</strong>. Puedes cambiarle la cuenta nuevamente si lo deseas.
                          </div>
                        )}
                      </div>

                      {/* 2. Persona que realizó la solicitud */}
                      <div className="p-2.5 bg-white rounded-lg border border-rose-200 shadow-2xs">
                        <span className="text-[10px] uppercase font-bold text-slate-500 flex items-center gap-1.5 mb-0.5">
                          <User className="w-3.5 h-3.5 text-blue-600" />
                          Persona que hizo la solicitud:
                        </span>
                        <div className="text-xs font-bold text-slate-900">
                          {selectedMovimiento.solicitante || selectedMovimiento.solicitanteOComprador || 'S/D'}
                        </div>
                      </div>

                      {/* 3. Documento Oficial SIP */}
                      <div className="p-2.5 bg-white rounded-lg border border-slate-200 shadow-2xs">
                        <span className="text-[10px] uppercase font-bold text-slate-500 block mb-0.5">Documento Oficial SIP:</span>
                        <div className="font-mono text-xs font-semibold text-slate-800">
                          {selectedMovimiento.tipo === 'consumo' 
                            ? `Despacho (DP): ${selectedMovimiento.dp || '-'}  •  Pedido (PA): ${selectedMovimiento.pa || '-'}`
                            : `Solicitud (SC): ${selectedMovimiento.sc || '-'}  •  Orden (OC): ${selectedMovimiento.oc || '-'}`}
                          <span className="text-slate-400 font-normal ml-2">(Fecha: {selectedMovimiento.fecha})</span>
                        </div>
                      </div>

                      {/* 4. Código y Descripción Imputada */}
                      <div className="p-2.5 bg-white rounded-lg border border-rose-200 shadow-2xs space-y-1">
                        <span className="text-[10px] uppercase font-bold text-slate-500 block">Ítem / Servicio Imputado:</span>
                        <div className="text-xs font-semibold text-slate-900 whitespace-normal break-words leading-snug">
                          <span className="font-mono font-bold text-slate-500 mr-1.5">[{selectedMovimiento.codigo}]</span>
                          {selectedMovimiento.descripcion}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          Categoría: {selectedMovimiento.categoria}
                        </div>
                      </div>

                      {/* 5. Cantidad, Unidad y Montos */}
                      <div className="grid grid-cols-2 gap-2">
                        <div className="p-2.5 bg-white rounded-lg border border-slate-200 shadow-2xs">
                          <span className="text-[10px] uppercase font-bold text-slate-500 block mb-0.5">Cantidad y Unidad:</span>
                          <div className="text-xs font-mono font-bold text-slate-900">
                            {selectedMovimiento.cantidad != null ? selectedMovimiento.cantidad : 1} {selectedMovimiento.unidad || 'UND'}
                          </div>
                        </div>
                        <div className="p-2.5 bg-white rounded-lg border border-slate-200 shadow-2xs">
                          <span className="text-[10px] uppercase font-bold text-slate-500 block mb-0.5">Precio Unitario ($):</span>
                          <div className="text-xs font-mono font-semibold text-slate-800">
                            {formatUSD(selectedMovimiento.costoUnitario)}
                          </div>
                        </div>
                      </div>

                      {/* 6. Motivo registrado en SIP */}
                      <div className="p-2.5 bg-amber-50 rounded-lg border border-amber-200 shadow-2xs">
                        <span className="text-[10px] uppercase font-bold text-amber-900 block mb-0.5">Motivo registrado en SIP:</span>
                        <div className="text-xs italic text-amber-950 whitespace-normal break-words leading-relaxed font-sans">
                          "{selectedMovimiento.motivo || 'Sin motivo registrado'}"
                        </div>
                      </div>

                      {/* 7. Monto Total USD */}
                      <div className="pt-2 border-t border-rose-200/80 flex items-center justify-between">
                        <span className="text-slate-700 font-bold text-xs uppercase tracking-wide">Monto Total USD:</span>
                        <span className="font-mono text-base font-black text-rose-950">
                          {formatUSD(selectedMovimiento.totalUSD)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* FLECHA CENTRAL */}
                  <div className="lg:col-span-1 flex justify-center py-2 lg:py-0">
                    <div className="w-10 h-10 rounded-full bg-purple-100 border border-purple-300 flex items-center justify-center text-purple-700 shadow-2xs">
                      <ArrowRight className="w-5 h-5" />
                    </div>
                  </div>

                  {/* PANEL DERECHO: NUEVA IMPUTACIÓN DESTINO */}
                  <div className="lg:col-span-5 bg-emerald-50/50 border border-emerald-200 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        ¿A dónde se imputará ahora? (Nueva Cuenta)
                      </span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                        Destino Contable
                      </span>
                    </div>

                    <div className="space-y-3 text-xs">
                      {/* Selector / Input Nueva Cuenta Auxiliar */}
                      <div>
                        <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                          Nueva Cuenta Auxiliar SIP: <span className="text-rose-600">*</span>
                        </label>
                        <input
                          type="text"
                          list="cuentas-auxiliares-list"
                          placeholder="Escribe o selecciona la cuenta (ej: TTE-C-0706)..."
                          value={correccionNuevaCuenta}
                          onChange={(e) => handleNuevaCuentaChange(e.target.value)}
                          className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-xs text-slate-900 font-mono font-bold focus:outline-none focus:border-emerald-500 shadow-2xs"
                        />
                        <datalist id="cuentas-auxiliares-list">
                          {todasLasCuentasDisponibles.map((p) => (
                            <option key={p.codigo} value={p.codigo}>
                              {p.codigo} - {p.nombre}
                            </option>
                          ))}
                        </datalist>
                        <p className="text-[10px] text-slate-500 mt-1">
                          Puedes seleccionar una cuenta existente o escribir directamente la <strong>nueva cuenta auxiliar que creaste en SIP</strong>.
                        </p>
                      </div>

                      {/* Nombre del Proyecto */}
                      <div>
                        <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                          Nombre / Descripción del Proyecto:
                        </label>
                        <input
                          type="text"
                          placeholder="Ej: Mantenimiento Mayor Planta de Pellas..."
                          value={correccionNuevoProyecto}
                          onChange={(e) => setCorreccionNuevoProyecto(e.target.value)}
                          className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500 shadow-2xs font-sans"
                        />
                      </div>

                      {/* Motivo de la Corrección */}
                      <div>
                        <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                          Motivo de la Corrección / Justificación:
                        </label>
                        <input
                          type="text"
                          placeholder="Ej: Ítem imputado por error al proyecto anterior, corresponde a..."
                          value={correccionMotivo}
                          onChange={(e) => setCorreccionMotivo(e.target.value)}
                          className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500 shadow-2xs font-sans"
                        />
                      </div>

                      {/* Botones de acción */}
                      <div className="pt-2 flex items-center justify-end gap-2">
                        <button
                          onClick={() => setSelectedMovimiento(null)}
                          className="px-3 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                        >
                          Cancelar
                        </button>
                        <button
                          onClick={handleAplicarCorreccion}
                          disabled={isSavingCorreccion || !correccionNuevaCuenta.trim()}
                          className="flex items-center gap-2 px-5 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-600/20 disabled:opacity-50 transition-all cursor-pointer"
                        >
                          <Check className="w-4 h-4" />
                          {isSavingCorreccion ? 'Aplicando e Imputando...' : 'Aplicar Corrección e Imputar'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* SECCIÓN 3: HISTORIAL DE CORRECCIONES REGISTRADAS */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs space-y-0">
              <div className="p-4 bg-slate-50 border-b border-slate-200 flex justify-between items-center">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-2">
                    <Database className="w-4 h-4 text-purple-600" />
                    Historial de Correcciones Registradas ({reclasificaciones.length})
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Auditoría de todas las re-imputaciones aplicadas. Puedes revertir cualquier corrección con el botón "Deshacer".
                  </p>
                </div>
              </div>

              {reclasificaciones.length === 0 ? (
                <div className="p-8 text-center text-slate-500 text-xs">
                  No hay correcciones registradas todavía. Busca un consumo o compra arriba para realizar tu primera corrección contable.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs whitespace-nowrap">
                    <thead className="bg-slate-100 text-slate-700 uppercase font-semibold border-b border-slate-200 text-[10px] tracking-wider">
                      <tr>
                        <th className="py-2.5 px-3 border-r border-slate-200">Fecha y Hora</th>
                        <th className="py-2.5 px-3 border-r border-slate-200">Tipo</th>
                        <th className="py-2.5 px-3 border-r border-slate-200">Documento</th>
                        <th className="py-2.5 px-3 border-r border-slate-200 min-w-[220px]">Descripción del Ítem</th>
                        <th className="py-2.5 px-3 border-r border-slate-200 text-right">Total USD</th>
                        <th className="py-2.5 px-3 border-r border-slate-200 bg-rose-50 text-rose-900 font-bold">Cuenta Anterior (SIP)</th>
                        <th className="py-2.5 px-3 border-r border-slate-200 bg-emerald-50 text-emerald-900 font-bold">Nueva Cuenta Destino</th>
                        <th className="py-2.5 px-3 border-r border-slate-200 min-w-[180px]">Proyecto Destino</th>
                        <th className="py-2.5 px-3 border-r border-slate-200 min-w-[220px]">Motivo del Ajuste</th>
                        <th className="py-2.5 px-3 border-r border-slate-200">Usuario</th>
                        <th className="py-2.5 px-3 text-center">Acción</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-[11px]">
                      {reclasificaciones.map((r, i) => (
                        <tr key={i} className="hover:bg-blue-50/40 transition-colors">
                          <td className="py-2 px-3 font-mono text-slate-600 text-[11px] border-r border-slate-100">
                            {r.fecha ? new Date(r.fecha).toLocaleString() : '-'}
                          </td>
                          <td className="py-2 px-3 border-r border-slate-100 font-sans">
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              r.tipoItem === 'compra' ? 'bg-blue-50 text-blue-700' : 'bg-emerald-50 text-emerald-700'
                            }`}>
                              {r.tipoItem === 'compra' ? 'Compra' : 'Consumo'}
                            </span>
                          </td>
                          <td className="py-2 px-3 font-mono font-bold text-slate-800 border-r border-slate-100">
                            {r.documento || r.recordId}
                          </td>
                          <td className="py-2 px-3 text-slate-800 min-w-[220px] whitespace-normal break-words leading-snug border-r border-slate-100 font-sans">
                            {r.descripcion || r.recordId}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-emerald-600 border-r border-slate-100">
                            {r.totalUSD ? formatUSD(r.totalUSD) : '-'}
                          </td>
                          <td className="py-2 px-3 font-mono font-bold text-rose-700 bg-rose-50/30 border-r border-slate-100">
                            {r.cuentaAnterior || 'S/A'}
                          </td>
                          <td className="py-2 px-3 font-mono font-bold text-emerald-700 bg-emerald-50/30 border-r border-slate-100">
                            {r.nuevaCuenta}
                          </td>
                          <td className="py-2 px-3 text-slate-800 min-w-[180px] whitespace-normal break-words leading-snug border-r border-slate-100 font-sans">
                            {r.nuevoProyecto}
                          </td>
                          <td className="py-2 px-3 text-slate-600 italic min-w-[220px] whitespace-normal break-words leading-snug border-r border-slate-100 font-sans">
                            "{r.motivo}"
                          </td>
                          <td className="py-2 px-3 text-purple-700 font-medium border-r border-slate-100">
                            {r.usuario}
                          </td>
                          <td className="py-2 px-3 text-center">
                            <button
                              onClick={() => handleRevertirCorreccion(r.recordId)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-100 hover:bg-rose-600 hover:text-white text-slate-700 border border-slate-200 text-[11px] transition-all cursor-pointer"
                              title="Revertir corrección y restaurar cuenta original SIP"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Deshacer
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 5: MDO (TABLA COMPLETA SEMANA POR SEMANA, FECHA POR FECHA Y GOOGLE SHEETS EN VIVO) */}
        {activeTab === 'cargas' && (
          <MdoTablaModule
            data={horasHombreData}
            loading={isLoadingHorasHombre}
            selectedAno={selectedAno}
            selectedMes={selectedMes === 'todos' ? 'noviembre' : selectedMes}
            onChangeAno={(ano) => setSelectedAno(ano)}
            onChangeMes={(mes) => setSelectedMes(mes)}
            onRefresh={() => fetchHorasHombre()}
            onEcoImported={handleEcoImported}
          />
        )}

      </main>
      </div>
    </div>
  );
}
