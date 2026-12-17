import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  BarChart3,
  FolderKanban,
  Truck,
} from 'lucide-react';
import { useFiltrosGlobales } from '../../context/FiltrosGlobalesContext';
import { useExploradorDetalle } from '../../context/ExploradorDetalleContext';
import {
  ExploradorResultado,
  ReclasifNic16Item,
  ResultadoCostosCentral,
  cargarReclasifNic16Anio,
  filtrosGlobalesAParametros,
  getCostos,
  getDetalleExplorador,
} from '../../services/costosCentralService';
import {
  ModFlotaResultado,
  getModEcoPorModulo,
} from '../../services/internosModFlotaService';
import {
  PENDIENTE_DE_CARGA,
  formatNumeroVE,
  formatPorcentajeVE,
  formatUSDVE,
} from '../../utils/formato';
import { calcVariacionPct } from './internosUtils';
import { InternosModPanel } from './InternosModPanel';
import {
  SuiteVariacionChart,
  SvgDistribucionPieChart,
  SvgEvolutivoLineChart,
} from './InternosSuiteCharts';
import {
  MESES_CORTOS_SUITE,
  MESES_NOMBRES_SUITE,
  SuiteEstadoBadge,
  SuiteKpiCard,
  construirParetoVocesMatrix,
  formatPrevText,
} from './InternosSuiteShared';
import TopVocesParetoTable, { ParetoSectionCutoffs } from '../daniela/TopVocesParetoTable';

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export const InternosCapexView: React.FC = () => {
  const { filtros } = useFiltrosGlobales();
  const { abrirExplorador } = useExploradorDetalle();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [vistaCapex, setVistaCapex] = useState<'todo' | 'internos' | 'activos'>('todo');
  const [showCombinedEvolutivo, setShowCombinedEvolutivo] = useState(true);
  const [piParetoPct, setPiParetoPct] = useState<ParetoSectionCutoffs>({ materiales: 90, servicios: 90 });
  const [apParetoPct, setApParetoPct] = useState<ParetoSectionCutoffs>({ materiales: 90, servicios: 90 });

  const [resPer, setResPer] = useState<ResultadoCostosCentral | null>(null);
  const [resAnio, setResAnio] = useState<ResultadoCostosCentral | null>(null);
  const [res2025, setRes2025] = useState<ResultadoCostosCentral | null>(null);
  const [detalleTodas, setDetalleTodas] = useState<ExploradorResultado | null>(null);
  const [modCapex, setModCapex] = useState<ModFlotaResultado | null>(null);
  const [reclasifMap, setReclasifMap] = useState<
    Map<number, Map<string, ReclasifNic16Item>>
  >(new Map());

  const mesFin =
    filtros.tipoPeriodo === 'mes'
      ? filtros.mes
      : filtros.tipoPeriodo === 'acumulado'
      ? filtros.mes
      : filtros.mesHasta;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    const pPer = filtrosGlobalesAParametros(filtros, {
      clasificacion: 'internos-capex',
    });

    const mesesConsultados =
      filtros.tipoPeriodo === 'mes'
        ? [filtros.mes]
        : filtros.tipoPeriodo === 'acumulado'
        ? Array.from({ length: filtros.mes }, (_, i) => i + 1)
        : Array.from(
            { length: Math.max(1, filtros.mesHasta - filtros.mesDesde + 1) },
            (_, i) => filtros.mesDesde + i
          );

    Promise.all([
      getCostos(pPer),
      getCostos({
        anio: filtros.anio,
        tipoPeriodo: 'personalizado',
        mes: mesFin,
        mesDesde: 1,
        mesHasta: mesFin,
        clasificacion: 'internos-capex',
        proyectos: filtros.proyectos,
        cuentaAuxiliar: filtros.cuentaAuxiliar || undefined,
        incluirNormalizaciones: true,
      }),
      getCostos({
        anio: 2025,
        tipoPeriodo: 'acumulado',
        mes: 12,
        mesDesde: 1,
        mesHasta: 12,
        clasificacion: 'internos-capex',
        proyectos: filtros.proyectos,
        cuentaAuxiliar: filtros.cuentaAuxiliar || undefined,
        incluirNormalizaciones: true,
      }),
      getDetalleExplorador({
        filtros: pPer,
        categoria: 'Todas',
        agruparPor: 'voz_gasto',
        incluirAjustes: true,
      }),
      getModEcoPorModulo(filtros.anio, mesesConsultados, 'Interno', {
        incluirReclasificadosNic16: true,
      }),
      cargarReclasifNic16Anio(filtros.anio),
    ])
      .then(([rP, rA, r25, vDet, mC, rMap]) => {
        if (!active) return;
        setResPer(rP);
        setResAnio(rA);
        setRes2025(r25);
        setDetalleTodas(vDet);
        setModCapex(mC);
        setReclasifMap(rMap);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Error cargando CAPEX');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [filtros, mesFin]);

  const showDecimals = Boolean(filtros.mostrarDecimales);
  const dec = showDecimals ? 2 : 0;

  const mesActual = filtros.tipoPeriodo === 'mes' ? filtros.mes : mesFin;
  const mesAnt = mesActual > 1 ? mesActual - 1 : null;
  const currMesNombre = MESES_NOMBRES_SUITE[mesActual - 1] || `Mes ${mesActual}`;
  const prevMesNombre = mesAnt ? MESES_NOMBRES_SUITE[mesAnt - 1] : null;

  // Conjunto de cuentas que son reclasificadas NIC 16 en algún mes del año
  const cuentasNic16Anio = useMemo(() => {
    const set = new Set<string>();
    for (const mMap of reclasifMap.values()) {
      for (const ctaUpper of mMap.keys()) set.add(ctaUpper);
    }
    return set;
  }, [reclasifMap]);

  // Conjunto de cuentas reclasificadas en los meses consultados del período
  const cuentasNic16Periodo = useMemo(() => {
    const set = new Set<string>();
    const meses = resPer?.mesesConsultados || [];
    for (const m of meses) {
      const mMap = reclasifMap.get(m);
      if (!mMap) continue;
      for (const ctaUpper of mMap.keys()) set.add(`${m}|${ctaUpper}`);
    }
    return set;
  }, [resPer, reclasifMap]);

  // PARTE 1: Solo Proyectos Internos propios (excluye equipos NIC 16)
  const proyectosInternos = useMemo(() => {
    if (!resAnio && !resPer) return [];
    const mapPer = new Map(resPer?.porProyecto.map((p) => [p.cuentaAux, p]) || []);
    const map25 = new Map(res2025?.porProyecto.map((p) => [p.cuentaAux, p]) || []);
    const mapAnio = new Map(resAnio?.porProyecto.map((p) => [p.cuentaAux, p]) || []);

    const keys = new Set<string>([...mapPer.keys(), ...mapAnio.keys()]);

    return Array.from(keys)
      .filter((cta) => {
        const ref = mapPer.get(cta) || mapAnio.get(cta);
        const ctaUpper = cta.trim().toUpperCase();
        if (ref?.clasificacion === 'Mantto Flota (OPEX)' || cuentasNic16Anio.has(ctaUpper)) {
          return false;
        }
        return true;
      })
      .map((cta) => {
        const pPer = mapPer.get(cta);
        const pAnio = mapAnio.get(cta);
        const p25 = map25.get(cta);
        const ref = pPer || pAnio!;
        const montoMes = pPer ? pPer.totalConAjusteUsd : 0;
        const montoAnt = mesAnt && pAnio ? pAnio.porMes[mesAnt] || 0 : null;
        return {
          cuentaAux: cta,
          nombre: ref.nombreCorto !== cta ? ref.nombreCorto : ref.nombre,
          monto2025: p25?.totalConAjusteUsd || 0,
          montoMes: round2(montoMes),
          montoAnt: montoAnt !== null ? round2(montoAnt) : null,
          varPct: calcVariacionPct(montoMes, montoAnt),
          porMes: pAnio?.porMes || {},
          totalAnio: round2(pAnio?.totalConAjusteUsd || 0),
        };
      })
      .sort((a, b) => b.montoMes - a.montoMes || b.totalAnio - a.totalAnio);
  }, [resPer, resAnio, res2025, mesAnt, cuentasNic16Anio]);

  // HH por cuenta/mes desde los registros planos oficiales (MOD)
  const hhPorCuentaMes = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of detalleTodas?.registrosFuentePlanos || []) {
      if (r.categoria !== 'Mano de Obra Directa' || !r.cantidad) continue;
      const k = `${r.mes}|${r.cuentaAux.trim().toUpperCase()}`;
      map.set(k, (map.get(k) || 0) + Number(r.cantidad));
    }
    return map;
  }, [detalleTodas]);

  // PARTE 2: Activos Productivos reclasificados NIC 16 en los meses consultados
  const activosProductivosPer = useMemo(() => {
    const meses = resPer?.mesesConsultados || [];
    const out: Array<{
      mes: number;
      cuentaAux: string;
      descripcion: string;
      tipoEquipo: string;
      materiales: number;
      servicios: number;
      mod: number;
      hh: number;
      otros: number;
      totalUsd: number;
    }> = [];

    for (const m of meses) {
      const mMap = reclasifMap.get(m);
      if (!mMap) continue;
      for (const [ctaUpper, item] of mMap.entries()) {
        const proj = resPer?.porProyecto.find(
          (p) => p.cuentaAux.trim().toUpperCase() === ctaUpper
        );
        const catsMes = proj?.porMesCategoria?.[m] || {};
        const totalMes = round2(proj?.porMes?.[m] || 0);
        const mat = round2(catsMes['Materiales Directos'] || 0);
        const serv = round2(catsMes['Servicios Directos'] || 0);
        const mod = round2(catsMes['Mano de Obra Directa'] || 0);
        const hh = round2(hhPorCuentaMes.get(`${m}|${ctaUpper}`) || 0);
        const otros = round2(totalMes - (mat + serv + mod));
        out.push({
          mes: m,
          cuentaAux: item.cuenta_aux,
          descripcion: item.descripcion || proj?.nombre || item.cuenta_aux,
          tipoEquipo: item.tipo_equipo || 'Equipo móvil',
          materiales: mat,
          servicios: serv,
          mod,
          hh,
          otros,
          totalUsd: totalMes,
        });
      }
    }
    return out.sort((a, b) => b.totalUsd - a.totalUsd);
  }, [resPer, reclasifMap, hhPorCuentaMes]);

  const totalCapexGlobal = round2(resPer?.totalGeneralUsd || 0);
  const activosMesUsd = round2(resPer?.reclasificacionNic16Usd || 0);
  const propiosMesUsd = round2(totalCapexGlobal - activosMesUsd);

  const totalCapexAnio = round2(resAnio?.totalGeneralUsd || 0);
  const activosAnioUsd = round2(resAnio?.reclasificacionNic16Usd || 0);
  const propiosAnioUsd = round2(totalCapexAnio - activosAnioUsd);
  const total2025Usd = round2(res2025?.totalGeneralUsd || 0);

  const pctPropios = totalCapexGlobal > 0 ? (propiosMesUsd / totalCapexGlobal) * 100 : 100;
  const pctActivos = totalCapexGlobal > 0 ? (activosMesUsd / totalCapexGlobal) * 100 : 0;

  const seriePropios = useMemo(() => {
    const list = resAnio?.serieMensual || [];
    return list.map((s) => ({
      ...s,
      propiosUsd: round2(s.totalConAjusteUsd - (s.reclasificacionNic16Usd || 0)),
      activosUsd: round2(s.reclasificacionNic16Usd || 0),
    }));
  }, [resAnio]);

  // Totales del mes anterior para variación de KPIs (cuando tipoPeriodo === 'mes')
  const prevCapexGlobal = useMemo(() => {
    if (filtros.tipoPeriodo !== 'mes' || !mesAnt) return null;
    const s = seriePropios.find((x) => x.mes === mesAnt);
    return s ? round2(s.totalConAjusteUsd) : null;
  }, [filtros.tipoPeriodo, mesAnt, seriePropios]);

  const propiosMesCorte = useMemo(() => {
    const s = seriePropios.find((x) => x.mes === mesFin);
    return s ? round2(s.propiosUsd) : propiosMesUsd;
  }, [seriePropios, mesFin, propiosMesUsd]);

  const prevPropiosMes = useMemo(() => {
    if (!mesAnt) return null;
    const s = seriePropios.find((x) => x.mes === mesAnt);
    return s ? round2(s.propiosUsd) : null;
  }, [mesAnt, seriePropios]);

  const prevActivosMes = useMemo(() => {
    if (filtros.tipoPeriodo !== 'mes' || !mesAnt) return null;
    const s = seriePropios.find((x) => x.mes === mesAnt);
    return s ? round2(s.activosUsd) : null;
  }, [filtros.tipoPeriodo, mesAnt, seriePropios]);

  const capexPctVsPrev = calcVariacionPct(totalCapexGlobal, prevCapexGlobal);
  const propiosPctVsPrev = calcVariacionPct(propiosMesCorte, prevPropiosMes);
  const activosPctVsPrev = calcVariacionPct(activosMesUsd, prevActivosMes);

  const mayorProyecto = proyectosInternos[0] || null;
  const mayorActivo = activosProductivosPer[0] || null;

  const sinDatosPeriodo =
    Math.abs(totalCapexGlobal) < 0.01 &&
    filtros.anio === 2026 &&
    filtros.tipoPeriodo === 'mes' &&
    filtros.mes >= 11;

  // Matrices Pareto oficiales estilo Suite Anterior
  const nombreProyectoMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of proyectosInternos) m.set(p.cuentaAux, p.nombre);
    for (const eq of activosProductivosPer) m.set(eq.cuentaAux, eq.descripcion);
    return m;
  }, [proyectosInternos, activosProductivosPer]);

  const paretoInternos = useMemo(() => {
    const regs = (detalleTodas?.registrosFuentePlanos || []).filter((r) => {
      const key = `${r.mes}|${r.cuentaAux.trim().toUpperCase()}`;
      return !cuentasNic16Periodo.has(key) && !cuentasNic16Anio.has(r.cuentaAux.trim().toUpperCase());
    });
    return construirParetoVocesMatrix({
      registros: regs,
      titulo: 'TOP VOCES DE GASTO · PROYECTOS INTERNOS (CAPEX)',
      subtitulo: 'Cuadre oficial por proyecto y voz de gasto · Calibra el % Pareto o expande OTROS',
      mesKey: String(mesActual),
      mesNombre: resPer?.periodoLabel || currMesNombre,
      ano: filtros.anio,
      columnResolver: (r) => ({
        key: r.cuentaAux,
        label: r.cuentaAux,
        sublabel: nombreProyectoMap.get(r.cuentaAux) || r.proyectoNombre,
        fullLabel: `${r.cuentaAux} · ${nombreProyectoMap.get(r.cuentaAux) || r.proyectoNombre}`,
      }),
    });
  }, [detalleTodas, cuentasNic16Periodo, cuentasNic16Anio, mesActual, resPer, currMesNombre, filtros.anio, nombreProyectoMap]);

  const paretoActivos = useMemo(() => {
    const regs = (detalleTodas?.registrosFuentePlanos || []).filter((r) => {
      const key = `${r.mes}|${r.cuentaAux.trim().toUpperCase()}`;
      return cuentasNic16Periodo.has(key);
    });
    return construirParetoVocesMatrix({
      registros: regs,
      titulo: 'TOP VOCES DE GASTO · ACTIVOS PRODUCTIVOS (NIC 16)',
      subtitulo: 'Equipos reclasificados a CAPEX · Incluye Materiales, Servicios y MOD ECO',
      mesKey: String(mesActual),
      mesNombre: resPer?.periodoLabel || currMesNombre,
      ano: filtros.anio,
      columnResolver: (r) => ({
        key: r.cuentaAux,
        label: r.cuentaAux,
        sublabel: nombreProyectoMap.get(r.cuentaAux) || r.proyectoNombre,
        fullLabel: `${r.cuentaAux} · ${nombreProyectoMap.get(r.cuentaAux) || r.proyectoNombre}`,
      }),
    });
  }, [detalleTodas, cuentasNic16Periodo, mesActual, resPer, currMesNombre, filtros.anio, nombreProyectoMap]);

  const abrirExploradorCuenta = (cta: string, monto: number, label = 'CAPEX') => {
    if (sinDatosPeriodo) return;
    abrirExplorador({
      categoria: 'Todas',
      clasificacionOverride: 'internos-capex',
      tituloOrigen: `${label} · ${cta}`,
      montoOrigenEsperado: monto,
      filtroProyectoCuenta: cta,
      incluirAjustes: true,
      rutaBase: [{ id: 'internos-capex', etiqueta: 'CAPEX' }],
    });
  };

  return (
    <div className="space-y-6">
      {/* BARRA SUPERIOR DE CONTROLES (Estilo Suite Anterior) */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3">
          <div className="p-2.5 rounded-xl bg-[#0f2952] text-white shadow-xs shrink-0">
            <FolderKanban className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-extrabold text-slate-900">
                Módulo CAPEX — {resPer?.periodoLabel || filtros.anio}
              </h2>
              <span className="px-2 py-0.5 text-[10px] font-bold uppercase rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                Proyectos Internos + Activos Productivos
              </span>
              <SuiteEstadoBadge
                sinDatos={sinDatosPeriodo}
                estadoCierre={resPer?.estadoCierre}
                etiquetaEstado={resPer?.etiquetaEstado}
              />
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Proyectos de inversión ({formatUSDVE(propiosMesUsd, showDecimals)}) + Equipos reclasificados ({formatUSDVE(activosMesUsd, showDecimals)}) ={' '}
              <strong className="text-[#0f2952]">{formatUSDVE(totalCapexGlobal, showDecimals)} CAPEX Total</strong>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-300 bg-slate-50 p-0.5 text-xs">
            {[
              { id: 'todo' as const, label: 'Todo CAPEX' },
              { id: 'internos' as const, label: 'Proyectos Internos' },
              { id: 'activos' as const, label: `Activos Productivos (${activosProductivosPer.length})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setVistaCapex(t.id)}
                className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                  vistaCapex === t.id ? 'bg-[#0f2952] text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* BANNER COMPOSICIÓN TOTAL CAPEX (Estilo Suite Anterior) */}
      {(resPer?.requiereSesionSupabase || resAnio?.requiereSesionSupabase) && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex items-center gap-2.5 text-xs text-amber-900">
          <Lock className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            Inicia sesión con tu usuario (Supabase Auth) para consultar los datos cerrados del Master Oficial (2024 – junio 2026). Sin sesión activa, el acumulado anual solo refleja julio en adelante.
          </span>
        </div>
      )}

      <div
        onDoubleClick={() =>
          !sinDatosPeriodo &&
          abrirExplorador({
            categoria: 'Todas',
            clasificacionOverride: 'internos-capex',
            tituloOrigen: `CAPEX Total · ${resPer?.periodoLabel || ''}`,
            montoOrigenEsperado: totalCapexGlobal,
            incluirAjustes: true,
            rutaBase: [{ id: 'internos-capex', etiqueta: 'CAPEX' }],
          })
        }
        title="Doble clic para abrir el Explorador de Detalle (CAPEX Total)"
        className="bg-white border border-slate-200 rounded-xl px-5 py-3 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4 cursor-pointer hover:border-[#0f2952]/50 transition-colors"
      >
        <div className="flex flex-wrap items-center gap-6">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              TOTAL CAPEX {(resPer?.periodoLabel || String(filtros.anio)).toUpperCase()}
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-xl font-black text-[#0f2952] font-mono tabular-nums">
                {loading ? '...' : sinDatosPeriodo ? PENDIENTE_DE_CARGA : formatUSDVE(totalCapexGlobal, showDecimals)}
              </span>
              {capexPctVsPrev !== null && prevMesNombre && prevCapexGlobal !== null && (
                <span className="text-[11px] font-semibold text-slate-500">
                  vs {prevMesNombre} ({formatUSDVE(prevCapexGlobal, showDecimals)})
                </span>
              )}
            </div>
          </div>
          <div className="h-8 w-px bg-slate-200 hidden sm:block" />
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-800">
              Proyectos Internos ({formatPorcentajeVE(pctPropios, 1)})
            </div>
            <div className="text-sm font-extrabold text-slate-800 font-mono tabular-nums">
              {formatUSDVE(propiosMesUsd, showDecimals)}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#0f2952]">
              Activos Productivos ({formatPorcentajeVE(pctActivos, 1)})
            </div>
            <div className="text-sm font-extrabold text-slate-800 font-mono tabular-nums">
              {formatUSDVE(activosMesUsd, showDecimals)}{' '}
              <span className="text-[11px] font-medium text-slate-500 font-sans">
                ({activosProductivosPer.length} equipos)
              </span>
            </div>
          </div>
        </div>
        <div className="w-full md:w-64">
          <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
            <div className="bg-[#155e75] h-full transition-all" style={{ width: `${Math.min(100, Math.max(0, pctPropios))}%` }} />
            <div className="bg-[#0f2952] h-full transition-all" style={{ width: `${Math.min(100, Math.max(0, pctActivos))}%` }} />
          </div>
          <div className="flex justify-between text-[10px] text-slate-500 font-medium mt-1">
            <span>Acum. CAPEX {filtros.anio}: {formatUSDVE(totalCapexAnio, showDecimals)}</span>
          </div>
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-3.5 text-xs text-rose-800 font-semibold">
          {error}
        </div>
      )}

      {/* ==================== PARTE 1: PROYECTOS INTERNOS - CAPEX ==================== */}
      {vistaCapex !== 'activos' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-[#0f2952]" />
              <h3 className="text-lg font-black text-slate-900">
                Proyectos Internos - CAPEX {resPer?.periodoLabel || filtros.anio}
              </h3>
            </div>
            <span className="text-[11px] text-slate-500">
              Doble clic en cualquier tarjeta, barra o fila abre el Explorador de Detalle
            </span>
          </div>

          {/* 3 KPIs DE PROYECTOS INTERNOS (Estilo Suite Anterior) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <SuiteKpiCard
              variant="capex"
              title={`TOTAL ${currMesNombre.toUpperCase()} ${filtros.anio}`}
              mainValue={loading ? '...' : sinDatosPeriodo ? PENDIENTE_DE_CARGA : formatUSDVE(propiosMesCorte, showDecimals)}
              pct={propiosPctVsPrev}
              prevText={formatPrevText(prevPropiosMes, prevMesNombre, showDecimals)}
              subtitle={`${proyectosInternos.length} cuentas propias`}
              onDoubleClick={() =>
                !sinDatosPeriodo &&
                abrirExplorador({
                  categoria: 'Todas',
                  clasificacionOverride: 'internos-capex',
                  tituloOrigen: `Proyectos Internos (CAPEX) · ${resPer?.periodoLabel || ''}`,
                  montoOrigenEsperado: totalCapexGlobal,
                  incluirAjustes: true,
                  rutaBase: [{ id: 'internos-capex', etiqueta: 'CAPEX' }],
                })
              }
            />
            <SuiteKpiCard
              variant="capex"
              title={`TOTAL ACUMULADO ${filtros.anio}`}
              mainValue={loading ? '...' : formatUSDVE(propiosAnioUsd, showDecimals)}
              subtitle={`Ene – ${MESES_CORTOS_SUITE[mesFin - 1] || ''} ${filtros.anio} (2025: ${formatUSDVE(total2025Usd, showDecimals)})`}
            />
            <SuiteKpiCard
              variant="capex"
              title={`PROYECTO CON MAYOR GASTO ${currMesNombre.toUpperCase().slice(0, 3)}`}
              mainValue={loading ? '...' : sinDatosPeriodo ? PENDIENTE_DE_CARGA : mayorProyecto ? mayorProyecto.cuentaAux : 'Sin gasto'}
              pct={mayorProyecto?.varPct ?? null}
              prevText={mayorProyecto ? formatPrevText(mayorProyecto.montoAnt, prevMesNombre, showDecimals) : null}
              subtitle={
                mayorProyecto
                  ? `${mayorProyecto.nombre} (${formatUSDVE(mayorProyecto.montoMes, showDecimals)})`
                  : undefined
              }
              onDoubleClick={
                mayorProyecto ? () => abrirExploradorCuenta(mayorProyecto.cuentaAux, mayorProyecto.montoMes, 'CAPEX') : undefined
              }
            />
          </div>

          {/* GRÁFICAS: EVOLUTIVO + VARIACIÓN POR PROYECTO */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div className="xl:col-span-6 bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col justify-between">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div>
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                    EVOLUTIVO PROYECTOS INTERNOS ({filtros.anio})
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Ene – {seriePropios[seriePropios.length - 1]?.mesCorto || ''} · Datos oficiales D33/D34
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCombinedEvolutivo((v) => !v)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer ${
                    showCombinedEvolutivo
                      ? 'bg-[#0f2952] text-white border-[#0f2952]'
                      : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {showCombinedEvolutivo ? '✓ + Total CAPEX' : '+ Superponer Total CAPEX'}
                </button>
              </div>
              <SvgEvolutivoLineChart
                labels={seriePropios.map((s) => s.mesCorto)}
                showDecimals={showDecimals}
                height={200}
                showPointValues
                areaGradientColor="#1e6091"
                activeIndex={mesFin - 1}
                series={[
                  {
                    key: 'propios',
                    label: 'Proyectos Internos (CAPEX)',
                    color: '#1e6091',
                    values: seriePropios.map((s) => s.propiosUsd),
                  },
                  ...(showCombinedEvolutivo
                    ? [
                        {
                          key: 'totalCapex',
                          label: 'Total CAPEX (inc. NIC 16)',
                          color: '#0f2952',
                          values: seriePropios.map((s) => s.totalConAjusteUsd),
                          dashed: true,
                        },
                      ]
                    : []),
                ]}
              />
            </div>

            <div className="xl:col-span-6">
              <SuiteVariacionChart
                title={`Variación Por Proyecto – ${prevMesNombre ? `${prevMesNombre} vs ${currMesNombre}` : currMesNombre}`}
                subtitle="Top proyectos con mayor gasto · Doble clic abre el Explorador"
                currMesLabel={currMesNombre}
                prevMesLabel={prevMesNombre}
                showDecimals={showDecimals}
                items={proyectosInternos.map((p) => ({
                  cuentaAux: p.cuentaAux,
                  nombre: p.nombre,
                  currUsd: p.montoMes,
                  prevUsd: p.montoAnt || 0,
                  pct: p.varPct,
                }))}
                onItemDoubleClick={(it) => abrirExploradorCuenta(it.cuentaAux, it.currUsd, 'CAPEX')}
              />
            </div>
          </div>

          {/* TABLA DETALLE MENSUAL POR PROYECTO INTERNO (Estilo Suite Anterior) */}
          <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">
                Detalle Mensual por Proyecto Interno ({proyectosInternos.length} proyectos)
              </span>
              <span className="text-[11px] text-slate-500">
                Doble clic en cualquier cuenta o fila abre el Explorador de Detalle
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-[11px] border-collapse">
                <thead>
                  <tr className="bg-[#0f2952] text-white">
                    <th className="py-2 px-3 text-left font-bold sticky left-0 bg-[#0f2952] z-10 whitespace-nowrap">
                      Cuenta Auxiliar
                    </th>
                    <th className="py-2 px-3 text-left font-bold min-w-[220px]">Proyectos</th>
                    {Array.from({ length: mesFin }, (_, i) => i + 1).map((m) => (
                      <th
                        key={m}
                        className={`py-2 px-2.5 text-right font-bold whitespace-nowrap ${
                          m === mesFin ? 'bg-blue-700 underline' : ''
                        }`}
                      >
                        {MESES_CORTOS_SUITE[m - 1]}
                      </th>
                    ))}
                    <th className="py-2 px-3 text-right font-extrabold whitespace-nowrap bg-[#0b1f3d]">
                      Total {filtros.anio}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {proyectosInternos.map((row) => (
                    <tr
                      key={row.cuentaAux}
                      onDoubleClick={() => abrirExploradorCuenta(row.cuentaAux, row.montoMes, 'CAPEX')}
                      title="Doble clic para abrir el Explorador de Detalle"
                      className="hover:bg-blue-50/50 transition-colors cursor-pointer"
                    >
                      <td className="py-1.5 px-3 font-mono font-bold text-[#0f2952] sticky left-0 bg-white whitespace-nowrap">
                        {row.cuentaAux}
                      </td>
                      <td className="py-1.5 px-3 text-slate-800 font-medium truncate max-w-[260px]" title={row.nombre}>
                        {row.nombre}
                      </td>
                      {Array.from({ length: mesFin }, (_, i) => i + 1).map((m) => {
                        const val = row.porMes[m] || 0;
                        const isCurr = m === mesFin;
                        return (
                          <td
                            key={m}
                            className={`py-1.5 px-2.5 text-right font-mono tabular-nums whitespace-nowrap ${
                              Math.abs(val) < 0.01 ? 'text-slate-300' : ''
                            } ${isCurr ? 'font-extrabold text-[#0f2952] bg-blue-50/70' : 'text-slate-700'}`}
                          >
                            {Math.abs(val) >= 0.01 ? formatNumeroVE(val, dec) : ''}
                          </td>
                        );
                      })}
                      <td className="py-1.5 px-3 text-right font-mono font-extrabold text-slate-900 tabular-nums whitespace-nowrap bg-slate-50">
                        {formatNumeroVE(row.totalAnio, dec)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100 border-t-2 border-[#0f2952] font-black text-slate-900">
                    <td className="py-2 px-3 sticky left-0 bg-slate-100">TOTAL</td>
                    <td className="py-2 px-3 text-slate-600 font-semibold">
                      Todos los Proyectos Internos ({proyectosInternos.length})
                    </td>
                    {Array.from({ length: mesFin }, (_, i) => i + 1).map((m) => {
                      const totM = proyectosInternos.reduce((s, r) => s + (r.porMes[m] || 0), 0);
                      return (
                        <td
                          key={m}
                          className={`py-2 px-2.5 text-right font-mono tabular-nums ${
                            m === mesFin ? 'bg-blue-100 text-[#0f2952]' : ''
                          }`}
                        >
                          {formatNumeroVE(totM, dec)}
                        </td>
                      );
                    })}
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-[#0f2952]">
                      {formatNumeroVE(proyectosInternos.reduce((s, r) => s + r.totalAnio, 0), dec)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* TOP VOCES PARETO CALIBRABLE (Estilo Suite Anterior) */}
          <TopVocesParetoTable
            data={paretoInternos}
            columnType="proyecto"
            cutoffPct={piParetoPct}
            onChangeCutoffPct={setPiParetoPct}
            onColumnClick={(col) => abrirExploradorCuenta(col.key, col.totalUsd, 'CAPEX')}
            emptyMessage={`Sin movimientos de Proyectos Internos en ${resPer?.periodoLabel || filtros.anio}.`}
          />
        </section>
      )}

      {/* ==================== PARTE 2: ACTIVOS PRODUCTIVOS - NIC 16 ==================== */}
      {vistaCapex !== 'internos' && (
        <section className="space-y-4 pt-2 border-t-2 border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-2">
            <div className="flex items-center gap-2">
              <Truck className="w-5 h-5 text-[#0f2952]" />
              <h3 className="text-lg font-black text-slate-900">
                Activos Productivos - CAPEX {resPer?.periodoLabel || filtros.anio}
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#0f2952]/10 text-[#0f2952]">
                {activosProductivosPer.length} equipos reclasificados a CAPEX
              </span>
            </div>
            <span className="text-xs text-slate-500 flex items-center gap-1.5">
              <ArrowRightLeft className="w-3.5 h-3.5 text-[#0f2952]" />
              Al pasar un equipo a CAPEX, el 100 % de sus Materiales, Servicios y MOD ECO oficial se traslada desde Mantto. Flota.
            </span>
          </div>

          {/* 4 KPIs DE ACTIVOS PRODUCTIVOS (Estilo Suite Anterior) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <SuiteKpiCard
              variant="capex"
              title={`TOTAL ${(resPer?.periodoLabel || 'PERÍODO').toUpperCase()}`}
              mainValue={loading ? '...' : formatUSDVE(activosMesUsd, showDecimals)}
              pct={activosPctVsPrev}
              prevText={prevActivosMes && prevActivosMes > 0 ? formatPrevText(prevActivosMes, prevMesNombre, showDecimals) : null}
              subtitle={`${activosProductivosPer.length} activos con extensión de vida útil (Acum. ${filtros.anio}: ${formatUSDVE(activosAnioUsd, showDecimals)})`}
            />
            <SuiteKpiCard
              variant="capex"
              title={`PROYECTO CON MAYOR GASTO ${currMesNombre.toUpperCase().slice(0, 3)}`}
              mainValue={mayorActivo ? mayorActivo.cuentaAux : 'N/A'}
              subtitle={
                mayorActivo
                  ? `${mayorActivo.descripcion} (${formatUSDVE(mayorActivo.totalUsd, showDecimals)})`
                  : 'Sin equipos reclasificados en el período'
              }
              onDoubleClick={
                mayorActivo ? () => abrirExploradorCuenta(mayorActivo.cuentaAux, mayorActivo.totalUsd, 'NIC 16') : undefined
              }
            />
            <SuiteKpiCard
              variant="capex"
              title="HH ACTIVOS PROD (CAPEX)"
              mainValue={`${formatNumeroVE(modCapex?.totalHoras || 0, 0)} Hrs`}
              subtitle="Horas hombre directas acumuladas (ECO)"
            />
            <SuiteKpiCard
              variant="capex"
              title="COSTO TOTAL MOD"
              mainValue={formatUSDVE(modCapex?.totalCostoUsd || 0, showDecimals)}
              subtitle="Mano de obra directa en activos CAPEX"
              onDoubleClick={
                modCapex?.disponible
                  ? () =>
                      abrirExplorador({
                        categoria: 'Mano de Obra Directa',
                        clasificacionOverride: 'internos-capex',
                        tituloOrigen: `MOD CAPEX · ${resPer?.periodoLabel || ''}`,
                        montoOrigenEsperado: modCapex.totalCostoUsd,
                        incluirAjustes: true,
                      })
                  : undefined
              }
            />
          </div>

          {/* TABLA ACTIVOS CON EXTENSIÓN DE VIDA ÚTIL + TORTA DISTRIBUCIÓN (Estilo Suite Anterior) */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
            <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden flex flex-col">
              <div className="px-4 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-800">
                  Activos con Extensión de Vida Útil
                </span>
                <span className="text-[11px] text-slate-500">Doble clic en la fila abre el Explorador de Detalle</span>
              </div>
              <div className="overflow-x-auto flex-1">
                <table className="w-full text-[11px] border-collapse">
                  <thead>
                    <tr className="bg-[#0f2952] text-white">
                      <th className="py-2 px-3 text-left font-bold whitespace-nowrap">Cuenta Auxiliar</th>
                      <th className="py-2 px-3 text-left font-bold">Proyectos / Equipos</th>
                      <th className="py-2 px-2.5 text-right font-bold whitespace-nowrap">Mat.</th>
                      <th className="py-2 px-2.5 text-right font-bold whitespace-nowrap">Serv.</th>
                      <th className="py-2 px-2.5 text-right font-bold whitespace-nowrap">MOD (HH)</th>
                      <th className="py-2 px-3 text-right font-extrabold whitespace-nowrap bg-[#0b1f3d]">
                        Costo (USD)
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {activosProductivosPer.map((eq) => (
                      <tr
                        key={`${eq.mes}-${eq.cuentaAux}`}
                        onDoubleClick={() => abrirExploradorCuenta(eq.cuentaAux, eq.totalUsd, 'NIC 16')}
                        title="Doble clic para abrir el Explorador de Detalle"
                        className="hover:bg-blue-50/50 transition-colors cursor-pointer"
                      >
                        <td className="py-1.5 px-3 font-mono font-extrabold text-[#0f2952] whitespace-nowrap">
                          {eq.cuentaAux}
                        </td>
                        <td className="py-1.5 px-3 text-slate-800 font-medium">
                          <div>{eq.descripcion}</div>
                          <div className="text-[10px] text-slate-400">{eq.tipoEquipo} · Mes {eq.mes}</div>
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                          {formatNumeroVE(eq.materiales, dec)}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                          {formatNumeroVE(eq.servicios, dec)}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                          {formatNumeroVE(eq.mod, dec)}{' '}
                          {eq.hh > 0 && <span className="text-[10px] text-slate-400">({formatNumeroVE(eq.hh, 0)}h)</span>}
                        </td>
                        <td className="py-1.5 px-3 text-right font-mono font-extrabold text-slate-900 tabular-nums whitespace-nowrap bg-slate-50">
                          {formatNumeroVE(eq.totalUsd, dec)}
                        </td>
                      </tr>
                    ))}
                    {activosProductivosPer.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-xs text-slate-400">
                          Sin equipos reclasificados a CAPEX en {resPer?.periodoLabel || filtros.anio} (la reclasificación NIC 16 aplica desde octubre 2026).
                        </td>
                      </tr>
                    )}
                  </tbody>
                  {activosProductivosPer.length > 0 && (
                    <tfoot>
                      <tr className="bg-slate-100 border-t-2 border-[#0f2952] font-black text-slate-900">
                        <td className="py-2 px-3">TOTAL</td>
                        <td className="py-2 px-3 text-slate-600 font-semibold">
                          {activosProductivosPer.length} Activos Productivos (CAPEX)
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums">
                          {formatNumeroVE(activosProductivosPer.reduce((s, r) => s + r.materiales, 0), dec)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums">
                          {formatNumeroVE(activosProductivosPer.reduce((s, r) => s + r.servicios, 0), dec)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums">
                          {formatNumeroVE(activosProductivosPer.reduce((s, r) => s + r.mod, 0), dec)}
                          {activosProductivosPer.some((r) => r.hh > 0) &&
                            ` (${formatNumeroVE(activosProductivosPer.reduce((s, r) => s + r.hh, 0), 0)}h)`}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-[#0f2952]">
                          {formatNumeroVE(activosProductivosPer.reduce((s, r) => s + r.totalUsd, 0), dec)}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>

            <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col justify-between">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 text-center pb-2 border-b border-slate-100">
                Distribución
              </h4>
              <div className="py-3 flex-1 flex items-center justify-center">
                <SvgDistribucionPieChart
                  showDecimals={showDecimals}
                  slices={[
                    {
                      label: 'Materiales Directos',
                      value: activosProductivosPer.reduce((s, e) => s + e.materiales, 0),
                      color: '#0f2952',
                    },
                    {
                      label: 'Servicios Directos',
                      value: activosProductivosPer.reduce((s, e) => s + e.servicios, 0),
                      color: '#3b82f6',
                    },
                    {
                      label: 'Mano de Obra Directa',
                      value: activosProductivosPer.reduce((s, e) => s + e.mod, 0),
                      color: '#cbd5e1',
                    },
                  ]}
                />
              </div>
            </div>
          </div>

          {/* TOP VOCES PARETO ACTIVOS PRODUCTIVOS (NIC 16) */}
          <TopVocesParetoTable
            data={paretoActivos}
            columnType="equipo"
            cutoffPct={apParetoPct}
            onChangeCutoffPct={setApParetoPct}
            onColumnClick={(col) => abrirExploradorCuenta(col.key, col.totalUsd, 'NIC 16')}
            emptyMessage={`Sin equipos reclasificados a CAPEX en ${resPer?.periodoLabel || filtros.anio}.`}
          />

          {/* Horas Hombre y MOD (ECO / NIC 16) */}
          <InternosModPanel
            titulo="Horas Hombre y Mano de Obra Directa · Activos Productivos NIC 16 (ECO)"
            mod={modCapex}
            loading={loading}
            showDecimals={showDecimals}
            esSoloCerrados={
              filtros.anio < 2026 ||
              (filtros.anio === 2026 && (resPer?.mesesConsultados || []).every((m) => m <= 6))
            }
            onDoubleClick={() =>
              modCapex?.disponible &&
              abrirExplorador({
                categoria: 'Mano de Obra Directa',
                clasificacionOverride: 'internos-capex',
                tituloOrigen: `MOD CAPEX · ${resPer?.periodoLabel || ''}`,
                montoOrigenEsperado: modCapex.totalCostoUsd,
                incluirAjustes: true,
              })
            }
          />
        </section>
      )}
    </div>
  );
};
