import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Lock,
  PieChart,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useFiltrosGlobales } from '../../context/FiltrosGlobalesContext';
import { useExploradorDetalle } from '../../context/ExploradorDetalleContext';
import {
  ResultadoCostosCentral,
  filtrosGlobalesAParametros,
  getCostos,
} from '../../services/costosCentralService';
import {
  PENDIENTE_DE_CARGA,
  formatPorcentajeVE,
  formatUSDVE,
  formatVariacionVE,
} from '../../utils/formato';
import { calcVariacionPct } from './internosUtils';

export const InternosResumenView: React.FC = () => {
  const { filtros } = useFiltrosGlobales();
  const { abrirExplorador } = useExploradorDetalle();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [capexPer, setCapexPer] = useState<ResultadoCostosCentral | null>(null);
  const [flotaPer, setFlotaPer] = useState<ResultadoCostosCentral | null>(null);
  const [infraPer, setInfraPer] = useState<ResultadoCostosCentral | null>(null);

  const [capexAnio, setCapexAnio] = useState<ResultadoCostosCentral | null>(null);
  const [flotaAnio, setFlotaAnio] = useState<ResultadoCostosCentral | null>(null);
  const [infraAnio, setInfraAnio] = useState<ResultadoCostosCentral | null>(null);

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
      getCostos({ ...baseAnio, clasificacion: 'internos-capex' }),
      getCostos({ ...baseAnio, clasificacion: 'opex-flota' }),
      getCostos({ ...baseAnio, clasificacion: 'opex-infra' }),
    ])
      .then(([cP, fP, iP, cA, fA, iA]) => {
        if (!active) return;
        setCapexPer(cP);
        setFlotaPer(fP);
        setInfraPer(iP);
        setCapexAnio(cA);
        setFlotaAnio(fA);
        setInfraAnio(iA);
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

  const mesFin =
    filtros.tipoPeriodo === 'mes'
      ? filtros.mes
      : filtros.tipoPeriodo === 'acumulado'
      ? filtros.mes
      : filtros.mesHasta;

  // D24: CAPEX incluye Activos Productivos; Total OPEX = Flota + Infraestructura (sin Administración)
  const kpis = useMemo(() => {
    const capexMes = capexPer?.totalGeneralUsd || 0;
    const flotaMes = flotaPer?.totalGeneralUsd || 0;
    const infraMes = infraPer?.totalGeneralUsd || 0;
    const totalOpex = flotaMes + infraMes;
    const totalMes = capexMes + totalOpex;

    const capexAnt = capexPer?.totalAnteriorUsd ?? null;
    const flotaAnt = flotaPer?.totalAnteriorUsd ?? null;
    const infraAnt = infraPer?.totalAnteriorUsd ?? null;
    const totalOpexAnt =
      flotaAnt !== null || infraAnt !== null
        ? (flotaAnt || 0) + (infraAnt || 0)
        : null;
    const totalMesAnt =
      capexAnt !== null || totalOpexAnt !== null
        ? (capexAnt || 0) + (totalOpexAnt || 0)
        : null;

    const ajusteTotal =
      (capexPer?.totalAjusteUsd || 0) +
      (flotaPer?.totalAjusteUsd || 0) +
      (infraPer?.totalAjusteUsd || 0);

    return {
      capexMes,
      flotaMes,
      infraMes,
      totalOpex,
      totalMes,
      ajusteTotal,
      capexVar: calcVariacionPct(capexMes, capexAnt),
      flotaVar: calcVariacionPct(flotaMes, flotaAnt),
      infraVar: calcVariacionPct(infraMes, infraAnt),
      opexAnt: totalOpexAnt,
      opexVar: calcVariacionPct(totalOpex, totalOpexAnt),
      totalVar: calcVariacionPct(totalMes, totalMesAnt),
    };
  }, [capexPer, flotaPer, infraPer]);

  const serie3 = useMemo(() => {
    const cList = capexAnio?.serieMensual || [];
    const fList = flotaAnio?.serieMensual || [];
    const iList = infraAnio?.serieMensual || [];

    return cList
      .filter((s) => s.mes <= mesFin)
      .map((s) => {
        const f = fList.find((x) => x.mes === s.mes);
        const i = iList.find((x) => x.mes === s.mes);
        const cap = s.totalConAjusteUsd;
        const flo = f?.totalConAjusteUsd || 0;
        const inf = i?.totalConAjusteUsd || 0;
        const opex = flo + inf;
        const tot = cap + opex;
        const sinDatos =
          Math.abs(tot) < 0.01 &&
          filtros.anio === 2026 &&
          s.mes >= 11;
        return {
          mes: s.mes,
          mesCorto: s.mesCorto,
          mesNombre: s.mesNombre,
          capex: cap,
          flota: flo,
          infra: inf,
          opex,
          total: tot,
          sinDatos,
        };
      });
  }, [capexAnio, flotaAnio, infraAnio, mesFin, filtros.anio]);

  const acumulados = useMemo(() => {
    return serie3.reduce(
      (acc, m) => {
        acc.capex += m.capex;
        acc.flota += m.flota;
        acc.infra += m.infra;
        acc.opex += m.opex;
        acc.total += m.total;
        return acc;
      },
      { capex: 0, flota: 0, infra: 0, opex: 0, total: 0 }
    );
  }, [serie3]);

  const maxSerie = Math.max(
    ...serie3.map((m) => Math.max(m.capex, m.flota, m.infra)),
    1
  );

  const sinDatosPeriodo =
    Math.abs(kpis.totalMes) < 0.01 &&
    filtros.anio === 2026 &&
    filtros.tipoPeriodo === 'mes' &&
    filtros.mes >= 11;

  const requiereSesion = Boolean(
    capexPer?.requiereSesionSupabase ||
      flotaPer?.requiereSesionSupabase ||
      infraPer?.requiereSesionSupabase
  );

  const renderVarBadge = (pct: number | null) => {
    if (pct === null) {
      return <span className="text-[11px] text-slate-400">Sin mes previo</span>;
    }
    if (Math.abs(pct) < 0.05) {
      return <span className="text-[11px] text-slate-500 font-mono">0,0 %</span>;
    }
    const info = formatVariacionVE(pct, 1);
    return (
      <span
        className={`inline-flex items-center gap-0.5 text-[11px] font-bold font-mono ${
          info.direccion === 'sube' ? 'text-rose-600' : 'text-emerald-600'
        }`}
      >
        {info.direccion === 'sube' ? <TrendingUp className="w-3 h-3" /> : info.direccion === 'baja' ? <TrendingDown className="w-3 h-3" /> : null}
        <span>{info.texto}</span>
      </span>
    );
  };

  return (
    <div className="space-y-5">
      {/* Encabezado */}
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
            {capexPer?.periodoLabel || filtros.anio} · Definición D24: Total OPEX = Mantto. Flota + Mantto. Infraestructura (Administración en su módulo propio). Doble clic en cualquier total abre el Explorador.
          </p>
        </div>
      </div>

      {requiereSesion && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex items-center gap-2.5 text-xs text-amber-900">
          <Lock className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            Inicia sesión con Supabase Auth para consultar los datos cerrados del Master Oficial (2024 – junio 2026).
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

      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-3.5 text-xs text-rose-800 font-semibold">
          {error}
        </div>
      )}

      {/* 5 tarjetas KPI (Lámina 2 + D24) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          {
            label: 'Proyectos Internos (CAPEX)',
            val: kpis.capexMes,
            varPct: kpis.capexVar,
            sub: 'Incluye Activos Productivos',
            accent: 'border-t-4 border-t-[#156082]',
            onDbl: () =>
              !sinDatosPeriodo &&
              abrirExplorador({
                categoria: 'Materiales Directos',
                tituloOrigen: `CAPEX (${capexPer?.periodoLabel || ''})`,
                montoOrigenEsperado: kpis.capexMes,
                rutaBase: [{ id: 'internos', etiqueta: 'Proyectos Internos' }],
              }),
          },
          {
            label: 'Mantto. Flota (OPEX)',
            val: kpis.flotaMes,
            varPct: kpis.flotaVar,
            sub: 'Incluye MOD equipos móviles',
            accent: 'border-t-4 border-t-sky-500',
            onDbl: () =>
              !sinDatosPeriodo &&
              abrirExplorador({
                categoria: 'Materiales Directos',
                tituloOrigen: `Mantto. Flota (${flotaPer?.periodoLabel || ''})`,
                montoOrigenEsperado: kpis.flotaMes,
                rutaBase: [{ id: 'internos', etiqueta: 'Proyectos Internos' }],
              }),
          },
          {
            label: 'Mantto. Infraestructura (OPEX)',
            val: kpis.infraMes,
            varPct: kpis.infraVar,
            sub: 'Galpones e infraestructura',
            accent: 'border-t-4 border-t-slate-500',
            onDbl: () =>
              !sinDatosPeriodo &&
              abrirExplorador({
                categoria: 'Materiales Directos',
                tituloOrigen: `Mantto. Infraestructura (${infraPer?.periodoLabel || ''})`,
                montoOrigenEsperado: kpis.infraMes,
                rutaBase: [{ id: 'internos', etiqueta: 'Proyectos Internos' }],
              }),
          },
          {
            label: 'Total OPEX',
            val: kpis.totalOpex,
            varPct: kpis.opexVar,
            sub:
              kpis.opexAnt !== null
                ? `Mes ant.: ${formatUSDVE(kpis.opexAnt, false)}`
                : 'Flota + Infraestructura',
            accent: 'border-t-4 border-t-[#002060]',
          },
          {
            label: `Total ${capexPer?.periodoLabel || 'Período'}`,
            val: kpis.totalMes,
            varPct: kpis.totalVar,
            sub:
              Math.abs(kpis.ajusteTotal) > 0.01
                ? `Incl. Ajuste D13: ${formatUSDVE(kpis.ajusteTotal, false)}`
                : 'CAPEX + Total OPEX',
            accent: 'border-t-4 border-t-emerald-600',
          },
        ].map((card) => (
          <div
            key={card.label}
            onDoubleClick={card.onDbl}
            className={`bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-1.5 ${card.accent} ${
              card.onDbl ? 'cursor-pointer hover:bg-slate-50/70' : ''
            }`}
            title={
              card.onDbl
                ? 'Doble clic para abrir el Explorador de Detalle'
                : undefined
            }
          >
            <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">
              {card.label}
            </div>
            <div className="font-mono text-xl sm:text-2xl font-black text-slate-900 tabular-nums">
              {loading
                ? '...'
                : sinDatosPeriodo
                ? PENDIENTE_DE_CARGA
                : formatUSDVE(card.val, false)}
            </div>
            <div className="flex items-center justify-between gap-2 pt-0.5">
              {renderVarBadge(card.varPct)}
              <span className="text-[10px] text-slate-400 truncate">
                {card.sub}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Evolutivo General (3 series: CAPEX, Flota, Infraestructura) + Distribución */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Evolutivo General {filtros.anio} (3 Series)
              </h3>
              <p className="text-[11px] text-slate-500">
                CAPEX · Mantto. Flota · Mantto. Infraestructura (sin Administración, D24)
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-semibold">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#156082]" />
                CAPEX
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-500" />
                Flota
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-400" />
                Infraestructura
              </span>
            </div>
          </div>

          <div className="h-52 flex items-end gap-2 border-b border-slate-200 pb-2 px-1">
            {serie3.map((m) => (
              <div
                key={m.mes}
                className="flex-1 flex flex-col items-center h-full justify-end gap-1"
                title={
                  m.sinDatos
                    ? `${m.mesNombre}: ${PENDIENTE_DE_CARGA}`
                    : `${m.mesNombre} · CAPEX: ${formatUSDVE(m.capex, false)} · Flota: ${formatUSDVE(m.flota, false)} · Infra: ${formatUSDVE(m.infra, false)}`
                }
              >
                <div className="w-full flex items-end justify-center gap-0.5 h-40">
                  <div
                    className="flex-1 bg-[#156082] rounded-t"
                    style={{
                      height: `${
                        m.sinDatos ? 4 : Math.max(4, Math.round((m.capex / maxSerie) * 100))
                      }%`,
                    }}
                  />
                  <div
                    className="flex-1 bg-sky-500 rounded-t"
                    style={{
                      height: `${
                        m.sinDatos ? 4 : Math.max(4, Math.round((m.flota / maxSerie) * 100))
                      }%`,
                    }}
                  />
                  <div
                    className="flex-1 bg-slate-400 rounded-t"
                    style={{
                      height: `${
                        m.sinDatos ? 4 : Math.max(4, Math.round((m.infra / maxSerie) * 100))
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

        {/* Distribución CAPEX y OPEX */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <PieChart className="w-4 h-4 text-[#156082]" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Distribución CAPEX y OPEX
              </h3>
              <p className="text-[11px] text-slate-500">
                {capexPer?.periodoLabel || filtros.anio}
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {[
              {
                label: 'Proyectos Internos (CAPEX)',
                val: kpis.capexMes,
                color: 'bg-[#156082]',
              },
              {
                label: 'Mantto. Flota (OPEX)',
                val: kpis.flotaMes,
                color: 'bg-sky-500',
              },
              {
                label: 'Mantto. Infraestructura (OPEX)',
                val: kpis.infraMes,
                color: 'bg-slate-400',
              },
            ].map((item) => {
              const pct =
                kpis.totalMes > 0 ? (item.val / kpis.totalMes) * 100 : 0;
              return (
                <div key={item.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700">
                      {item.label}
                    </span>
                    <span className="font-mono font-bold text-slate-900">
                      {sinDatosPeriodo
                        ? PENDIENTE_DE_CARGA
                        : `${formatUSDVE(item.val, false)} (${formatPorcentajeVE(pct, 1)})`}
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
        </div>
      </div>

      {/* Tabla mensual: Descripción × Ene…Mes + Acumulado Año */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100">
          <h3 className="text-sm font-bold text-slate-900">
            Resumen Mensual CAPEX / OPEX ({filtros.anio})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-[#002060] text-white text-[11px] uppercase tracking-wider">
              <tr>
                <th className="py-2.5 px-3 whitespace-nowrap">Descripción</th>
                {serie3.map((m) => (
                  <th
                    key={m.mes}
                    className="py-2.5 px-2.5 text-right whitespace-nowrap"
                  >
                    {m.mesCorto}
                  </th>
                ))}
                <th className="py-2.5 px-3 text-right whitespace-nowrap bg-[#001747]">
                  Acum. {filtros.anio}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {[
                { label: 'Proyectos Internos (CAPEX)', key: 'capex' as const, acum: acumulados.capex },
                { label: 'Mantto. Flota (OPEX)', key: 'flota' as const, acum: acumulados.flota },
                { label: 'Mantto. Infraestructura (OPEX)', key: 'infra' as const, acum: acumulados.infra },
                { label: 'Total OPEX (Flota + Infra)', key: 'opex' as const, acum: acumulados.opex, isSub: true },
              ].map((row) => (
                <tr
                  key={row.label}
                  className={
                    row.isSub ? 'bg-slate-50 font-bold' : 'hover:bg-slate-50/70'
                  }
                >
                  <td className="py-2.5 px-3 whitespace-nowrap font-semibold text-slate-800">
                    {row.label}
                  </td>
                  {serie3.map((m) => (
                    <td
                      key={m.mes}
                      className={`py-2.5 px-2.5 text-right font-mono tabular-nums whitespace-nowrap ${
                        m.sinDatos ? 'text-amber-700 font-sans text-[10px]' : ''
                      }`}
                    >
                      {m.sinDatos
                        ? PENDIENTE_DE_CARGA
                        : formatUSDVE(m[row.key], false)}
                    </td>
                  ))}
                  <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums whitespace-nowrap bg-slate-50">
                    {formatUSDVE(row.acum, false)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-slate-100 border-t-2 border-slate-300 font-bold text-slate-900">
              <tr>
                <td className="py-3 px-3 uppercase tracking-wider">
                  Total General (CAPEX + OPEX)
                </td>
                {serie3.map((m) => (
                  <td
                    key={m.mes}
                    className={`py-3 px-2.5 text-right font-mono tabular-nums whitespace-nowrap ${
                      m.sinDatos ? 'text-amber-700 font-sans text-[10px]' : ''
                    }`}
                  >
                    {m.sinDatos ? PENDIENTE_DE_CARGA : formatUSDVE(m.total, false)}
                  </td>
                ))}
                <td className="py-3 px-3 text-right font-mono font-black tabular-nums whitespace-nowrap bg-slate-200/70">
                  {formatUSDVE(acumulados.total, false)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
};
