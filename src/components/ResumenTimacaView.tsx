import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Building2,
  FolderKanban,
  Layers,
  Loader2,
  MousePointerClick,
  PieChart,
  RefreshCw,
  ShieldAlert,
  Table2,
  Truck,
  Wallet,
} from 'lucide-react';
import {
  MESES_SIGMA,
  useFiltrosGlobales,
} from '../context/FiltrosGlobalesContext';
import { useExploradorDetalle } from '../context/ExploradorDetalleContext';
import {
  CATEGORIAS_OFICIALES,
  CategoriaOficial,
  ResultadoCostosCentral,
  ResumenCategoriaPeriodo,
  filtrosGlobalesAParametros,
  getCostos,
} from '../services/costosCentralService';
import {
  COLORES_CATEGORIA_SIGMA,
  PENDIENTE_DE_CARGA,
  formatPorcentajeVE,
  formatUSDCompactoVE,
  formatUSDVE,
  formatVariacionVE,
} from '../utils/formato';
import { PanelAlertasSigma } from './PanelAlertasSigma';

/** Helper compatible con Etapa 2B: detecta marca `pendienteCarga` en categoría si existe. */
function esCategoriaPendiente(
  cat: ResumenCategoriaPeriodo | undefined,
  resultadoSinDatos: boolean
): boolean {
  if (resultadoSinDatos) return true;
  if (!cat) return true;
  const conMarca = cat as ResumenCategoriaPeriodo & { pendienteCarga?: boolean };
  return Boolean(conMarca.pendienteCarga);
}

interface ResumenTimacaViewProps {
  onAbrirProyectosTimaca?: () => void;
  onAbrirProyecto?: (cuentaAux: string) => void;
}

interface KpiResumenCard {
  id: 'total' | 'externos' | 'internos-capex' | 'opex' | 'admon';
  titulo: string;
  subtitulo: string;
  resultado: ResultadoCostosCentral | null;
  monto: number;
  anterior: number | null;
  variacionPct: number | null;
  sinDatos: boolean;
  etiquetaEstado: string;
  accentClass: string;
  icon: React.ComponentType<{ className?: string }>;
}

const COLORES_CLASIF = {
  externos: { label: 'Proyectos Externos', hex: '#1D4ED8', bg: 'bg-blue-600' },
  capex: { label: 'Internos (CAPEX)', hex: '#0D9488', bg: 'bg-teal-600' },
  opex: { label: 'Mantenimiento OPEX', hex: '#D97706', bg: 'bg-amber-600' },
  admon: { label: 'Gastos Administración', hex: '#64748B', bg: 'bg-slate-500' },
} as const;

export const ResumenTimacaView: React.FC<ResumenTimacaViewProps> = ({
  onAbrirProyectosTimaca,
  onAbrirProyecto,
}) => {
  const { filtros } = useFiltrosGlobales();
  const { abrirExplorador } = useExploradorDetalle();

  const [cargando, setCargando] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState<number>(0);

  // Resultados del período seleccionado (por clasificación, estrictamente desde el servicio central)
  const [resTotal, setResTotal] = useState<ResultadoCostosCentral | null>(null);
  const [resExternos, setResExternos] = useState<ResultadoCostosCentral | null>(null);
  const [resCapex, setResCapex] = useState<ResultadoCostosCentral | null>(null);
  const [resOpexFlota, setResOpexFlota] = useState<ResultadoCostosCentral | null>(null);
  const [resOpexInfra, setResOpexInfra] = useState<ResultadoCostosCentral | null>(null);
  const [resAdmon, setResAdmon] = useState<ResultadoCostosCentral | null>(null);

  // Series anuales para Evolución mensual apilable y Tabla Lámina 2
  const [serieAnualTotal, setSerieAnualTotal] = useState<ResultadoCostosCentral | null>(null);
  const [serieAnualExternos, setSerieAnualExternos] = useState<ResultadoCostosCentral | null>(null);
  const [serieAnualCapex, setSerieAnualCapex] = useState<ResultadoCostosCentral | null>(null);
  const [serieAnualOpexFlota, setSerieAnualOpexFlota] = useState<ResultadoCostosCentral | null>(null);
  const [serieAnualOpexInfra, setSerieAnualOpexInfra] = useState<ResultadoCostosCentral | null>(null);
  const [serieAnualAdmon, setSerieAnualAdmon] = useState<ResultadoCostosCentral | null>(null);
  const [resBase2025, setResBase2025] = useState<ResultadoCostosCentral | null>(null);

  const mesCorteAnio = useMemo(() => {
    if (filtros.tipoPeriodo === 'mes') return filtros.mes;
    if (filtros.tipoPeriodo === 'acumulado') return filtros.mes;
    return Math.max(filtros.mesDesde, filtros.mesHasta);
  }, [filtros.tipoPeriodo, filtros.mes, filtros.mesDesde, filtros.mesHasta]);

  useEffect(() => {
    let cancelado = false;
    const cargar = async () => {
      setCargando(true);
      setError(null);
      try {
        const basePeriodo = filtrosGlobalesAParametros(filtros);
        const baseAnual = {
          ...basePeriodo,
          tipoPeriodo: 'acumulado' as const,
          mes: mesCorteAnio,
          mesDesde: 1,
          mesHasta: mesCorteAnio,
        };
        const base2025 = {
          ...basePeriodo,
          anio: 2025,
          tipoPeriodo: 'acumulado' as const,
          mes: 12,
          mesDesde: 1,
          mesHasta: 12,
        };

        const [
          rTotal,
          rExt,
          rCapex,
          rFlota,
          rInfra,
          rAdmon,
          sTotal,
          sExt,
          sCapex,
          sFlota,
          sInfra,
          sAdmon,
          r2025,
        ] = await Promise.all([
          getCostos({ ...basePeriodo, clasificacion: 'todas' }),
          getCostos({ ...basePeriodo, clasificacion: 'externos' }),
          getCostos({ ...basePeriodo, clasificacion: 'internos-capex' }),
          getCostos({ ...basePeriodo, clasificacion: 'opex-flota' }),
          getCostos({ ...basePeriodo, clasificacion: 'opex-infra' }),
          getCostos({ ...basePeriodo, clasificacion: 'admon' }),
          getCostos({ ...baseAnual, clasificacion: filtros.clasificacion }),
          getCostos({ ...baseAnual, clasificacion: 'externos' }),
          getCostos({ ...baseAnual, clasificacion: 'internos-capex' }),
          getCostos({ ...baseAnual, clasificacion: 'opex-flota' }),
          getCostos({ ...baseAnual, clasificacion: 'opex-infra' }),
          getCostos({ ...baseAnual, clasificacion: 'admon' }),
          getCostos({ ...base2025, clasificacion: filtros.clasificacion }),
        ]);

        if (cancelado) return;
        setResTotal(rTotal);
        setResExternos(rExt);
        setResCapex(rCapex);
        setResOpexFlota(rFlota);
        setResOpexInfra(rInfra);
        setResAdmon(rAdmon);
        setSerieAnualTotal(sTotal);
        setSerieAnualExternos(sExt);
        setSerieAnualCapex(sCapex);
        setSerieAnualOpexFlota(sFlota);
        setSerieAnualOpexInfra(sInfra);
        setSerieAnualAdmon(sAdmon);
        setResBase2025(r2025);
      } catch (err) {
        if (!cancelado) {
          setError(err instanceof Error ? err.message : 'Error cargando Resumen TIMACA.');
        }
      } finally {
        if (!cancelado) setCargando(false);
      }
    };

    cargar();
    return () => {
      cancelado = true;
    };
  }, [filtros, mesCorteAnio, reloadTick]);

  // Combinar OPEX (Flota + Infraestructura) solo desde el servicio central
  const opexCombinado = useMemo(() => {
    const f = resOpexFlota;
    const i = resOpexInfra;
    const sinDatos = Boolean((!f || f.sinDatos) && (!i || i.sinDatos));
    const monto = (f?.totalGeneralUsd || 0) + (i?.totalGeneralUsd || 0);
    const antValido =
      f?.totalAnteriorUsd !== null &&
      f?.totalAnteriorUsd !== undefined &&
      i?.totalAnteriorUsd !== null &&
      i?.totalAnteriorUsd !== undefined;
    const anterior = antValido ? (f!.totalAnteriorUsd! + i!.totalAnteriorUsd!) : null;
    const variacionPct =
      anterior !== null && Math.abs(anterior) > 0.005
        ? ((monto - anterior) / Math.abs(anterior)) * 100
        : null;
    const etiquetaEstado = sinDatos
      ? PENDIENTE_DE_CARGA
      : f?.etiquetaEstado || i?.etiquetaEstado || PENDIENTE_DE_CARGA;
    return { monto, anterior, variacionPct, sinDatos, etiquetaEstado };
  }, [resOpexFlota, resOpexInfra]);

  // 5 KPIs (§6)
  const kpis = useMemo<KpiResumenCard[]>(() => {
    const sinDatosTotal = Boolean(resTotal?.sinDatos || (resTotal && resTotal.totalGeneralUsd === 0 && resExternos?.sinDatos));
    return [
      {
        id: 'total',
        titulo: 'Costo Total TIMACA',
        subtitulo: resTotal?.periodoLabel || 'Período actual',
        resultado: resTotal,
        monto: resTotal?.totalGeneralUsd || 0,
        anterior: resTotal?.totalAnteriorUsd ?? null,
        variacionPct: resTotal?.variacionTotalPct ?? null,
        sinDatos: Boolean(resTotal?.sinDatos),
        etiquetaEstado: resTotal?.etiquetaEstado || (sinDatosTotal ? PENDIENTE_DE_CARGA : '—'),
        accentClass: 'border-t-4 border-t-[#020C54]',
        icon: Wallet,
      },
      {
        id: 'externos',
        titulo: 'Proyectos Externos',
        subtitulo: 'Contratos y frentes de obra',
        resultado: resExternos,
        monto: resExternos?.totalGeneralUsd || 0,
        anterior: resExternos?.totalAnteriorUsd ?? null,
        variacionPct: resExternos?.variacionTotalPct ?? null,
        sinDatos: Boolean(resExternos?.sinDatos),
        etiquetaEstado: resExternos?.etiquetaEstado || PENDIENTE_DE_CARGA,
        accentClass: 'border-t-4 border-t-blue-600',
        icon: FolderKanban,
      },
      {
        id: 'internos-capex',
        titulo: 'Proyectos Internos (CAPEX)',
        subtitulo: 'Inversión y mejoras de planta',
        resultado: resCapex,
        monto: resCapex?.totalGeneralUsd || 0,
        anterior: resCapex?.totalAnteriorUsd ?? null,
        variacionPct: resCapex?.variacionTotalPct ?? null,
        sinDatos: Boolean(resCapex?.sinDatos),
        etiquetaEstado: resCapex?.etiquetaEstado || PENDIENTE_DE_CARGA,
        accentClass: 'border-t-4 border-t-teal-600',
        icon: Layers,
      },
      {
        id: 'opex',
        titulo: 'Mantenimiento OPEX',
        subtitulo: 'Flota + Infraestructura',
        resultado: resOpexFlota,
        monto: opexCombinado.monto,
        anterior: opexCombinado.anterior,
        variacionPct: opexCombinado.variacionPct,
        sinDatos: opexCombinado.sinDatos,
        etiquetaEstado: opexCombinado.etiquetaEstado,
        accentClass: 'border-t-4 border-t-amber-600',
        icon: Truck,
      },
      {
        id: 'admon',
        titulo: 'Gastos de Administración',
        subtitulo: 'Estructura administrativa',
        resultado: resAdmon,
        monto: resAdmon?.totalGeneralUsd || 0,
        anterior: resAdmon?.totalAnteriorUsd ?? null,
        variacionPct: resAdmon?.variacionTotalPct ?? null,
        sinDatos: Boolean(resAdmon?.sinDatos),
        etiquetaEstado: resAdmon?.etiquetaEstado || PENDIENTE_DE_CARGA,
        accentClass: 'border-t-4 border-t-slate-500',
        icon: Building2,
      },
    ];
  }, [resTotal, resExternos, resCapex, resOpexFlota, resAdmon, opexCombinado]);

  const baseParticipacion = resTotal?.totalGeneralUsd || 0;

  // Datos para Evolución mensual apilable por clasificación
  const serieApilable = useMemo(() => {
    const mesesVisibles = MESES_SIGMA.filter((m) => m.num <= mesCorteAnio);
    const rows = mesesVisibles.map((m) => {
      const mExt = serieAnualExternos?.serieMensual.find((s) => s.mes === m.num);
      const mCap = serieAnualCapex?.serieMensual.find((s) => s.mes === m.num);
      const mFlo = serieAnualOpexFlota?.serieMensual.find((s) => s.mes === m.num);
      const mInf = serieAnualOpexInfra?.serieMensual.find((s) => s.mes === m.num);
      const mAdm = serieAnualAdmon?.serieMensual.find((s) => s.mes === m.num);

      const ext = mExt?.sinDatos ? 0 : mExt?.totalConAjusteUsd || 0;
      const cap = mCap?.sinDatos ? 0 : mCap?.totalConAjusteUsd || 0;
      const opex =
        (mFlo?.sinDatos ? 0 : mFlo?.totalConAjusteUsd || 0) +
        (mInf?.sinDatos ? 0 : mInf?.totalConAjusteUsd || 0);
      const adm = mAdm?.sinDatos ? 0 : mAdm?.totalConAjusteUsd || 0;
      const total = ext + cap + opex + adm;
      const sinDatos = Boolean(mExt?.sinDatos && cap === 0 && opex === 0 && adm === 0);
      const estado = mExt?.estadoCierre || 'preliminar';
      return {
        mes: m.num,
        corto: m.corto,
        nombre: m.nombre,
        ext,
        cap,
        opex,
        adm,
        total,
        sinDatos,
        estado,
      };
    });
    const maxTotal = Math.max(...rows.map((r) => r.total), 1);
    return { rows, maxTotal };
  }, [
    mesCorteAnio,
    serieAnualExternos,
    serieAnualCapex,
    serieAnualOpexFlota,
    serieAnualOpexInfra,
    serieAnualAdmon,
  ]);

  // Composición por clasificación para cada una de las 5 categorías
  const distribucionCategorias = useMemo(() => {
    const totalGlobal = resTotal?.totalMesUsd || 0;
    return CATEGORIAS_OFICIALES.map((cat) => {
      const catInfo = resTotal?.porCategoria.find((c) => c.categoria === cat);
      const pendiente = esCategoriaPendiente(catInfo, Boolean(resTotal?.sinDatos));
      const extVal = resExternos?.porCategoria.find((c) => c.categoria === cat)?.totalMesUsd || 0;
      const capVal = resCapex?.porCategoria.find((c) => c.categoria === cat)?.totalMesUsd || 0;
      const opexVal =
        (resOpexFlota?.porCategoria.find((c) => c.categoria === cat)?.totalMesUsd || 0) +
        (resOpexInfra?.porCategoria.find((c) => c.categoria === cat)?.totalMesUsd || 0);
      const admVal = resAdmon?.porCategoria.find((c) => c.categoria === cat)?.totalMesUsd || 0;

      // Top 3 proyectos de esta categoría
      const topProyectos = (resTotal?.porProyecto || [])
        .map((p) => ({
          cuentaAux: p.cuentaAux,
          nombre: p.nombreCorto || p.nombre,
          monto: p.porCategoria[cat] || 0,
        }))
        .filter((p) => p.monto > 0)
        .sort((a, b) => b.monto - a.monto)
        .slice(0, 3);

      const monto = catInfo?.totalMesUsd || 0;
      const pct = totalGlobal > 0 ? (monto / totalGlobal) * 100 : 0;

      return {
        categoria: cat,
        monto,
        pct,
        pendiente,
        composicion: [
          { label: 'Externos', valor: extVal, color: COLORES_CLASIF.externos.bg },
          { label: 'CAPEX', valor: capVal, color: COLORES_CLASIF.capex.bg },
          { label: 'OPEX', valor: opexVal, color: COLORES_CLASIF.opex.bg },
          { label: 'Admon', valor: admVal, color: COLORES_CLASIF.admon.bg },
        ].filter((x) => x.valor > 0),
        topProyectos,
      };
    });
  }, [resTotal, resExternos, resCapex, resOpexFlota, resOpexInfra, resAdmon]);

  // Meses visibles para Tabla Lámina 2
  const mesesTabla = useMemo(
    () => MESES_SIGMA.filter((m) => m.num <= mesCorteAnio),
    [mesCorteAnio]
  );

  // Abrir Explorador con doble clic
  const handleAbrirCategoria = (
    categoria: CategoriaOficial,
    tituloOrigen: string,
    montoEsperado?: number,
    cuentaAux?: string
  ) => {
    abrirExplorador({
      categoria,
      tituloOrigen,
      montoOrigenEsperado: montoEsperado,
      agruparPor: 'proyecto',
      filtroProyectoCuenta: cuentaAux,
      rutaBase: [{ id: 'resumen-timaca', etiqueta: 'Resumen TIMACA' }],
    });
  };

  // Doble clic en un KPI de clasificación -> abre categoría de mayor peso en esa clasificación
  const handleDobleClicKpi = (kpi: KpiResumenCard) => {
    if (kpi.sinDatos) return;
    const catMayor =
      kpi.resultado?.porCategoria
        .slice()
        .sort((a, b) => b.totalMesUsd - a.totalMesUsd)[0]?.categoria || 'Materiales Directos';
    handleAbrirCategoria(catMayor, `${kpi.titulo} · ${catMayor}`, kpi.monto);
  };

  const requiereSesion = Boolean(
    resTotal?.requiereSesionSupabase ||
      resExternos?.requiereSesionSupabase ||
      serieAnualTotal?.requiereSesionSupabase
  );

  return (
    <div className="space-y-5 font-sans">
      {/* Encabezado Resumen TIMACA */}
      <div className="bg-white border border-slate-200/90 rounded-2xl px-5 py-4 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-lg font-extrabold text-[#020C54] tracking-tight">
              Resumen TIMACA
            </h2>
            {resTotal && (
              <span
                className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                  resTotal.estadoCierre === 'cerrado'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : resTotal.sinDatos
                    ? 'bg-slate-100 text-slate-700 border-slate-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                {resTotal.etiquetaEstado}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5">
            <span>Vista consolidada gerencial · {resTotal?.periodoLabel || `Año ${filtros.anio}`}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1 text-blue-700 font-medium">
              <MousePointerClick className="w-3.5 h-3.5" />
              Doble clic en cualquier cifra para abrir el Explorador de Detalle
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          {onAbrirProyectosTimaca && (
            <button
              type="button"
              onClick={onAbrirProyectosTimaca}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#020C54] hover:bg-[#051475] text-white text-xs font-semibold cursor-pointer transition-colors"
            >
              <FolderKanban className="w-3.5 h-3.5" />
              <span>Proyectos TIMACA</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setReloadTick((t) => t + 1)}
            disabled={cargando}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${cargando ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>
        </div>
      </div>

      {/* Aviso sesión Supabase si aplica */}
      {requiereSesion && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex items-start gap-2.5 text-xs text-amber-900">
          <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Sesión de Supabase requerida para meses cerrados (2024 – junio 2026)</p>
            <p>
              Inicie sesión con su cuenta de Supabase Auth para consultar el Master Oficial en{' '}
              <code>sigma_oficial_*</code>.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {cargando && !resTotal ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 flex flex-col items-center justify-center gap-2 text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
          <p className="text-xs font-medium">Consultando servicio central de costos…</p>
        </div>
      ) : (
        <>
          {/* 1. Cinco KPIs principales (§6) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3.5">
            {kpis.map((kpi) => {
              const Icon = kpi.icon;
              const pctParticipacion =
                kpi.id === 'total'
                  ? 100
                  : baseParticipacion > 0
                  ? (kpi.monto / baseParticipacion) * 100
                  : 0;
              const variacion =
                kpi.variacionPct !== null ? formatVariacionVE(kpi.variacionPct) : null;

              return (
                <div
                  key={kpi.id}
                  onDoubleClick={() => handleDobleClicKpi(kpi)}
                  title={
                    kpi.sinDatos
                      ? PENDIENTE_DE_CARGA
                      : 'Doble clic para abrir en el Explorador de Detalle'
                  }
                  className={`bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs hover:shadow-sm transition-all cursor-pointer select-none flex flex-col justify-between gap-2.5 ${kpi.accentClass}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800 leading-tight">{kpi.titulo}</p>
                      <p className="text-[11px] text-slate-500 truncate">{kpi.subtitulo}</p>
                    </div>
                    <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                  </div>

                  <div>
                    {kpi.sinDatos ? (
                      <p className="text-sm font-bold text-slate-500 italic">{PENDIENTE_DE_CARGA}</p>
                    ) : (
                      <p className="text-xl font-extrabold text-slate-900 tracking-tight font-mono">
                        {formatUSDVE(kpi.monto, filtros.mostrarDecimales)}
                      </p>
                    )}

                    <div className="mt-1.5 flex items-center justify-between gap-1.5 flex-wrap text-[11px]">
                      <span className="font-semibold text-slate-600">
                        {kpi.sinDatos
                          ? '—'
                          : `${formatPorcentajeVE(pctParticipacion, 1)} del total`}
                      </span>
                      {variacion && !kpi.sinDatos ? (
                        <span
                          className={`px-1.5 py-0.5 rounded border font-bold text-[10px] ${variacion.badgeClass}`}
                        >
                          {variacion.texto}
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-400">Sin comp. ant.</span>
                      )}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-500">
                    <span className="truncate">{kpi.etiquetaEstado}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* 2. Evolución mensual apilable + Distribución por tipo de costo */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            {/* Evolución mensual apilable por clasificación */}
            <section className="xl:col-span-7 bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-[#020C54]" />
                    <span>Evolución mensual apilable por clasificación ({filtros.anio})</span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    Enero a {MESES_SIGMA.find((m) => m.num === mesCorteAnio)?.nombre} · Montos en USD
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-slate-600">
                  {Object.values(COLORES_CLASIF).map((c) => (
                    <span key={c.label} className="inline-flex items-center gap-1.5">
                      <span className={`w-2.5 h-2.5 rounded-xs ${c.bg}`} />
                      <span>{c.label}</span>
                    </span>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto pb-1">
                <div className="min-w-[460px] h-56 flex items-end gap-2 pt-6 px-1 border-b border-slate-200">
                  {serieApilable.rows.map((row) => {
                    const hPct = row.sinDatos ? 0 : Math.max((row.total / serieApilable.maxTotal) * 100, row.total > 0 ? 4 : 0);
                    const extH = row.total > 0 ? (row.ext / row.total) * 100 : 0;
                    const capH = row.total > 0 ? (row.cap / row.total) * 100 : 0;
                    const opexH = row.total > 0 ? (row.opex / row.total) * 100 : 0;
                    const admH = row.total > 0 ? (row.adm / row.total) * 100 : 0;

                    return (
                      <div
                        key={row.mes}
                        className="flex-1 flex flex-col items-center justify-end h-full group"
                        title={
                          row.sinDatos
                            ? `${row.nombre}: ${PENDIENTE_DE_CARGA}`
                            : `${row.nombre} (${row.estado === 'cerrado' ? 'Cerrado' : 'Preliminar'}): ${formatUSDVE(row.total, filtros.mostrarDecimales)}`
                        }
                      >
                        <span className="text-[10px] font-mono font-semibold text-slate-600 mb-1 truncate max-w-full">
                          {row.sinDatos ? 'Pend.' : formatUSDCompactoVE(row.total)}
                        </span>
                        <div className="w-full max-w-[42px] h-40 flex items-end justify-center">
                          {row.sinDatos ? (
                            <div className="w-full h-4 rounded-t-md border border-dashed border-slate-300 bg-slate-50" />
                          ) : (
                            <div
                              className="w-full rounded-t-md overflow-hidden flex flex-col-reverse shadow-2xs transition-all group-hover:brightness-95"
                              style={{ height: `${hPct}%` }}
                            >
                              {extH > 0 && (
                                <div className={COLORES_CLASIF.externos.bg} style={{ height: `${extH}%` }} />
                              )}
                              {capH > 0 && (
                                <div className={COLORES_CLASIF.capex.bg} style={{ height: `${capH}%` }} />
                              )}
                              {opexH > 0 && (
                                <div className={COLORES_CLASIF.opex.bg} style={{ height: `${opexH}%` }} />
                              )}
                              {admH > 0 && (
                                <div className={COLORES_CLASIF.admon.bg} style={{ height: `${admH}%` }} />
                              )}
                            </div>
                          )}
                        </div>
                        <span className="mt-1.5 text-[11px] font-semibold text-slate-700">
                          {row.corto}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Distribución por tipo de costo (5 categorías) */}
            <section className="xl:col-span-5 bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs space-y-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <PieChart className="w-4 h-4 text-[#020C54]" />
                  <span>Distribución por tipo de costo (5 categorías)</span>
                </h3>
                <p className="text-xs text-slate-500">
                  Composición por clasificación y proyectos principales · Doble clic abre Explorador
                </p>
              </div>

              <div className="space-y-2.5">
                {distribucionCategorias.map((item) => {
                  const color = COLORES_CATEGORIA_SIGMA[item.categoria];
                  return (
                    <div
                      key={item.categoria}
                      onDoubleClick={() =>
                        !item.pendiente &&
                        handleAbrirCategoria(
                          item.categoria,
                          `Resumen TIMACA · ${item.categoria}`,
                          item.monto
                        )
                      }
                      className="p-3 rounded-xl border border-slate-200/80 hover:border-blue-300 hover:bg-blue-50/30 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-slate-800 flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: color.hex }}
                          />
                          {item.categoria}
                        </span>
                        <span className="font-mono font-bold text-slate-900">
                          {item.pendiente
                            ? PENDIENTE_DE_CARGA
                            : `${formatUSDVE(item.monto, filtros.mostrarDecimales)} (${formatPorcentajeVE(item.pct, 1)})`}
                        </span>
                      </div>

                      {!item.pendiente && (
                        <>
                          <div className="mt-1.5 h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.min(100, Math.max(item.pct, item.monto > 0 ? 2 : 0))}%`,
                                backgroundColor: color.hex,
                              }}
                            />
                          </div>

                          {item.topProyectos.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {item.topProyectos.map((tp) => (
                                <button
                                  key={tp.cuentaAux}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleAbrirCategoria(
                                      item.categoria,
                                      `${item.categoria} · ${tp.cuentaAux}`,
                                      tp.monto,
                                      tp.cuentaAux
                                    );
                                  }}
                                  className="text-[10px] px-2 py-0.5 rounded-md bg-slate-100 hover:bg-blue-100 text-slate-700 font-medium cursor-pointer transition-colors"
                                >
                                  {tp.nombre}: {formatUSDCompactoVE(tp.monto)}
                                </button>
                              ))}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* 3. Tabla Tipo de costos × [2025, Ajuste 2025, Ene…Mes, Total año] (Lámina 2 · §6) */}
          <section className="bg-white border border-slate-200/90 rounded-2xl shadow-2xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Table2 className="w-4 h-4 text-[#020C54]" />
                  <span>
                    Tabla Resumen por Tipo de Costo · 2025 vs. {filtros.anio} (Lámina 2)
                  </span>
                </h3>
                <p className="text-xs text-slate-500">
                  Línea Ajuste separada y sumada al Total (D13) · Doble clic en una fila abre el Explorador
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-[#020C54] text-white text-[11px]">
                    <th className="text-left px-3.5 py-2.5 font-semibold sticky left-0 bg-[#020C54] z-10 min-w-[180px]">
                      Tipo de Costo
                    </th>
                    <th className="text-right px-2.5 py-2.5 font-semibold whitespace-nowrap">2025</th>
                    <th className="text-right px-2.5 py-2.5 font-semibold whitespace-nowrap">
                      Ajuste 2025
                    </th>
                    {mesesTabla.map((m) => (
                      <th key={m.num} className="text-right px-2.5 py-2.5 font-semibold whitespace-nowrap">
                        {m.corto}
                      </th>
                    ))}
                    <th className="text-right px-3.5 py-2.5 font-bold bg-[#081A7A] whitespace-nowrap">
                      Total {filtros.anio}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80">
                  {CATEGORIAS_OFICIALES.map((cat) => {
                    const c2025 = resBase2025?.porCategoria.find((c) => c.categoria === cat);
                    const cAnio = serieAnualTotal?.porCategoria.find((c) => c.categoria === cat);
                    const color = COLORES_CATEGORIA_SIGMA[cat];

                    return (
                      <tr
                        key={cat}
                        onDoubleClick={() =>
                          handleAbrirCategoria(
                            cat,
                            `Tabla Resumen · ${cat}`,
                            cAnio?.totalMesUsd
                          )
                        }
                        className="hover:bg-blue-50/50 cursor-pointer transition-colors"
                      >
                        <td className="px-3.5 py-2.5 font-semibold text-slate-800 sticky left-0 bg-white">
                          <span className="inline-flex items-center gap-2">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: color.hex }}
                            />
                            {cat}
                          </span>
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono text-slate-700 whitespace-nowrap">
                          {resBase2025?.sinDatos
                            ? PENDIENTE_DE_CARGA
                            : formatUSDVE(c2025?.totalMesUsd || 0, filtros.mostrarDecimales)}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono text-slate-500 whitespace-nowrap">
                          {resBase2025?.sinDatos
                            ? PENDIENTE_DE_CARGA
                            : formatUSDVE(
                                c2025?.ajusteNormalizacionUsd || 0,
                                filtros.mostrarDecimales
                              )}
                        </td>
                        {mesesTabla.map((m) => {
                          const sMes = serieAnualTotal?.serieMensual.find((s) => s.mes === m.num);
                          const sinDat = Boolean(!sMes || sMes.sinDatos);
                          return (
                            <td
                              key={m.num}
                              className={`px-2.5 py-2.5 text-right font-mono whitespace-nowrap ${
                                sinDat ? 'text-slate-400 italic text-[10px]' : 'text-slate-700'
                              }`}
                            >
                              {sinDat ||
                              (sMes?.categoriasPendientes?.includes(cat) && !(sMes?.porCategoria[cat] || 0))
                                ? PENDIENTE_DE_CARGA
                                : formatUSDVE(
                                    sMes?.porCategoria[cat] || 0,
                                    filtros.mostrarDecimales
                                  )}
                            </td>
                          );
                        })}
                        <td className="px-3.5 py-2.5 text-right font-mono font-bold text-slate-900 bg-slate-50/80 whitespace-nowrap">
                          {esCategoriaPendiente(cAnio, Boolean(serieAnualTotal?.sinDatos))
                            ? PENDIENTE_DE_CARGA
                            : formatUSDVE(cAnio?.totalMesUsd || 0, filtros.mostrarDecimales)}
                        </td>
                      </tr>
                    );
                  })}

                  {/* Total mes (sin Ajuste) */}
                  <tr className="bg-slate-50 font-semibold text-slate-800">
                    <td className="px-3.5 py-2.5 sticky left-0 bg-slate-50">Total mes</td>
                    <td className="px-2.5 py-2.5 text-right font-mono whitespace-nowrap">
                      {resBase2025?.sinDatos
                        ? PENDIENTE_DE_CARGA
                        : formatUSDVE(resBase2025?.totalMesUsd || 0, filtros.mostrarDecimales)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono text-slate-500 whitespace-nowrap">
                      —
                    </td>
                    {mesesTabla.map((m) => {
                      const sMes = serieAnualTotal?.serieMensual.find((s) => s.mes === m.num);
                      const sinDat = Boolean(!sMes || sMes.sinDatos);
                      return (
                        <td key={m.num} className="px-2.5 py-2.5 text-right font-mono whitespace-nowrap">
                          {sinDat
                            ? PENDIENTE_DE_CARGA
                            : formatUSDVE(sMes?.totalMesUsd || 0, filtros.mostrarDecimales)}
                        </td>
                      );
                    })}
                    <td className="px-3.5 py-2.5 text-right font-mono font-bold bg-slate-100 whitespace-nowrap">
                      {serieAnualTotal?.sinDatos
                        ? PENDIENTE_DE_CARGA
                        : formatUSDVE(serieAnualTotal?.totalMesUsd || 0, filtros.mostrarDecimales)}
                    </td>
                  </tr>

                  {/* Línea Ajuste (Normalizaciones D13) */}
                  <tr className="bg-amber-50/40 text-amber-900">
                    <td className="px-3.5 py-2 font-semibold sticky left-0 bg-amber-50/40">
                      Total Ajuste (Normalizaciones · D13)
                    </td>
                    <td className="px-2.5 py-2 text-right font-mono whitespace-nowrap">—</td>
                    <td className="px-2.5 py-2 text-right font-mono font-semibold whitespace-nowrap">
                      {resBase2025?.sinDatos
                        ? PENDIENTE_DE_CARGA
                        : formatUSDVE(resBase2025?.totalAjusteUsd || 0, filtros.mostrarDecimales)}
                    </td>
                    {mesesTabla.map((m) => {
                      const sMes = serieAnualTotal?.serieMensual.find((s) => s.mes === m.num);
                      const sinDat = Boolean(!sMes || sMes.sinDatos);
                      return (
                        <td key={m.num} className="px-2.5 py-2 text-right font-mono whitespace-nowrap">
                          {sinDat
                            ? PENDIENTE_DE_CARGA
                            : formatUSDVE(sMes?.ajusteUsd || 0, filtros.mostrarDecimales)}
                        </td>
                      );
                    })}
                    <td className="px-3.5 py-2 text-right font-mono font-semibold bg-amber-50/70 whitespace-nowrap">
                      {serieAnualTotal?.sinDatos
                        ? PENDIENTE_DE_CARGA
                        : formatUSDVE(serieAnualTotal?.totalAjusteUsd || 0, filtros.mostrarDecimales)}
                    </td>
                  </tr>

                  {/* Total General = Total mes + Total Ajuste */}
                  <tr className="bg-[#020C54]/5 font-extrabold text-[#020C54]">
                    <td className="px-3.5 py-2.5 sticky left-0 bg-[#EEF1F9]">Total General</td>
                    <td className="px-2.5 py-2.5 text-right font-mono whitespace-nowrap" colSpan={2}>
                      {resBase2025?.sinDatos
                        ? PENDIENTE_DE_CARGA
                        : formatUSDVE(resBase2025?.totalGeneralUsd || 0, filtros.mostrarDecimales)}
                    </td>
                    {mesesTabla.map((m) => {
                      const sMes = serieAnualTotal?.serieMensual.find((s) => s.mes === m.num);
                      const sinDat = Boolean(!sMes || sMes.sinDatos);
                      return (
                        <td key={m.num} className="px-2.5 py-2.5 text-right font-mono whitespace-nowrap">
                          {sinDat
                            ? PENDIENTE_DE_CARGA
                            : formatUSDVE(sMes?.totalConAjusteUsd || 0, filtros.mostrarDecimales)}
                        </td>
                      );
                    })}
                    <td className="px-3.5 py-2.5 text-right font-mono bg-[#020C54] !text-white whitespace-nowrap">
                      {serieAnualTotal?.sinDatos
                        ? PENDIENTE_DE_CARGA
                        : formatUSDVE(
                            serieAnualTotal?.totalGeneralUsd || 0,
                            filtros.mostrarDecimales
                          )}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* 4. Panel de Alertas (§4.8) */}
          <PanelAlertasSigma
            resultado={resTotal}
            anio={filtros.anio}
            mesHasta={mesCorteAnio}
            mostrarDecimales={filtros.mostrarDecimales}
            onAbrirExploradorCategoria={(cat, monto) =>
              handleAbrirCategoria(cat, `Alerta Resumen TIMACA · ${cat}`, monto)
            }
            onAbrirProyecto={onAbrirProyecto}
          />
        </>
      )}
    </div>
  );
};
