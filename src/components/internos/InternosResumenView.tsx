import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Clock,
  Layers,
  Lock,
  PieChart,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useFiltrosGlobales } from '../../context/FiltrosGlobalesContext';
import { useExploradorDetalle } from '../../context/ExploradorDetalleContext';
import {
  ReclasifNic16Item,
  ResultadoCostosCentral,
  cargarReclasifNic16Anio,
  filtrosGlobalesAParametros,
  getCostos,
} from '../../services/costosCentralService';
import {
  PENDIENTE_DE_CARGA,
  formatPorcentajeVE,
  formatUSDVE,
  formatVariacionVE,
} from '../../utils/formato';
import {
  ResumenInternosD33,
  calcVariacionPct,
  calcularTotalesInternosD33,
} from './internosUtils';

interface FilaSerieMensualD33 extends ResumenInternosD33 {
  mes: number;
  mesCorto: string;
  mesNombre: string;
  sinDatos: boolean;
}

export const InternosResumenView: React.FC = () => {
  const { filtros } = useFiltrosGlobales();
  const { abrirExplorador } = useExploradorDetalle();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [capexPer, setCapexPer] = useState<ResultadoCostosCentral | null>(null);
  const [flotaPer, setFlotaPer] = useState<ResultadoCostosCentral | null>(null);
  const [infraPer, setInfraPer] = useState<ResultadoCostosCentral | null>(null);
  const [admonPer, setAdmonPer] = useState<ResultadoCostosCentral | null>(null);

  const [capexAnio, setCapexAnio] = useState<ResultadoCostosCentral | null>(null);
  const [flotaAnio, setFlotaAnio] = useState<ResultadoCostosCentral | null>(null);
  const [infraAnio, setInfraAnio] = useState<ResultadoCostosCentral | null>(null);
  const [admonAnio, setAdmonAnio] = useState<ResultadoCostosCentral | null>(null);

  const [reclasifMap, setReclasifMap] = useState<
    Map<number, Map<string, ReclasifNic16Item>>
  >(new Map());

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    const pCapex = filtrosGlobalesAParametros(filtros, {
      clasificacion: 'internos-capex',
    });
    const pFlota = filtrosGlobalesAParametros(filtros, {
      clasificacion: 'opex-flota',
    });
    const pInfra = filtrosGlobalesAParametros(filtros, {
      clasificacion: 'opex-infra',
    });
    const pAdmon = filtrosGlobalesAParametros(filtros, {
      clasificacion: 'admon',
    });

    const baseAnio = {
      anio: filtros.anio,
      tipoPeriodo: 'acumulado' as const,
      mes: 12,
      mesDesde: 1,
      mesHasta: 12,
      proyectos: filtros.proyectos,
      cuentaAuxiliar: filtros.cuentaAuxiliar || undefined,
      incluirNormalizaciones: true,
    };

    Promise.all([
      getCostos(pCapex),
      getCostos(pFlota),
      getCostos(pInfra),
      getCostos(pAdmon),
      getCostos({ ...baseAnio, clasificacion: 'internos-capex' }),
      getCostos({ ...baseAnio, clasificacion: 'opex-flota' }),
      getCostos({ ...baseAnio, clasificacion: 'opex-infra' }),
      getCostos({ ...baseAnio, clasificacion: 'admon' }),
      cargarReclasifNic16Anio(filtros.anio),
    ])
      .then(([cP, fP, iP, aP, cA, fA, iA, aA, rMap]) => {
        if (!active) return;
        setCapexPer(cP);
        setFlotaPer(fP);
        setInfraPer(iP);
        setAdmonPer(aP);
        setCapexAnio(cA);
        setFlotaAnio(fA);
        setInfraAnio(iA);
        setAdmonAnio(aA);
        setReclasifMap(rMap);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Error cargando Resumen CAPEX / OPEX'
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [filtros]);

  const showDecimals = Boolean(filtros.mostrarDecimales);

  const mesFin =
    filtros.tipoPeriodo === 'mes'
      ? filtros.mes
      : filtros.tipoPeriodo === 'acumulado'
      ? filtros.mes
      : filtros.mesHasta;

  // Totales del período según D24 + D33
  const kpis = useMemo(() => {
    const d33 = calcularTotalesInternosD33({
      capexTotalUsd: capexPer?.totalGeneralUsd || 0,
      flotaNetoUsd: flotaPer?.totalGeneralUsd || 0,
      infraestructuraUsd: infraPer?.totalGeneralUsd || 0,
      admonUsd: admonPer?.totalGeneralUsd || 0,
      reclasificacionNic16Usd: capexPer?.reclasificacionNic16Usd || 0,
    });

    const capexAnt = capexPer?.totalAnteriorUsd ?? null;
    const flotaAnt = flotaPer?.totalAnteriorUsd ?? null;
    const infraAnt = infraPer?.totalAnteriorUsd ?? null;
    const admonAnt = admonPer?.totalAnteriorUsd ?? null;

    const totalOpexAnt =
      flotaAnt !== null || infraAnt !== null
        ? (flotaAnt || 0) + (infraAnt || 0)
        : null;
    const subtotalAnt =
      capexAnt !== null || totalOpexAnt !== null
        ? (capexAnt || 0) + (totalOpexAnt || 0)
        : null;
    const totalGenAnt =
      subtotalAnt !== null || admonAnt !== null
        ? (subtotalAnt || 0) + (admonAnt || 0)
        : null;

    const ajusteTotal =
      (capexPer?.totalAjusteUsd || 0) +
      (flotaPer?.totalAjusteUsd || 0) +
      (infraPer?.totalAjusteUsd || 0) +
      (admonPer?.totalAjusteUsd || 0);

    return {
      ...d33,
      ajusteTotal,
      capexAnt,
      flotaAnt,
      infraAnt,
      admonAnt,
      totalOpexAnt,
      subtotalAnt,
      totalGenAnt,
      capexVar: calcVariacionPct(d33.capexTotalUsd, capexAnt),
      flotaVar: calcVariacionPct(d33.flotaNetoUsd, flotaAnt),
      infraVar: calcVariacionPct(d33.infraestructuraUsd, infraAnt),
      opexVar: calcVariacionPct(d33.totalOpexUsd, totalOpexAnt),
      subtotalVar: calcVariacionPct(d33.subtotalCapexOpexUsd, subtotalAnt),
      admonVar: calcVariacionPct(d33.admonUsd, admonAnt),
      totalGenVar: calcVariacionPct(d33.totalGeneralUsd, totalGenAnt),
    };
  }, [capexPer, flotaPer, infraPer, admonPer]);

  const serieMensualD33: FilaSerieMensualD33[] = useMemo(() => {
    const cList = capexAnio?.serieMensual || [];
    const fList = flotaAnio?.serieMensual || [];
    const iList = infraAnio?.serieMensual || [];
    const aList = admonAnio?.serieMensual || [];

    return cList
      .filter((s) => s.mes <= mesFin)
      .map((s) => {
        const f = fList.find((x) => x.mes === s.mes);
        const i = iList.find((x) => x.mes === s.mes);
        const a = aList.find((x) => x.mes === s.mes);

        const d33 = calcularTotalesInternosD33({
          capexTotalUsd: s.totalConAjusteUsd,
          flotaNetoUsd: f?.totalConAjusteUsd || 0,
          infraestructuraUsd: i?.totalConAjusteUsd || 0,
          admonUsd: a?.totalConAjusteUsd || 0,
          reclasificacionNic16Usd: s.reclasificacionNic16Usd || 0,
        });

        const sinDatos =
          Math.abs(d33.totalGeneralUsd) < 0.01 &&
          filtros.anio === 2026 &&
          s.mes >= 11;

        return {
          mes: s.mes,
          mesCorto: s.mesCorto,
          mesNombre: s.mesNombre,
          sinDatos,
          ...d33,
        };
      });
  }, [capexAnio, flotaAnio, infraAnio, admonAnio, mesFin, filtros.anio]);

  const acumulados: ResumenInternosD33 = useMemo(() => {
    const r2 = (n: number) => Math.round(n * 100) / 100;
    const sum = serieMensualD33.reduce(
      (acc, m) => {
        acc.capexInternosUsd += m.capexInternosUsd;
        acc.reclasificacionNic16Usd += m.reclasificacionNic16Usd;
        acc.capexTotalUsd += m.capexTotalUsd;
        acc.flotaBrutoUsd += m.flotaBrutoUsd;
        acc.flotaNetoUsd += m.flotaNetoUsd;
        acc.infraestructuraUsd += m.infraestructuraUsd;
        acc.totalOpexUsd += m.totalOpexUsd;
        acc.subtotalCapexOpexUsd += m.subtotalCapexOpexUsd;
        acc.admonUsd += m.admonUsd;
        acc.totalGeneralUsd += m.totalGeneralUsd;
        return acc;
      },
      {
        capexInternosUsd: 0,
        reclasificacionNic16Usd: 0,
        capexTotalUsd: 0,
        flotaBrutoUsd: 0,
        flotaNetoUsd: 0,
        infraestructuraUsd: 0,
        totalOpexUsd: 0,
        subtotalCapexOpexUsd: 0,
        admonUsd: 0,
        totalGeneralUsd: 0,
      }
    );
    return {
      capexInternosUsd: r2(sum.capexInternosUsd),
      reclasificacionNic16Usd: r2(sum.reclasificacionNic16Usd),
      capexTotalUsd: r2(sum.capexTotalUsd),
      flotaBrutoUsd: r2(sum.flotaBrutoUsd),
      flotaNetoUsd: r2(sum.flotaNetoUsd),
      infraestructuraUsd: r2(sum.infraestructuraUsd),
      totalOpexUsd: r2(sum.totalOpexUsd),
      subtotalCapexOpexUsd: r2(sum.subtotalCapexOpexUsd),
      admonUsd: r2(sum.admonUsd),
      totalGeneralUsd: r2(sum.totalGeneralUsd),
    };
  }, [serieMensualD33]);

  // Equipos reclasificados NIC 16 en los meses consultados (con monto oficial del período)
  const equiposReclasificadosPeriodo = useMemo(() => {
    const meses = capexPer?.mesesConsultados || [];
    const rows: Array<{
      mes: number;
      cuentaAux: string;
      descripcion: string;
      tipoEquipo: string;
      motivo: string;
      montoOficialUsd: number;
    }> = [];

    for (const m of meses) {
      const mMap = reclasifMap.get(m);
      if (!mMap) continue;
      for (const [ctaUpper, item] of mMap.entries()) {
        const proj = capexPer?.porProyecto.find(
          (p) => p.cuentaAux.trim().toUpperCase() === ctaUpper
        );
        const montoMes = proj?.porMes?.[m] || 0;
        rows.push({
          mes: m,
          cuentaAux: item.cuenta_aux,
          descripcion: item.descripcion || proj?.nombre || item.cuenta_aux,
          tipoEquipo: item.tipo_equipo || 'Equipo móvil',
          motivo: item.motivo || 'Reclasificación NIC 16 (Flota → CAPEX)',
          montoOficialUsd: Math.round(montoMes * 100) / 100,
        });
      }
    }
    return rows.sort((a, b) => b.montoOficialUsd - a.montoOficialUsd);
  }, [capexPer, reclasifMap]);

  const maxSerie = Math.max(
    ...serieMensualD33.map((m) =>
      Math.max(m.capexTotalUsd, m.flotaNetoUsd, m.infraestructuraUsd)
    ),
    1
  );

  const sinDatosPeriodo =
    Math.abs(kpis.totalGeneralUsd) < 0.01 &&
    filtros.anio === 2026 &&
    filtros.tipoPeriodo === 'mes' &&
    filtros.mes >= 11;

  const requiereSesion = Boolean(
    capexPer?.requiereSesionSupabase ||
      flotaPer?.requiereSesionSupabase ||
      infraPer?.requiereSesionSupabase ||
      admonPer?.requiereSesionSupabase
  );

  const modPendienteEco = useMemo(() => {
    const list: string[] = [];
    const check = (res: ResultadoCostosCentral | null, label: string) => {
      const modCat = res?.porCategoria.find(
        (c) => c.categoria === 'Mano de Obra Directa'
      );
      if (modCat?.pendienteCarga) list.push(label);
    };
    check(flotaPer, 'Mantto. Flota');
    check(infraPer, 'Mantto. Infraestructura');
    check(admonPer, 'Gastos de Administración');
    return list;
  }, [flotaPer, infraPer, admonPer]);

  const renderVarBadge = (pct: number | null, diff: number | null) => {
    if (pct === null) {
      return <span className="text-[11px] text-slate-400">Sin mes previo</span>;
    }
    if (Math.abs(pct) < 0.05) {
      return (
        <span className="text-[11px] text-slate-500 font-mono">0,0 %</span>
      );
    }
    const info = formatVariacionVE(pct, 1);
    const diffStr =
      diff !== null
        ? `${diff >= 0 ? '+' : '−'}${formatUSDVE(Math.abs(diff), false)}`
        : '';
    return (
      <span
        className={`inline-flex items-center gap-1 text-[11px] font-bold font-mono ${
          info.direccion === 'sube' ? 'text-rose-600' : 'text-emerald-600'
        }`}
      >
        {info.direccion === 'sube' ? (
          <TrendingUp className="w-3 h-3" />
        ) : info.direccion === 'baja' ? (
          <TrendingDown className="w-3 h-3" />
        ) : null}
        <span>
          {diffStr ? `${diffStr} (${info.texto})` : info.texto}
        </span>
      </span>
    );
  };

  return (
    <div className="space-y-5">
      {/* Encabezado ejecutivo estilo Suite Anterior */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg sm:text-xl font-extrabold text-[#020C54] tracking-tight">
              Resumen CAPEX / OPEX
            </h2>
            {capexPer && (
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                  sinDatosPeriodo
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : capexPer.estadoCierre === 'cerrado'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                {sinDatosPeriodo ? (
                  <Clock className="w-3 h-3" />
                ) : capexPer.estadoCierre === 'cerrado' ? (
                  <Lock className="w-3 h-3" />
                ) : (
                  <AlertTriangle className="w-3 h-3" />
                )}
                <span>
                  {sinDatosPeriodo ? PENDIENTE_DE_CARGA : capexPer.etiquetaEstado}
                </span>
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            costos TIMACA · {capexPer?.periodoLabel || filtros.anio} · Total OPEX = Flota neto + Infraestructura · Gastos de Administración aparte (D24 / D33).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="bg-slate-900 text-white px-3.5 py-2 rounded-xl text-right">
            <div className="text-[10px] uppercase tracking-wider text-slate-300 font-bold">
              Total General ({capexPer?.periodoLabel || filtros.anio})
            </div>
            <div className="text-base sm:text-lg font-black font-mono tabular-nums">
              {loading
                ? '...'
                : sinDatosPeriodo
                ? PENDIENTE_DE_CARGA
                : formatUSDVE(kpis.totalGeneralUsd, showDecimals)}
            </div>
          </div>
          <div className="bg-[#0f2952] text-white px-3.5 py-2 rounded-xl text-right">
            <div className="text-[10px] uppercase tracking-wider text-sky-200 font-bold">
              Acumulado {filtros.anio} (Ene–{serieMensualD33[serieMensualD33.length - 1]?.mesCorto || 'Mes'})
            </div>
            <div className="text-base sm:text-lg font-black font-mono tabular-nums">
              {loading ? '...' : formatUSDVE(acumulados.totalGeneralUsd, showDecimals)}
            </div>
          </div>
        </div>
      </div>

      {requiereSesion && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex items-center gap-2.5 text-xs text-amber-900">
          <Lock className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            Inicia sesión para consultar los datos cerrados del Master Oficial (2024 – junio 2026).
          </span>
        </div>
      )}

      {sinDatosPeriodo && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex items-center gap-2.5 text-xs text-amber-900">
          <Clock className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            <strong>{PENDIENTE_DE_CARGA}:</strong> {capexPer?.periodoLabel} aún no cuenta con datos cargados para Proyectos Internos.
          </span>
        </div>
      )}

      {modPendienteEco.length > 0 && !sinDatosPeriodo && (
        <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-3 flex items-center gap-2.5 text-xs text-amber-900">
          <Clock className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            <strong>MOD ECO ({PENDIENTE_DE_CARGA}):</strong> sin registros de nómina ECO en el período para {modPendienteEco.join(', ')} (se muestra 0,00 sin estimar).
          </span>
        </div>
      )}

      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-3.5 text-xs text-rose-800 font-semibold">
          {error}
        </div>
      )}

      {/* 6 TARJETAS KPI EJECUTIVAS (Diseño Suite Anterior + D24/D33) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
        {[
          {
            label: 'TOTAL CAPEX',
            val: kpis.capexTotalUsd,
            varPct: kpis.capexVar,
            diff: kpis.capexAnt !== null ? kpis.capexTotalUsd - kpis.capexAnt : null,
            sub:
              kpis.reclasificacionNic16Usd > 0
                ? `Propios ${formatUSDVE(kpis.capexInternosUsd, false)} + NIC 16 ${formatUSDVE(kpis.reclasificacionNic16Usd, false)}`
                : 'Incluye Activos Productivos',
            barColor: 'bg-[#155e75]',
            onDbl: () =>
              !sinDatosPeriodo &&
              abrirExplorador({
                categoria: 'Todas',
                clasificacionOverride: 'internos-capex',
                tituloOrigen: `CAPEX (${capexPer?.periodoLabel || ''})`,
                montoOrigenEsperado: kpis.capexTotalUsd,
                incluirAjustes: true,
                rutaBase: [{ id: 'internos', etiqueta: 'Proyectos Internos' }],
              }),
          },
          {
            label: 'MANTTO. FLOTA (OPEX)',
            val: kpis.flotaNetoUsd,
            varPct: kpis.flotaVar,
            diff: kpis.flotaAnt !== null ? kpis.flotaNetoUsd - kpis.flotaAnt : null,
            sub:
              kpis.reclasificacionNic16Usd > 0
                ? `Bruto ${formatUSDVE(kpis.flotaBrutoUsd, false)} − NIC 16 ${formatUSDVE(kpis.reclasificacionNic16Usd, false)}`
                : 'Flota operativa neta + MOD',
            barColor: 'bg-[#3b82f6]',
            onDbl: () =>
              !sinDatosPeriodo &&
              abrirExplorador({
                categoria: 'Todas',
                clasificacionOverride: 'opex-flota',
                tituloOrigen: `Mantto. Flota (${flotaPer?.periodoLabel || ''})`,
                montoOrigenEsperado: kpis.flotaNetoUsd,
                incluirAjustes: true,
                rutaBase: [{ id: 'internos', etiqueta: 'Proyectos Internos' }],
              }),
          },
          {
            label: 'MANTTO. INFRAESTRUCTURA',
            val: kpis.infraestructuraUsd,
            varPct: kpis.infraVar,
            diff: kpis.infraAnt !== null ? kpis.infraestructuraUsd - kpis.infraAnt : null,
            sub: 'Galpones e infraestructura + MOD',
            barColor: 'bg-slate-500',
            onDbl: () =>
              !sinDatosPeriodo &&
              abrirExplorador({
                categoria: 'Todas',
                clasificacionOverride: 'opex-infra',
                tituloOrigen: `Mantto. Infraestructura (${infraPer?.periodoLabel || ''})`,
                montoOrigenEsperado: kpis.infraestructuraUsd,
                incluirAjustes: true,
                rutaBase: [{ id: 'internos', etiqueta: 'Proyectos Internos' }],
              }),
          },
          {
            label: 'TOTAL OPEX',
            val: kpis.totalOpexUsd,
            varPct: kpis.opexVar,
            diff: kpis.totalOpexAnt !== null ? kpis.totalOpexUsd - kpis.totalOpexAnt : null,
            sub: 'Flota neto + Infraestructura',
            barColor: 'bg-[#0f2952]',
          },
          {
            label: 'SUBTOTAL CAPEX + OPEX',
            val: kpis.subtotalCapexOpexUsd,
            varPct: kpis.subtotalVar,
            diff: kpis.subtotalAnt !== null ? kpis.subtotalCapexOpexUsd - kpis.subtotalAnt : null,
            sub:
              Math.abs(kpis.ajusteTotal) > 0.01
                ? `Incl. Ajuste D13: ${formatUSDVE(kpis.ajusteTotal, false)}`
                : 'Invariante ante NIC 16',
            barColor: 'bg-emerald-600',
          },
          {
            label: 'GASTOS DE ADMINISTRACIÓN',
            val: kpis.admonUsd,
            varPct: kpis.admonVar,
            diff: kpis.admonAnt !== null ? kpis.admonUsd - kpis.admonAnt : null,
            sub: 'Aparte de OPEX (D24 / D33)',
            barColor: 'bg-indigo-600',
            onDbl: () =>
              !sinDatosPeriodo &&
              abrirExplorador({
                categoria: 'Todas',
                clasificacionOverride: 'admon',
                tituloOrigen: `Gastos de Administración (${admonPer?.periodoLabel || ''})`,
                montoOrigenEsperado: kpis.admonUsd,
                incluirAjustes: true,
                rutaBase: [{ id: 'internos', etiqueta: 'Proyectos Internos' }],
              }),
          },
        ].map((card) => (
          <div
            key={card.label}
            onDoubleClick={card.onDbl}
            className={`bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden flex flex-col justify-between ${
              card.onDbl ? 'cursor-pointer hover:border-slate-300 hover:bg-slate-50/50 transition-colors' : ''
            }`}
            title={
              card.onDbl
                ? 'Doble clic para abrir el Explorador de Detalle'
                : undefined
            }
          >
            <div className={`h-1.5 ${card.barColor}`} />
            <div className="p-3.5 space-y-1.5 flex-1 flex flex-col justify-between">
              <div className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">
                {card.label}
              </div>
              <div className="font-mono text-lg sm:text-xl font-black text-slate-900 tabular-nums tracking-tight">
                {loading
                  ? '...'
                  : sinDatosPeriodo
                  ? PENDIENTE_DE_CARGA
                  : formatUSDVE(card.val, showDecimals)}
              </div>
              <div className="space-y-0.5 pt-0.5">
                <div>{renderVarBadge(card.varPct, card.diff)}</div>
                <div className="text-[10px] text-slate-400 truncate" title={card.sub}>
                  {card.sub}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* EVOLUTIVO GENERAL (3 SERIES: D24) + DISTRIBUCIÓN */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 uppercase tracking-wide flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#155e75]" />
                Evolutivo General {filtros.anio} (3 Series)
              </h3>
              <p className="text-[11px] text-slate-500">
                CAPEX (incl. NIC 16) · Mantto. Flota neto · Mantto. Infraestructura (sin Administración, D24)
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-semibold">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#155e75]" />
                CAPEX
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#3b82f6]" />
                Flota neto
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-400" />
                Infraestructura
              </span>
            </div>
          </div>

          <div className="h-52 flex items-end gap-2 border-b border-slate-200 pb-2 px-1">
            {serieMensualD33.map((m) => (
              <div
                key={m.mes}
                className="flex-1 flex flex-col items-center h-full justify-end gap-1"
                title={
                  m.sinDatos
                    ? `${m.mesNombre}: ${PENDIENTE_DE_CARGA}`
                    : `${m.mesNombre} · CAPEX: ${formatUSDVE(m.capexTotalUsd, showDecimals)} · Flota neto: ${formatUSDVE(m.flotaNetoUsd, showDecimals)} · Infra: ${formatUSDVE(m.infraestructuraUsd, showDecimals)}`
                }
              >
                <div className="w-full flex items-end justify-center gap-0.5 h-40">
                  <div
                    className="flex-1 bg-[#155e75] rounded-t"
                    style={{
                      height: `${
                        m.sinDatos
                          ? 4
                          : Math.max(4, Math.round((m.capexTotalUsd / maxSerie) * 100))
                      }%`,
                    }}
                  />
                  <div
                    className="flex-1 bg-[#3b82f6] rounded-t"
                    style={{
                      height: `${
                        m.sinDatos
                          ? 4
                          : Math.max(4, Math.round((m.flotaNetoUsd / maxSerie) * 100))
                      }%`,
                    }}
                  />
                  <div
                    className="flex-1 bg-slate-400 rounded-t"
                    style={{
                      height: `${
                        m.sinDatos
                          ? 4
                          : Math.max(4, Math.round((m.infraestructuraUsd / maxSerie) * 100))
                      }%`,
                    }}
                  />
                </div>
                <span className="text-[10px] font-bold text-slate-600">
                  {m.mesCorto}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Distribución CAPEX y OPEX + Referencia Administración */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <PieChart className="w-4 h-4 text-[#155e75]" />
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 uppercase tracking-wide">
                Distribución CAPEX y OPEX
              </h3>
              <p className="text-[11px] text-slate-500">
                Base: Subtotal CAPEX + OPEX ({capexPer?.periodoLabel || filtros.anio})
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {[
              {
                label: 'Total CAPEX (incl. NIC 16)',
                val: kpis.capexTotalUsd,
                color: 'bg-[#155e75]',
              },
              {
                label: 'Mantto. Flota neto (OPEX)',
                val: kpis.flotaNetoUsd,
                color: 'bg-[#3b82f6]',
              },
              {
                label: 'Mantto. Infraestructura (OPEX)',
                val: kpis.infraestructuraUsd,
                color: 'bg-slate-400',
              },
            ].map((item) => {
              const pct =
                kpis.subtotalCapexOpexUsd > 0
                  ? (item.val / kpis.subtotalCapexOpexUsd) * 100
                  : 0;
              return (
                <div key={item.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700">
                      {item.label}
                    </span>
                    <span className="font-mono font-bold text-slate-900">
                      {sinDatosPeriodo
                        ? PENDIENTE_DE_CARGA
                        : `${formatUSDVE(item.val, showDecimals)} (${formatPorcentajeVE(pct, 1)})`}
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${item.color}`}
                      style={{ width: `${Math.min(100, Math.max(2, pct))}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="font-semibold text-indigo-800">
              Gastos de Administración (aparte, D33)
            </span>
            <span className="font-mono font-bold text-indigo-900">
              {sinDatosPeriodo
                ? PENDIENTE_DE_CARGA
                : formatUSDVE(kpis.admonUsd, showDecimals)}
            </span>
          </div>
        </div>
      </div>

      {/* TABLA MENSUAL D33: DESCRIPCIÓN × ENE…MES + ACUMULADO */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 uppercase tracking-wide">
              Resumen Mensual CAPEX / OPEX y Total General ({filtros.anio})
            </h3>
            <p className="text-[11px] text-slate-500">
              Desglose D33 con reclasificación NIC 16 (octubre+), MOD de ECO y Gastos de Administración aparte.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-[#0f2952] text-white text-[11px] uppercase tracking-wider">
              <tr>
                <th className="py-2.5 px-3 whitespace-nowrap">Descripción</th>
                {serieMensualD33.map((m) => (
                  <th
                    key={m.mes}
                    className="py-2.5 px-2.5 text-right whitespace-nowrap"
                  >
                    {m.mesCorto}
                  </th>
                ))}
                <th className="py-2.5 px-3 text-right whitespace-nowrap bg-[#091b38]">
                  Acum. {filtros.anio}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(
                [
                  {
                    label: 'Proyectos Internos (CAPEX propios)',
                    key: 'capexInternosUsd' as const,
                    acum: acumulados.capexInternosUsd,
                    style: 'hover:bg-slate-50/70',
                  },
                  {
                    label: '(+) Reclasificación NIC 16 (Flota → CAPEX)',
                    key: 'reclasificacionNic16Usd' as const,
                    acum: acumulados.reclasificacionNic16Usd,
                    style: 'text-cyan-800 bg-cyan-50/30',
                  },
                  {
                    label: 'Total CAPEX (Internos + Reclasificados)',
                    key: 'capexTotalUsd' as const,
                    acum: acumulados.capexTotalUsd,
                    style: 'bg-slate-50 font-bold text-slate-900',
                  },
                  {
                    label: 'Mantto. Flota bruto (OPEX)',
                    key: 'flotaBrutoUsd' as const,
                    acum: acumulados.flotaBrutoUsd,
                    style: 'hover:bg-slate-50/70',
                  },
                  {
                    label: '(−) Reclasificación NIC 16',
                    key: 'reclasificacionNic16Usd' as const,
                    acum: acumulados.reclasificacionNic16Usd,
                    negate: true,
                    style: 'text-amber-800 bg-amber-50/30',
                  },
                  {
                    label: 'Mantto. Flota neto (OPEX)',
                    key: 'flotaNetoUsd' as const,
                    acum: acumulados.flotaNetoUsd,
                    style: 'font-semibold hover:bg-slate-50/70',
                  },
                  {
                    label: 'Mantto. Infraestructura (OPEX)',
                    key: 'infraestructuraUsd' as const,
                    acum: acumulados.infraestructuraUsd,
                    style: 'hover:bg-slate-50/70',
                  },
                  {
                    label: 'Total OPEX (Flota neto + Infraestructura)',
                    key: 'totalOpexUsd' as const,
                    acum: acumulados.totalOpexUsd,
                    style: 'bg-slate-50 font-bold text-slate-900',
                  },
                  {
                    label: 'Subtotal CAPEX + OPEX',
                    key: 'subtotalCapexOpexUsd' as const,
                    acum: acumulados.subtotalCapexOpexUsd,
                    style: 'bg-emerald-50/50 font-extrabold text-emerald-950',
                  },
                  {
                    label: 'Gastos de Administración',
                    key: 'admonUsd' as const,
                    acum: acumulados.admonUsd,
                    style: 'bg-indigo-50/40 font-semibold text-indigo-950',
                  },
                ] as Array<{
                  label: string;
                  key: keyof ResumenInternosD33;
                  acum: number;
                  negate?: boolean;
                  style: string;
                }>
              ).map((row) => (
                <tr key={row.label} className={row.style}>
                  <td className="py-2.5 px-3 whitespace-nowrap">{row.label}</td>
                  {serieMensualD33.map((m) => {
                    const val = row.negate ? -m[row.key] : m[row.key];
                    return (
                      <td
                        key={m.mes}
                        className={`py-2.5 px-2.5 text-right font-mono tabular-nums whitespace-nowrap ${
                          m.sinDatos ? 'text-amber-700 font-sans text-[10px]' : ''
                        }`}
                      >
                        {m.sinDatos
                          ? PENDIENTE_DE_CARGA
                          : formatUSDVE(val, showDecimals)}
                      </td>
                    );
                  })}
                  <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums whitespace-nowrap bg-slate-50/80">
                    {formatUSDVE(row.negate ? -row.acum : row.acum, showDecimals)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-[#0f2952] text-white border-t-2 border-slate-300 font-bold">
              <tr>
                <td className="py-3 px-3 uppercase tracking-wider">
                  Total General (CAPEX + OPEX + Administración)
                </td>
                {serieMensualD33.map((m) => (
                  <td
                    key={m.mes}
                    className={`py-3 px-2.5 text-right font-mono tabular-nums whitespace-nowrap ${
                      m.sinDatos ? 'text-amber-300 font-sans text-[10px]' : ''
                    }`}
                  >
                    {m.sinDatos
                      ? PENDIENTE_DE_CARGA
                      : formatUSDVE(m.totalGeneralUsd, showDecimals)}
                  </td>
                ))}
                <td className="py-3 px-3 text-right font-mono font-black tabular-nums whitespace-nowrap bg-[#091b38]">
                  {formatUSDVE(acumulados.totalGeneralUsd, showDecimals)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* PANEL DE EQUIPOS RECLASIFICADOS NIC 16 (Solo lectura · Fuente oficial) */}
      {equiposReclasificadosPeriodo.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ArrowRightLeft className="w-4 h-4 text-[#155e75]" />
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 uppercase tracking-wide">
                  Equipos Reclasificados NIC 16 (Flota → CAPEX)
                </h3>
                <p className="text-[11px] text-slate-500">
                  {equiposReclasificadosPeriodo.length} equipo-mes(es) en el período · Monto oficial con Ajuste D13.
                </p>
              </div>
            </div>
            <div className="text-xs font-mono font-bold text-[#155e75]">
              Total NIC 16: {formatUSDVE(kpis.reclasificacionNic16Usd, showDecimals)}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 text-slate-600 text-[11px] uppercase border-b border-slate-200">
                <tr>
                  <th className="py-2 px-3">Mes</th>
                  <th className="py-2 px-3">Cuenta / Equipo</th>
                  <th className="py-2 px-3">Descripción</th>
                  <th className="py-2 px-3">Tipo</th>
                  <th className="py-2 px-3">Criterio</th>
                  <th className="py-2 px-3 text-right">Monto Oficial (USD)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {equiposReclasificadosPeriodo.map((eq) => (
                  <tr
                    key={`${eq.mes}-${eq.cuentaAux}`}
                    onDoubleClick={() =>
                      abrirExplorador({
                        categoria: 'Todas',
                        clasificacionOverride: 'internos-capex',
                        tituloOrigen: `NIC 16 · ${eq.cuentaAux}`,
                        filtroProyectoCuenta: eq.cuentaAux,
                        incluirAjustes: true,
                        rutaBase: [{ id: 'internos', etiqueta: 'Proyectos Internos' }],
                      })
                    }
                    title="Doble clic para abrir en el Explorador de Detalle"
                    className="hover:bg-blue-50/50 cursor-pointer"
                  >
                    <td className="py-2 px-3 font-mono text-slate-500">{eq.mes}</td>
                    <td className="py-2 px-3 font-mono font-bold text-slate-900">
                      {eq.cuentaAux}
                    </td>
                    <td className="py-2 px-3 text-slate-700">{eq.descripcion}</td>
                    <td className="py-2 px-3 text-slate-500">{eq.tipoEquipo}</td>
                    <td className="py-2 px-3 text-slate-500">{eq.motivo}</td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-slate-900 tabular-nums">
                      {formatUSDVE(eq.montoOficialUsd, showDecimals)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
