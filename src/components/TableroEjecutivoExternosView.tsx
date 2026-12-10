import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BarChart3,
  Briefcase,
  FolderKanban,
  Layers,
  Loader2,
  MousePointerClick,
  PieChart,
  RefreshCw,
  ShieldAlert,
  Table2,
  TrendingUp,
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
  getDetalleExplorador,
} from '../services/costosCentralService';
import {
  COLORES_CATEGORIA_SIGMA,
  PENDIENTE_DE_CARGA,
  formatPorcentajeVE,
  formatUSDCompactoVE,
  formatUSDVE,
  formatVariacionVE,
} from '../utils/formato';
import { UsuarioSistema } from '../types/usuarios';

function esCategoriaPendiente(
  cat: ResumenCategoriaPeriodo | undefined,
  resultadoSinDatos: boolean
): boolean {
  if (resultadoSinDatos) return true;
  if (!cat) return true;
  const conMarca = cat as ResumenCategoriaPeriodo & { pendienteCarga?: boolean };
  return Boolean(conMarca.pendienteCarga);
}

interface VozGastoParetoRow {
  vozGasto: string;
  categoriaPrincipal: CategoriaOficial;
  montoUsd: number;
  pct: number;
  pctAcumulado: number;
  enTop80: boolean;
}

export interface TableroEjecutivoExternosViewProps {
  onAbrirProyectosTimaca: () => void;
  onAbrirProyecto: (cuentaAux: string) => void;
  currentUser?: UsuarioSistema;
}

export const TableroEjecutivoExternosView: React.FC<TableroEjecutivoExternosViewProps> = ({
  onAbrirProyectosTimaca,
  onAbrirProyecto,
  currentUser,
}) => {
  const { filtros } = useFiltrosGlobales();
  const { abrirExplorador } = useExploradorDetalle();

  const [cargando, setCargando] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState<number>(0);

  const [resPeriodo, setResPeriodo] = useState<ResultadoCostosCentral | null>(null);
  const [resAcumulado, setResAcumulado] = useState<ResultadoCostosCentral | null>(null);

  // Voces de gasto (Top 80 %)
  const [cargandoVoces, setCargandoVoces] = useState<boolean>(false);
  const [vocesPareto, setVocesPareto] = useState<VozGastoParetoRow[]>([]);
  const [mostrarTodasVoces, setMostrarTodasVoces] = useState<boolean>(false);
  const [mostrarTodosProyectos, setMostrarTodosProyectos] = useState<boolean>(false);

  // Tabla dinámica Total Consolidado (Proyecto × 5 categorías)
  const [tablaDinamicaDestacada, setTablaDinamicaDestacada] = useState<boolean>(false);
  const [ordenTabla, setOrdenTabla] = useState<'total' | CategoriaOficial>('total');
  const tablaDinamicaRef = useRef<HTMLElement | null>(null);

  const isGerente = currentUser?.rol === 'Gerente de Proyecto';
  const cuentasAsignadas = currentUser?.cuentasAsignadas || [];

  const mesCorteAnio = useMemo(() => {
    if (filtros.tipoPeriodo === 'mes') return filtros.mes;
    if (filtros.tipoPeriodo === 'acumulado') return filtros.mes;
    return Math.max(filtros.mesDesde, filtros.mesHasta);
  }, [filtros.tipoPeriodo, filtros.mes, filtros.mesDesde, filtros.mesHasta]);

  // 1. Cargar costos del período y acumulado del año (solo Proyectos Externos, vía servicio central)
  useEffect(() => {
    let cancelado = false;
    const cargar = async () => {
      setCargando(true);
      setError(null);
      try {
        const basePeriodo = {
          ...filtrosGlobalesAParametros(filtros),
          clasificacion: 'externos' as const,
        };
        const baseAcum = {
          ...basePeriodo,
          tipoPeriodo: 'acumulado' as const,
          mes: mesCorteAnio,
          mesDesde: 1,
          mesHasta: mesCorteAnio,
        };

        const [rPer, rAc] = await Promise.all([getCostos(basePeriodo), getCostos(baseAcum)]);
        if (cancelado) return;
        setResPeriodo(rPer);
        setResAcumulado(rAc);
      } catch (err) {
        if (!cancelado) {
          setError(
            err instanceof Error ? err.message : 'Error cargando Tablero Ejecutivo de Externos.'
          );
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

  // 2. Cargar Top 80 % de voces de gasto desde el servicio central (getDetalleExplorador)
  useEffect(() => {
    let cancelado = false;
    const cargarVoces = async () => {
      if (!resPeriodo || resPeriodo.sinDatos) {
        setVocesPareto([]);
        return;
      }
      setCargandoVoces(true);
      try {
        const basePeriodo = {
          ...filtrosGlobalesAParametros(filtros),
          clasificacion: 'externos' as const,
        };
        const resultadosCat = await Promise.all(
          CATEGORIAS_OFICIALES.map((cat) =>
            getDetalleExplorador({
              parametros: basePeriodo,
              categoria: cat,
              agruparPor: 'voz_gasto',
              incluirAjustes: Boolean(filtros.incluirAjustesPosteriores),
            })
          )
        );
        if (cancelado) return;

        const mapaVoces = new Map<
          string,
          { total: number; catMax: CategoriaOficial; maxCatVal: number }
        >();
        resultadosCat.forEach((resCat, idx) => {
          const cat = CATEGORIAS_OFICIALES[idx];
          for (const nodo of resCat.nodos) {
            const nombre = (nodo.titulo || 'Sin voz de gasto').trim();
            if (nodo.totalUsd <= 0) continue;
            const prev = mapaVoces.get(nombre);
            if (prev) {
              prev.total += nodo.totalUsd;
              if (nodo.totalUsd > prev.maxCatVal) {
                prev.maxCatVal = nodo.totalUsd;
                prev.catMax = cat;
              }
            } else {
              mapaVoces.set(nombre, {
                total: nodo.totalUsd,
                catMax: cat,
                maxCatVal: nodo.totalUsd,
              });
            }
          }
        });

        const ordenadas = Array.from(mapaVoces.entries())
          .map(([vozGasto, info]) => ({
            vozGasto,
            categoriaPrincipal: info.catMax,
            montoUsd: info.total,
          }))
          .sort((a, b) => b.montoUsd - a.montoUsd);

        const totalVoces = ordenadas.reduce((acc, v) => acc + v.montoUsd, 0);
        let acumulado = 0;
        const conPareto: VozGastoParetoRow[] = ordenadas.map((v, i) => {
          const pct = totalVoces > 0 ? (v.montoUsd / totalVoces) * 100 : 0;
          const prevAcum = acumulado;
          acumulado += pct;
          return {
            ...v,
            pct,
            pctAcumulado: acumulado,
            enTop80: i === 0 || prevAcum < 80,
          };
        });

        setVocesPareto(conPareto);
      } catch {
        if (!cancelado) setVocesPareto([]);
      } finally {
        if (!cancelado) setCargandoVoces(false);
      }
    };

    cargarVoces();
    return () => {
      cancelado = true;
    };
  }, [resPeriodo, filtros]);

  // 3. Tabla dinámica Proyecto × 5 categorías ordenada de mayor a menor
  const proyectosTabla = useMemo(() => {
    const lista = (resPeriodo?.porProyecto || []).slice();
    lista.sort((a, b) => {
      if (ordenTabla === 'total') return b.totalConAjusteUsd - a.totalConAjusteUsd;
      return (b.porCategoria[ordenTabla] || 0) - (a.porCategoria[ordenTabla] || 0);
    });
    return lista;
  }, [resPeriodo, ordenTabla]);

  // 4. Ranking y Top 80 % de proyectos (dinámico con los filtros)
  const rankingProyectosPareto = useMemo(() => {
    const ordenados = (resPeriodo?.porProyecto || [])
      .filter((p) => p.totalConAjusteUsd > 0)
      .slice()
      .sort((a, b) => b.totalConAjusteUsd - a.totalConAjusteUsd);
    const total = ordenados.reduce((acc, p) => acc + p.totalConAjusteUsd, 0);
    let acum = 0;
    return ordenados.map((p, idx) => {
      const pct = total > 0 ? (p.totalConAjusteUsd / total) * 100 : 0;
      const prevAcum = acum;
      acum += pct;
      return {
        ...p,
        pct,
        pctAcumulado: acum,
        enTop80: idx === 0 || prevAcum < 80,
      };
    });
  }, [resPeriodo]);

  // 5. Variaciones importantes D6 (|var| >= 50 % y |dif| >= 2.000 USD) en categorías y proyectos
  const variacionesImportantes = useMemo(() => {
    if (!resPeriodo || resPeriodo.sinDatos) return { categorias: [], proyectos: [] };
    const categorias = resPeriodo.porCategoria
      .filter((c) => {
        if (c.totalAnteriorUsd === null || c.variacionPct === null) return false;
        const diff = Math.abs(c.totalMesUsd - c.totalAnteriorUsd);
        return Math.abs(c.variacionPct) >= 50 && diff >= 2000;
      })
      .map((c) => ({
        categoria: c.categoria,
        actual: c.totalMesUsd,
        anterior: c.totalAnteriorUsd as number,
        diff: c.totalMesUsd - (c.totalAnteriorUsd as number),
        pct: c.variacionPct as number,
      }))
      .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));

    // Variaciones por proyecto (solo cuando tipoPeriodo === 'mes' y mes > 1)
    const proyectos: Array<{
      cuentaAux: string;
      nombre: string;
      actual: number;
      anterior: number;
      diff: number;
      pct: number;
    }> = [];

    if (filtros.tipoPeriodo === 'mes' && filtros.mes > 1 && resAcumulado) {
      const mesAct = filtros.mes;
      const mesAnt = filtros.mes - 1;
      for (const p of resAcumulado.porProyecto) {
        const act = p.porMes[mesAct] || 0;
        const ant = p.porMes[mesAnt] || 0;
        if (ant <= 0) continue;
        const diff = act - ant;
        const pct = (diff / ant) * 100;
        if (Math.abs(pct) >= 50 && Math.abs(diff) >= 2000) {
          proyectos.push({
            cuentaAux: p.cuentaAux,
            nombre: p.nombreCorto || p.nombre,
            actual: act,
            anterior: ant,
            diff,
            pct,
          });
        }
      }
      proyectos.sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
    }

    return { categorias, proyectos };
  }, [resPeriodo, resAcumulado, filtros.tipoPeriodo, filtros.mes]);

  // 6. Serie mensual para gráfico de Evolución mensual
  const serieMensualGrafico = useMemo(() => {
    const meses = MESES_SIGMA.filter((m) => m.num <= mesCorteAnio);
    const rows = meses.map((m) => {
      const s = resAcumulado?.serieMensual.find((x) => x.mes === m.num);
      const sinDatos = Boolean(!s || s.sinDatos);
      return {
        mes: m.num,
        corto: m.corto,
        nombre: m.nombre,
        total: sinDatos ? 0 : s?.totalConAjusteUsd || 0,
        sinDatos,
        estado: s?.estadoCierre || 'preliminar',
        etiqueta: s?.etiquetaEstado || PENDIENTE_DE_CARGA,
      };
    });
    const maxVal = Math.max(...rows.map((r) => r.total), 1);
    return { rows, maxVal };
  }, [resAcumulado, mesCorteAnio]);

  // Acciones Explorador de Detalle
  const abrirExploradorCategoria = (
    categoria: CategoriaOficial,
    montoEsperado?: number,
    cuentaAux?: string,
    tituloExtra?: string
  ) => {
    abrirExplorador({
      categoria,
      tituloOrigen: tituloExtra || `Tablero Externos · ${categoria}`,
      montoOrigenEsperado: montoEsperado,
      agruparPor: 'proyecto',
      filtroProyectoCuenta: cuentaAux,
      rutaBase: [{ id: 'tablero-externos', etiqueta: 'Tablero Ejecutivo (Externos)' }],
    });
  };

  const handleDobleClicTotalConsolidado = () => {
    setTablaDinamicaDestacada(true);
    tablaDinamicaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => setTablaDinamicaDestacada(false), 1800);
  };

  const proyectosVisiblesPareto = mostrarTodosProyectos
    ? rankingProyectosPareto
    : rankingProyectosPareto.filter((p) => p.enTop80);

  const vocesVisiblesPareto = mostrarTodasVoces
    ? vocesPareto
    : vocesPareto.filter((v) => v.enTop80);

  return (
    <div className="space-y-5 font-sans">
      {/* Aviso de Gerente de Proyecto (conservado) */}
      {isGerente && (
        <div className="bg-amber-50/80 border border-amber-300/80 p-4 rounded-2xl flex items-center gap-3 shadow-2xs">
          <span className="p-2 bg-amber-600 text-white rounded-xl shrink-0">
            <Briefcase className="w-4 h-4" />
          </span>
          <div className="text-xs">
            <p className="font-bold text-amber-950">
              Sesión de Gerente de Proyecto · Vista Restringida a Cuentas Asignadas
            </p>
            <p className="text-amber-900/90">
              Cuentas asignadas: <strong className="font-mono">{cuentasAsignadas.join(', ')}</strong>
            </p>
          </div>
        </div>
      )}

      {/* Cabecera del Tablero Ejecutivo (§7.1) */}
      <div className="bg-white border border-slate-200/90 rounded-2xl px-5 py-4 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-lg font-extrabold text-[#020C54] tracking-tight">
              Tablero Ejecutivo · Proyectos Externos
            </h2>
            {resPeriodo && (
              <span
                className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                  resPeriodo.estadoCierre === 'cerrado'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : resPeriodo.sinDatos
                    ? 'bg-slate-100 text-slate-700 border-slate-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                {resPeriodo.etiquetaEstado}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5 flex-wrap">
            <span>{resPeriodo?.periodoLabel || `Año ${filtros.anio}`}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1 text-blue-700 font-medium">
              <MousePointerClick className="w-3.5 h-3.5" />
              Doble clic en KPIs o celdas para abrir el Explorador de Detalle
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Botón "Proyectos TIMACA" (D2 / §7.1 / nota Daniela Etapa 4) */}
          <button
            type="button"
            onClick={onAbrirProyectosTimaca}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#020C54] hover:bg-[#051475] text-white text-xs font-bold cursor-pointer transition-colors shadow-2xs"
          >
            <FolderKanban className="w-3.5 h-3.5" />
            <span>Proyectos TIMACA</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setReloadTick((t) => t + 1)}
            disabled={cargando}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${cargando ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>
        </div>
      </div>

      {/* Aviso sesión Supabase si aplica */}
      {resPeriodo?.requiereSesionSupabase && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex items-start gap-2.5 text-xs text-amber-900">
          <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Sesión de Supabase requerida para meses cerrados (2024 – junio 2026)</p>
            <p>
              Inicie sesión con su cuenta de Supabase Auth para consultar los datos oficiales de este período.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {cargando && !resPeriodo ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 flex flex-col items-center justify-center gap-2 text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
          <p className="text-xs font-medium">Cargando Tablero Ejecutivo desde el servicio central…</p>
        </div>
      ) : (
        <>
          {/* 1. Seis KPIs (§7.1): 5 categorías + TOTAL CONSOLIDADO */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
            {CATEGORIAS_OFICIALES.map((cat) => {
              const info = resPeriodo?.porCategoria.find((c) => c.categoria === cat);
              const acumInfo = resAcumulado?.porCategoria.find((c) => c.categoria === cat);
              const pendiente = esCategoriaPendiente(info, Boolean(resPeriodo?.sinDatos));
              const color = COLORES_CATEGORIA_SIGMA[cat];
              const variacion =
                info && info.variacionPct !== null && !pendiente
                  ? formatVariacionVE(info.variacionPct)
                  : null;

              return (
                <div
                  key={cat}
                  onDoubleClick={() =>
                    !pendiente && abrirExploradorCategoria(cat, info?.totalMesUsd)
                  }
                  title={
                    pendiente
                      ? PENDIENTE_DE_CARGA
                      : `Doble clic para abrir el Explorador de ${cat}`
                  }
                  className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs hover:shadow-sm hover:border-blue-300 transition-all cursor-pointer select-none flex flex-col justify-between gap-2"
                  style={{ borderTopWidth: '4px', borderTopColor: color.hex }}
                >
                  <div className="flex items-start justify-between gap-1.5">
                    <p className="text-xs font-bold text-slate-800 leading-snug">{cat}</p>
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0 mt-1"
                      style={{ backgroundColor: color.hex }}
                    />
                  </div>

                  <div>
                    {pendiente ? (
                      <p className="text-sm font-bold text-slate-500 italic">{PENDIENTE_DE_CARGA}</p>
                    ) : (
                      <p className="text-lg font-extrabold text-slate-900 font-mono tracking-tight">
                        {formatUSDVE(info?.totalMesUsd || 0, filtros.mostrarDecimales)}
                      </p>
                    )}

                    <div className="mt-1 flex items-center justify-between gap-1 flex-wrap text-[11px]">
                      <span className="font-semibold text-slate-600">
                        {pendiente
                          ? '—'
                          : formatPorcentajeVE(info?.porcentajeParticipacion || 0, 1)}
                      </span>
                      {variacion ? (
                        <span
                          className={`px-1.5 py-0.5 rounded border font-bold text-[10px] ${variacion.badgeClass}`}
                        >
                          {variacion.texto}
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-400">Sin comp.</span>
                      )}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 text-[10px] text-slate-500 flex items-center justify-between gap-1">
                    <span>Acum. {filtros.anio}:</span>
                    <span className="font-mono font-semibold text-slate-700">
                      {esCategoriaPendiente(acumInfo, Boolean(resAcumulado?.sinDatos))
                        ? PENDIENTE_DE_CARGA
                        : formatUSDVE(acumInfo?.totalMesUsd || 0, filtros.mostrarDecimales)}
                    </span>
                  </div>
                </div>
              );
            })}

            {/* 6to KPI: TOTAL CONSOLIDADO */}
            {(() => {
              const sinDatos = Boolean(resPeriodo?.sinDatos);
              const variacion =
                resPeriodo && resPeriodo.variacionTotalPct !== null && !sinDatos
                  ? formatVariacionVE(resPeriodo.variacionTotalPct)
                  : null;
              return (
                <div
                  onDoubleClick={handleDobleClicTotalConsolidado}
                  title="Doble clic para ir a la tabla dinámica Proyecto × 5 categorías"
                  className="bg-[#020C54] text-white rounded-2xl p-4 shadow-sm hover:bg-[#061472] transition-all cursor-pointer select-none flex flex-col justify-between gap-2"
                >
                  <div className="flex items-start justify-between gap-1.5">
                    <p className="text-xs font-extrabold uppercase tracking-wide text-blue-100">
                      TOTAL CONSOLIDADO
                    </p>
                    <Layers className="w-4 h-4 text-blue-200 shrink-0" />
                  </div>

                  <div>
                    {sinDatos ? (
                      <p className="text-sm font-bold text-blue-200 italic">{PENDIENTE_DE_CARGA}</p>
                    ) : (
                      <p className="text-lg font-extrabold font-mono tracking-tight">
                        {formatUSDVE(resPeriodo?.totalGeneralUsd || 0, filtros.mostrarDecimales)}
                      </p>
                    )}

                    <div className="mt-1 flex items-center justify-between gap-1 flex-wrap text-[11px]">
                      <span className="text-blue-200 font-semibold">100,0 %</span>
                      {variacion ? (
                        <span
                          className={`px-1.5 py-0.5 rounded font-bold text-[10px] ${
                            variacion.direccion === 'sube'
                              ? 'bg-red-500/20 text-red-100 border border-red-300/40'
                              : variacion.direccion === 'baja'
                              ? 'bg-emerald-500/20 text-emerald-100 border border-emerald-300/40'
                              : 'bg-white/10 text-blue-100'
                          }`}
                        >
                          {variacion.texto}
                        </span>
                      ) : (
                        <span className="text-[10px] text-blue-200/70">Sin comp.</span>
                      )}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-white/15 text-[10px] text-blue-100 flex items-center justify-between gap-1">
                    <span>Acum. {filtros.anio}:</span>
                    <span className="font-mono font-bold">
                      {resAcumulado?.sinDatos
                        ? PENDIENTE_DE_CARGA
                        : formatUSDVE(resAcumulado?.totalGeneralUsd || 0, filtros.mostrarDecimales)}
                    </span>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* 2. Evolución mensual + Distribución del mes */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            {/* Evolución mensual */}
            <section className="xl:col-span-7 bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-[#020C54]" />
                    <span>Evolución mensual · Proyectos Externos ({filtros.anio})</span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    Enero a {MESES_SIGMA.find((m) => m.num === mesCorteAnio)?.nombre} · Azul: Cerrado · Ámbar: Preliminar
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto pb-1">
                <div className="min-w-[460px] h-52 flex items-end gap-2 pt-6 px-1 border-b border-slate-200">
                  {serieMensualGrafico.rows.map((r) => {
                    const hPct = r.sinDatos
                      ? 0
                      : Math.max((r.total / serieMensualGrafico.maxVal) * 100, r.total > 0 ? 4 : 0);
                    return (
                      <div
                        key={r.mes}
                        className="flex-1 flex flex-col items-center justify-end h-full group"
                        title={
                          r.sinDatos
                            ? `${r.nombre}: ${PENDIENTE_DE_CARGA}`
                            : `${r.nombre} (${r.etiqueta}): ${formatUSDVE(r.total, filtros.mostrarDecimales)}`
                        }
                      >
                        <span className="text-[10px] font-mono font-semibold text-slate-600 mb-1 truncate max-w-full">
                          {r.sinDatos ? 'Pend.' : formatUSDCompactoVE(r.total)}
                        </span>
                        <div className="w-full max-w-[40px] h-36 flex items-end justify-center">
                          {r.sinDatos ? (
                            <div className="w-full h-4 rounded-t-md border border-dashed border-slate-300 bg-slate-50" />
                          ) : (
                            <div
                              className={`w-full rounded-t-md transition-all group-hover:brightness-95 ${
                                r.estado === 'cerrado' ? 'bg-[#020C54]' : 'bg-amber-500'
                              }`}
                              style={{ height: `${hPct}%` }}
                            />
                          )}
                        </div>
                        <span className="mt-1.5 text-[11px] font-semibold text-slate-700">
                          {r.corto}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Distribución del mes */}
            <section className="xl:col-span-5 bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs space-y-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <PieChart className="w-4 h-4 text-[#020C54]" />
                  <span>Distribución del período</span>
                </h3>
                <p className="text-xs text-slate-500">
                  Participación por categoría · Doble clic abre el Explorador
                </p>
              </div>

              <div className="space-y-2.5">
                {CATEGORIAS_OFICIALES.map((cat) => {
                  const info = resPeriodo?.porCategoria.find((c) => c.categoria === cat);
                  const pendiente = esCategoriaPendiente(info, Boolean(resPeriodo?.sinDatos));
                  const color = COLORES_CATEGORIA_SIGMA[cat];
                  const pct = info?.porcentajeParticipacion || 0;
                  return (
                    <div
                      key={cat}
                      onDoubleClick={() =>
                        !pendiente && abrirExploradorCategoria(cat, info?.totalMesUsd)
                      }
                      className="cursor-pointer group"
                    >
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-semibold text-slate-700 group-hover:text-blue-700 flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: color.hex }}
                          />
                          {cat}
                        </span>
                        <span className="font-mono font-bold text-slate-900">
                          {pendiente
                            ? PENDIENTE_DE_CARGA
                            : `${formatUSDVE(info?.totalMesUsd || 0, filtros.mostrarDecimales)} · ${formatPorcentajeVE(pct, 1)}`}
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                        {!pendiente && (
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${Math.min(100, Math.max(pct, (info?.totalMesUsd || 0) > 0 ? 2 : 0))}%`,
                              backgroundColor: color.hex,
                            }}
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {resPeriodo && Math.abs(resPeriodo.totalAjusteUsd) > 0.005 && (
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-amber-800 bg-amber-50/70 px-3 py-2 rounded-lg">
                  <span className="font-semibold">Ajuste (Normalizaciones · D13)</span>
                  <span className="font-mono font-bold">
                    {formatUSDVE(resPeriodo.totalAjusteUsd, filtros.mostrarDecimales)}
                  </span>
                </div>
              )}
            </section>
          </div>

          {/* 3. Tabla Dinámica Total Consolidado: Proyecto × 5 Categorías (§7.1) */}
          <section
            ref={tablaDinamicaRef}
            className={`bg-white border rounded-2xl shadow-2xs overflow-hidden transition-all ${
              tablaDinamicaDestacada
                ? 'border-blue-500 ring-2 ring-blue-200'
                : 'border-slate-200/90'
            }`}
          >
            <div className="px-5 py-4 border-b border-slate-200/80 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Table2 className="w-4 h-4 text-[#020C54]" />
                  <span>Total Consolidado · Tabla dinámica Proyecto × Categoría</span>
                </h3>
                <p className="text-xs text-slate-500">
                  Ordenada de mayor a menor · Doble clic en cualquier celda abre sus ítems en el Explorador
                </p>
              </div>
              <span className="text-[11px] font-semibold text-slate-600 bg-white border border-slate-200 px-2.5 py-1 rounded-lg">
                {proyectosTabla.length} proyectos
              </span>
            </div>

            {resPeriodo?.sinDatos ? (
              <div className="p-8 text-center text-xs text-slate-500 italic">
                {PENDIENTE_DE_CARGA}: {resPeriodo.periodoLabel} aún no tiene datos cargados de Proyectos Externos.
              </div>
            ) : proyectosTabla.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No se encontraron proyectos con imputaciones para los filtros activos.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#020C54] text-white text-[11px]">
                      <th className="text-left px-3.5 py-2.5 font-semibold sticky left-0 bg-[#020C54] z-10 min-w-[230px]">
                        Proyecto
                      </th>
                      {CATEGORIAS_OFICIALES.map((cat) => (
                        <th
                          key={cat}
                          onClick={() => setOrdenTabla(cat)}
                          className="text-right px-2.5 py-2.5 font-semibold whitespace-nowrap cursor-pointer hover:bg-[#0A1E8A]"
                          title={`Ordenar por ${cat}`}
                        >
                          {cat.replace(' Directos', '').replace(' Directa', '')}
                          {ordenTabla === cat ? ' ▼' : ''}
                        </th>
                      ))}
                      <th className="text-right px-2.5 py-2.5 font-semibold whitespace-nowrap">
                        Ajuste
                      </th>
                      <th
                        onClick={() => setOrdenTabla('total')}
                        className="text-right px-3.5 py-2.5 font-bold bg-[#081A7A] whitespace-nowrap cursor-pointer"
                      >
                        Total {ordenTabla === 'total' ? '▼' : ''}
                      </th>
                      <th className="text-right px-2.5 py-2.5 font-semibold whitespace-nowrap">%</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80">
                    {proyectosTabla.map((p) => (
                      <tr key={p.cuentaAux} className="hover:bg-blue-50/40 transition-colors">
                        <td className="px-3.5 py-2.5 sticky left-0 bg-white">
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <span className="font-mono font-bold text-[#020C54] mr-1.5">
                                {p.cuentaAux}
                              </span>
                              <span className="text-slate-800 font-medium">
                                {p.nombreCorto || p.nombre}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => onAbrirProyecto(p.cuentaAux)}
                              title="Abrir ficha del proyecto en Proyectos TIMACA"
                              className="shrink-0 p-1 rounded hover:bg-blue-100 text-blue-700 cursor-pointer"
                            >
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                        {CATEGORIAS_OFICIALES.map((cat) => {
                          const val = p.porCategoria[cat] || 0;
                          return (
                            <td
                              key={cat}
                              onDoubleClick={() =>
                                val !== 0 &&
                                abrirExploradorCategoria(
                                  cat,
                                  val,
                                  p.cuentaAux,
                                  `${p.cuentaAux} · ${cat}`
                                )
                              }
                              title={
                                val !== 0
                                  ? `Doble clic para ver ítems de ${cat} en ${p.cuentaAux}`
                                  : undefined
                              }
                              className={`px-2.5 py-2.5 text-right font-mono whitespace-nowrap ${
                                val !== 0
                                  ? 'text-slate-800 hover:bg-blue-100/70 cursor-pointer'
                                  : 'text-slate-300'
                              }`}
                            >
                              {val === 0 ? '—' : formatUSDVE(val, filtros.mostrarDecimales)}
                            </td>
                          );
                        })}
                        <td className="px-2.5 py-2.5 text-right font-mono text-amber-800 whitespace-nowrap">
                          {Math.abs(p.ajusteUsd) < 0.005
                            ? '—'
                            : formatUSDVE(p.ajusteUsd, filtros.mostrarDecimales)}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono font-bold text-slate-900 bg-slate-50/80 whitespace-nowrap">
                          {formatUSDVE(p.totalConAjusteUsd, filtros.mostrarDecimales)}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono text-slate-600 whitespace-nowrap">
                          {formatPorcentajeVE(p.porcentaje, 1)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-[#EEF1F9] font-extrabold text-[#020C54] border-t-2 border-[#020C54]/20">
                      <td className="px-3.5 py-2.5 sticky left-0 bg-[#EEF1F9]">
                        Total Consolidado ({proyectosTabla.length} proyectos)
                      </td>
                      {CATEGORIAS_OFICIALES.map((cat) => {
                        const info = resPeriodo?.porCategoria.find((c) => c.categoria === cat);
                        const pendiente = esCategoriaPendiente(info, Boolean(resPeriodo?.sinDatos));
                        return (
                          <td
                            key={cat}
                            className="px-2.5 py-2.5 text-right font-mono whitespace-nowrap"
                          >
                            {pendiente
                              ? PENDIENTE_DE_CARGA
                              : formatUSDVE(info?.totalMesUsd || 0, filtros.mostrarDecimales)}
                          </td>
                        );
                      })}
                      <td className="px-2.5 py-2.5 text-right font-mono whitespace-nowrap">
                        {formatUSDVE(resPeriodo?.totalAjusteUsd || 0, filtros.mostrarDecimales)}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono bg-[#020C54] text-white whitespace-nowrap">
                        {formatUSDVE(resPeriodo?.totalGeneralUsd || 0, filtros.mostrarDecimales)}
                      </td>
                      <td className="px-2.5 py-2.5 text-right font-mono whitespace-nowrap">
                        100,0 %
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </section>

          {/* 4. Ranking y Top 80 % de Proyectos + Top 80 % de Voces de Gasto (§7.1) */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {/* Ranking y Top 80 % de Proyectos */}
            <section className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Ranking de Proyectos y Top 80 %
                  </h3>
                  <p className="text-xs text-slate-500">
                    Calculado dinámicamente con los filtros activos · Clic abre ficha en Proyectos TIMACA
                  </p>
                </div>
                {rankingProyectosPareto.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setMostrarTodosProyectos((v) => !v)}
                    className="text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer shrink-0"
                  >
                    {mostrarTodosProyectos
                      ? 'Ver solo Top 80 %'
                      : `Ver todos (${rankingProyectosPareto.length})`}
                  </button>
                )}
              </div>

              {resPeriodo?.sinDatos ? (
                <p className="text-xs text-slate-500 italic">{PENDIENTE_DE_CARGA}</p>
              ) : proyectosVisiblesPareto.length === 0 ? (
                <p className="text-xs text-slate-500">Sin proyectos con monto positivo en el período.</p>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {proyectosVisiblesPareto.map((p, idx) => (
                    <div
                      key={p.cuentaAux}
                      onClick={() => onAbrirProyecto(p.cuentaAux)}
                      className="p-2.5 rounded-xl border border-slate-200/80 hover:border-blue-300 hover:bg-blue-50/40 cursor-pointer transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0 flex items-center gap-2">
                          <span className="w-5 h-5 rounded-md bg-[#020C54]/10 text-[#020C54] font-bold text-[10px] flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <span className="font-mono font-bold text-slate-900 shrink-0">
                            {p.cuentaAux}
                          </span>
                          <span className="truncate text-slate-700">
                            {p.nombreCorto || p.nombre}
                          </span>
                        </div>
                        <span className="font-mono font-bold text-slate-900 shrink-0">
                          {formatUSDVE(p.totalConAjusteUsd, filtros.mostrarDecimales)}
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center gap-2">
                        <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              p.enTop80 ? 'bg-[#020C54]' : 'bg-slate-400'
                            }`}
                            style={{ width: `${Math.min(100, Math.max(p.pct, 2))}%` }}
                          />
                        </div>
                        <span className="text-[10px] font-mono text-slate-600 shrink-0">
                          {formatPorcentajeVE(p.pct, 1)} · Acum. {formatPorcentajeVE(p.pctAcumulado, 1)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Top 80 % de Voces de Gasto */}
            <section className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Top 80 % de Voces de Gasto</h3>
                  <p className="text-xs text-slate-500">
                    Consolidado vía Explorador del servicio central · Doble clic abre el detalle
                  </p>
                </div>
                {vocesPareto.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setMostrarTodasVoces((v) => !v)}
                    className="text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer shrink-0"
                  >
                    {mostrarTodasVoces
                      ? 'Ver solo Top 80 %'
                      : `Ver todas (${vocesPareto.length})`}
                  </button>
                )}
              </div>

              {resPeriodo?.sinDatos ? (
                <p className="text-xs text-slate-500 italic">{PENDIENTE_DE_CARGA}</p>
              ) : cargandoVoces ? (
                <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                  <span>Calculando Top 80 % de voces de gasto…</span>
                </div>
              ) : vocesVisiblesPareto.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Sin detalle de voces de gasto disponible para este período.
                </p>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {vocesVisiblesPareto.map((v, idx) => {
                    const color = COLORES_CATEGORIA_SIGMA[v.categoriaPrincipal];
                    return (
                      <div
                        key={v.vozGasto}
                        onDoubleClick={() =>
                          abrirExplorador({
                            categoria: v.categoriaPrincipal,
                            tituloOrigen: `Voz de gasto · ${v.vozGasto}`,
                            montoOrigenEsperado: v.montoUsd,
                            agruparPor: 'voz_gasto',
                            rutaBase: [{ id: 'tablero-externos', etiqueta: 'Tablero Ejecutivo' }],
                          })
                        }
                        className="p-2.5 rounded-xl border border-slate-200/80 hover:border-blue-300 hover:bg-blue-50/40 cursor-pointer transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0 flex items-center gap-2">
                            <span className="w-5 h-5 rounded-md bg-slate-100 text-slate-700 font-bold text-[10px] flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <span className="truncate font-semibold text-slate-800">
                              {v.vozGasto}
                            </span>
                          </div>
                          <span className="font-mono font-bold text-slate-900 shrink-0">
                            {formatUSDVE(v.montoUsd, filtros.mostrarDecimales)}
                          </span>
                        </div>
                        <div className="mt-1.5 flex items-center gap-2">
                          <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.min(100, Math.max(v.pct, 2))}%`,
                                backgroundColor: color.hex,
                              }}
                            />
                          </div>
                          <span className="text-[10px] font-mono text-slate-600 shrink-0">
                            {formatPorcentajeVE(v.pct, 1)} · Acum. {formatPorcentajeVE(v.pctAcumulado, 1)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* 5. Variaciones Importantes (D6) */}
          <section className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-2xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-red-600" />
                  <span>Variaciones importantes (D6: |variación| ≥ 50 % y |diferencia| ≥ $2.000)</span>
                </h3>
                <p className="text-xs text-slate-500">
                  Comparación frente al mes anterior · Doble clic en categoría abre el Explorador
                </p>
              </div>
            </div>

            {resPeriodo?.sinDatos ? (
              <p className="text-xs text-slate-500 italic">{PENDIENTE_DE_CARGA}</p>
            ) : variacionesImportantes.categorias.length === 0 &&
              variacionesImportantes.proyectos.length === 0 ? (
              <p className="text-xs text-slate-500">
                No se detectan variaciones que superen ±50 % y $2.000 frente al período anterior.
              </p>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {variacionesImportantes.categorias.map((vc) => {
                  const badge = formatVariacionVE(vc.pct);
                  return (
                    <div
                      key={vc.categoria}
                      onDoubleClick={() => abrirExploradorCategoria(vc.categoria, vc.actual)}
                      className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 hover:bg-blue-50/70 border border-slate-200/80 cursor-pointer text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900">Categoría · {vc.categoria}</p>
                        <p className="text-[11px] text-slate-500">
                          {formatUSDVE(vc.actual, filtros.mostrarDecimales)} vs.{' '}
                          {formatUSDVE(vc.anterior, filtros.mostrarDecimales)} (dif.{' '}
                          {formatUSDVE(vc.diff, filtros.mostrarDecimales)})
                        </p>
                      </div>
                      <span
                        className={`shrink-0 px-2 py-0.5 rounded-md border font-bold text-[11px] ${badge.badgeClass}`}
                      >
                        {badge.texto}
                      </span>
                    </div>
                  );
                })}
                {variacionesImportantes.proyectos.map((vp) => {
                  const badge = formatVariacionVE(vp.pct);
                  return (
                    <div
                      key={vp.cuentaAux}
                      onClick={() => onAbrirProyecto(vp.cuentaAux)}
                      className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 hover:bg-blue-50/70 border border-slate-200/80 cursor-pointer text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 truncate">
                          <span className="font-mono text-[#020C54] mr-1.5">{vp.cuentaAux}</span>
                          {vp.nombre}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {formatUSDVE(vp.actual, filtros.mostrarDecimales)} vs.{' '}
                          {formatUSDVE(vp.anterior, filtros.mostrarDecimales)} (dif.{' '}
                          {formatUSDVE(vp.diff, filtros.mostrarDecimales)})
                        </p>
                      </div>
                      <span
                        className={`shrink-0 px-2 py-0.5 rounded-md border font-bold text-[11px] ${badge.badgeClass}`}
                      >
                        {badge.texto}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};
