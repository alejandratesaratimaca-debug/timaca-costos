import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Clock,
  Lock,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useFiltrosGlobales } from '../../context/FiltrosGlobalesContext';
import { useExploradorDetalle } from '../../context/ExploradorDetalleContext';
import {
  ExploradorResultado,
  ResultadoCostosCentral,
  filtrosGlobalesAParametros,
  getCostos,
  getDetalleExplorador,
} from '../../services/costosCentralService';
import {
  PENDIENTE_DE_CARGA,
  formatPorcentajeVE,
  formatUSDVE,
  formatVariacionVE,
} from '../../utils/formato';
import { calcVariacionPct, getCategoriaPrincipalMapa } from './internosUtils';
import {
  ModFlotaResultado,
  getModEcoPorModulo,
} from '../../services/internosModFlotaService';
import { InternosModPanel } from './InternosModPanel';

export const InternosInfraView: React.FC = () => {
  const { filtros } = useFiltrosGlobales();
  const { abrirExplorador } = useExploradorDetalle();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [resPer, setResPer] = useState<ResultadoCostosCentral | null>(null);
  const [resAnio, setResAnio] = useState<ResultadoCostosCentral | null>(null);
  const [res2025, setRes2025] = useState<ResultadoCostosCentral | null>(null);
  const [voces, setVoces] = useState<ExploradorResultado | null>(null);
  const [modInfra, setModInfra] = useState<ModFlotaResultado | null>(null);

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
      clasificacion: 'opex-infra',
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
        clasificacion: 'opex-infra',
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
        clasificacion: 'opex-infra',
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
      getModEcoPorModulo(filtros.anio, mesesConsultados, 'Mantto Infraestructura (OPEX)'),
    ])
      .then(([rP, rA, r25, vDet, mI]) => {
        if (!active) return;
        setResPer(rP);
        setResAnio(rA);
        setRes2025(r25);
        setVoces(vDet);
        setModInfra(mI);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Error cargando Mantenimiento de Infraestructura'
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [filtros, mesFin]);

  const cuentas = useMemo(() => {
    if (!resAnio && !resPer) return [];
    const mapPer = new Map(resPer?.porProyecto.map((p) => [p.cuentaAux, p]) || []);
    const map25 = new Map(res2025?.porProyecto.map((p) => [p.cuentaAux, p]) || []);
    const mapAnio = new Map(resAnio?.porProyecto.map((p) => [p.cuentaAux, p]) || []);

    const keys = new Set<string>([...mapPer.keys(), ...mapAnio.keys()]);
    const mesActual = filtros.tipoPeriodo === 'mes' ? filtros.mes : mesFin;
    const mesAnt = mesActual > 1 ? mesActual - 1 : null;

    return Array.from(keys)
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
          ajuste2025: p25?.ajusteUsd || 0,
          montoMes,
          montoAnt,
          diff: montoAnt !== null ? montoMes - montoAnt : 0,
          varPct: calcVariacionPct(montoMes, montoAnt),
          totalAnio: pAnio?.totalConAjusteUsd || 0,
          catPrincipal: getCategoriaPrincipalMapa(
            pPer?.porCategoria || pAnio?.porCategoria
          ),
        };
      })
      .sort((a, b) => b.montoMes - a.montoMes || b.totalAnio - a.totalAnio);
  }, [resPer, resAnio, res2025, filtros.tipoPeriodo, filtros.mes, mesFin]);

  const mayorIncremento = useMemo(() => {
    return [...cuentas].sort((a, b) => b.diff - a.diff)[0] || null;
  }, [cuentas]);

  const sinDatosPeriodo =
    Math.abs(resPer?.totalGeneralUsd || 0) < 0.01 &&
    filtros.anio === 2026 &&
    filtros.tipoPeriodo === 'mes' &&
    filtros.mes >= 11;

  const serie = resAnio?.serieMensual || [];
  const maxMes = Math.max(...serie.map((s) => s.totalConAjusteUsd), 1);

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg sm:text-xl font-extrabold text-[#020C54]">
                Mantenimiento de Infraestructura · OPEX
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
              Evolución, cuentas auxiliares, variaciones y principales conceptos · Doble clic en totales abre el Explorador
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-3.5 text-xs text-rose-800 font-semibold">
          {error}
        </div>
      )}

      {/* 3 tarjetas KPI (Lámina 9) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div
          onDoubleClick={() =>
            !sinDatosPeriodo &&
            abrirExplorador({
              categoria: 'Todas',
              clasificacionOverride: 'opex-infra',
              tituloOrigen: `Mantto. Infraestructura · ${resPer?.periodoLabel || ''}`,
              montoOrigenEsperado: resPer?.totalGeneralUsd || 0,
              incluirAjustes: true,
            })
          }
          className="bg-white rounded-2xl border border-slate-200 border-t-4 border-t-[#002060] p-5 shadow-xs cursor-pointer hover:bg-slate-50/70"
        >
          <span className="text-[11px] font-bold text-slate-400 uppercase">
            Total {resPer?.periodoLabel || 'Período'}
          </span>
          <div className="font-mono text-2xl font-black text-slate-900 mt-1">
            {loading
              ? '...'
              : sinDatosPeriodo
              ? PENDIENTE_DE_CARGA
              : formatUSDVE(resPer?.totalGeneralUsd || 0, false)}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 border-t-4 border-t-[#156082] p-5 shadow-xs">
          <span className="text-[11px] font-bold text-slate-400 uppercase">
            Total Acumulado {filtros.anio}
          </span>
          <div className="font-mono text-2xl font-black text-slate-900 mt-1">
            {loading ? '...' : formatUSDVE(resAnio?.totalGeneralUsd || 0, false)}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 border-t-4 border-t-amber-500 p-5 shadow-xs">
          <span className="text-[11px] font-bold text-slate-400 uppercase">
            Proyecto con Mayor Incremento
          </span>
          <div className="font-mono text-2xl font-black text-slate-900 mt-1">
            {loading
              ? '...'
              : sinDatosPeriodo
              ? PENDIENTE_DE_CARGA
              : formatUSDVE(mayorIncremento?.montoMes || 0, false)}
          </div>
          <div className="text-[11px] text-slate-600 font-semibold mt-1 truncate">
            {mayorIncremento
              ? `${mayorIncremento.cuentaAux} · ${mayorIncremento.nombre}`
              : 'Sin datos'}
          </div>
        </div>
      </div>

      {/* Evolutivo mensual */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
        <h3 className="text-sm font-bold text-slate-900">
          Evolutivo Mensual {filtros.anio} · Infraestructura
        </h3>
        <div className="h-40 flex items-end gap-2 border-b border-slate-200 pb-2 px-1">
          {serie.map((s) => {
            const sd =
              Math.abs(s.totalConAjusteUsd) < 0.01 &&
              filtros.anio === 2026 &&
              s.mes >= 11;
            const h = sd
              ? 4
              : Math.max(4, Math.round((s.totalConAjusteUsd / maxMes) * 100));
            return (
              <div
                key={s.mes}
                className="flex-1 flex flex-col items-center h-full justify-end gap-1"
                title={
                  sd
                    ? `${s.mesNombre}: ${PENDIENTE_DE_CARGA}`
                    : `${s.mesNombre}: ${formatUSDVE(s.totalConAjusteUsd, false)}`
                }
              >
                <div
                  className={`w-full rounded-t ${
                    sd ? 'bg-slate-200' : 'bg-[#156082]'
                  }`}
                  style={{ height: `${h}%` }}
                />
                <span className="text-[10px] font-bold text-slate-600">
                  {s.mesCorto}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Tabla Cuentas Auxiliares + Variaciones */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100">
          <h3 className="text-sm font-bold text-slate-900">
            Cuentas Auxiliares de Infraestructura ({cuentas.length})
          </h3>
        </div>
        <div className="overflow-x-auto max-h-[420px]">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-[#002060] text-white text-[11px] uppercase">
              <tr>
                <th className="py-2.5 px-3">Cta. Auxiliar</th>
                <th className="py-2.5 px-3">Proyecto / Concepto</th>
                <th className="py-2.5 px-3 text-right">Ajuste 2025</th>
                <th className="py-2.5 px-3 text-right">Período</th>
                <th className="py-2.5 px-3 text-right">Var. vs Mes Ant.</th>
                <th className="py-2.5 px-3 text-right bg-[#001747]">
                  Total {filtros.anio}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cuentas.map((c) => {
                const vInfo =
                  c.varPct !== null && Math.abs(c.varPct) >= 0.05
                    ? formatVariacionVE(c.varPct, 1)
                    : null;
                return (
                  <tr key={c.cuentaAux} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-3 font-mono font-bold whitespace-nowrap">
                      {c.cuentaAux}
                    </td>
                    <td className="py-2.5 px-3">{c.nombre}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {formatUSDVE(c.ajuste2025, false)}
                    </td>
                    <td
                      onDoubleClick={() =>
                        !sinDatosPeriodo &&
                        abrirExplorador({
                          categoria: 'Todas',
                          clasificacionOverride: 'opex-infra',
                          tituloOrigen: `${c.cuentaAux} · Infraestructura`,
                          montoOrigenEsperado: c.montoMes,
                          filtroProyectoCuenta: c.cuentaAux,
                          incluirAjustes: true,
                        })
                      }
                      className="py-2.5 px-3 text-right font-mono font-bold tabular-nums cursor-pointer hover:bg-blue-50"
                    >
                      {sinDatosPeriodo
                        ? PENDIENTE_DE_CARGA
                        : formatUSDVE(c.montoMes, false)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">
                      {vInfo ? (
                        <span
                          className={`inline-flex items-center gap-0.5 font-bold ${
                            vInfo.direccion === 'sube' ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {vInfo.direccion === 'sube' ? <TrendingUp className="w-3 h-3" /> : vInfo.direccion === 'baja' ? <TrendingDown className="w-3 h-3" /> : null}
                          <span>{vInfo.texto}</span>
                        </span>
                      ) : (
                        <span className="text-slate-400">0,0 %</span>
                      )}
                    </td>
                    <td
                      onDoubleClick={() =>
                        abrirExplorador({
                          categoria: c.catPrincipal,
                          tituloOrigen: `${c.cuentaAux} · Total ${filtros.anio}`,
                          montoOrigenEsperado: c.totalAnio,
                          filtroProyectoCuenta: c.cuentaAux,
                        })
                      }
                      className="py-2.5 px-3 text-right font-mono font-bold tabular-nums bg-slate-50 cursor-pointer hover:bg-blue-50"
                    >
                      {formatUSDVE(c.totalAnio, false)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Principales conceptos / voces de gasto */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-2.5">
        <h3 className="text-sm font-bold text-slate-900">
          Principales Conceptos (Materiales Directos · Infraestructura)
        </h3>
        {(voces?.nodos || []).slice(0, 10).map((n) => (
          <div
            key={n.id}
            onDoubleClick={() =>
              abrirExplorador({
                categoria: 'Materiales Directos',
                clasificacionOverride: 'opex-infra',
                tituloOrigen: `Infraestructura · ${n.titulo}`,
                montoOrigenEsperado: n.totalUsd,
                agruparPor: 'voz_gasto',
              })
            }
            className="flex items-center justify-between p-2.5 rounded-xl border border-slate-100 hover:bg-blue-50/40 cursor-pointer text-xs"
          >
            <span className="font-semibold text-slate-800 truncate">
              {n.titulo}
            </span>
            <span className="font-mono font-bold text-slate-900 shrink-0">
              {formatUSDVE(n.totalUsd, false)} ({formatPorcentajeVE(n.porcentaje, 1)})
            </span>
          </div>
        ))}
      </div>

      {/* Horas Hombre y MOD (ECO) */}
      <InternosModPanel
        titulo="Horas Hombre y Mano de Obra Directa · Infraestructura (ECO)"
        mod={modInfra}
        loading={loading}
        showDecimals={Boolean(filtros.mostrarDecimales)}
        esSoloCerrados={
          filtros.anio < 2026 ||
          (filtros.anio === 2026 && (resPer?.mesesConsultados || []).every((m) => m <= 6))
        }
        onDoubleClick={() =>
          modInfra?.disponible &&
          abrirExplorador({
            categoria: 'Mano de Obra Directa',
            clasificacionOverride: 'opex-infra',
            tituloOrigen: `MOD Infraestructura · ${resPer?.periodoLabel || ''}`,
            montoOrigenEsperado: modInfra.totalCostoUsd,
            incluirAjustes: true,
          })
        }
      />
    </div>
  );
};
