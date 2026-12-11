import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Clock,
  FolderKanban,
  Lock,
  TrendingDown,
  TrendingUp,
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
  formatVariacionVE,
} from '../../utils/formato';
import { calcVariacionPct } from './internosUtils';
import { InternosModPanel } from './InternosModPanel';

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export const InternosCapexView: React.FC = () => {
  const { filtros } = useFiltrosGlobales();
  const { abrirExplorador } = useExploradorDetalle();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [vistaCapex, setVistaCapex] = useState<'todo' | 'internos' | 'activos'>('todo');
  const [resPer, setResPer] = useState<ResultadoCostosCentral | null>(null);
  const [resAnio, setResAnio] = useState<ResultadoCostosCentral | null>(null);
  const [res2025, setRes2025] = useState<ResultadoCostosCentral | null>(null);
  const [voces, setVoces] = useState<ExploradorResultado | null>(null);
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
        categoria: 'Materiales Directos',
        agruparPor: 'voz_gasto',
        incluirAjustes: false,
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
        setVoces(vDet);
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

  // Conjunto de cuentas que son reclasificadas NIC 16 en algún mes del año
  const cuentasNic16Anio = useMemo(() => {
    const set = new Set<string>();
    for (const mMap of reclasifMap.values()) {
      for (const ctaUpper of mMap.keys()) set.add(ctaUpper);
    }
    return set;
  }, [reclasifMap]);

  // PARTE 1: Solo Proyectos Internos propios (excluye equipos NIC 16)
  const proyectosInternos = useMemo(() => {
    if (!resAnio && !resPer) return [];
    const mapPer = new Map(resPer?.porProyecto.map((p) => [p.cuentaAux, p]) || []);
    const map25 = new Map(res2025?.porProyecto.map((p) => [p.cuentaAux, p]) || []);
    const mapAnio = new Map(resAnio?.porProyecto.map((p) => [p.cuentaAux, p]) || []);

    const keys = new Set<string>([...mapPer.keys(), ...mapAnio.keys()]);
    const mesActual = filtros.tipoPeriodo === 'mes' ? filtros.mes : mesFin;
    const mesAnt = mesActual > 1 ? mesActual - 1 : null;

    return Array.from(keys)
      .filter((cta) => {
        const ref = mapPer.get(cta) || mapAnio.get(cta);
        const ctaUpper = cta.trim().toUpperCase();
        // Si es cuenta de Flota reclasificada por NIC 16, va en la Parte 2 (Activos Productivos)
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
          monto2025: p25?.totalMesUsd || 0,
          ajuste2025: p25?.ajusteUsd || 0,
          montoMes: round2(montoMes),
          montoAnt,
          varPct: calcVariacionPct(montoMes, montoAnt),
          totalAnio: round2(pAnio?.totalConAjusteUsd || 0),
        };
      })
      .sort((a, b) => b.montoMes - a.montoMes || b.totalAnio - a.totalAnio);
  }, [resPer, resAnio, res2025, filtros.tipoPeriodo, filtros.mes, mesFin, cuentasNic16Anio]);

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
        const otros = round2(totalMes - (mat + serv + mod));
        out.push({
          mes: m,
          cuentaAux: item.cuenta_aux,
          descripcion: item.descripcion || proj?.nombre || item.cuenta_aux,
          tipoEquipo: item.tipo_equipo || 'Equipo móvil',
          materiales: mat,
          servicios: serv,
          mod,
          otros,
          totalUsd: totalMes,
        });
      }
    }
    return out.sort((a, b) => b.totalUsd - a.totalUsd);
  }, [resPer, reclasifMap]);

  const totalCapexGlobal = round2(resPer?.totalGeneralUsd || 0);
  const activosMesUsd = round2(resPer?.reclasificacionNic16Usd || 0);
  const propiosMesUsd = round2(totalCapexGlobal - activosMesUsd);

  const totalCapexAnio = round2(resAnio?.totalGeneralUsd || 0);
  const activosAnioUsd = round2(resAnio?.reclasificacionNic16Usd || 0);
  const propiosAnioUsd = round2(totalCapexAnio - activosAnioUsd);

  const pctPropios =
    totalCapexGlobal > 0 ? (propiosMesUsd / totalCapexGlobal) * 100 : 100;
  const pctActivos =
    totalCapexGlobal > 0 ? (activosMesUsd / totalCapexGlobal) * 100 : 0;

  const mayorProyecto = proyectosInternos[0] || null;

  const sinDatosPeriodo =
    Math.abs(totalCapexGlobal) < 0.01 &&
    filtros.anio === 2026 &&
    filtros.tipoPeriodo === 'mes' &&
    filtros.mes >= 11;

  const seriePropios = useMemo(() => {
    const list = resAnio?.serieMensual || [];
    return list.map((s) => ({
      ...s,
      propiosUsd: round2(s.totalConAjusteUsd - (s.reclasificacionNic16Usd || 0)),
    }));
  }, [resAnio]);

  const maxMes = Math.max(...seriePropios.map((s) => s.propiosUsd), 1);

  const vocesPareto = useMemo(() => {
    const nodos = (voces?.nodos || []).filter(
      (n) => !n.titulo.toLowerCase().includes('reclasificación nic 16')
    );
    const total = nodos.reduce((s, n) => s + Math.max(0, n.totalUsd), 0);
    let acum = 0;
    return nodos.slice(0, 12).map((n) => {
      acum += Math.max(0, n.totalUsd);
      const pctAcum = total > 0 ? (acum / total) * 100 : 0;
      return {
        ...n,
        enTop80: pctAcum <= 82,
      };
    });
  }, [voces]);

  return (
    <div className="space-y-5">
      {/* Encabezado y Resumen Consolidado (Suite Anterior) */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#002060]/10 text-[#002060] flex items-center justify-center">
              <FolderKanban className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg sm:text-xl font-extrabold text-[#020C54]">
                  CAPEX · Proyectos Internos + Activos Productivos
                </h2>
                {resPer && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                    {sinDatosPeriodo ? (
                      <Clock className="w-3 h-3" />
                    ) : resPer.estadoCierre === 'cerrado' ? (
                      <Lock className="w-3 h-3" />
                    ) : (
                      <AlertTriangle className="w-3 h-3" />
                    )}
                    <span>
                      {sinDatosPeriodo ? PENDIENTE_DE_CARGA : resPer.etiquetaEstado}
                    </span>
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                costos TIMACA · {resPer?.periodoLabel || filtros.anio} · Separado en Proyectos Internos y Activos Productivos (NIC 16) · Doble clic abre Explorador.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 text-xs">
              {[
                { id: 'todo' as const, label: 'Todo CAPEX' },
                { id: 'internos' as const, label: 'Proyectos Internos' },
                { id: 'activos' as const, label: `Activos Productivos (${activosProductivosPer.length})` },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setVistaCapex(t.id)}
                  className={`px-3 py-1.5 rounded-lg font-bold transition-colors cursor-pointer ${
                    vistaCapex === t.id
                      ? 'bg-[#020C54] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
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
              className="bg-[#0f2952] text-white px-4 py-2 rounded-xl text-right cursor-pointer hover:bg-[#153568] transition-colors"
            >
              <div className="text-[10px] uppercase tracking-wider text-sky-200 font-bold">
                Total CAPEX ({resPer?.periodoLabel || filtros.anio})
              </div>
              <div className="font-mono text-lg font-black tabular-nums">
                {loading
                  ? '...'
                  : sinDatosPeriodo
                  ? PENDIENTE_DE_CARGA
                  : formatUSDVE(totalCapexGlobal, showDecimals)}
              </div>
            </div>
          </div>
        </div>

        {/* Barra comparativa Parte 1 vs Parte 2 */}
        <div className="space-y-1.5 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#155e75]">
              Proyectos Internos ({formatPorcentajeVE(pctPropios, 1)}): {formatUSDVE(propiosMesUsd, showDecimals)}
            </span>
            <span className="font-bold text-[#0f2952]">
              Activos Productivos NIC 16 ({formatPorcentajeVE(pctActivos, 1)}): {formatUSDVE(activosMesUsd, showDecimals)}
            </span>
          </div>
          <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden flex">
            <div
              className="h-full bg-[#155e75]"
              style={{ width: `${Math.min(100, Math.max(0, pctPropios))}%` }}
            />
            <div
              className="h-full bg-[#0f2952]"
              style={{ width: `${Math.min(100, Math.max(0, pctActivos))}%` }}
            />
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
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <span className="w-2 h-5 rounded-full bg-[#155e75]" />
          <h3 className="text-base font-black text-slate-900">
            Parte 1 · Proyectos Internos — CAPEX ({resPer?.periodoLabel || filtros.anio})
          </h3>
        </div>

        {/* 3 tarjetas KPI de Proyectos Internos */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div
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
            className="bg-white rounded-2xl border border-slate-200 border-t-4 border-t-[#155e75] p-5 shadow-xs cursor-pointer hover:bg-slate-50/70"
            title="Doble clic para abrir en el Explorador de Detalle"
          >
            <span className="text-[11px] font-bold text-slate-400 uppercase">
              Proyectos Internos ({resPer?.periodoLabel || 'Período'})
            </span>
            <div className="font-mono text-2xl font-black text-slate-900 mt-1">
              {loading
                ? '...'
                : sinDatosPeriodo
                ? PENDIENTE_DE_CARGA
                : formatUSDVE(propiosMesUsd, showDecimals)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Sin equipos NIC 16 ({proyectosInternos.length} cuentas propias)
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 border-t-4 border-t-[#002060] p-5 shadow-xs">
            <span className="text-[11px] font-bold text-slate-400 uppercase">
              Acumulado Propios {filtros.anio}
            </span>
            <div className="font-mono text-2xl font-black text-slate-900 mt-1">
              {loading ? '...' : formatUSDVE(propiosAnioUsd, showDecimals)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Ajuste D13 aparte: {formatUSDVE(resAnio?.totalAjusteUsd || 0, showDecimals)}
            </div>
          </div>

          <div
            onDoubleClick={() =>
              mayorProyecto &&
              !sinDatosPeriodo &&
              abrirExplorador({
                categoria: 'Todas',
                clasificacionOverride: 'internos-capex',
                tituloOrigen: `CAPEX · ${mayorProyecto.cuentaAux}`,
                montoOrigenEsperado: mayorProyecto.montoMes,
                filtroProyectoCuenta: mayorProyecto.cuentaAux,
                incluirAjustes: true,
                rutaBase: [{ id: 'internos-capex', etiqueta: 'CAPEX' }],
              })
            }
            className="bg-white rounded-2xl border border-slate-200 border-t-4 border-t-sky-500 p-5 shadow-xs cursor-pointer hover:bg-slate-50/70"
          >
            <span className="text-[11px] font-bold text-slate-400 uppercase">
              Proyecto con Mayor Gasto
            </span>
            <div className="font-mono text-2xl font-black text-slate-900 mt-1">
              {loading
                ? '...'
                : sinDatosPeriodo
                ? PENDIENTE_DE_CARGA
                : formatUSDVE(mayorProyecto?.montoMes || 0, showDecimals)}
            </div>
            <div className="text-[11px] text-slate-600 font-semibold mt-1 truncate">
              {mayorProyecto
                ? `${mayorProyecto.cuentaAux} · ${mayorProyecto.nombre}`
                : 'Sin datos'}
            </div>
          </div>
        </div>

        {/* Evolutivo mensual + Variación por Proyecto (lado a lado como Suite Anterior) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                Evolutivo Proyectos Internos ({filtros.anio})
              </h4>
              <span className="text-[11px] text-slate-400">
                Ene – {seriePropios[seriePropios.length - 1]?.mesCorto || ''}
              </span>
            </div>
            <div className="h-44 flex items-end gap-2 border-b border-slate-200 pb-2 px-1">
              {seriePropios.map((s) => (
                <div
                  key={s.mes}
                  className="flex-1 flex flex-col items-center h-full justify-end gap-1"
                  title={`${s.mesNombre}: ${formatUSDVE(s.propiosUsd, showDecimals)}`}
                >
                  <div
                    className="w-full max-w-[36px] bg-[#155e75] rounded-t"
                    style={{
                      height: `${Math.max(4, Math.round((s.propiosUsd / maxMes) * 100))}%`,
                    }}
                  />
                  <span className="text-[10px] font-bold text-slate-600">
                    {s.mesCorto}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                Variación por Proyecto · {resPer?.periodoLabel || ''}
              </h4>
              <span className="text-[11px] text-slate-400">Top proyectos</span>
            </div>
            <div className="space-y-2.5">
              {proyectosInternos.slice(0, 5).map((p) => {
                const maxProj = Math.max(proyectosInternos[0]?.montoMes || 1, 1);
                const pctBar = Math.max(3, Math.round((p.montoMes / maxProj) * 100));
                const varInfo =
                  p.varPct !== null && Math.abs(p.varPct) >= 0.05
                    ? formatVariacionVE(p.varPct, 0)
                    : null;
                return (
                  <div
                    key={p.cuentaAux}
                    onDoubleClick={() =>
                      !sinDatosPeriodo &&
                      abrirExplorador({
                        categoria: 'Todas',
                        clasificacionOverride: 'internos-capex',
                        tituloOrigen: `${p.cuentaAux} · CAPEX`,
                        montoOrigenEsperado: p.montoMes,
                        filtroProyectoCuenta: p.cuentaAux,
                        incluirAjustes: true,
                      })
                    }
                    className="space-y-1 cursor-pointer hover:bg-slate-50 rounded-lg p-1 -mx-1"
                    title="Doble clic para abrir en el Explorador"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-800 truncate">
                        {p.nombre} <span className="font-mono text-[10px] text-slate-400">({p.cuentaAux})</span>
                      </span>
                      <span className="font-mono font-bold text-slate-900 shrink-0">
                        {formatUSDVE(p.montoMes, false)}
                        {varInfo && (
                          <span className={`ml-1.5 text-[10px] ${varInfo.direccion === 'sube' ? 'text-emerald-600' : 'text-rose-600'}`}>
                            {varInfo.texto}
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-[#0f2952] rounded-full" style={{ width: `${pctBar}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Tabla Proyectos Internos propios */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100">
            <h4 className="text-sm font-bold text-slate-900">
              Proyectos Internos ({proyectosInternos.length} cuentas) · Doble clic en monto abre Explorador
            </h4>
          </div>
          <div className="overflow-x-auto max-h-[420px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-[#002060] text-white text-[11px] uppercase">
                <tr>
                  <th className="py-2.5 px-3">Cta. Auxiliar</th>
                  <th className="py-2.5 px-3">Proyecto</th>
                  <th className="py-2.5 px-3 text-right">2025</th>
                  <th className="py-2.5 px-3 text-right">Ajuste 2025</th>
                  <th className="py-2.5 px-3 text-right">Período</th>
                  <th className="py-2.5 px-3 text-right">Var. vs Mes Ant.</th>
                  <th className="py-2.5 px-3 text-right bg-[#001747]">
                    Total {filtros.anio}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {proyectosInternos.map((p) => {
                  const varInfo =
                    p.varPct !== null && Math.abs(p.varPct) >= 0.05
                      ? formatVariacionVE(p.varPct, 1)
                      : null;
                  return (
                    <tr key={p.cuentaAux} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                        {p.cuentaAux}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">{p.nombre}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {formatUSDVE(p.monto2025, showDecimals)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {formatUSDVE(p.ajuste2025, showDecimals)}
                      </td>
                      <td
                        onDoubleClick={() =>
                          !sinDatosPeriodo &&
                          abrirExplorador({
                            categoria: 'Todas',
                            clasificacionOverride: 'internos-capex',
                            tituloOrigen: `${p.cuentaAux} · CAPEX`,
                            montoOrigenEsperado: p.montoMes,
                            filtroProyectoCuenta: p.cuentaAux,
                            incluirAjustes: true,
                          })
                        }
                        className="py-2.5 px-3 text-right font-mono font-bold tabular-nums whitespace-nowrap cursor-pointer hover:bg-blue-50"
                      >
                        {sinDatosPeriodo
                          ? PENDIENTE_DE_CARGA
                          : formatUSDVE(p.montoMes, showDecimals)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                        {varInfo ? (
                          <span
                            className={`inline-flex items-center gap-0.5 font-bold ${
                              varInfo.direccion === 'sube' ? 'text-emerald-600' : 'text-rose-600'
                            }`}
                          >
                            {varInfo.direccion === 'sube' ? <TrendingUp className="w-3 h-3" /> : varInfo.direccion === 'baja' ? <TrendingDown className="w-3 h-3" /> : null}
                            <span>{varInfo.texto}</span>
                          </span>
                        ) : (
                          <span className="text-slate-400">0,0 %</span>
                        )}
                      </td>
                      <td
                        onDoubleClick={() =>
                          abrirExplorador({
                            categoria: 'Todas',
                            clasificacionOverride: 'internos-capex',
                            tituloOrigen: `${p.cuentaAux} · Total ${filtros.anio}`,
                            montoOrigenEsperado: p.totalAnio,
                            filtroProyectoCuenta: p.cuentaAux,
                            incluirAjustes: true,
                          })
                        }
                        className="py-2.5 px-3 text-right font-mono font-bold tabular-nums whitespace-nowrap bg-slate-50 cursor-pointer hover:bg-blue-50"
                      >
                        {formatUSDVE(p.totalAnio, showDecimals)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Voces de Gasto – Top 80 % (Proyectos Internos) */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
            <div>
              <h4 className="text-sm font-bold text-slate-900">
                Voces de Gasto – Top 80 % (Materiales Directos CAPEX)
              </h4>
              <p className="text-[11px] text-slate-500">
                Ordenadas de mayor a menor · Doble clic en cualquier fila abre el Explorador de Detalle
              </p>
            </div>
          </div>
          <div className="space-y-2">
            {vocesPareto.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                {sinDatosPeriodo ? PENDIENTE_DE_CARGA : 'Sin registros de voces de gasto en el período.'}
              </p>
            ) : (
              vocesPareto.map((v) => (
                <div
                  key={v.id}
                  onDoubleClick={() =>
                    abrirExplorador({
                      categoria: 'Materiales Directos',
                      clasificacionOverride: 'internos-capex',
                      tituloOrigen: `CAPEX · Voz: ${v.titulo}`,
                      montoOrigenEsperado: v.totalUsd,
                      agruparPor: 'voz_gasto',
                    })
                  }
                  className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-slate-100 hover:bg-blue-50/40 cursor-pointer text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {v.enTop80 && (
                      <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-bold shrink-0">
                        Top 80%
                      </span>
                    )}
                    <span className="font-semibold text-slate-800 truncate">
                      {v.titulo}
                    </span>
                  </div>
                  <div className="text-right font-mono shrink-0">
                    <span className="font-bold text-slate-900">
                      {formatUSDVE(v.totalUsd, showDecimals)}
                    </span>
                    <span className="text-[10px] text-slate-400 ml-2">
                      ({formatPorcentajeVE(v.porcentaje, 1)})
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
      )}

      {/* ==================== PARTE 2: ACTIVOS PRODUCTIVOS - NIC 16 ==================== */}
      {vistaCapex !== 'internos' && (
      <div className="space-y-4 pt-2 border-t-2 border-slate-200">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-2 h-5 rounded-full bg-[#0f2952]" />
            <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
              <ArrowRightLeft className="w-4 h-4 text-[#0f2952]" />
              Parte 2 · Activos Productivos — Reclasificación NIC 16 ({resPer?.periodoLabel || filtros.anio})
            </h3>
          </div>
          <span className="text-xs text-slate-500">
            Al pasar un equipo a CAPEX, el 100 % de sus Materiales, Servicios y MOD ECO oficial se traslada desde Mantto. Flota.
          </span>
        </div>

        {/* 4 KPIs Activos Productivos (estilo Suite Anterior) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-white rounded-2xl border border-slate-200 border-t-4 border-t-[#0f2952] p-4 shadow-xs">
            <div className="text-[11px] font-bold text-slate-400 uppercase">
              Total Activos Productivos
            </div>
            <div className="font-mono text-2xl font-black text-slate-900 mt-1">
              {loading ? '...' : formatUSDVE(activosMesUsd, showDecimals)}
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 border-t-4 border-t-cyan-700 p-4 shadow-xs">
            <div className="text-[11px] font-bold text-slate-400 uppercase">
              Acumulado NIC 16 ({filtros.anio})
            </div>
            <div className="font-mono text-2xl font-black text-slate-900 mt-1">
              {loading ? '...' : formatUSDVE(activosAnioUsd, showDecimals)}
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 border-t-4 border-t-sky-600 p-4 shadow-xs">
            <div className="text-[11px] font-bold text-slate-400 uppercase">
              Equipos Reclasificados
            </div>
            <div className="font-mono text-2xl font-black text-slate-900 mt-1">
              {activosProductivosPer.length}
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 border-t-4 border-t-indigo-600 p-4 shadow-xs">
            <div className="text-[11px] font-bold text-slate-400 uppercase">
              HH / MOD ECO (Activos)
            </div>
            <div className="font-mono text-xl font-black text-slate-900 mt-1">
              {modCapex?.disponible
                ? `${formatUSDVE(modCapex.totalCostoUsd, showDecimals)} · ${formatNumeroVE(modCapex.totalHoras, 0)} HH`
                : formatUSDVE(0, showDecimals)}
            </div>
          </div>
        </div>

        {/* Tabla Activos Productivos NIC 16 */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100">
            <h4 className="text-sm font-bold text-slate-900">
              Activos con Extensión de Vida Útil (NIC 16) · Doble clic abre Explorador
            </h4>
          </div>
          {activosProductivosPer.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              Sin equipos reclasificados a CAPEX en {resPer?.periodoLabel || filtros.anio} (la reclasificación NIC 16 aplica desde octubre 2026).
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-[#0f2952] text-white text-[11px] uppercase">
                  <tr>
                    <th className="py-2.5 px-3">Mes</th>
                    <th className="py-2.5 px-3">Equipo</th>
                    <th className="py-2.5 px-3">Descripción</th>
                    <th className="py-2.5 px-3">Tipo</th>
                    <th className="py-2.5 px-3 text-right">Materiales</th>
                    <th className="py-2.5 px-3 text-right">Servicios</th>
                    <th className="py-2.5 px-3 text-right">MOD ECO</th>
                    <th className="py-2.5 px-3 text-right bg-[#091b38]">Total Oficial (USD)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activosProductivosPer.map((eq) => (
                    <tr
                      key={`${eq.mes}-${eq.cuentaAux}`}
                      onDoubleClick={() =>
                        abrirExplorador({
                          categoria: 'Todas',
                          clasificacionOverride: 'internos-capex',
                          tituloOrigen: `NIC 16 · ${eq.cuentaAux}`,
                          montoOrigenEsperado: eq.totalUsd,
                          filtroProyectoCuenta: eq.cuentaAux,
                          incluirAjustes: true,
                        })
                      }
                      title="Doble clic para abrir el Explorador de Detalle"
                      className="hover:bg-blue-50/50 cursor-pointer"
                    >
                      <td className="py-2.5 px-3 font-mono text-slate-500">{eq.mes}</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-900">{eq.cuentaAux}</td>
                      <td className="py-2.5 px-3 text-slate-700">{eq.descripcion}</td>
                      <td className="py-2.5 px-3 text-slate-500">{eq.tipoEquipo}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {formatUSDVE(eq.materiales, showDecimals)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {formatUSDVE(eq.servicios, showDecimals)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {formatUSDVE(eq.mod, showDecimals)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums bg-slate-50 text-[#0f2952]">
                        {formatUSDVE(eq.totalUsd, showDecimals)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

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
      </div>
      )}
    </div>
  );
};
