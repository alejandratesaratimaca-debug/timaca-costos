import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  DollarSign,
  Download,
  Info,
  Layers,
  Lock,
  PieChart,
  Search,
  ShieldAlert,
  TrendingUp,
  X,
} from 'lucide-react';
import { MESES_SIGMA, useFiltrosGlobales } from '../context/FiltrosGlobalesContext';
import { useExploradorDetalle } from '../context/ExploradorDetalleContext';
import {
  AlcanceIndirectos,
  FilaProrrateoIndirecto,
  FilaRubroIndirecto,
  ResultadoCostosIndirectos,
  filtrosGlobalesAParametrosIndirectos,
  getCostosIndirectos,
} from '../services/costosIndirectosService';
import {
  INFORMACION_NO_DISPONIBLE,
  PENDIENTE_DE_CARGA,
  formatPorcentajeVE,
  formatUSDVE,
} from '../utils/formato';

type ModoVistaIndirectos = 'cuentas' | 'categorias';

export const CostosIndirectosView: React.FC = () => {
  const { filtros } = useFiltrosGlobales();
  const { abrirExplorador } = useExploradorDetalle();

  // D4 y §7.6:
  // - Alcance por defecto: "Total General TIMACA" (antes que "Solo Proyectos Externos")
  // - Modo por defecto: "Ver por Cuentas Auxiliares (% Prorrateo)" (antes que "Ver por Categorías")
  const [alcance, setAlcance] = useState<AlcanceIndirectos>('global');
  const [modoVista, setModoVista] = useState<ModoVistaIndirectos>('cuentas');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<ResultadoCostosIndirectos | null>(null);

  const [proyectoLocal, setProyectoLocal] = useState<string>('TODOS');
  const [busqueda, setBusqueda] = useState<string>('');
  const [mostrarConciliacion, setMostrarConciliacion] = useState<boolean>(false);
  const [rubroDrill, setRubroDrill] = useState<FilaRubroIndirecto | null>(null);

  // Cargar datos desde el servicio de solo lectura cuando cambian filtros globales, alcance o proyecto local
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    const baseParams = filtrosGlobalesAParametrosIndirectos(filtros, alcance);
    const proyectosEfectivos =
      proyectoLocal !== 'TODOS' ? [proyectoLocal] : baseParams.proyectos;

    getCostosIndirectos({
      ...baseParams,
      proyectos: proyectosEfectivos,
    })
      .then((res) => {
        if (cancelled) return;
        setData(res);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err?.message || 'Error al cargar Costos Indirectos.');
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    filtros.anio,
    filtros.tipoPeriodo,
    filtros.mes,
    filtros.mesDesde,
    filtros.mesHasta,
    filtros.proyectos,
    alcance,
    proyectoLocal,
  ]);

  // Resetear drill de rubro si cambian los datos
  useEffect(() => {
    setRubroDrill(null);
  }, [filtros.anio, filtros.tipoPeriodo, filtros.mes, filtros.mesDesde, filtros.mesHasta, alcance, proyectoLocal]);

  // Filas filtradas por búsqueda de texto
  const filasProrrateoFiltradas = useMemo<FilaProrrateoIndirecto[]>(() => {
    if (!data) return [];
    const q = busqueda.trim().toLowerCase();
    if (!q) return data.prorrateoPorCuenta;
    return data.prorrateoPorCuenta.filter(
      (f) =>
        f.cuentaAux.toLowerCase().includes(q) ||
        f.proyectoNombre.toLowerCase().includes(q) ||
        f.proyectoNombreCorto.toLowerCase().includes(q)
    );
  }, [data, busqueda]);

  const filasRubrosFiltradas = useMemo<FilaRubroIndirecto[]>(() => {
    if (!data) return [];
    const q = busqueda.trim().toLowerCase();
    if (!q) return data.porRubro;
    return data.porRubro.filter((r) => r.rubro.toLowerCase().includes(q));
  }, [data, busqueda]);

  const maxEvolutivo = useMemo(() => {
    if (!data) return 1;
    const maxVal = Math.max(...data.serieMensual.map((p) => (p.sinDatos ? 0 : p.totalUsd)), 0);
    return maxVal > 0 ? maxVal : 1;
  }, [data]);

  const diferenciasConciliacion = useMemo(() => {
    if (!data) return [];
    return data.conciliacionMensual.filter((c) => !c.cuadra);
  }, [data]);

  // Acciones hacia el Explorador de Detalle (§5)
  const handleAbrirExploradorGeneral = () => {
    if (!data || data.sinDatos) return;
    abrirExplorador({
      categoria: 'Costos Indirectos',
      agruparPor: 'proyecto',
      tituloOrigen: `Costos Indirectos · ${alcance === 'global' ? 'Total General TIMACA' : 'Solo Proyectos Externos'} · ${data.periodoLabel}`,
      montoOrigenEsperado: data.totalPeriodoUsd,
    });
  };

  const handleAbrirExploradorCuenta = (fila: FilaProrrateoIndirecto) => {
    if (!data) return;
    abrirExplorador({
      categoria: 'Costos Indirectos',
      filtroProyectoCuenta: fila.cuentaAux,
      agruparPor: 'voz_gasto',
      tituloOrigen: `Costos Indirectos · ${fila.cuentaAux} (${fila.proyectoNombreCorto}) · ${data.periodoLabel}`,
      montoOrigenEsperado: fila.montoProrrateadoUsd,
    });
  };

  const handleAbrirExploradorRubroProyecto = (rubro: string, cuentaAux: string, montoUsd: number) => {
    if (!data) return;
    abrirExplorador({
      categoria: 'Costos Indirectos',
      filtroProyectoCuenta: cuentaAux,
      agruparPor: 'item',
      tituloOrigen: `Costos Indirectos · ${rubro} · ${cuentaAux} · ${data.periodoLabel}`,
      montoOrigenEsperado: montoUsd,
    });
  };

  // Exportar a Excel (.xlsx)
  const handleExportarExcel = () => {
    if (!data) return;
    const wb = XLSX.utils.book_new();

    // Hoja 1: Tabla de Prorrateo
    const rowsProrrateo = data.prorrateoPorCuenta.map((f) => ({
      'Cta. Auxiliar': f.cuentaAux,
      Proyecto: f.proyectoNombreCorto,
      'Descripción Oficial': f.proyectoNombre,
      Clasificación: f.clasificacion,
      Base: f.baseUsd !== null ? f.baseUsd : f.baseTexto,
      '% Prorrateo': Math.round(f.porcentajeProrrateo * 100) / 100,
      'Monto Prorrateado (USD)': f.montoProrrateadoUsd,
    }));
    rowsProrrateo.push({
      'Cta. Auxiliar': 'TOTAL',
      Proyecto: data.periodoLabel,
      'Descripción Oficial': alcance === 'global' ? 'Total General TIMACA' : 'Solo Proyectos Externos',
      Clasificación: '',
      Base: data.tieneMesesCerrados && !data.tieneMesesPreliminares ? 'Según Master' : '',
      '% Prorrateo': Math.round(data.sumaPorcentajesProrrateo * 100) / 100,
      'Monto Prorrateado (USD)': data.totalPeriodoUsd,
    });
    const ws1 = XLSX.utils.json_to_sheet(rowsProrrateo);
    XLSX.utils.book_append_sheet(wb, ws1, 'Prorrateo Cuentas');

    // Hoja 2: Matriz Por Categoría (Rubros × Meses)
    const rowsRubros = data.porRubro.map((r) => {
      const row: Record<string, string | number> = {
        'Rubro / Categoría': r.rubro,
      };
      for (const m of MESES_SIGMA) {
        const pMes = data.serieMensual.find((p) => p.mes === m.num);
        row[m.corto] = pMes?.sinDatos ? PENDIENTE_DE_CARGA : r.porMes[m.num] || 0;
      }
      row['Total Período (USD)'] = r.totalPeriodoUsd;
      row['% Período'] = r.porcentajePeriodo;
      row['Total Año (USD)'] = r.totalAnioUsd;
      return row;
    });
    const ws2 = XLSX.utils.json_to_sheet(rowsRubros);
    XLSX.utils.book_append_sheet(wb, ws2, 'Por Categoría');

    // Hoja 3: Evolutivo Mensual
    const rowsEvol = data.serieMensual.map((p) => ({
      Mes: p.mesNombre,
      Estado: p.etiquetaEstado,
      'Total Indirectos (USD)': p.sinDatos ? PENDIENTE_DE_CARGA : p.totalUsd,
      'Proyectos Activos': p.sinDatos ? '' : p.cuentasCount,
    }));
    const ws3 = XLSX.utils.json_to_sheet(rowsEvol);
    XLSX.utils.book_append_sheet(wb, ws3, 'Evolutivo Mensual');

    const nombreArchivo = `SIGMA_Costos_Indirectos_${data.anio}_${alcance}.xlsx`;
    XLSX.writeFile(wb, nombreArchivo);
  };

  const badgeEstadoClass = (estado: ResultadoCostosIndirectos['estadoCierre'], sinDatos: boolean) => {
    if (sinDatos) return 'bg-slate-100 text-slate-700 border-slate-300';
    if (estado === 'cerrado') return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    if (estado === 'mixto') return 'bg-indigo-50 text-indigo-800 border-indigo-200';
    return 'bg-amber-50 text-amber-800 border-amber-200';
  };

  // Render estado de carga inicial
  if (loading && !data) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center shadow-xs">
        <div className="inline-flex items-center gap-3 text-slate-600 text-sm font-semibold">
          <div className="w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
          <span>Cargando Costos Indirectos y tabla de prorrateo...</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-rose-50 border border-rose-200 rounded-2xl p-6 text-rose-900">
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-bold">Error al consultar Costos Indirectos</h3>
            <p className="text-xs text-rose-800 mt-1">{error}</p>
          </div>
        </div>
      </div>
    );
  }

  if (!data) return null;

  if (data.requiereSesionSupabase) {
    return (
      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 text-amber-900">
        <div className="flex items-start gap-3">
          <Lock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-bold">Sesión de Supabase requerida</h3>
            <p className="text-xs text-amber-800 mt-1">{data.mensajeEstado}</p>
          </div>
        </div>
      </div>
    );
  }

  const totalBaseModPeriodo =
    data.tieneMesesPreliminares && !data.tieneMesesCerrados
      ? data.prorrateoPorCuenta.reduce((acc, f) => acc + (f.baseUsd || 0), 0)
      : null;

  return (
    <div className="space-y-5">
      {/* Encabezado gerencial y controles principales (§7.6 y D4) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="p-2 rounded-xl bg-blue-50 text-blue-700 border border-blue-100">
                <PieChart className="w-5 h-5" />
              </span>
              <h2 className="text-lg font-black text-slate-900 tracking-tight">
                Costos Indirectos · {alcance === 'global' ? 'Total General TIMACA' : 'Solo Proyectos Externos'}
              </h2>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${badgeEstadoClass(
                  data.estadoCierre,
                  data.sinDatos
                )}`}
              >
                {data.estadoCierre === 'cerrado' && !data.sinDatos && <Lock className="w-3 h-3" />}
                {data.etiquetaEstado}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1.5">
              Período: <strong className="text-slate-700">{data.periodoLabel}</strong> ·{' '}
              {data.tieneMesesCerrados && !data.tieneMesesPreliminares
                ? 'Fuente oficial: Master Unificado (2024–jun 2026, D11).'
                : data.tieneMesesPreliminares && !data.tieneMesesCerrados
                ? 'Fuente preliminar: Drive prorrateado sobre MOD pagada del mes (D18/D23).'
                : data.sinDatos
                ? 'Sin archivo de Costos Indirectos cargado para el período seleccionado.'
                : 'Fuente combinada: Master Oficial (ene–jun) + Drive prorrateado sobre MOD pagada (jul+).'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Selector de alcance (§7.6: "Total General TIMACA" ANTES que "Solo Proyectos Externos") */}
            <div
              className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200"
              role="group"
              aria-label="Alcance de Costos Indirectos"
            >
              <button
                type="button"
                onClick={() => setAlcance('global')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  alcance === 'global'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>Total General TIMACA</span>
              </button>
              <button
                type="button"
                onClick={() => setAlcance('externos')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  alcance === 'externos'
                    ? 'bg-blue-700 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Solo Proyectos Externos</span>
              </button>
            </div>

            {/* Exportar Excel */}
            <button
              type="button"
              onClick={handleExportarExcel}
              disabled={data.sinDatos}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-700 text-white hover:bg-emerald-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-xs"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar Excel</span>
            </button>
          </div>
        </div>

        {/* Nota transparente sobre alcance de prorrateo (hoy 100 % Externos) */}
        {!data.sinDatos && data.soloProyectosExternosEnDatos && (
          <div className="mt-3 flex items-start gap-2 rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2 text-[11px] text-slate-600">
            <Info className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
            <span>
              En el criterio contable vigente (Master Oficial y Drive), el <strong>100 %</strong> de los Costos Indirectos se prorratea sobre los <strong>Proyectos Externos (TTE-C-)</strong>, por lo que <em>Total General TIMACA</em> y <em>Solo Proyectos Externos</em> muestran el mismo total.
            </span>
          </div>
        )}

        {/* Advertencias del servicio (si existen) */}
        {data.advertencias.length > 0 && (
          <div className="mt-3 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900 space-y-1">
            <div className="flex items-center gap-1.5 font-bold">
              <AlertTriangle className="w-4 h-4 text-amber-700" />
              <span>Avisos de lectura de datos</span>
            </div>
            <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
              {data.advertencias.map((adv, idx) => (
                <li key={idx}>{adv}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Estado "Pendiente de carga" para meses sin archivo (ej. nov–dic 2026) */}
      {data.sinDatos ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center shadow-xs">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 mb-3">
            <Info className="w-6 h-6" />
          </div>
          <h3 className="text-base font-black text-slate-800">{PENDIENTE_DE_CARGA}</h3>
          <p className="text-xs text-slate-500 max-w-xl mx-auto mt-1.5">
            {data.mensajeEstado ||
              'Aún no hay registros de Costos Indirectos cargados para este período.'}
          </p>
        </div>
      ) : (
        <>
          {/* Tarjetas KPI */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* KPI 1: Total de Costos Indirectos del período */}
            <div
              onDoubleClick={handleAbrirExploradorGeneral}
              title="Doble clic para abrir en el Explorador de Detalle"
              className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 cursor-pointer hover:border-blue-400 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Total Costos Indirectos ({data.periodoLabel})
                </span>
                <span className="p-1.5 rounded-lg bg-blue-50 text-blue-700">
                  <DollarSign className="w-4 h-4" />
                </span>
              </div>
              <div className="mt-2 flex items-baseline gap-2.5">
                <span className="text-2xl font-black text-slate-900 tabular-nums">
                  {formatUSDVE(data.totalPeriodoUsd)}
                </span>
                {data.variacionPct !== null && (
                  <span
                    className={`inline-flex items-center text-xs font-bold ${
                      data.variacionPct > 0
                        ? 'text-rose-600'
                        : data.variacionPct < 0
                        ? 'text-emerald-600'
                        : 'text-slate-500'
                    }`}
                  >
                    {data.variacionPct > 0 ? '▲ ' : data.variacionPct < 0 ? '▼ ' : ''}
                    {formatPorcentajeVE(Math.abs(data.variacionPct), 1)} vs. mes ant.
                  </span>
                )}
              </div>
              {data.ajusteNormalizacionUsd !== 0 && (
                <p className="text-[11px] text-amber-700 font-semibold mt-1">
                  Ajuste (D13): {formatUSDVE(data.ajusteNormalizacionUsd)} · Total con ajuste:{' '}
                  {formatUSDVE(data.totalConAjusteUsd)}
                </p>
              )}
              <p className="text-[11px] text-slate-400 mt-1.5">
                Doble clic para consultar registros en el Explorador de Detalle
              </p>
            </div>

            {/* KPI 2: Acumulado del año */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Acumulado {data.anio} (con carga)
                </span>
                <span className="p-1.5 rounded-lg bg-indigo-50 text-indigo-700">
                  <TrendingUp className="w-4 h-4" />
                </span>
              </div>
              <div className="mt-2">
                <span className="text-2xl font-black text-slate-900 tabular-nums">
                  {formatUSDVE(data.acumuladoAnioUsd)}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1.5">
                <strong>{data.cuentasActivasCount}</strong>{' '}
                {data.cuentasActivasCount === 1 ? 'proyecto activo' : 'proyectos activos'} con prorrateo en el período
              </p>
            </div>

            {/* KPI 3: Cuadre de prorrateo */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Verificación de Prorrateo
                </span>
                <span
                  className={`p-1.5 rounded-lg ${
                    Math.abs(data.diferenciaCuadreProrrateoUsd) <= 1
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-amber-50 text-amber-700'
                  }`}
                >
                  {Math.abs(data.diferenciaCuadreProrrateoUsd) <= 1 ? (
                    <CheckCircle2 className="w-4 h-4" />
                  ) : (
                    <ShieldAlert className="w-4 h-4" />
                  )}
                </span>
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-black text-slate-900 tabular-nums">
                  {formatPorcentajeVE(data.sumaPorcentajesProrrateo, 2)}
                </span>
                <span className="text-xs font-semibold text-emerald-700">
                  {Math.abs(data.diferenciaCuadreProrrateoUsd) <= 1
                    ? 'Cuadra con el total'
                    : `Dif. ${formatUSDVE(data.diferenciaCuadreProrrateoUsd)}`}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1.5">
                Base:{' '}
                <strong className="text-slate-700">
                  {data.tieneMesesCerrados && !data.tieneMesesPreliminares
                    ? 'Según Master'
                    : data.tieneMesesPreliminares && !data.tieneMesesCerrados
                    ? 'MOD pagada del mes (D18)'
                    : 'Master (ene–jun) + MOD pagada (jul+)'}
                </strong>
              </p>
            </div>
          </div>

          {/* Barra de sub-vista (§7.6: "Ver por Cuentas Auxiliares (% Prorrateo)" ANTES que "Ver por Categorías") + filtros */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              {/* Toggle modo de vista */}
              <div
                className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200 self-start"
                role="tablist"
                aria-label="Modo de visualización de Costos Indirectos"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={modoVista === 'cuentas'}
                  onClick={() => setModoVista('cuentas')}
                  className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
                    modoVista === 'cuentas'
                      ? 'bg-blue-700 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5" />
                  <span>Ver por Cuentas Auxiliares (% Prorrateo)</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={modoVista === 'categorias'}
                  onClick={() => setModoVista('categorias')}
                  className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
                    modoVista === 'categorias'
                      ? 'bg-blue-700 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Ver por Categorías</span>
                </button>
              </div>

              {/* Filtro por proyecto y buscador */}
              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={proyectoLocal}
                  onChange={(e) => setProyectoLocal(e.target.value)}
                  className="text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 focus:ring-2 focus:ring-blue-500 max-w-[290px]"
                  aria-label="Filtrar por proyecto"
                >
                  <option value="TODOS">Todos los proyectos ({data.proyectosDisponibles.length})</option>
                  {data.proyectosDisponibles.map((p) => (
                    <option key={p.cuentaAux} value={p.cuentaAux}>
                      {p.cuentaAux} · {p.nombreCorto}
                    </option>
                  ))}
                </select>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                    placeholder={
                      modoVista === 'cuentas'
                        ? 'Buscar cuenta o proyecto...'
                        : 'Buscar rubro o categoría...'
                    }
                    className="text-xs pl-8 pr-7 py-1.5 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 w-56"
                  />
                  {busqueda && (
                    <button
                      type="button"
                      onClick={() => setBusqueda('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      aria-label="Limpiar búsqueda"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* VISTA 1 (POR DEFECTO): Tabla de Prorrateo por Cuentas Auxiliares */}
            {modoVista === 'cuentas' ? (
              <div className="overflow-x-auto">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Tabla de Prorrateo por Cuenta Auxiliar ({data.periodoLabel})
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    Doble clic en una fila para ver el detalle en el Explorador
                  </span>
                </div>

                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-y border-slate-200 text-slate-600 uppercase text-[11px]">
                      <th className="py-2.5 px-3 text-left font-bold">Cta. Auxiliar</th>
                      <th className="py-2.5 px-3 text-left font-bold">Proyecto</th>
                      <th className="py-2.5 px-3 text-right font-bold">Base</th>
                      <th className="py-2.5 px-3 text-right font-bold">% Prorrateo</th>
                      <th className="py-2.5 px-3 text-right font-bold">Monto Prorrateado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filasProrrateoFiltradas.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-400">
                          No hay cuentas auxiliares que coincidan con el filtro aplicado.
                        </td>
                      </tr>
                    ) : (
                      filasProrrateoFiltradas.map((fila) => (
                        <tr
                          key={fila.cuentaAux}
                          onDoubleClick={() => handleAbrirExploradorCuenta(fila)}
                          title="Doble clic para abrir en Explorador de Detalle"
                          className="hover:bg-blue-50/50 cursor-pointer transition-colors"
                        >
                          <td className="py-2.5 px-3 font-mono font-bold text-slate-800 whitespace-nowrap">
                            {fila.cuentaAux}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-slate-900">
                              {fila.proyectoNombreCorto}
                            </div>
                            {fila.proyectoNombre !== fila.proyectoNombreCorto && (
                              <div className="text-[11px] text-slate-400 truncate max-w-md">
                                {fila.proyectoNombre}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap tabular-nums">
                            {fila.baseTipo === 'master' ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-medium">
                                Según Master
                              </span>
                            ) : fila.baseTipo === 'mod_pagada' && fila.baseUsd !== null ? (
                              <div>
                                <span className="font-semibold text-slate-800">
                                  {formatUSDVE(fila.baseUsd)}
                                </span>
                                <span className="block text-[10px] text-slate-400">MOD pagada</span>
                              </div>
                            ) : fila.baseTipo === 'mixto' ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[11px] font-medium">
                                Master + MOD pagada
                              </span>
                            ) : (
                              <span className="text-slate-400 italic text-[11px]">
                                {INFORMACION_NO_DISPONIBLE}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap tabular-nums">
                            <div className="inline-flex flex-col items-end gap-1">
                              <span className="font-bold text-blue-800">
                                {formatPorcentajeVE(fila.porcentajeProrrateo, 2)}
                              </span>
                              <div className="w-20 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-blue-600 rounded-full"
                                  style={{
                                    width: `${Math.min(100, Math.max(0, fila.porcentajeProrrateo))}%`,
                                  }}
                                />
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-black text-slate-900 whitespace-nowrap tabular-nums">
                            {formatUSDVE(fila.montoProrrateadoUsd)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-900 text-white font-bold">
                      <td className="py-3 px-3" colSpan={2}>
                        Total Prorrateado ({filasProrrateoFiltradas.length}{' '}
                        {filasProrrateoFiltradas.length === 1 ? 'proyecto' : 'proyectos'})
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums">
                        {totalBaseModPeriodo !== null && totalBaseModPeriodo > 0
                          ? formatUSDVE(totalBaseModPeriodo)
                          : data.tieneMesesCerrados && !data.tieneMesesPreliminares
                          ? 'Según Master'
                          : '—'}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums">
                        {formatPorcentajeVE(
                          filasProrrateoFiltradas.reduce((acc, f) => acc + f.porcentajeProrrateo, 0),
                          2
                        )}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums">
                        {formatUSDVE(
                          filasProrrateoFiltradas.reduce((acc, f) => acc + f.montoProrrateadoUsd, 0)
                        )}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            ) : (
              /* VISTA 2: Por Categoría (Rubros × Meses, doble clic → monto por proyecto) */
              <div className="space-y-3">
                {!data.tieneDesgloseRubros && data.tieneMesesCerrados && (
                  <div className="flex items-start gap-2 rounded-xl bg-blue-50 border border-blue-200 px-3.5 py-2.5 text-xs text-blue-900">
                    <Info className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                    <span>
                      Para meses cerrados (2024–junio 2026), el Master Oficial (D11) registra Costos Indirectos consolidados por proyecto sin desglosar los rubros individuales de Drive. El desglose por los 15/16 rubros aplica automáticamente desde julio 2026+.
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Matriz por Categoría / Rubros × Meses ({data.anio})
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    Doble clic en un rubro para ver el monto prorrateado por proyecto
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-y border-slate-200 text-slate-600 uppercase text-[10px]">
                        <th className="py-2.5 px-3 text-left font-bold sticky left-0 bg-slate-50 z-10 min-w-[230px]">
                          Rubro / Categoría
                        </th>
                        {MESES_SIGMA.map((m) => {
                          const pMes = data.serieMensual.find((p) => p.mes === m.num);
                          const activo = pMes?.enPeriodoSeleccionado;
                          return (
                            <th
                              key={m.num}
                              className={`py-2.5 px-2 text-right font-bold whitespace-nowrap ${
                                activo ? 'bg-blue-50 text-blue-800' : ''
                              }`}
                            >
                              {m.corto}
                            </th>
                          );
                        })}
                        <th className="py-2.5 px-3 text-right font-bold bg-slate-100 text-slate-900 whitespace-nowrap">
                          Período
                        </th>
                        <th className="py-2.5 px-2 text-right font-bold bg-slate-100 text-slate-700 whitespace-nowrap">
                          %
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filasRubrosFiltradas.length === 0 ? (
                        <tr>
                          <td colSpan={15} className="py-8 text-center text-slate-400">
                            No hay rubros que coincidan con el filtro aplicado.
                          </td>
                        </tr>
                      ) : (
                        filasRubrosFiltradas.map((rubro) => (
                          <tr
                            key={rubro.rubro}
                            onDoubleClick={() => setRubroDrill(rubro)}
                            title="Doble clic para ver el monto por proyecto de este rubro"
                            className="hover:bg-blue-50/50 cursor-pointer transition-colors"
                          >
                            <td className="py-2.5 px-3 font-semibold text-slate-900 sticky left-0 bg-white hover:bg-blue-50/50 border-r border-slate-100">
                              <div className="flex items-center justify-between gap-2">
                                <span>{rubro.rubro}</span>
                                <button
                                  type="button"
                                  onClick={() => setRubroDrill(rubro)}
                                  className="text-[10px] font-bold text-blue-700 hover:underline shrink-0"
                                >
                                  Proyectos →
                                </button>
                              </div>
                            </td>
                            {MESES_SIGMA.map((m) => {
                              const pMes = data.serieMensual.find((p) => p.mes === m.num);
                              const val = rubro.porMes[m.num] || 0;
                              const activo = pMes?.enPeriodoSeleccionado;
                              return (
                                <td
                                  key={m.num}
                                  className={`py-2.5 px-2 text-right tabular-nums whitespace-nowrap ${
                                    activo ? 'bg-blue-50/40 font-semibold text-slate-900' : 'text-slate-600'
                                  }`}
                                >
                                  {pMes?.sinDatos ? (
                                    <span className="text-[10px] text-slate-400 italic">Pend.</span>
                                  ) : val > 0 ? (
                                    formatUSDVE(val)
                                  ) : (
                                    <span className="text-slate-300">—</span>
                                  )}
                                </td>
                              );
                            })}
                            <td className="py-2.5 px-3 text-right font-black text-slate-900 bg-slate-50/80 tabular-nums whitespace-nowrap">
                              {formatUSDVE(rubro.totalPeriodoUsd)}
                            </td>
                            <td className="py-2.5 px-2 text-right font-bold text-blue-800 bg-slate-50/80 tabular-nums whitespace-nowrap">
                              {formatPorcentajeVE(rubro.porcentajePeriodo, 1)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-900 text-white font-bold">
                        <td className="py-3 px-3 sticky left-0 bg-slate-900 z-10">
                          Total Indirectos ({filasRubrosFiltradas.length}{' '}
                          {filasRubrosFiltradas.length === 1 ? 'rubro' : 'rubros'})
                        </td>
                        {MESES_SIGMA.map((m) => {
                          const pMes = data.serieMensual.find((p) => p.mes === m.num);
                          const sumMes = filasRubrosFiltradas.reduce(
                            (acc, r) => acc + (r.porMes[m.num] || 0),
                            0
                          );
                          return (
                            <td key={m.num} className="py-3 px-2 text-right tabular-nums whitespace-nowrap">
                              {pMes?.sinDatos ? (
                                <span className="text-[10px] text-slate-400 italic">Pend.</span>
                              ) : (
                                formatUSDVE(sumMes)
                              )}
                            </td>
                          );
                        })}
                        <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">
                          {formatUSDVE(
                            filasRubrosFiltradas.reduce((acc, r) => acc + r.totalPeriodoUsd, 0)
                          )}
                        </td>
                        <td className="py-3 px-2 text-right tabular-nums whitespace-nowrap">
                          {formatPorcentajeVE(
                            filasRubrosFiltradas.reduce((acc, r) => acc + r.porcentajePeriodo, 0),
                            1
                          )}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* Evolutivo Mensual (visible siempre, incluso si el mes seleccionado está Pendiente de carga) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-black text-slate-900">
              Evolutivo Mensual de Costos Indirectos · {data.anio}
            </h3>
            <p className="text-[11px] text-slate-500">
              Meses cerrados (Master Oficial) en azul oscuro · preliminares (Drive D18) en azul medio · meses sin archivo marcados como pendientes
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-slate-800 inline-block" /> Cerrado
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-blue-500 inline-block" /> Preliminar
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs border border-dashed border-slate-400 bg-slate-100 inline-block" />{' '}
              Pendiente de carga
            </span>
          </div>
        </div>

        <div className="grid grid-cols-12 gap-2 items-end h-48 pt-6 pb-2 border-b border-slate-100">
          {data.serieMensual.map((p) => {
            const pctAlto = p.sinDatos ? 0 : Math.max(4, Math.round((p.totalUsd / maxEvolutivo) * 100));
            return (
              <div
                key={p.mes}
                className="flex flex-col items-center justify-end h-full gap-1.5 group"
                title={
                  p.sinDatos
                    ? `${p.mesNombre} ${p.anio}: ${PENDIENTE_DE_CARGA}`
                    : `${p.mesNombre} ${p.anio}: ${formatUSDVE(p.totalUsd)} (${p.etiquetaEstado})`
                }
              >
                <span className="text-[10px] font-bold text-slate-600 tabular-nums truncate max-w-full">
                  {p.sinDatos ? 'Pend.' : formatUSDVE(p.totalUsd)}
                </span>
                <div className="w-full flex-1 flex items-end justify-center px-0.5">
                  {p.sinDatos ? (
                    <div className="w-full h-5 rounded-t-md border border-dashed border-slate-300 bg-slate-50" />
                  ) : (
                    <div
                      className={`w-full rounded-t-md transition-all ${
                        p.estadoCierre === 'cerrado'
                          ? p.enPeriodoSeleccionado
                            ? 'bg-slate-900 ring-2 ring-blue-400 ring-offset-1'
                            : 'bg-slate-700/80 group-hover:bg-slate-900'
                          : p.enPeriodoSeleccionado
                          ? 'bg-blue-600 ring-2 ring-blue-300 ring-offset-1'
                          : 'bg-blue-400/85 group-hover:bg-blue-600'
                      }`}
                      style={{ height: `${pctAlto}%` }}
                    />
                  )}
                </div>
                <span
                  className={`text-[11px] font-bold ${
                    p.enPeriodoSeleccionado ? 'text-blue-700' : 'text-slate-500'
                  }`}
                >
                  {p.mesCorto}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Panel desplegable de Conciliación mes a mes contra Servicio Central (§1.9) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <button
          type="button"
          onClick={() => setMostrarConciliacion((v) => !v)}
          className="w-full flex items-center justify-between px-5 py-3.5 text-left hover:bg-slate-50 transition-colors"
        >
          <div className="flex items-center gap-2.5">
            {mostrarConciliacion ? (
              <ChevronDown className="w-4 h-4 text-slate-500" />
            ) : (
              <ChevronRight className="w-4 h-4 text-slate-500" />
            )}
            <span className="text-xs font-bold text-slate-800">
              Ver conciliación mes a mes contra el Servicio Central ({data.anio})
            </span>
            {diferenciasConciliacion.length === 0 ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <CheckCircle2 className="w-3 h-3" /> 0 diferencias
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                <AlertTriangle className="w-3 h-3" /> {diferenciasConciliacion.length}{' '}
                {diferenciasConciliacion.length === 1 ? 'diferencia' : 'diferencias'}
              </span>
            )}
          </div>
          <span className="text-[11px] text-slate-400">Solo lectura · §1.9</span>
        </button>

        {mostrarConciliacion && (
          <div className="border-t border-slate-200 p-4 overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-y border-slate-200 text-slate-600 text-[11px] uppercase">
                  <th className="py-2 px-3 text-left font-bold">Mes</th>
                  <th className="py-2 px-3 text-left font-bold">Estado</th>
                  <th className="py-2 px-3 text-right font-bold">Vista Indirectos</th>
                  <th className="py-2 px-3 text-right font-bold">Servicio Central</th>
                  <th className="py-2 px-3 text-right font-bold">Diferencia</th>
                  <th className="py-2 px-3 text-left font-bold">Observación</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.conciliacionMensual.map((c) => (
                  <tr key={c.mes} className={!c.cuadra ? 'bg-amber-50/50' : ''}>
                    <td className="py-2 px-3 font-semibold text-slate-800">{c.mesNombre}</td>
                    <td className="py-2 px-3 text-[11px] text-slate-600">
                      {c.sinDatosVista ? PENDIENTE_DE_CARGA : c.estadoCierre === 'cerrado' ? 'Cerrado' : 'Preliminar'}
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums">
                      {c.sinDatosVista ? PENDIENTE_DE_CARGA : formatUSDVE(c.totalVistaUsd)}
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums">
                      {c.sinDatosCentral && c.totalCentralUsd === 0
                        ? PENDIENTE_DE_CARGA
                        : formatUSDVE(c.totalCentralUsd)}
                    </td>
                    <td
                      className={`py-2 px-3 text-right font-bold tabular-nums ${
                        c.cuadra ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {c.sinDatosVista && c.totalCentralUsd === 0 ? '—' : formatUSDVE(c.diferenciaUsd)}
                    </td>
                    <td className="py-2 px-3 text-[11px] text-slate-600">{c.nota}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal de Doble Clic en Rubro → Monto por Proyecto (§7.6) */}
      {rubroDrill && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setRubroDrill(null)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200 bg-slate-50">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700">
                  Desglose por Proyecto · {data.periodoLabel}
                </span>
                <h3 className="text-base font-black text-slate-900 mt-0.5">{rubroDrill.rubro}</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Total en el período:{' '}
                  <strong className="text-slate-900">{formatUSDVE(rubroDrill.totalPeriodoUsd)}</strong> ·{' '}
                  {rubroDrill.porProyecto.length}{' '}
                  {rubroDrill.porProyecto.length === 1 ? 'proyecto' : 'proyectos'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRubroDrill(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
                aria-label="Cerrar desglose"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1">
              {rubroDrill.porProyecto.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">
                  Este rubro no tiene monto imputado en el período seleccionado ({data.periodoLabel}).
                </p>
              ) : (
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-y border-slate-200 text-slate-600 uppercase text-[11px]">
                      <th className="py-2 px-3 text-left font-bold">Cta. Auxiliar</th>
                      <th className="py-2 px-3 text-left font-bold">Proyecto</th>
                      <th className="py-2 px-3 text-right font-bold">% del Rubro</th>
                      <th className="py-2 px-3 text-right font-bold">Monto Prorrateado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rubroDrill.porProyecto.map((p) => (
                      <tr
                        key={p.cuentaAux}
                        onDoubleClick={() => {
                          setRubroDrill(null);
                          handleAbrirExploradorRubroProyecto(rubroDrill.rubro, p.cuentaAux, p.montoUsd);
                        }}
                        title="Doble clic para abrir en el Explorador de Detalle"
                        className="hover:bg-blue-50/50 cursor-pointer"
                      >
                        <td className="py-2 px-3 font-mono font-bold text-slate-800 whitespace-nowrap">
                          {p.cuentaAux}
                        </td>
                        <td className="py-2 px-3">
                          <div className="font-semibold text-slate-900">{p.proyectoNombreCorto}</div>
                          {p.proyectoNombre !== p.proyectoNombreCorto && (
                            <div className="text-[11px] text-slate-400">{p.proyectoNombre}</div>
                          )}
                        </td>
                        <td className="py-2 px-3 text-right font-semibold text-blue-800 tabular-nums">
                          {formatPorcentajeVE(p.porcentajeDelRubro, 2)}
                        </td>
                        <td className="py-2 px-3 text-right font-black text-slate-900 tabular-nums">
                          {formatUSDVE(p.montoUsd)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-900 text-white font-bold">
                      <td className="py-2.5 px-3" colSpan={2}>
                        Total del Rubro
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums">
                        {formatPorcentajeVE(
                          rubroDrill.porProyecto.reduce((acc, p) => acc + p.porcentajeDelRubro, 0),
                          2
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums">
                        {formatUSDVE(
                          rubroDrill.porProyecto.reduce((acc, p) => acc + p.montoUsd, 0)
                        )}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              )}
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
              <span className="text-[11px] text-slate-500">
                Doble clic en cualquier proyecto para consultar sus registros en el Explorador
              </span>
              <button
                type="button"
                onClick={() => setRubroDrill(null)}
                className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-slate-800 text-white hover:bg-slate-700"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
