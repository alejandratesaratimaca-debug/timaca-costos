import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudOff,
  FileWarning,
  Info,
  Lock,
  SlidersHorizontal,
  TrendingUp,
} from 'lucide-react';
import {
  CategoriaOficial,
  ResultadoCostosCentral,
  getCostos,
} from '../services/costosCentralService';
import {
  INFORMACION_NO_DISPONIBLE,
  formatPorcentajeVE,
  formatUSDVE,
  formatVariacionVE,
} from '../utils/formato';
import { PRESUPUESTOS_OFICIALES_TIMACA } from '../data/presupuestosOficiales';
import { supabase } from '../lib/supabaseClient';
import { ANIOS_DISPONIBLES, MESES_SIGMA } from '../context/FiltrosGlobalesContext';

interface CierreMesRow {
  anio: number;
  mes: number;
  estado: 'cerrado' | 'preliminar';
  fecha_cierre: string | null;
  cerrado_por: string | null;
  observacion: string | null;
}

interface AlertaPresupuestoItem {
  cuentaAux: string;
  nombre: string;
  acumuladoHistoricoUsd: number;
  presupuestoUsd: number;
  consumoPct: number;
  excesoUsd: number;
}

interface ProyectoSinPresupuestoItem {
  cuentaAux: string;
  nombre: string;
  acumuladoHistoricoUsd: number;
}

export interface PanelAlertasSigmaProps {
  resultado: ResultadoCostosCentral | null;
  anio: number;
  mesHasta: number;
  mostrarDecimales: boolean;
  onAbrirExploradorCategoria?: (categoria: CategoriaOficial, monto?: number) => void;
  onAbrirProyecto?: (cuentaAux: string) => void;
}

export const PanelAlertasSigma: React.FC<PanelAlertasSigmaProps> = ({
  resultado,
  anio,
  mesHasta,
  mostrarDecimales,
  onAbrirExploradorCategoria,
  onAbrirProyecto,
}) => {
  // Umbrales D6 configurables en pantalla
  const [umbralPct, setUmbralPct] = useState<number>(50);
  const [umbralUsd, setUmbralUsd] = useState<number>(2000);
  const [mostrarConfig, setMostrarConfig] = useState<boolean>(false);
  const [verSinPresupuesto, setVerSinPresupuesto] = useState<boolean>(false);

  // Estado de presupuestos (acumulado histórico desde 2024 vía servicio central)
  const [cargandoPresupuestos, setCargandoPresupuestos] = useState<boolean>(false);
  const [alertasPresupuesto, setAlertasPresupuesto] = useState<AlertaPresupuestoItem[]>([]);
  const [sinPresupuesto, setSinPresupuesto] = useState<ProyectoSinPresupuestoItem[]>([]);
  const [errorPresupuestos, setErrorPresupuestos] = useState<string | null>(null);

  // Estado de cierres mensuales (solo lectura en costos_cierres_mes)
  const [cargandoCierres, setCargandoCierres] = useState<boolean>(false);
  const [cierresMes, setCierresMes] = useState<CierreMesRow[] | null>(null);
  const [errorCierres, setErrorCierres] = useState<string | null>(null);

  // Mapa rápido de presupuestos oficiales (solo lectura)
  const presupuestosMap = useMemo(() => {
    const map = new Map<string, { proyecto: string; totalPresupuesto: number }>();
    for (const p of PRESUPUESTOS_OFICIALES_TIMACA) {
      map.set(p.cuentaAuxiliar.trim().toUpperCase(), {
        proyecto: p.proyecto,
        totalPresupuesto: p.totalPresupuesto,
      });
    }
    return map;
  }, []);

  // 1. Cargar acumulado histórico desde el inicio del proyecto (2024 → año/mes seleccionado)
  useEffect(() => {
    let cancelado = false;
    const cargarHistoricoPresupuesto = async () => {
      setCargandoPresupuestos(true);
      setErrorPresupuestos(null);
      try {
        const aniosAConsultar = ANIOS_DISPONIBLES.filter((a) => a <= anio);
        const resultados = await Promise.all(
          aniosAConsultar.map((a) =>
            getCostos({
              anio: a,
              tipoPeriodo: 'acumulado',
              mes: a === anio ? mesHasta : 12,
              mesDesde: 1,
              mesHasta: a === anio ? mesHasta : 12,
              clasificacion: 'externos',
              proyectos: [],
              incluirNormalizaciones: true,
            })
          )
        );
        if (cancelado) return;

        const acumuladoPorCuenta = new Map<string, { nombre: string; total: number }>();
        for (const res of resultados) {
          for (const p of res.porProyecto) {
            const key = p.cuentaAux.trim().toUpperCase();
            const prev = acumuladoPorCuenta.get(key);
            const monto = p.totalConAjusteUsd;
            if (prev) {
              prev.total += monto;
              if (!prev.nombre && p.nombre) prev.nombre = p.nombre;
            } else {
              acumuladoPorCuenta.set(key, {
                nombre: p.nombre || p.nombreCorto || key,
                total: monto,
              });
            }
          }
        }

        const excedidos: AlertaPresupuestoItem[] = [];
        const sinPres: ProyectoSinPresupuestoItem[] = [];

        for (const [cta, info] of acumuladoPorCuenta.entries()) {
          if (info.total <= 0) continue;
          const pres = presupuestosMap.get(cta);
          if (!pres || pres.totalPresupuesto <= 0) {
            sinPres.push({
              cuentaAux: cta,
              nombre: pres?.proyecto || info.nombre,
              acumuladoHistoricoUsd: info.total,
            });
            continue;
          }
          const consumoPct = (info.total / pres.totalPresupuesto) * 100;
          if (consumoPct > 100) {
            excedidos.push({
              cuentaAux: cta,
              nombre: pres.proyecto || info.nombre,
              acumuladoHistoricoUsd: info.total,
              presupuestoUsd: pres.totalPresupuesto,
              consumoPct,
              excesoUsd: info.total - pres.totalPresupuesto,
            });
          }
        }

        excedidos.sort((a, b) => b.consumoPct - a.consumoPct);
        sinPres.sort((a, b) => b.acumuladoHistoricoUsd - a.acumuladoHistoricoUsd);

        setAlertasPresupuesto(excedidos);
        setSinPresupuesto(sinPres);
      } catch (err) {
        if (!cancelado) {
          setErrorPresupuestos(
            err instanceof Error ? err.message : 'No fue posible consultar el acumulado histórico.'
          );
        }
      } finally {
        if (!cancelado) setCargandoPresupuestos(false);
      }
    };

    cargarHistoricoPresupuesto();
    return () => {
      cancelado = true;
    };
  }, [anio, mesHasta, presupuestosMap]);

  // 2. Consultar tabla costos_cierres_mes (solo lectura)
  useEffect(() => {
    let cancelado = false;
    const cargarCierres = async () => {
      setCargandoCierres(true);
      setErrorCierres(null);
      if (!supabase) {
        if (!cancelado) {
          setCierresMes(null);
          setErrorCierres('Cliente Supabase no configurado.');
          setCargandoCierres(false);
        }
        return;
      }
      try {
        const { data, error } = await supabase
          .from('costos_cierres_mes')
          .select('anio, mes, estado, fecha_cierre, cerrado_por, observacion')
          .eq('anio', anio)
          .order('mes', { ascending: true });

        if (cancelado) return;
        if (error) {
          setCierresMes(null);
          setErrorCierres(error.message);
        } else {
          setCierresMes((data as CierreMesRow[]) || []);
        }
      } catch (err) {
        if (!cancelado) {
          setCierresMes(null);
          setErrorCierres(
            err instanceof Error ? err.message : 'Sin acceso a costos_cierres_mes.'
          );
        }
      } finally {
        if (!cancelado) setCargandoCierres(false);
      }
    };

    cargarCierres();
    return () => {
      cancelado = true;
    };
  }, [anio]);

  // 3. Variaciones importantes (D6: |variación| >= umbralPct y |diferencia| >= umbralUsd)
  const variacionesImportantes = useMemo(() => {
    if (!resultado) return [];
    return resultado.porCategoria
      .filter((c) => {
        if (c.totalAnteriorUsd === null || c.variacionPct === null) return false;
        const diff = Math.abs(c.totalMesUsd - c.totalAnteriorUsd);
        return Math.abs(c.variacionPct) >= umbralPct && diff >= umbralUsd;
      })
      .map((c) => ({
        categoria: c.categoria,
        actualUsd: c.totalMesUsd,
        anteriorUsd: c.totalAnteriorUsd as number,
        diferenciaUsd: c.totalMesUsd - (c.totalAnteriorUsd as number),
        variacionPct: c.variacionPct as number,
      }))
      .sort((a, b) => Math.abs(b.diferenciaUsd) - Math.abs(a.diferenciaUsd));
  }, [resultado, umbralPct, umbralUsd]);

  // 4. Análisis de cierres en los meses consultados
  const estadoCierresConsultados = useMemo(() => {
    if (!resultado || !cierresMes || cierresMes.length === 0) return null;
    const mesesSet = new Set(resultado.mesesConsultados);
    const filas = cierresMes.filter((r) => mesesSet.has(r.mes));
    if (filas.length === 0) return null;

    const cerrados = filas.filter((f) => f.estado === 'cerrado');
    const conFechaCierre = cerrados.filter((f) => Boolean(f.fecha_cierre));
    return {
      filas,
      cerrados,
      conFechaCierre,
      tieneAjustesEnPeriodo: Math.abs(resultado.totalAjusteUsd) > 0.005,
    };
  }, [resultado, cierresMes]);

  // 5. Discrepancias y advertencias del servicio central
  const discrepancias = useMemo(() => {
    if (!resultado) return [];
    return resultado.comparacionesSec2.filter((c) => Math.abs(c.diferenciaUsd) > 0.5);
  }, [resultado]);

  const totalAlertasActivas =
    variacionesImportantes.length +
    alertasPresupuesto.length +
    discrepancias.length +
    (resultado?.advertencias.length || 0);

  return (
    <section className="bg-white border border-slate-200/90 rounded-2xl shadow-2xs overflow-hidden">
      {/* Cabecera */}
      <div className="px-5 py-4 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-4.5 h-4.5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-bold text-slate-900">Panel de Alertas SIGMA</h3>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                  totalAlertasActivas > 0
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`}
              >
                {totalAlertasActivas} {totalAlertasActivas === 1 ? 'alerta activa' : 'alertas activas'}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Variaciones D6 · Presupuesto histórico &gt; 100 % · Cierres mensuales · Discrepancias
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMostrarConfig((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-lg px-3 py-1.5 cursor-pointer transition-colors"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Umbrales D6</span>
          {mostrarConfig ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Configuración D6 */}
      {mostrarConfig && (
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200/80 flex flex-wrap items-center gap-4 text-xs">
          <span className="font-semibold text-slate-700">Criterio D6 (variación importante):</span>
          <label className="inline-flex items-center gap-2 text-slate-600">
            <span>|Variación| ≥</span>
            <input
              type="number"
              min={1}
              max={500}
              value={umbralPct}
              onChange={(e) => setUmbralPct(Math.max(1, Number(e.target.value) || 50))}
              className="w-20 px-2 py-1 rounded-md border border-slate-300 bg-white text-slate-900 font-semibold text-right"
            />
            <span>%</span>
          </label>
          <label className="inline-flex items-center gap-2 text-slate-600">
            <span>y |Diferencia| ≥</span>
            <input
              type="number"
              min={0}
              step={500}
              value={umbralUsd}
              onChange={(e) => setUmbralUsd(Math.max(0, Number(e.target.value) || 0))}
              className="w-24 px-2 py-1 rounded-md border border-slate-300 bg-white text-slate-900 font-semibold text-right"
            />
            <span>USD</span>
          </label>
        </div>
      )}

      {/* Cuerpo en cuadrícula */}
      <div className="p-5 grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 1. Variaciones importantes (D6) */}
        <div className="border border-slate-200 rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700 flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-red-600" />
              <span>Variaciones importantes (D6)</span>
            </h4>
            <span className="text-[11px] font-semibold text-slate-500">
              {variacionesImportantes.length} detectadas
            </span>
          </div>

          {!resultado || resultado.sinDatos ? (
            <p className="text-xs text-slate-500">Sin datos cargados en el período seleccionado.</p>
          ) : resultado.totalAnteriorUsd === null ? (
            <p className="text-xs text-slate-500">
              Sin período anterior comparable en el modo seleccionado (aplica en vista mensual a partir de febrero).
            </p>
          ) : variacionesImportantes.length === 0 ? (
            <p className="text-xs text-emerald-700 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>
                Ninguna categoría supera ±{umbralPct} % y {formatUSDVE(umbralUsd, false)} frente al mes anterior.
              </span>
            </p>
          ) : (
            <div className="space-y-1.5">
              {variacionesImportantes.map((v) => {
                const badge = formatVariacionVE(v.variacionPct);
                return (
                  <div
                    key={v.categoria}
                    onDoubleClick={() => onAbrirExploradorCategoria?.(v.categoria, v.actualUsd)}
                    title="Doble clic para abrir en el Explorador de Detalle"
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 hover:bg-blue-50/70 border border-slate-200/80 cursor-pointer transition-colors text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">{v.categoria}</p>
                      <p className="text-[11px] text-slate-500">
                        Actual {formatUSDVE(v.actualUsd, mostrarDecimales)} vs. ant.{' '}
                        {formatUSDVE(v.anteriorUsd, mostrarDecimales)} (dif.{' '}
                        {formatUSDVE(v.diferenciaUsd, mostrarDecimales)})
                      </p>
                    </div>
                    <span
                      className={`shrink-0 px-2 py-0.5 rounded-md border text-[11px] font-bold ${badge.badgeClass}`}
                    >
                      {badge.texto}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 2. Presupuesto consumido > 100 % */}
        <div className="border border-slate-200 rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700 flex items-center gap-1.5">
              <FileWarning className="w-3.5 h-3.5 text-amber-600" />
              <span>Presupuesto consumido &gt; 100 %</span>
            </h4>
            <span className="text-[11px] font-semibold text-slate-500">
              {cargandoPresupuestos ? 'Calculando…' : `${alertasPresupuesto.length} excedidos`}
            </span>
          </div>
          <p className="text-[11px] text-slate-500">
            Acumulado histórico desde 2024 hasta el período seleccionado (servicio central) ÷ presupuesto oficial.
          </p>

          {errorPresupuestos ? (
            <p className="text-xs text-red-600">{errorPresupuestos}</p>
          ) : cargandoPresupuestos ? (
            <p className="text-xs text-slate-500">Consultando acumulado histórico por proyecto…</p>
          ) : alertasPresupuesto.length === 0 ? (
            <p className="text-xs text-emerald-700 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>Ningún proyecto con presupuesto cargado supera el 100 % de consumo.</span>
            </p>
          ) : (
            <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
              {alertasPresupuesto.map((item) => (
                <div
                  key={item.cuentaAux}
                  onClick={() => onAbrirProyecto?.(item.cuentaAux)}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-red-50/60 hover:bg-red-50 border border-red-200/80 cursor-pointer transition-colors text-xs"
                  title="Abrir ficha del proyecto en Proyectos TIMACA"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 truncate">
                      <span className="font-mono text-red-800 mr-1.5">{item.cuentaAux}</span>
                      {item.nombre}
                    </p>
                    <p className="text-[11px] text-slate-600">
                      Acum. {formatUSDVE(item.acumuladoHistoricoUsd, mostrarDecimales)} / Presup.{' '}
                      {formatUSDVE(item.presupuestoUsd, mostrarDecimales)} · Exceso{' '}
                      <strong className="text-red-700">
                        {formatUSDVE(item.excesoUsd, mostrarDecimales)}
                      </strong>
                    </p>
                  </div>
                  <span className="shrink-0 px-2 py-0.5 rounded-md bg-red-100 text-red-800 border border-red-200 font-bold text-[11px]">
                    {formatPorcentajeVE(item.consumoPct, 1)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Lista separada: Sin presupuesto cargado (no entra en la alerta > 100 %) */}
          {sinPresupuesto.length > 0 && (
            <div className="pt-1 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setVerSinPresupuesto((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <span>Sin presupuesto cargado ({sinPresupuesto.length} proyectos)</span>
                {verSinPresupuesto ? (
                  <ChevronUp className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                )}
              </button>
              {verSinPresupuesto && (
                <div className="mt-2 space-y-1 max-h-36 overflow-y-auto pr-1">
                  {sinPresupuesto.map((sp) => (
                    <div
                      key={sp.cuentaAux}
                      onClick={() => onAbrirProyecto?.(sp.cuentaAux)}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md bg-slate-50 hover:bg-slate-100 text-[11px] cursor-pointer"
                    >
                      <span className="truncate text-slate-700">
                        <span className="font-mono text-slate-900 mr-1.5">{sp.cuentaAux}</span>
                        {sp.nombre}
                      </span>
                      <span className="shrink-0 font-mono text-slate-600">
                        {formatUSDVE(sp.acumuladoHistoricoUsd, mostrarDecimales)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* 3. Imputaciones posteriores al cierre (costos_cierres_mes) y proyectos culminados */}
        <div className="border border-slate-200 rounded-xl p-4 space-y-2.5">
          <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-slate-600" />
            <span>Cierres mensuales e imputaciones posteriores</span>
          </h4>

          {cargandoCierres ? (
            <p className="text-xs text-slate-500">Consultando costos_cierres_mes…</p>
          ) : errorCierres || !estadoCierresConsultados ? (
            <p className="text-xs text-slate-500">
              <strong className="text-slate-700">{INFORMACION_NO_DISPONIBLE}:</strong>{' '}
              {errorCierres
                ? 'no se pudo leer la tabla costos_cierres_mes (verifique sesión activa o migración).'
                : 'no hay registros en costos_cierres_mes para el período seleccionado.'}
            </p>
          ) : (
            <div className="space-y-1.5 text-xs text-slate-600">
              <div className="flex flex-wrap gap-1.5">
                {estadoCierresConsultados.filas.map((f) => {
                  const mesInfo = MESES_SIGMA.find((m) => m.num === f.mes);
                  return (
                    <span
                      key={`${f.anio}-${f.mes}`}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                        f.estado === 'cerrado'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {mesInfo?.corto || `M${f.mes}`}: {f.estado === 'cerrado' ? 'Cerrado' : 'Preliminar'}
                      {f.fecha_cierre
                        ? ` (${new Date(f.fecha_cierre).toLocaleDateString('es-VE')})`
                        : ''}
                    </span>
                  );
                })}
              </div>

              {estadoCierresConsultados.cerrados.length > 0 &&
              estadoCierresConsultados.conFechaCierre.length === 0 ? (
                <p className="text-[11px] text-slate-500">
                  Imputaciones posteriores a fecha de cierre:{' '}
                  <strong className="text-slate-700">{INFORMACION_NO_DISPONIBLE}</strong> (los meses
                  cerrados en <code className="text-[10px]">costos_cierres_mes</code> aún no tienen{' '}
                  <code className="text-[10px]">fecha_cierre</code> registrada).
                </p>
              ) : estadoCierresConsultados.cerrados.length > 0 &&
                estadoCierresConsultados.tieneAjustesEnPeriodo ? (
                <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                  El período incluye meses cerrados con línea <strong>Ajuste</strong> por{' '}
                  <strong>{formatUSDVE(resultado?.totalAjusteUsd || 0, mostrarDecimales)}</strong> (D13).
                </p>
              ) : (
                <p className="text-[11px] text-slate-500">
                  Sin imputaciones posteriores detectadas sobre los meses cerrados consultados.
                </p>
              )}
            </div>
          )}

          <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500">
            <span className="font-semibold text-slate-700">Proyectos culminados con imputaciones posteriores:</span>{' '}
            {INFORMACION_NO_DISPONIBLE} (sin fecha oficial de culminación por proyecto cargada).
          </div>
        </div>

        {/* 4. Discrepancias del servicio central + Espacio reservado Drive (Etapa 2B) */}
        <div className="border border-slate-200 rounded-xl p-4 space-y-3">
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700 flex items-center gap-1.5 mb-2">
              <Info className="w-3.5 h-3.5 text-blue-600" />
              <span>Discrepancias y observaciones del período</span>
            </h4>

            {(!resultado || (resultado.advertencias.length === 0 && discrepancias.length === 0)) ? (
              <p className="text-xs text-emerald-700 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Sin discrepancias reportadas por el servicio central en este período.</span>
              </p>
            ) : (
              <div className="space-y-1.5 text-xs">
                {resultado.advertencias.map((adv, idx) => (
                  <p
                    key={idx}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-50 text-amber-900 border border-amber-200 text-[11px]"
                  >
                    {adv}
                  </p>
                ))}
                {discrepancias.map((d, idx) => (
                  <p
                    key={idx}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-50 text-slate-700 border border-slate-200 text-[11px]"
                  >
                    <strong>{d.mesNombre} · {d.categoria}:</strong> dif.{' '}
                    {formatUSDVE(d.diferenciaUsd, mostrarDecimales)} ({d.nota})
                  </p>
                ))}
              </div>
            )}
          </div>

          {/* Espacio reservado para alertas de sincronización de Drive (Etapa 2B) */}
          <div className="pt-2.5 border-t border-dashed border-slate-200">
            <div className="flex items-start gap-2 rounded-lg bg-slate-50/90 border border-slate-200/80 px-3 py-2.5">
              <CloudOff className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <div className="text-[11px] text-slate-600">
                <p className="font-semibold text-slate-700">
                  Alertas de sincronización Drive (Etapa 2B)
                </p>
                <p>
                  Espacio preparado para conectar la tabla{' '}
                  <code className="text-[10px] bg-white px-1 py-0.5 rounded border border-slate-200">
                    sigma_preliminar_alertas
                  </code>{' '}
                  cuando la Etapa 2B esté fusionada en <code className="text-[10px]">reestructuracion-sigma</code>.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
