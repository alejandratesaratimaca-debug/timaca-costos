import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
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

export const InternosCapexView: React.FC = () => {
  const { filtros } = useFiltrosGlobales();
  const { abrirExplorador } = useExploradorDetalle();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [resPer, setResPer] = useState<ResultadoCostosCentral | null>(null);
  const [resAnio, setResAnio] = useState<ResultadoCostosCentral | null>(null);
  const [res2025, setRes2025] = useState<ResultadoCostosCentral | null>(null);
  const [voces, setVoces] = useState<ExploradorResultado | null>(null);
  const [modCapex, setModCapex] = useState<ModFlotaResultado | null>(null);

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
    ])
      .then(([rP, rA, r25, vDet, mC]) => {
        if (!active) return;
        setResPer(rP);
        setResAnio(rA);
        setRes2025(r25);
        setVoces(vDet);
        setModCapex(mC);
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

  const proyectosOrdenados = useMemo(() => {
    if (!resAnio && !resPer) return [];
    const mapPer = new Map(resPer?.porProyecto.map((p) => [p.cuentaAux, p]) || []);
    const map25 = new Map(res2025?.porProyecto.map((p) => [p.cuentaAux, p]) || []);
    const mapAnio = new Map(resAnio?.porProyecto.map((p) => [p.cuentaAux, p]) || []);

    const cuentas = new Set<string>([...mapPer.keys(), ...mapAnio.keys()]);
    const mesActual = filtros.tipoPeriodo === 'mes' ? filtros.mes : mesFin;
    const mesAnt = mesActual > 1 ? mesActual - 1 : null;

    return Array.from(cuentas)
      .map((cta) => {
        const pPer = mapPer.get(cta);
        const pAnio = mapAnio.get(cta);
        const p25 = map25.get(cta);
        const ref = pPer || pAnio!;
        const montoMes = pPer ? pPer.totalConAjusteUsd : 0;
        const montoMesAnt =
          mesAnt && pAnio ? pAnio.porMes[mesAnt] || 0 : null;
        return {
          cuentaAux: cta,
          nombre: ref.nombreCorto !== cta ? ref.nombreCorto : ref.nombre,
          nombreCompleto: ref.nombre,
          monto2025: p25?.totalMesUsd || 0,
          ajuste2025: p25?.ajusteUsd || 0,
          montoMes,
          montoMesAnt,
          varPct: calcVariacionPct(montoMes, montoMesAnt),
          totalAnioSinAjuste: pAnio?.totalMesUsd || 0,
          ajusteAnio: pAnio?.ajusteUsd || 0,
          totalAnio: pAnio?.totalConAjusteUsd || 0,
          porMes: pAnio?.porMes || {},
          categoriaPrincipal: getCategoriaPrincipalMapa(
            pPer?.porCategoria || pAnio?.porCategoria
          ),
        };
      })
      .sort((a, b) => b.montoMes - a.montoMes || b.totalAnio - a.totalAnio);
  }, [resPer, resAnio, res2025, filtros.tipoPeriodo, filtros.mes, mesFin]);

  const mayorProyecto = proyectosOrdenados[0] || null;
  const sinDatosPeriodo =
    Math.abs(resPer?.totalGeneralUsd || 0) < 0.01 &&
    filtros.anio === 2026 &&
    filtros.tipoPeriodo === 'mes' &&
    filtros.mes >= 11;

  // Top 80 % de voces de gasto
  const vocesPareto = useMemo(() => {
    const nodos = [...(voces?.nodos || [])].sort(
      (a, b) => Math.abs(b.totalUsd) - Math.abs(a.totalUsd)
    );
    const total = nodos.reduce((s, n) => s + Math.max(0, n.totalUsd), 0);
    let acum = 0;
    return nodos.slice(0, 15).map((n) => {
      acum += Math.max(0, n.totalUsd);
      const pctAcum = total > 0 ? (acum / total) * 100 : 0;
      return {
        ...n,
        pctAcum,
        enTop80: pctAcum <= 80.5 || n === nodos[0],
      };
    });
  }, [voces]);

  return (
    <div className="space-y-5">
      {/* Encabezado */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#156082]/10 text-[#156082] flex items-center justify-center">
            <FolderKanban className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg sm:text-xl font-extrabold text-[#020C54]">
                CAPEX · Proyectos Internos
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
              Incluye Activos Productivos (D24) · Doble clic en cualquier total abre el Explorador de Detalle
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-3.5 text-xs text-rose-800 font-semibold">
          {error}
        </div>
      )}

      {/* 3 tarjetas KPI (Lámina 3) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div
          onDoubleClick={() =>
            !sinDatosPeriodo &&
            abrirExplorador({
              categoria: 'Todas',
              clasificacionOverride: 'internos-capex',
              tituloOrigen: `CAPEX · ${resPer?.periodoLabel || ''}`,
              montoOrigenEsperado: resPer?.totalGeneralUsd || 0,
              incluirAjustes: true,
              rutaBase: [{ id: 'internos-capex', etiqueta: 'CAPEX' }],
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
              : formatUSDVE(resPer?.totalGeneralUsd || 0, Boolean(filtros.mostrarDecimales))}
          </div>
          {(resPer?.reclasificacionNic16Usd || 0) > 0 && !loading && (
            <div className="text-[11px] text-cyan-800 font-mono mt-1">
              Propios {formatUSDVE((resPer?.totalGeneralUsd || 0) - (resPer?.reclasificacionNic16Usd || 0), Boolean(filtros.mostrarDecimales))} + NIC 16 {formatUSDVE(resPer?.reclasificacionNic16Usd || 0, Boolean(filtros.mostrarDecimales))}
            </div>
          )}
          <div className="text-[11px] text-slate-500 mt-1">
            {resPer?.totalAnteriorUsd !== null && resPer?.totalAnteriorUsd !== undefined
              ? `Mes ant.: ${formatUSDVE(resPer.totalAnteriorUsd, false)}`
              : 'Incluye Activos Productivos'}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 border-t-4 border-t-[#156082] p-5 shadow-xs">
          <span className="text-[11px] font-bold text-slate-400 uppercase">
            Total Acumulado {filtros.anio} (no incluye ajuste)
          </span>
          <div className="font-mono text-2xl font-black text-slate-900 mt-1">
            {loading ? '...' : formatUSDVE(resAnio?.totalMesUsd || 0, false)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Ajuste D13 aparte: {formatUSDVE(resAnio?.totalAjusteUsd || 0, false)}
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
              : formatUSDVE(mayorProyecto?.montoMes || 0, false)}
          </div>
          <div className="text-[11px] text-slate-600 font-semibold mt-1 truncate">
            {mayorProyecto
              ? `${mayorProyecto.cuentaAux} · ${mayorProyecto.nombre}`
              : 'Sin datos'}
          </div>
        </div>
      </div>

      {/* Tabla de proyectos CAPEX (Lámina 3) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100">
          <h3 className="text-sm font-bold text-slate-900">
            Proyectos CAPEX ({proyectosOrdenados.length} cuentas)
          </h3>
        </div>
        <div className="overflow-x-auto max-h-[480px]">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-[#002060] text-white text-[11px] uppercase">
              <tr>
                <th className="py-2.5 px-3 whitespace-nowrap">Cta. Auxiliar</th>
                <th className="py-2.5 px-3 min-w-[220px]">Proyecto</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">2025</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Ajuste 2025</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Período</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Var. vs Mes Ant.</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap bg-[#001747]">
                  Total {filtros.anio}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {proyectosOrdenados.map((p) => {
                const varInfo =
                  p.varPct !== null && Math.abs(p.varPct) >= 0.05
                    ? formatVariacionVE(p.varPct, 1)
                    : null;
                return (
                  <tr key={p.cuentaAux} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-3 font-mono font-bold whitespace-nowrap">
                      {p.cuentaAux}
                    </td>
                    <td className="py-2.5 px-3" title={p.nombreCompleto}>
                      {p.nombre}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {formatUSDVE(p.monto2025, false)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {formatUSDVE(p.ajuste2025, false)}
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
                        : formatUSDVE(p.montoMes, false)}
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
                          categoria: p.categoriaPrincipal,
                          tituloOrigen: `${p.cuentaAux} · Total ${filtros.anio}`,
                          montoOrigenEsperado: p.totalAnio,
                          filtroProyectoCuenta: p.cuentaAux,
                        })
                      }
                      className="py-2.5 px-3 text-right font-mono font-bold tabular-nums whitespace-nowrap bg-slate-50 cursor-pointer hover:bg-blue-50"
                    >
                      {formatUSDVE(p.totalAnio, false)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Voces de Gasto – Top 80 % (Lámina 5) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Voces de Gasto – Top 80 % (Materiales Directos CAPEX)
            </h3>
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
                    {formatUSDVE(v.totalUsd, false)}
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

      {/* Horas Hombre y MOD (ECO / NIC 16) */}
      <InternosModPanel
        titulo="Horas Hombre y Mano de Obra Directa · CAPEX (incl. NIC 16)"
        mod={modCapex}
        loading={loading}
        showDecimals={Boolean(filtros.mostrarDecimales)}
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
  );
};
