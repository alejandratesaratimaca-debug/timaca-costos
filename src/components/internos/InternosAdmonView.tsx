import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Briefcase, Clock, Lock } from 'lucide-react';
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
} from '../../utils/formato';
import { getCategoriaPrincipalMapa } from './internosUtils';
import {
  ModFlotaResultado,
  getModEcoPorModulo,
} from '../../services/internosModFlotaService';
import { InternosModPanel } from './InternosModPanel';
import { SvgEvolutivoLineChart } from './InternosSuiteCharts';

export const InternosAdmonView: React.FC = () => {
  const { filtros } = useFiltrosGlobales();
  const { abrirExplorador } = useExploradorDetalle();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [resPer, setResPer] = useState<ResultadoCostosCentral | null>(null);
  const [resAnio, setResAnio] = useState<ResultadoCostosCentral | null>(null);
  const [voces, setVoces] = useState<ExploradorResultado | null>(null);
  const [modAdmon, setModAdmon] = useState<ModFlotaResultado | null>(null);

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
      clasificacion: 'admon',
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
        clasificacion: 'admon',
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
      getModEcoPorModulo(filtros.anio, mesesConsultados, 'Admon'),
    ])
      .then(([rP, rA, vDet, mA]) => {
        if (!active) return;
        setResPer(rP);
        setResAnio(rA);
        setVoces(vDet);
        setModAdmon(mA);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Error cargando Gastos de Administración'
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
    return [...(resPer?.porProyecto || [])].sort(
      (a, b) => b.totalConAjusteUsd - a.totalConAjusteUsd
    );
  }, [resPer]);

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
          <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
            <Briefcase className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg sm:text-xl font-extrabold text-[#020C54]">
                Gastos de Administración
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
              Módulo propio de Administración (fuera de Total OPEX por D24) · Doble clic en totales abre el Explorador
            </p>
          </div>
        </div>
      </div>

      {(resPer?.requiereSesionSupabase || resAnio?.requiereSesionSupabase) && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex items-center gap-2.5 text-xs text-amber-900">
          <Lock className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            Inicia sesión con tu usuario (Supabase Auth) para consultar los datos cerrados del Master Oficial (2024 – junio 2026). Sin sesión activa, el acumulado anual solo refleja julio en adelante.
          </span>
        </div>
      )}

      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-3.5 text-xs text-rose-800 font-semibold">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div
          onDoubleClick={() =>
            !sinDatosPeriodo &&
            abrirExplorador({
              categoria: 'Todas',
              clasificacionOverride: 'admon',
              tituloOrigen: `Administración · ${resPer?.periodoLabel || ''}`,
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
            Cuentas Activas
          </span>
          <div className="font-mono text-2xl font-black text-slate-900 mt-1">
            {loading ? '...' : cuentas.length}
          </div>
        </div>
      </div>

      {/* Evolución mensual (Curva SVG Suite Anterior) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
          Evolutivo Mensual {filtros.anio} · Gastos de Administración
        </h3>
        <SvgEvolutivoLineChart
          labels={serie.map((s) => s.mesCorto)}
          showDecimals={Boolean(filtros.mostrarDecimales)}
          height={190}
          series={[
            {
              key: 'admon',
              label: 'Gastos de Administración',
              color: '#6366f1',
              values: serie.map((s) => s.totalConAjusteUsd),
            },
          ]}
        />
      </div>

      {/* Cuentas y conceptos */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-2.5">
          <h3 className="text-sm font-bold text-slate-900">
            Cuentas de Administración
          </h3>
          {cuentas.map((c) => (
            <div
              key={c.cuentaAux}
              onDoubleClick={() =>
                !sinDatosPeriodo &&
                abrirExplorador({
                  categoria: 'Todas',
                  clasificacionOverride: 'admon',
                  tituloOrigen: `${c.cuentaAux} · Administración`,
                  montoOrigenEsperado: c.totalConAjusteUsd,
                  filtroProyectoCuenta: c.cuentaAux,
                  incluirAjustes: true,
                })
              }
              className="flex items-center justify-between p-2.5 rounded-xl border border-slate-100 hover:bg-blue-50/40 cursor-pointer text-xs"
            >
              <div className="min-w-0">
                <span className="font-mono font-bold text-blue-700 mr-2">
                  {c.cuentaAux}
                </span>
                <span className="font-semibold text-slate-800">
                  {c.nombreCorto !== c.cuentaAux ? c.nombreCorto : c.nombre}
                </span>
              </div>
              <span className="font-mono font-bold text-slate-900 shrink-0">
                {sinDatosPeriodo
                  ? PENDIENTE_DE_CARGA
                  : formatUSDVE(c.totalConAjusteUsd, false)}
              </span>
            </div>
          ))}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-2.5">
          <h3 className="text-sm font-bold text-slate-900">
            Principales Conceptos (Materiales Directos · Administración)
          </h3>
          {(voces?.nodos || []).slice(0, 10).map((n) => (
            <div
              key={n.id}
              onDoubleClick={() =>
                abrirExplorador({
                  categoria: 'Materiales Directos',
                  clasificacionOverride: 'admon',
                  tituloOrigen: `Administración · ${n.titulo}`,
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
      </div>

      {/* Horas Hombre y MOD (ECO) */}
      <InternosModPanel
        titulo="Horas Hombre y Mano de Obra Directa · Gastos de Administración (ECO)"
        mod={modAdmon}
        loading={loading}
        showDecimals={Boolean(filtros.mostrarDecimales)}
        esSoloCerrados={
          filtros.anio < 2026 ||
          (filtros.anio === 2026 && (resPer?.mesesConsultados || []).every((m) => m <= 6))
        }
        onDoubleClick={() =>
          modAdmon?.disponible &&
          abrirExplorador({
            categoria: 'Mano de Obra Directa',
            clasificacionOverride: 'admon',
            tituloOrigen: `MOD Administración · ${resPer?.periodoLabel || ''}`,
            montoOrigenEsperado: modAdmon.totalCostoUsd,
            incluirAjustes: true,
          })
        }
      />
    </div>
  );
};
