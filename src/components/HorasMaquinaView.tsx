import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  ArrowUpDown,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  DollarSign,
  Download,
  Filter,
  Info,
  Layers,
  Lock,
  MapPin,
  Search,
  ShieldAlert,
  Truck,
  X,
} from 'lucide-react';
import { useFiltrosGlobales } from '../context/FiltrosGlobalesContext';
import { useExploradorDetalle } from '../context/ExploradorDetalleContext';
import {
  RegistroHM,
  ResultadoHorasMaquina,
  ResumenEquipoHM,
  ResumenEquipoProyectoHM,
  TODOS_TIPOS_EQUIPO_HM,
  TipoEquipoHM,
  getHorasMaquinaData,
} from '../services/horasMaquinaService';
import {
  INFORMACION_NO_DISPONIBLE,
  PENDIENTE_DE_CARGA,
  formatNumeroVE,
  formatPorcentajeVE,
  formatUSDVE,
} from '../utils/formato';

const COLORES_TIPO_EQUIPO: Record<
  TipoEquipoHM,
  { bar: string; badge: string; dot: string }
> = {
  Camiones: {
    bar: 'bg-blue-600',
    badge: 'bg-blue-50 text-blue-800 border-blue-200',
    dot: 'bg-blue-600',
  },
  Chutos: {
    bar: 'bg-violet-600',
    badge: 'bg-violet-50 text-violet-800 border-violet-200',
    dot: 'bg-violet-600',
  },
  'Equipos especiales': {
    bar: 'bg-amber-500',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
  },
  Grúas: {
    bar: 'bg-emerald-600',
    badge: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    dot: 'bg-emerald-600',
  },
  Montacargas: {
    bar: 'bg-rose-600',
    badge: 'bg-rose-50 text-rose-800 border-rose-200',
    dot: 'bg-rose-600',
  },
  'Otros / Sin clasificar': {
    bar: 'bg-slate-400',
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
    dot: 'bg-slate-400',
  },
};

type SubVistaHM = 'equipos' | 'proyectos' | 'registros';
type OrdenEquipoCol = 'totalUsd' | 'horas' | 'tarifaUsd' | 'equipo' | 'tipoEquipo';

export const HorasMaquinaView: React.FC = () => {
  const { filtros } = useFiltrosGlobales();
  const { abrirExplorador } = useExploradorDetalle();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<ResultadoHorasMaquina | null>(null);

  // Filtros propios de Horas Máquina (§7.5: Proyecto, Año, Período, Zona y Tipo de equipo)
  const [zonaLocal, setZonaLocal] = useState<string>('TODAS');
  const [tipoEquipoLocal, setTipoEquipoLocal] = useState<string>('TODOS');
  const [proyectoLocal, setProyectoLocal] = useState<string>('TODOS');
  const [busqueda, setBusqueda] = useState<string>('');
  const [soloDiferencias, setSoloDiferencias] = useState<boolean>(false);

  // Estado de UI
  const [subVista, setSubVista] = useState<SubVistaHM>('equipos');
  const [metricaMensual, setMetricaMensual] = useState<'usd' | 'horas'>('usd');
  const [mostrarConciliacion, setMostrarConciliacion] = useState<boolean>(false);
  const [mostrarOtrosDetalle, setMostrarOtrosDetalle] = useState<boolean>(false);
  const [ordenCol, setOrdenCol] = useState<OrdenEquipoCol>('totalUsd');
  const [ordenAsc, setOrdenAsc] = useState<boolean>(false);
  const [paginaRegistros, setPaginaRegistros] = useState<number>(1);
  const REGISTROS_POR_PAGINA = 100;

  // Drill-down jerárquico por doble clic: equipo -> proyectos -> registros (§7.5)
  const [equipoDrill, setEquipoDrill] = useState<ResumenEquipoHM | null>(null);
  const [proyectoExpandidoKey, setProyectoExpandidoKey] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    getHorasMaquinaData({
      filtrosGlobales: filtros,
      zonaLocal: zonaLocal !== 'TODAS' ? zonaLocal : undefined,
      tipoEquipoLocal: tipoEquipoLocal !== 'TODOS' ? tipoEquipoLocal : undefined,
      proyectoLocal: proyectoLocal !== 'TODOS' ? proyectoLocal : undefined,
    })
      .then((res) => {
        if (!active) return;
        setData(res);
        setPaginaRegistros(1);
        setEquipoDrill(null);
        setProyectoExpandidoKey(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Error cargando información de Horas Máquina.'
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [filtros, zonaLocal, tipoEquipoLocal, proyectoLocal]);

  // Filtrado por buscador y ordenamiento de "Horas acumuladas por equipo"
  const equiposFiltrados = useMemo(() => {
    if (!data) return [];
    const q = busqueda.trim().toLowerCase();
    const list = data.porEquipo.filter((eq) => {
      if (soloDiferencias && !eq.tieneDiferenciaValidacion) return false;
      if (!q) return true;
      return (
        (eq.codigoEquipo || '').toLowerCase().includes(q) ||
        eq.equipo.toLowerCase().includes(q) ||
        eq.tipoEquipo.toLowerCase().includes(q) ||
        eq.zonas.some((z) => z.toLowerCase().includes(q)) ||
        eq.proyectos.some(
          (p) =>
            p.cuentaAux.toLowerCase().includes(q) ||
            p.nombreProyecto.toLowerCase().includes(q)
        )
      );
    });

    const mult = ordenAsc ? 1 : -1;
    return [...list].sort((a, b) => {
      switch (ordenCol) {
        case 'equipo':
          return a.equipo.localeCompare(b.equipo) * mult;
        case 'tipoEquipo':
          return a.tipoEquipo.localeCompare(b.tipoEquipo) * mult;
        case 'tarifaUsd':
          return ((a.tarifaUsd ?? -1) - (b.tarifaUsd ?? -1)) * mult;
        case 'horas':
          return ((a.horas ?? -1) - (b.horas ?? -1)) * mult;
        case 'totalUsd':
        default:
          return (a.totalUsd - b.totalUsd) * mult;
      }
    });
  }, [data, busqueda, soloDiferencias, ordenCol, ordenAsc]);

  const proyectosFiltrados = useMemo(() => {
    if (!data) return [];
    const q = busqueda.trim().toLowerCase();
    return data.porProyecto.filter((p) => {
      if (soloDiferencias && p.registrosConDiferencia === 0) return false;
      if (!q) return true;
      return (
        p.cuentaAux.toLowerCase().includes(q) ||
        p.nombre.toLowerCase().includes(q) ||
        p.zonas.some((z) => z.toLowerCase().includes(q))
      );
    });
  }, [data, busqueda, soloDiferencias]);

  const registrosFiltrados = useMemo(() => {
    if (!data) return [];
    const q = busqueda.trim().toLowerCase();
    return data.registros.filter((r) => {
      if (soloDiferencias && !r.tieneDiferenciaValidacion) return false;
      if (!q) return true;
      return (
        (r.codigoEquipo || '').toLowerCase().includes(q) ||
        r.equipo.toLowerCase().includes(q) ||
        r.tipoEquipo.toLowerCase().includes(q) ||
        r.zona.toLowerCase().includes(q) ||
        r.cuentaAux.toLowerCase().includes(q) ||
        r.proyectoNombre.toLowerCase().includes(q) ||
        (r.actividad || '').toLowerCase().includes(q) ||
        (r.vale || '').toLowerCase().includes(q)
      );
    });
  }, [data, busqueda, soloDiferencias]);

  const totalPaginasRegistros = Math.max(
    1,
    Math.ceil(registrosFiltrados.length / REGISTROS_POR_PAGINA)
  );

  const registrosPaginados = useMemo(() => {
    const start = (paginaRegistros - 1) * REGISTROS_POR_PAGINA;
    return registrosFiltrados.slice(start, start + REGISTROS_POR_PAGINA);
  }, [registrosFiltrados, paginaRegistros]);

  const maxValorMensual = useMemo(() => {
    if (!data) return 1;
    let max = 0;
    for (const m of data.distribucionMensual) {
      if (m.sinDatos) continue;
      const v = metricaMensual === 'usd' ? m.totalUsd : m.horas || 0;
      if (v > max) max = v;
    }
    return max > 0 ? max : 1;
  }, [data, metricaMensual]);

  const handleOrdenar = (col: OrdenEquipoCol) => {
    if (ordenCol === col) {
      setOrdenAsc((prev) => !prev);
    } else {
      setOrdenCol(col);
      setOrdenAsc(false);
    }
  };

  const handleAbrirExploradorGeneral = () => {
    if (!data) return;
    abrirExplorador({
      categoria: 'Horas Máquina',
      agruparPor: 'proyecto',
      tituloOrigen: `Horas Máquina · ${data.periodoLabel}`,
      montoOrigenEsperado: data.kpis.gastoTotalUsd,
    });
  };

  const handleAbrirDrillEquipo = (eq: ResumenEquipoHM) => {
    setEquipoDrill(eq);
    setProyectoExpandidoKey(eq.proyectos.length === 1 ? eq.proyectos[0].cuentaAux : null);
  };

  const handleExportarExcel = () => {
    if (!data) return;
    const wb = XLSX.utils.book_new();

    const hojaEquipos = data.porEquipo.map((eq) => ({
      Código: eq.codigoEquipo || INFORMACION_NO_DISPONIBLE,
      Equipo: eq.equipo,
      Tipo: eq.tipoEquipo,
      'Tipo origen': eq.tipoEquipoOriginal || INFORMACION_NO_DISPONIBLE,
      Zonas: eq.zonas.join(', '),
      'Tarifa USD/h': eq.tarifaUsd ?? INFORMACION_NO_DISPONIBLE,
      Horas: eq.horas ?? INFORMACION_NO_DISPONIBLE,
      'Total USD': Math.round(eq.totalUsd * 100) / 100,
      'Esperado (h × tarifa)': eq.esperadoUsd !== null ? Math.round(eq.esperadoUsd * 100) / 100 : INFORMACION_NO_DISPONIBLE,
      'Diferencia USD': eq.diferenciaValidacionUsd !== null ? Math.round(eq.diferenciaValidacionUsd * 100) / 100 : INFORMACION_NO_DISPONIBLE,
      Validación:
        eq.validacionEstado === 'cuadra'
          ? 'OK'
          : eq.validacionEstado === 'diferencia'
          ? 'Con diferencia'
          : INFORMACION_NO_DISPONIBLE,
      Proyectos: eq.proyectosCount,
      Registros: eq.registrosCount,
    }));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(hojaEquipos),
      'Horas por Equipo'
    );

    const hojaProyectos = data.porProyecto.map((p) => ({
      'Cuenta Auxiliar': p.cuentaAux,
      Proyecto: p.nombre,
      Clasificación: p.clasificacion,
      Zonas: p.zonas.join(', '),
      Equipos: p.equiposCount,
      Horas: p.horas ?? INFORMACION_NO_DISPONIBLE,
      'Total USD': Math.round(p.totalUsd * 100) / 100,
      'Ajuste USD': Math.round(p.ajusteUsd * 100) / 100,
      '% Participación': Math.round(p.porcentaje * 100) / 100,
      Registros: p.registrosCount,
      'Con diferencia': p.registrosConDiferencia,
    }));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(hojaProyectos),
      'Por Proyecto'
    );

    const hojaMensual = data.distribucionMensual.map((m) => ({
      Mes: `${m.mesNombre} ${m.anio}`,
      Estado: m.etiquetaEstado,
      Camiones: m.sinDatos ? PENDIENTE_DE_CARGA : Math.round(m.porTipoUsd.Camiones * 100) / 100,
      Chutos: m.sinDatos ? PENDIENTE_DE_CARGA : Math.round(m.porTipoUsd.Chutos * 100) / 100,
      'Equipos especiales': m.sinDatos ? PENDIENTE_DE_CARGA : Math.round(m.porTipoUsd['Equipos especiales'] * 100) / 100,
      Grúas: m.sinDatos ? PENDIENTE_DE_CARGA : Math.round(m.porTipoUsd['Grúas'] * 100) / 100,
      Montacargas: m.sinDatos ? PENDIENTE_DE_CARGA : Math.round(m.porTipoUsd.Montacargas * 100) / 100,
      'Otros / Sin clasificar': m.sinDatos ? PENDIENTE_DE_CARGA : Math.round(m.porTipoUsd['Otros / Sin clasificar'] * 100) / 100,
      'Total USD': m.sinDatos ? PENDIENTE_DE_CARGA : Math.round(m.totalUsd * 100) / 100,
      'Horas (h)': m.sinDatos ? PENDIENTE_DE_CARGA : m.horas ?? INFORMACION_NO_DISPONIBLE,
    }));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(hojaMensual),
      'Distribución Mensual'
    );

    const hojaRegistros = data.registros.map((r) => ({
      Fecha: r.fecha || INFORMACION_NO_DISPONIBLE,
      Mes: `${r.mesCorto} ${r.anio}`,
      Zona: r.zona,
      'Cuenta Auxiliar': r.cuentaAux,
      Proyecto: r.proyectoNombre,
      Código: r.codigoEquipo || INFORMACION_NO_DISPONIBLE,
      Equipo: r.equipo,
      'Tipo de Equipo': r.tipoEquipo,
      'Tarifa USD/h': r.tarifaUsd ?? INFORMACION_NO_DISPONIBLE,
      Horas: r.horas ?? INFORMACION_NO_DISPONIBLE,
      'Total USD': Math.round(r.totalUsd * 100) / 100,
      'Esperado (h × tarifa)': r.esperadoUsd !== null ? Math.round(r.esperadoUsd * 100) / 100 : INFORMACION_NO_DISPONIBLE,
      'Diferencia USD': r.diferenciaValidacionUsd !== null ? Math.round(r.diferenciaValidacionUsd * 100) / 100 : INFORMACION_NO_DISPONIBLE,
      Origen: r.origen,
      Vale: r.vale || '',
      Actividad: r.actividad || '',
    }));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(hojaRegistros),
      'Registros Unificados'
    );

    if (data.conciliacion.mensual.length > 0) {
      const hojaConc = data.conciliacion.mensual.map((c) => ({
        Mes: `${c.mesNombre} ${data.anio}`,
        Estado: c.estadoCierre === 'cerrado' ? 'Cerrado' : 'Preliminar',
        'HM Pantalla USD': c.sinDatosHM ? PENDIENTE_DE_CARGA : Math.round(c.horasMaquinaUsd * 100) / 100,
        'Servicio Central USD': c.sinDatosCentral || c.servicioCentralUsd === null ? PENDIENTE_DE_CARGA : Math.round(c.servicioCentralUsd * 100) / 100,
        'Diferencia USD': c.diferenciaUsd !== null ? Math.round(c.diferenciaUsd * 100) / 100 : '',
        Cuadra: c.cuadra ? 'Sí' : 'No',
        Nota: c.nota,
      }));
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(hojaConc),
        'Conciliación Central'
      );
    }

    const nombreArchivo = `SIGMA_Horas_Maquina_${data.anio}_${data.periodoLabel.replace(/[^a-zA-Z0-9]+/g, '_')}.xlsx`;
    XLSX.writeFile(wb, nombreArchivo);
  };

  // ============================================================================
  // Render
  // ============================================================================

  if (loading && !data) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
        <div className="w-8 h-8 border-2 border-[#0f1e36] border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-sm font-semibold text-slate-700">
          Cargando registros de Horas Máquina...
        </p>
        <p className="text-xs text-slate-500">
          Consultando Master Oficial (2024–jun 2026) y Preliminar Drive (jul 2026+)
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-rose-50 border border-rose-200 rounded-2xl p-6 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
        <div>
          <h3 className="text-sm font-bold text-rose-900">
            Error al cargar Horas Máquina
          </h3>
          <p className="text-xs text-rose-700 mt-1">{error}</p>
        </div>
      </div>
    );
  }

  if (!data) return null;

  if (data.requiereSesionSupabase) {
    return (
      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 flex items-start gap-3">
        <Lock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <div>
          <h3 className="text-sm font-bold text-amber-900">
            Sesión requerida en Supabase
          </h3>
          <p className="text-xs text-amber-800 mt-1">{data.mensajeEstado}</p>
        </div>
      </div>
    );
  }

  const badgeEstadoClass = data.sinDatos
    ? 'bg-slate-100 text-slate-700 border-slate-300'
    : data.estadoCierre === 'cerrado'
    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
    : data.estadoCierre === 'preliminar'
    ? 'bg-amber-50 text-amber-800 border-amber-200'
    : 'bg-indigo-50 text-indigo-800 border-indigo-200';

  const tieneFiltrosLocales =
    zonaLocal !== 'TODAS' ||
    tipoEquipoLocal !== 'TODOS' ||
    proyectoLocal !== 'TODOS' ||
    busqueda.trim().length > 0 ||
    soloDiferencias;

  // Avisos de lectura del servicio (la nota de conciliación ya se muestra en su propio panel)
  const avisosLectura = data.advertencias.filter(
    (a) => a && a !== data.conciliacion?.notaGeneral
  );

  return (
    <div className="space-y-5">
      {avisosLectura.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <ul className="text-xs text-amber-900 space-y-1">
            {avisosLectura.map((a, i) => (
              <li key={i}>{a}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Encabezado y controles de filtro propios de HM (§7.5) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="p-1.5 rounded-lg bg-[#0f1e36] text-white">
                <Truck className="w-4 h-4" />
              </span>
              <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">
                Horas Máquina (HM)
              </h2>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${badgeEstadoClass}`}
              >
                {data.estadoCierre === 'cerrado' && !data.sinDatos && (
                  <Lock className="w-3 h-3" />
                )}
                {data.etiquetaEstado}
              </span>
              <span className="text-xs font-semibold text-slate-500">
                · {data.periodoLabel}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Tabla unificada de registros de Pellas, Briquetas, PMH y Macagua/Tocoma con validación{' '}
              <span className="font-mono font-semibold text-slate-700">
                Total = horas × tarifa
              </span>
              . Por ahora solo Pellas tiene datos en Drive; Briquetas, PMH y Macagua/Tocoma se muestran en 0 hasta recibir sus archivos (D25). Doble clic en un equipo para ver proyectos y registros.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {loading && (
              <span className="text-xs font-semibold text-slate-500 animate-pulse">
                Actualizando...
              </span>
            )}
            <button
              type="button"
              onClick={handleExportarExcel}
              disabled={data.sinDatos && data.registros.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#0f1e36] text-white hover:bg-slate-800 disabled:opacity-40 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar Excel
            </button>
          </div>
        </div>

        {/* Filtros específicos de Horas Máquina: Zona, Tipo de equipo, Proyecto y Buscador */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-3 border-t border-slate-100">
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              <MapPin className="w-3 h-3 inline mr-1" />
              Zona
            </label>
            <select
              value={zonaLocal}
              onChange={(e) => setZonaLocal(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="TODAS">Todas las zonas</option>
              {data.zonasDisponibles.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              <Truck className="w-3 h-3 inline mr-1" />
              Tipo de equipo
            </label>
            <select
              value={tipoEquipoLocal}
              onChange={(e) => setTipoEquipoLocal(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="TODOS">Todos los tipos</option>
              {TODOS_TIPOS_EQUIPO_HM.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              <Building2 className="w-3 h-3 inline mr-1" />
              Proyecto (HM)
            </label>
            <select
              value={proyectoLocal}
              onChange={(e) => setProyectoLocal(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="TODOS">Todos los proyectos</option>
              {data.proyectosDisponibles.map((p) => (
                <option key={p.cuentaAux} value={p.cuentaAux}>
                  {p.cuentaAux} · {p.nombre}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              <Search className="w-3 h-3 inline mr-1" />
              Buscar equipo, código, proyecto o actividad
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={busqueda}
                onChange={(e) => {
                  setBusqueda(e.target.value);
                  setPaginaRegistros(1);
                }}
                placeholder="Ej. Grúa, PMH, TTE-C-0671..."
                className="w-full px-2.5 py-1.5 text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="button"
                onClick={() => setSoloDiferencias((v) => !v)}
                className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                  soloDiferencias
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
                title="Filtrar solo equipos o registros con diferencia en Total = horas × tarifa"
              >
                <Filter className="w-3 h-3" />
                Diferencias
              </button>
              {tieneFiltrosLocales && (
                <button
                  type="button"
                  onClick={() => {
                    setZonaLocal('TODAS');
                    setTipoEquipoLocal('TODOS');
                    setProyectoLocal('TODOS');
                    setBusqueda('');
                    setSoloDiferencias(false);
                  }}
                  className="shrink-0 p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
                  title="Limpiar filtros locales de HM"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* KPIs principales (§7.5) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* KPI 1: Gasto en HM (USD) */}
        <div
          onDoubleClick={handleAbrirExploradorGeneral}
          title="Doble clic para abrir en Explorador de Detalle"
          className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 cursor-pointer hover:border-blue-400 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Gasto en HM (USD)
            </span>
            <span className="p-1.5 rounded-lg bg-blue-50 text-blue-700">
              <DollarSign className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-black text-slate-900 tabular-nums">
            {data.sinDatos ? (
              <span className="text-base font-bold text-slate-500">
                {PENDIENTE_DE_CARGA}
              </span>
            ) : (
              formatUSDVE(data.kpis.gastoTotalUsd)
            )}
          </div>
          {!data.sinDatos && data.kpis.ajusteNormalizacionUsd !== 0 && (
            <div className="mt-1 text-[11px] font-semibold text-amber-700">
              Ajuste (D13): {formatUSDVE(data.kpis.ajusteNormalizacionUsd)} · Total:{' '}
              {formatUSDVE(data.kpis.gastoConAjusteUsd)}
            </div>
          )}
          <div className="mt-1.5 text-[11px] text-slate-500">
            {data.kpis.totalProyectos} proyectos · {data.kpis.totalRegistros} registros
          </div>
        </div>

        {/* KPI 2: Horas máquina acumuladas (h) */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Horas máquina acumuladas (h)
            </span>
            <span className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-black text-slate-900 tabular-nums">
            {data.sinDatos ? (
              <span className="text-base font-bold text-slate-500">
                {PENDIENTE_DE_CARGA}
              </span>
            ) : data.kpis.horasAcumuladas !== null ? (
              `${formatNumeroVE(data.kpis.horasAcumuladas, 1)} h`
            ) : (
              <span className="text-sm font-semibold italic text-slate-500">
                {INFORMACION_NO_DISPONIBLE}
              </span>
            )}
          </div>
          <div className="mt-1.5 text-[11px] text-slate-500">
            {data.kpis.fuenteHoras === 'sigma_oficial_mod_hm'
              ? 'Fuente horas: sigma_oficial_mod_hm (Master Oficial)'
              : data.kpis.fuenteHoras === 'mixta'
              ? 'Fuente horas: registros + sigma_oficial_mod_hm'
              : data.kpis.fuenteHoras === 'registros'
              ? `${data.kpis.totalEquipos} equipos con actividad`
              : 'Sin horas registradas en origen'}
          </div>
        </div>

        {/* KPI 3: Tarifa promedio y Equipos */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Tarifa efectiva / Equipos
            </span>
            <span className="p-1.5 rounded-lg bg-violet-50 text-violet-700">
              <Layers className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-black text-slate-900 tabular-nums">
            {data.sinDatos ? (
              <span className="text-base font-bold text-slate-500">
                {PENDIENTE_DE_CARGA}
              </span>
            ) : data.kpis.tarifaPromedioUsd !== null ? (
              `${formatUSDVE(data.kpis.tarifaPromedioUsd, true)}/h`
            ) : (
              <span className="text-sm font-semibold italic text-slate-500">
                {INFORMACION_NO_DISPONIBLE}
              </span>
            )}
          </div>
          <div className="mt-1.5 text-[11px] text-slate-500">
            {data.kpis.totalEquipos} equipos distintos en el período
          </div>
        </div>

        {/* KPI 4: Validación Total = horas × tarifa */}
        <div
          className={`rounded-2xl border shadow-xs p-5 ${
            data.kpis.registrosConDiferencia > 0
              ? 'bg-rose-50/70 border-rose-200'
              : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
              Validación Total = h × tarifa
            </span>
            {data.kpis.registrosConDiferencia > 0 ? (
              <ShieldAlert className="w-4 h-4 text-rose-600" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            )}
          </div>
          <div className="mt-2 text-xl font-black tabular-nums">
            {data.sinDatos ? (
              <span className="text-base font-bold text-slate-500">
                {PENDIENTE_DE_CARGA}
              </span>
            ) : data.kpis.registrosConDiferencia > 0 ? (
              <span className="text-rose-700">
                {formatNumeroVE(data.kpis.registrosConDiferencia)} con diferencia
              </span>
            ) : data.kpis.totalRegistros > 0 &&
              data.kpis.registrosSinValidacion === data.kpis.totalRegistros ? (
              <span className="text-sm font-semibold italic text-slate-500">
                {INFORMACION_NO_DISPONIBLE}
              </span>
            ) : (
              <span className="text-emerald-700">Sin diferencias</span>
            )}
          </div>
          <div className="mt-1.5 text-[11px] text-slate-600">
            {data.kpis.registrosConDiferencia > 0 ? (
              <>
                Dif. neta:{' '}
                <strong className="text-rose-800">
                  {formatUSDVE(data.kpis.montoDiferenciaValidacionUsd, true)}
                </strong>
              </>
            ) : data.kpis.registrosSinValidacion > 0 ? (
              `${formatNumeroVE(data.kpis.registrosSinValidacion)} registros sin tarifa u horas en origen`
            ) : (
              'Todos los registros verificados cuadran.'
            )}
          </div>
        </div>
      </div>

      {/* Aviso de Conciliación vs Servicio Central y Otros / Sin clasificar */}
      <div className="space-y-2">
        {data.conciliacion.disponible && (
          <div
            className={`rounded-xl border px-4 py-3 text-xs flex flex-col gap-2 ${
              data.conciliacion.cuadraPeriodo
                ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {data.conciliacion.cuadraPeriodo ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                )}
                <span className="font-bold">
                  Conciliación con Servicio Central:
                </span>
                <span>{data.conciliacion.notaGeneral}</span>
                {data.conciliacion.diferenciaPeriodoUsd !== null &&
                  !data.conciliacion.cuadraPeriodo && (
                    <span className="font-mono font-bold bg-amber-100 px-2 py-0.5 rounded">
                      Dif. período: {formatUSDVE(data.conciliacion.diferenciaPeriodoUsd, true)}
                    </span>
                  )}
              </div>
              <button
                type="button"
                onClick={() => setMostrarConciliacion((v) => !v)}
                className="font-bold underline hover:opacity-80 cursor-pointer"
              >
                {mostrarConciliacion
                  ? 'Ocultar detalle mensual'
                  : 'Ver conciliación mes a mes'}
              </button>
            </div>

            {mostrarConciliacion && (
              <div className="overflow-x-auto bg-white rounded-lg border border-slate-200 mt-1">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                    <tr>
                      <th className="text-left px-3 py-2">Mes</th>
                      <th className="text-left px-3 py-2">Estado</th>
                      <th className="text-right px-3 py-2">HM Pantalla (USD)</th>
                      <th className="text-right px-3 py-2">Servicio Central (USD)</th>
                      <th className="text-right px-3 py-2">Diferencia</th>
                      <th className="text-left px-3 py-2">Observación</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {data.conciliacion.mensual.map((c) => (
                      <tr
                        key={c.mes}
                        className={!c.cuadra ? 'bg-amber-50/50' : ''}
                      >
                        <td className="px-3 py-1.5 font-semibold">
                          {c.mesNombre} {data.anio}
                        </td>
                        <td className="px-3 py-1.5">
                          <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100">
                            {c.estadoCierre === 'cerrado' ? 'Cerrado' : 'Preliminar'}
                          </span>
                        </td>
                        <td className="px-3 py-1.5 text-right font-mono">
                          {c.sinDatosHM ? (
                            <span className="italic text-slate-400">
                              {PENDIENTE_DE_CARGA}
                            </span>
                          ) : (
                            formatUSDVE(c.horasMaquinaUsd, true)
                          )}
                        </td>
                        <td className="px-3 py-1.5 text-right font-mono">
                          {c.sinDatosCentral || c.servicioCentralUsd === null ? (
                            <span className="italic text-slate-400">
                              {PENDIENTE_DE_CARGA}
                            </span>
                          ) : (
                            formatUSDVE(c.servicioCentralUsd, true)
                          )}
                        </td>
                        <td
                          className={`px-3 py-1.5 text-right font-mono font-bold ${
                            !c.cuadra ? 'text-rose-700' : 'text-emerald-700'
                          }`}
                        >
                          {c.diferenciaUsd !== null
                            ? formatUSDVE(c.diferenciaUsd, true)
                            : '—'}
                        </td>
                        <td className="px-3 py-1.5 text-[11px] text-slate-600">
                          {c.nota}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {data.otrosSinClasificar.registrosCount > 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-700">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Info className="w-4 h-4 text-slate-500 shrink-0" />
                <span>
                  <strong>Otros / Sin clasificar:</strong>{' '}
                  {formatNumeroVE(data.otrosSinClasificar.equiposCount)} equipos ·{' '}
                  {formatNumeroVE(data.otrosSinClasificar.registrosCount)} registros ·{' '}
                  <strong>{formatUSDVE(data.otrosSinClasificar.totalUsd)}</strong> (no
                  coinciden con los 5 tipos de equipo estándar).
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMostrarOtrosDetalle((v) => !v)}
                className="font-bold text-slate-700 underline cursor-pointer"
              >
                {mostrarOtrosDetalle ? 'Ocultar' : 'Ver tipos de origen'}
              </button>
            </div>
            {mostrarOtrosDetalle && (
              <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {data.otrosSinClasificar.detalleTiposOriginales.map((d) => (
                  <div
                    key={d.tipoOriginal}
                    className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 flex items-center justify-between gap-2"
                  >
                    <span className="truncate font-semibold text-slate-800">
                      {d.tipoOriginal}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-slate-600">
                      {d.equipos} eq · {d.registros} reg · {formatUSDVE(d.totalUsd)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Distribución mensual por tipo de equipo (§7.5) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              Distribución mensual por tipo de equipo ({data.anio})
            </h3>
            <p className="text-xs text-slate-500">
              Camiones, Chutos, Equipos especiales, Grúas y Montacargas
            </p>
          </div>
          <div className="inline-flex p-1 bg-slate-100 rounded-lg border border-slate-200 self-start">
            <button
              type="button"
              onClick={() => setMetricaMensual('usd')}
              className={`px-3 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                metricaMensual === 'usd'
                  ? 'bg-[#0f1e36] text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              USD
            </button>
            <button
              type="button"
              onClick={() => setMetricaMensual('horas')}
              className={`px-3 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                metricaMensual === 'horas'
                  ? 'bg-[#0f1e36] text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Horas (h)
            </button>
          </div>
        </div>

        {/* Leyenda de tipos de equipo */}
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-600">
          {TODOS_TIPOS_EQUIPO_HM.map((tipo) => (
            <button
              key={tipo}
              type="button"
              onClick={() =>
                setTipoEquipoLocal((prev) => (prev === tipo ? 'TODOS' : tipo))
              }
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border transition-colors cursor-pointer ${
                tipoEquipoLocal === tipo
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-slate-50 hover:bg-slate-100'
              }`}
            >
              <span className={`w-2.5 h-2.5 rounded-full ${COLORES_TIPO_EQUIPO[tipo].dot}`} />
              <span>{tipo}</span>
            </button>
          ))}
        </div>

        {/* Gráfico de barras apiladas (12 meses) */}
        <div className="grid grid-cols-12 gap-2 items-end h-48 pt-4 pb-2 border-b border-slate-100">
          {data.distribucionMensual.map((m) => {
            const totalVal =
              metricaMensual === 'usd' ? m.totalUsd : m.horas || 0;
            const alturaTotalPct = m.sinDatos
              ? 0
              : Math.max(totalVal > 0 ? 4 : 0, (totalVal / maxValorMensual) * 100);
            const esMesConsultado = data.mesesConsultados.includes(m.mes);

            return (
              <div
                key={m.mes}
                className="flex flex-col items-center h-full justify-end group relative"
              >
                {/* Valor superior */}
                <div className="text-[10px] font-bold text-slate-600 mb-1 truncate max-w-full">
                  {m.sinDatos
                    ? '—'
                    : metricaMensual === 'usd'
                    ? totalVal > 0
                      ? formatUSDVE(totalVal)
                      : '—'
                    : m.horas !== null && m.horas > 0
                    ? `${formatNumeroVE(m.horas, 0)}h`
                    : '—'}
                </div>

                {/* Barra apilada */}
                <div className="w-full max-w-[38px] flex-1 flex items-end justify-center">
                  {m.sinDatos ? (
                    <div
                      className="w-full h-6 rounded-t border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center"
                      title={`${m.mesNombre} ${m.anio}: ${PENDIENTE_DE_CARGA}`}
                    >
                      <span className="text-[8px] font-bold text-slate-400">
                        Pend.
                      </span>
                    </div>
                  ) : (
                    <div
                      style={{ height: `${alturaTotalPct}%` }}
                      className={`w-full rounded-t overflow-hidden flex flex-col-reverse transition-all ${
                        esMesConsultado ? 'ring-2 ring-[#0f1e36]/40' : 'opacity-80'
                      }`}
                      title={`${m.mesNombre} ${m.anio}: ${
                        metricaMensual === 'usd'
                          ? formatUSDVE(m.totalUsd)
                          : m.horas !== null
                          ? `${formatNumeroVE(m.horas, 1)} h`
                          : INFORMACION_NO_DISPONIBLE
                      }`}
                    >
                      {TODOS_TIPOS_EQUIPO_HM.map((tipo) => {
                        const segVal =
                          metricaMensual === 'usd'
                            ? m.porTipoUsd[tipo]
                            : m.porTipoHoras[tipo] || 0;
                        if (segVal <= 0 || totalVal <= 0) return null;
                        const segPct = (segVal / totalVal) * 100;
                        return (
                          <div
                            key={tipo}
                            style={{ height: `${segPct}%` }}
                            className={`w-full ${COLORES_TIPO_EQUIPO[tipo].bar}`}
                            title={`${tipo}: ${
                              metricaMensual === 'usd'
                                ? formatUSDVE(segVal)
                                : `${formatNumeroVE(segVal, 1)} h`
                            }`}
                          />
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Etiqueta mes */}
                <div
                  className={`mt-1.5 text-[11px] font-bold ${
                    esMesConsultado ? 'text-[#0f1e36]' : 'text-slate-500'
                  }`}
                >
                  {m.mesCorto}
                </div>
              </div>
            );
          })}
        </div>

        {/* Tabla compacta mensual por tipo de equipo */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
              <tr>
                <th className="text-left px-2.5 py-2 sticky left-0 bg-slate-50">
                  Tipo de equipo
                </th>
                {data.distribucionMensual.map((m) => (
                  <th
                    key={m.mes}
                    className={`text-right px-2 py-2 ${
                      data.mesesConsultados.includes(m.mes)
                        ? 'text-[#0f1e36] bg-blue-50/40'
                        : ''
                    }`}
                  >
                    {m.mesCorto}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {TODOS_TIPOS_EQUIPO_HM.map((tipo) => {
                const hayAlgunValor = data.distribucionMensual.some((m) =>
                  metricaMensual === 'usd'
                    ? m.porTipoUsd[tipo] > 0
                    : (m.porTipoHoras[tipo] || 0) > 0
                );
                if (tipo === 'Otros / Sin clasificar' && !hayAlgunValor) return null;
                return (
                  <tr key={tipo} className="hover:bg-slate-50">
                    <td className="px-2.5 py-1.5 font-semibold text-slate-800 sticky left-0 bg-white whitespace-nowrap">
                      <span
                        className={`inline-block w-2 h-2 rounded-full mr-1.5 ${COLORES_TIPO_EQUIPO[tipo].dot}`}
                      />
                      {tipo}
                    </td>
                    {data.distribucionMensual.map((m) => {
                      if (m.sinDatos) {
                        return (
                          <td
                            key={m.mes}
                            className="px-2 py-1.5 text-right text-[10px] italic text-slate-400 whitespace-nowrap"
                          >
                            {PENDIENTE_DE_CARGA}
                          </td>
                        );
                      }
                      const val =
                        metricaMensual === 'usd'
                          ? m.porTipoUsd[tipo]
                          : m.porTipoHoras[tipo];
                      return (
                        <td
                          key={m.mes}
                          className={`px-2 py-1.5 text-right font-mono tabular-nums whitespace-nowrap ${
                            data.mesesConsultados.includes(m.mes)
                              ? 'bg-blue-50/20 font-semibold text-slate-900'
                              : 'text-slate-600'
                          }`}
                        >
                          {metricaMensual === 'usd'
                            ? val && val > 0
                              ? formatUSDVE(val)
                              : '—'
                            : val !== null && val > 0
                            ? `${formatNumeroVE(val, 1)}`
                            : '—'}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
              {/* Fila Total */}
              <tr className="bg-slate-100/80 font-extrabold text-slate-900 border-t border-slate-300">
                <td className="px-2.5 py-2 sticky left-0 bg-slate-100">Total HM</td>
                {data.distribucionMensual.map((m) => (
                  <td
                    key={m.mes}
                    className="px-2 py-2 text-right font-mono tabular-nums whitespace-nowrap"
                  >
                    {m.sinDatos ? (
                      <span className="text-[10px] italic font-normal text-slate-500">
                        {PENDIENTE_DE_CARGA}
                      </span>
                    ) : metricaMensual === 'usd' ? (
                      formatUSDVE(m.totalUsd)
                    ) : m.horas !== null ? (
                      `${formatNumeroVE(m.horas, 1)} h`
                    ) : (
                      <span className="text-[10px] italic font-normal text-slate-500">
                        {INFORMACION_NO_DISPONIBLE}
                      </span>
                    )}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Selector de sub-vistas: Horas acumuladas por equipo · Por Proyecto · Tabla unificada */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 pt-4 pb-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSubVista('equipos')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                subVista === 'equipos'
                  ? 'bg-[#0f1e36] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Horas acumuladas por equipo ({formatNumeroVE(equiposFiltrados.length)})
            </button>
            <button
              type="button"
              onClick={() => setSubVista('proyectos')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                subVista === 'proyectos'
                  ? 'bg-[#0f1e36] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Gasto y horas por proyecto ({formatNumeroVE(proyectosFiltrados.length)})
            </button>
            <button
              type="button"
              onClick={() => setSubVista('registros')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                subVista === 'registros'
                  ? 'bg-[#0f1e36] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Tabla unificada de registros ({formatNumeroVE(registrosFiltrados.length)})
            </button>
          </div>
          <span className="text-[11px] text-slate-500">
            {subVista === 'equipos' &&
              'Doble clic en una fila para navegar: equipo → proyectos → registros'}
          </span>
        </div>

        {/* Estado Pendiente de carga */}
        {data.sinDatos ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-base font-bold text-slate-700">
              {PENDIENTE_DE_CARGA}
            </p>
            <p className="text-xs text-slate-500">
              {data.mensajeEstado ||
                `Aún no hay registros de Horas Máquina cargados para ${data.periodoLabel}.`}
            </p>
          </div>
        ) : (
          <>
            {/* SUB-VISTA 1: Tabla "Horas acumuladas por equipo" (§7.5) */}
            {subVista === 'equipos' && (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                    <tr>
                      <th className="text-left px-4 py-2.5">Código</th>
                      <th className="text-left px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() => handleOrdenar('equipo')}
                          className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                        >
                          Equipo
                          <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="text-left px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() => handleOrdenar('tipoEquipo')}
                          className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                        >
                          Tipo
                          <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="text-left px-4 py-2.5">Zona</th>
                      <th className="text-right px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() => handleOrdenar('tarifaUsd')}
                          className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                        >
                          Tarifa USD/h
                          <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="text-right px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() => handleOrdenar('horas')}
                          className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                        >
                          Horas
                          <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="text-right px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() => handleOrdenar('totalUsd')}
                          className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                        >
                          Total USD
                          <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="text-center px-4 py-2.5">
                        Validación (h × t)
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {equiposFiltrados.length === 0 ? (
                      <tr>
                        <td
                          colSpan={8}
                          className="px-4 py-8 text-center text-slate-500"
                        >
                          No se encontraron equipos con los filtros seleccionados.
                        </td>
                      </tr>
                    ) : (
                      equiposFiltrados.map((eq) => (
                        <tr
                          key={eq.equipoKey}
                          onDoubleClick={() => handleAbrirDrillEquipo(eq)}
                          title="Doble clic para ver proyectos y registros de este equipo"
                          className={`cursor-pointer transition-colors ${
                            eq.tieneDiferenciaValidacion
                              ? 'bg-rose-50/50 hover:bg-rose-50'
                              : 'hover:bg-blue-50/40'
                          }`}
                        >
                          <td className="px-4 py-2.5 font-mono text-slate-700 whitespace-nowrap">
                            {eq.codigoEquipo ? (
                              eq.codigoEquipo
                            ) : (
                              <span className="italic text-slate-400 font-sans text-[11px]">
                                {INFORMACION_NO_DISPONIBLE}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 font-semibold text-slate-900">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleAbrirDrillEquipo(eq)}
                                className="text-slate-400 hover:text-blue-700 cursor-pointer"
                                title="Ver proyectos y registros"
                              >
                                <ChevronRight className="w-3.5 h-3.5" />
                              </button>
                              <span>{eq.equipo}</span>
                            </div>
                            <div className="text-[10px] text-slate-500 pl-5">
                              {eq.proyectosCount} proyecto(s) · {eq.registrosCount}{' '}
                              registro(s)
                            </div>
                          </td>
                          <td className="px-4 py-2.5 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${COLORES_TIPO_EQUIPO[eq.tipoEquipo].badge}`}
                            >
                              {eq.tipoEquipo}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">
                            {eq.zonas.join(', ') || '—'}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                            {eq.tarifaUsd !== null ? (
                              <span>
                                {formatUSDVE(eq.tarifaUsd, true)}
                                {eq.tarifaMultiple && (
                                  <span
                                    className="ml-1 text-[10px] text-amber-700 font-sans font-bold"
                                    title={`Tarifas distintas: ${eq.tarifasDistintas
                                      .map((t) => formatUSDVE(t, true))
                                      .join(', ')}`}
                                  >
                                    (var.)
                                  </span>
                                )}
                              </span>
                            ) : (
                              <span className="italic text-slate-400 font-sans text-[11px]">
                                {INFORMACION_NO_DISPONIBLE}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                            {eq.horas !== null ? (
                              `${formatNumeroVE(eq.horas, 1)} h`
                            ) : (
                              <span className="italic text-slate-400 font-sans text-[11px]">
                                {INFORMACION_NO_DISPONIBLE}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-extrabold text-slate-900 tabular-nums whitespace-nowrap">
                            {formatUSDVE(eq.totalUsd)}
                          </td>
                          <td className="px-4 py-2.5 text-center whitespace-nowrap">
                            {eq.validacionEstado === 'cuadra' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <CheckCircle2 className="w-3 h-3" />
                                OK
                              </span>
                            ) : eq.validacionEstado === 'diferencia' ? (
                              <span
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300"
                                title={`Esperado: ${
                                  eq.esperadoUsd !== null
                                    ? formatUSDVE(eq.esperadoUsd, true)
                                    : '—'
                                } · Diferencia: ${
                                  eq.diferenciaValidacionUsd !== null
                                    ? formatUSDVE(eq.diferenciaValidacionUsd, true)
                                    : '—'
                                }`}
                              >
                                <AlertTriangle className="w-3 h-3" />
                                {eq.diferenciaValidacionUsd !== null
                                  ? formatUSDVE(eq.diferenciaValidacionUsd, true)
                                  : 'Dif.'}
                              </span>
                            ) : (
                              <span className="italic text-[11px] text-slate-400">
                                {INFORMACION_NO_DISPONIBLE}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* SUB-VISTA 2: Gasto y horas por proyecto */}
            {subVista === 'proyectos' && (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                    <tr>
                      <th className="text-left px-4 py-2.5">Cuenta</th>
                      <th className="text-left px-4 py-2.5">Proyecto</th>
                      <th className="text-left px-4 py-2.5">Zona(s)</th>
                      <th className="text-right px-4 py-2.5">Equipos</th>
                      <th className="text-right px-4 py-2.5">Horas</th>
                      <th className="text-right px-4 py-2.5">Total USD</th>
                      <th className="text-right px-4 py-2.5">% Part.</th>
                      <th className="text-center px-4 py-2.5">Diferencias</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {proyectosFiltrados.length === 0 ? (
                      <tr>
                        <td
                          colSpan={8}
                          className="px-4 py-8 text-center text-slate-500"
                        >
                          No hay proyectos con registros de Horas Máquina para los filtros actuales.
                        </td>
                      </tr>
                    ) : (
                      proyectosFiltrados.map((p) => (
                        <tr
                          key={p.cuentaAux}
                          onDoubleClick={() => {
                            setProyectoLocal(p.cuentaAux);
                            setSubVista('equipos');
                          }}
                          title="Doble clic para filtrar los equipos de este proyecto"
                          className="hover:bg-blue-50/40 cursor-pointer"
                        >
                          <td className="px-4 py-2.5 font-mono font-bold text-slate-700 whitespace-nowrap">
                            {p.cuentaAux}
                          </td>
                          <td className="px-4 py-2.5 font-semibold text-slate-900">
                            {p.nombre}
                            <div className="text-[10px] text-slate-500">
                              {p.clasificacion} · {p.registrosCount} registro(s)
                            </div>
                          </td>
                          <td className="px-4 py-2.5 text-slate-600">
                            {p.zonas.join(', ') || '—'}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono">
                            {formatNumeroVE(p.equiposCount)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono whitespace-nowrap">
                            {p.horas !== null ? (
                              `${formatNumeroVE(p.horas, 1)} h`
                            ) : (
                              <span className="italic text-slate-400 font-sans text-[11px]">
                                {INFORMACION_NO_DISPONIBLE}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-extrabold text-slate-900 whitespace-nowrap">
                            {formatUSDVE(p.totalUsd)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono text-slate-700 whitespace-nowrap">
                            {formatPorcentajeVE(p.porcentaje)}
                          </td>
                          <td className="px-4 py-2.5 text-center whitespace-nowrap">
                            {p.registrosConDiferencia > 0 ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                                <AlertTriangle className="w-3 h-3" />
                                {p.registrosConDiferencia}
                              </span>
                            ) : (
                              <span className="text-emerald-700 font-bold text-[11px]">
                                OK
                              </span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* SUB-VISTA 3: Una sola tabla unificada (Briquetas, PMH, Macagua/Tocoma + Zona) */}
            {subVista === 'registros' && (
              <div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                      <tr>
                        <th className="text-left px-3 py-2.5">Fecha / Mes</th>
                        <th className="text-left px-3 py-2.5">Zona</th>
                        <th className="text-left px-3 py-2.5">Proyecto</th>
                        <th className="text-left px-3 py-2.5">Código</th>
                        <th className="text-left px-3 py-2.5">Equipo</th>
                        <th className="text-left px-3 py-2.5">Tipo</th>
                        <th className="text-right px-3 py-2.5">Tarifa USD/h</th>
                        <th className="text-right px-3 py-2.5">Horas</th>
                        <th className="text-right px-3 py-2.5">Total USD</th>
                        <th className="text-right px-3 py-2.5">Dif. (h × t)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {registrosPaginados.length === 0 ? (
                        <tr>
                          <td
                            colSpan={10}
                            className="px-4 py-8 text-center text-slate-500"
                          >
                            No se encontraron registros para los filtros seleccionados.
                          </td>
                        </tr>
                      ) : (
                        registrosPaginados.map((r: RegistroHM) => (
                          <tr
                            key={r.id}
                            className={
                              r.tieneDiferenciaValidacion
                                ? 'bg-rose-50/60 hover:bg-rose-50'
                                : 'hover:bg-slate-50'
                            }
                          >
                            <td className="px-3 py-2 whitespace-nowrap text-slate-700">
                              <div className="font-mono">
                                {r.fecha || `${r.mesCorto} ${r.anio}`}
                              </div>
                              <div className="text-[10px] text-slate-400">
                                {r.origen}
                              </div>
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap">
                              <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-semibold text-[11px]">
                                {r.zona}
                              </span>
                            </td>
                            <td className="px-3 py-2">
                              <div className="font-mono font-bold text-slate-800">
                                {r.cuentaAux}
                              </div>
                              <div className="text-[10px] text-slate-500 max-w-[200px] truncate">
                                {r.proyectoNombre}
                              </div>
                            </td>
                            <td className="px-3 py-2 font-mono whitespace-nowrap">
                              {r.codigoEquipo || (
                                <span className="italic text-slate-400 font-sans text-[11px]">
                                  {INFORMACION_NO_DISPONIBLE}
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2 font-semibold text-slate-900">
                              <div>{r.equipo}</div>
                              {r.actividad && (
                                <div className="text-[10px] text-slate-500 max-w-[220px] truncate">
                                  {r.actividad}
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap">
                              <span
                                className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold border ${COLORES_TIPO_EQUIPO[r.tipoEquipo].badge}`}
                              >
                                {r.tipoEquipo}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-right font-mono whitespace-nowrap">
                              {r.tarifaUsd !== null ? (
                                formatUSDVE(r.tarifaUsd, true)
                              ) : (
                                <span className="italic text-slate-400 font-sans text-[11px]">
                                  {INFORMACION_NO_DISPONIBLE}
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2 text-right font-mono whitespace-nowrap">
                              {r.horas !== null ? (
                                `${formatNumeroVE(r.horas, 2)} h`
                              ) : (
                                <span className="italic text-slate-400 font-sans text-[11px]">
                                  {INFORMACION_NO_DISPONIBLE}
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                              {formatUSDVE(r.totalUsd, true)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono whitespace-nowrap">
                              {r.validacionEstado === 'cuadra' ? (
                                <span className="text-emerald-700 font-bold text-[11px]">
                                  OK
                                </span>
                              ) : r.validacionEstado === 'diferencia' ? (
                                <span className="text-rose-700 font-bold">
                                  {formatUSDVE(r.diferenciaValidacionUsd, true)}
                                </span>
                              ) : (
                                <span className="italic text-slate-400 font-sans text-[11px]">
                                  {INFORMACION_NO_DISPONIBLE}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Paginación */}
                {totalPaginasRegistros > 1 && (
                  <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600 bg-slate-50">
                    <span>
                      Mostrando{' '}
                      {formatNumeroVE((paginaRegistros - 1) * REGISTROS_POR_PAGINA + 1)}{' '}
                      a{' '}
                      {formatNumeroVE(
                        Math.min(
                          paginaRegistros * REGISTROS_POR_PAGINA,
                          registrosFiltrados.length
                        )
                      )}{' '}
                      de {formatNumeroVE(registrosFiltrados.length)} registros
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={paginaRegistros <= 1}
                        onClick={() => setPaginaRegistros((p) => Math.max(1, p - 1))}
                        className="px-2.5 py-1 rounded border border-slate-300 bg-white font-semibold disabled:opacity-40 cursor-pointer"
                      >
                        Anterior
                      </button>
                      <span className="font-bold">
                        {paginaRegistros} / {totalPaginasRegistros}
                      </span>
                      <button
                        type="button"
                        disabled={paginaRegistros >= totalPaginasRegistros}
                        onClick={() =>
                          setPaginaRegistros((p) =>
                            Math.min(totalPaginasRegistros, p + 1)
                          )
                        }
                        className="px-2.5 py-1 rounded border border-slate-300 bg-white font-semibold disabled:opacity-40 cursor-pointer"
                      >
                        Siguiente
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Modal Drill-down jerárquico: Equipo → Proyectos → Registros (§7.5) */}
      {equipoDrill && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setEquipoDrill(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[88vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Cabecera del Drill-down */}
            <div className="px-6 py-4 bg-[#0f1e36] text-white flex items-start justify-between gap-4">
              <div>
                <div className="text-[11px] text-slate-300 font-semibold flex items-center gap-1.5">
                  <span>Horas Máquina</span>
                  <ChevronRight className="w-3 h-3" />
                  <span>{equipoDrill.tipoEquipo}</span>
                  <ChevronRight className="w-3 h-3" />
                  <span className="text-white font-bold">
                    {equipoDrill.codigoEquipo || INFORMACION_NO_DISPONIBLE}
                  </span>
                </div>
                <h3 className="text-lg font-extrabold mt-0.5">
                  {equipoDrill.equipo}
                </h3>
                <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-slate-200">
                  <span>
                    Total:{' '}
                    <strong className="text-white">
                      {formatUSDVE(equipoDrill.totalUsd, true)}
                    </strong>
                  </span>
                  <span>
                    Horas:{' '}
                    <strong className="text-white">
                      {equipoDrill.horas !== null
                        ? `${formatNumeroVE(equipoDrill.horas, 2)} h`
                        : INFORMACION_NO_DISPONIBLE}
                    </strong>
                  </span>
                  <span>
                    Tarifa:{' '}
                    <strong className="text-white">
                      {equipoDrill.tarifaUsd !== null
                        ? `${formatUSDVE(equipoDrill.tarifaUsd, true)}/h`
                        : INFORMACION_NO_DISPONIBLE}
                    </strong>
                  </span>
                  <span>
                    Zonas:{' '}
                    <strong className="text-white">
                      {equipoDrill.zonas.join(', ') || '—'}
                    </strong>
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEquipoDrill(null)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Regla de cuadre visible */}
            <div className="px-6 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-600">
                Nivel 2: <strong>{equipoDrill.proyectosCount} proyecto(s)</strong>{' '}
                · Haz clic o doble clic en un proyecto para desplegar sus{' '}
                <strong>{equipoDrill.registrosCount} registro(s)</strong>.
              </span>
              <span className="font-mono font-bold text-emerald-700">
                Cuadre proyectos:{' '}
                {formatUSDVE(
                  equipoDrill.proyectos.reduce((s, p) => s + p.totalUsd, 0),
                  true
                )}{' '}
                = {formatUSDVE(equipoDrill.totalUsd, true)}
              </span>
            </div>

            {/* Contenido: Proyectos -> Registros */}
            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {equipoDrill.proyectos.map((pry: ResumenEquipoProyectoHM) => {
                const abierto = proyectoExpandidoKey === pry.cuentaAux;
                return (
                  <div
                    key={pry.cuentaAux}
                    className="border border-slate-200 rounded-xl overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setProyectoExpandidoKey(abierto ? null : pry.cuentaAux)
                      }
                      onDoubleClick={() =>
                        setProyectoExpandidoKey(abierto ? null : pry.cuentaAux)
                      }
                      className="w-full px-4 py-3 bg-slate-50 hover:bg-blue-50/40 flex flex-wrap items-center justify-between gap-3 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        {abierto ? (
                          <ChevronDown className="w-4 h-4 text-slate-500" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-slate-500" />
                        )}
                        <div>
                          <div className="text-xs font-extrabold text-slate-900">
                            <span className="font-mono text-blue-800 mr-1.5">
                              {pry.cuentaAux}
                            </span>
                            {pry.nombreProyecto}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Zona(s): {pry.zonas.join(', ') || '—'} ·{' '}
                            {pry.registrosCount} registro(s)
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-4 text-xs font-mono">
                        <span className="text-slate-600">
                          {pry.horas !== null
                            ? `${formatNumeroVE(pry.horas, 2)} h`
                            : INFORMACION_NO_DISPONIBLE}
                        </span>
                        <span className="font-extrabold text-slate-900">
                          {formatUSDVE(pry.totalUsd, true)}
                        </span>
                        {pry.tieneDiferenciaValidacion && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-sans font-bold bg-rose-100 text-rose-800 border border-rose-200">
                            Dif.{' '}
                            {pry.diferenciaValidacionUsd !== null
                              ? formatUSDVE(pry.diferenciaValidacionUsd, true)
                              : ''}
                          </span>
                        )}
                      </div>
                    </button>

                    {abierto && (
                      <div className="overflow-x-auto border-t border-slate-200 bg-white">
                        <table className="w-full text-xs">
                          <thead className="bg-slate-50/70 text-slate-500 font-bold border-b border-slate-200">
                            <tr>
                              <th className="text-left px-3 py-2">Fecha</th>
                              <th className="text-left px-3 py-2">Zona</th>
                              <th className="text-left px-3 py-2">Vale / Actividad</th>
                              <th className="text-right px-3 py-2">Horas</th>
                              <th className="text-right px-3 py-2">Tarifa USD/h</th>
                              <th className="text-right px-3 py-2">Esperado (h×t)</th>
                              <th className="text-right px-3 py-2">Total USD</th>
                              <th className="text-right px-3 py-2">Diferencia</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {pry.registros.map((reg) => (
                              <tr
                                key={reg.id}
                                className={
                                  reg.tieneDiferenciaValidacion
                                    ? 'bg-rose-50/50'
                                    : ''
                                }
                              >
                                <td className="px-3 py-2 font-mono whitespace-nowrap">
                                  {reg.fecha || `${reg.mesCorto} ${reg.anio}`}
                                </td>
                                <td className="px-3 py-2 whitespace-nowrap">
                                  {reg.zona}
                                </td>
                                <td className="px-3 py-2">
                                  <div className="text-slate-800">
                                    {reg.actividad || reg.descripcion || '—'}
                                  </div>
                                  {reg.vale && (
                                    <div className="text-[10px] font-mono text-slate-400">
                                      Vale: {reg.vale}
                                    </div>
                                  )}
                                </td>
                                <td className="px-3 py-2 text-right font-mono whitespace-nowrap">
                                  {reg.horas !== null
                                    ? `${formatNumeroVE(reg.horas, 2)} h`
                                    : INFORMACION_NO_DISPONIBLE}
                                </td>
                                <td className="px-3 py-2 text-right font-mono whitespace-nowrap">
                                  {reg.tarifaUsd !== null
                                    ? formatUSDVE(reg.tarifaUsd, true)
                                    : INFORMACION_NO_DISPONIBLE}
                                </td>
                                <td className="px-3 py-2 text-right font-mono whitespace-nowrap text-slate-600">
                                  {reg.esperadoUsd !== null
                                    ? formatUSDVE(reg.esperadoUsd, true)
                                    : INFORMACION_NO_DISPONIBLE}
                                </td>
                                <td className="px-3 py-2 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                                  {formatUSDVE(reg.totalUsd, true)}
                                </td>
                                <td className="px-3 py-2 text-right font-mono whitespace-nowrap">
                                  {reg.validacionEstado === 'cuadra' ? (
                                    <span className="text-emerald-700 font-bold">
                                      OK
                                    </span>
                                  ) : reg.validacionEstado === 'diferencia' ? (
                                    <span className="text-rose-700 font-bold">
                                      {formatUSDVE(
                                        reg.diferenciaValidacionUsd,
                                        true
                                      )}
                                    </span>
                                  ) : (
                                    <span className="italic text-slate-400 font-sans text-[11px]">
                                      {INFORMACION_NO_DISPONIBLE}
                                    </span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default HorasMaquinaView;
