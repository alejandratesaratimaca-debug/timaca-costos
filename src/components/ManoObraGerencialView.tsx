import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Clock,
  FileSpreadsheet,
  Info,
  Layers,
  Lock,
  Search,
  TableProperties,
  Users,
  X,
} from 'lucide-react';
import { useFiltrosGlobales } from '../context/FiltrosGlobalesContext';
import {
  ResultadoCostosCentral,
  filtrosGlobalesAParametros,
  getCostos,
} from '../services/costosCentralService';
import {
  SemanaModProyecto,
  getSemanasModPorProyecto,
  nombreMesCortoMod,
} from '../services/modSemanasService';
import { DATOS_CONCILIACION_2026 } from '../data/conciliacionMod2026';
import {
  INFORMACION_NO_DISPONIBLE,
  PENDIENTE_DE_CARGA,
  formatNumeroVE,
  formatPorcentajeVE,
  formatUSDVE,
} from '../utils/formato';
import { ValidadorNominaModal } from './ValidadorNominaModal';

interface ManoObraGerencialViewProps {
  onVolver?: () => void;
  onAbrirValidadorNomina?: () => void;
  renderValidadorModal?: (isOpen: boolean, onClose: () => void) => React.ReactNode;
  soloLectura?: boolean;
}

interface FilaProyectoMod {
  cuentaAux: string;
  nombre: string;
  nombreCorto: string;
  clasificacion: string;
  pagadoMesUsd: number;
  acumuladoAnioUsd: number;
  porcentajeTotal: number;
  sinDatosMes: boolean;
}

export const ManoObraGerencialView: React.FC<ManoObraGerencialViewProps> = ({
  onVolver,
  renderValidadorModal,
  soloLectura = false,
}) => {
  const { filtros } = useFiltrosGlobales();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [resPeriodo, setResPeriodo] = useState<ResultadoCostosCentral | null>(null);
  const [resAcumulado, setResAcumulado] = useState<ResultadoCostosCentral | null>(null);
  const [busqueda, setBusqueda] = useState('');

  // Drilldown semanal por proyecto (doble clic)
  const [proyectoSeleccionado, setProyectoSeleccionado] = useState<FilaProyectoMod | null>(null);
  const [semanasLoading, setSemanasLoading] = useState(false);
  const [semanasError, setSemanasError] = useState<string | null>(null);
  const [semanasProyecto, setSemanasProyecto] = useState<SemanaModProyecto[]>([]);
  const [semanaTrabajadorAviso, setSemanaTrabajadorAviso] = useState<number | null>(null);

  // Modal de validación de nómina (.xlsx) - Bloque 3
  const [validadorOpen, setValidadorOpen] = useState(false);

  const mesCorte = useMemo(() => {
    if (filtros.tipoPeriodo === 'mes') return filtros.mes;
    if (filtros.tipoPeriodo === 'acumulado') return filtros.mes;
    return filtros.mesHasta;
  }, [filtros.tipoPeriodo, filtros.mes, filtros.mesHasta]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    const paramsPeriodo = filtrosGlobalesAParametros(filtros);
    const paramsAcumulado = {
      ...paramsPeriodo,
      tipoPeriodo: 'acumulado' as const,
      mes: mesCorte,
      mesDesde: 1,
      mesHasta: mesCorte,
    };

    Promise.all([getCostos(paramsPeriodo), getCostos(paramsAcumulado)])
      .then(([periodoData, acumData]) => {
        if (!active) return;
        setResPeriodo(periodoData);
        setResAcumulado(acumData);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Error cargando Mano de Obra Directa');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [filtros, mesCorte]);

  const catModPeriodo = useMemo(
    () => resPeriodo?.porCategoria.find((c) => c.categoria === 'Mano de Obra Directa') || null,
    [resPeriodo]
  );

  const catModAcumulado = useMemo(
    () => resAcumulado?.porCategoria.find((c) => c.categoria === 'Mano de Obra Directa') || null,
    [resAcumulado]
  );

  const sinDatosPeriodo = Boolean(resPeriodo?.sinDatos || catModPeriodo?.pendienteCarga);
  const sinDatosAcumulado = Boolean(resAcumulado?.sinDatos || catModAcumulado?.pendienteCarga);

  const totalPagadoMes = catModPeriodo?.totalMesUsd ?? 0;
  const totalAcumuladoAnio = catModAcumulado?.totalMesUsd ?? 0;

  const filasProyectos = useMemo<FilaProyectoMod[]>(() => {
    if (!resPeriodo && !resAcumulado) return [];

    const mapa = new Map<string, FilaProyectoMod>();

    for (const p of resAcumulado?.porProyecto || []) {
      const acum = p.porCategoria['Mano de Obra Directa'] || 0;
      if (Math.abs(acum) < 0.005) continue;
      mapa.set(p.cuentaAux, {
        cuentaAux: p.cuentaAux,
        nombre: p.nombre,
        nombreCorto: p.nombreCorto || p.nombre,
        clasificacion: p.clasificacion,
        pagadoMesUsd: 0,
        acumuladoAnioUsd: acum,
        porcentajeTotal: 0,
        sinDatosMes: sinDatosPeriodo,
      });
    }

    for (const p of resPeriodo?.porProyecto || []) {
      const mesUsd = p.porCategoria['Mano de Obra Directa'] || 0;
      const prev = mapa.get(p.cuentaAux);
      if (prev) {
        prev.pagadoMesUsd = mesUsd;
        prev.sinDatosMes = sinDatosPeriodo;
      } else if (Math.abs(mesUsd) >= 0.005) {
        mapa.set(p.cuentaAux, {
          cuentaAux: p.cuentaAux,
          nombre: p.nombre,
          nombreCorto: p.nombreCorto || p.nombre,
          clasificacion: p.clasificacion,
          pagadoMesUsd: mesUsd,
          acumuladoAnioUsd: mesUsd,
          porcentajeTotal: 0,
          sinDatosMes: sinDatosPeriodo,
        });
      }
    }

    const baseTotal = sinDatosPeriodo ? totalAcumuladoAnio : totalPagadoMes;
    const list = Array.from(mapa.values())
      .map((item) => ({
        ...item,
        porcentajeTotal:
          baseTotal > 0
            ? ((sinDatosPeriodo ? item.acumuladoAnioUsd : item.pagadoMesUsd) / baseTotal) * 100
            : 0,
      }))
      .filter((item) => {
        if (!busqueda.trim()) return true;
        const q = busqueda.toLowerCase();
        return (
          item.cuentaAux.toLowerCase().includes(q) ||
          item.nombre.toLowerCase().includes(q) ||
          item.nombreCorto.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (Math.abs(b.pagadoMesUsd - a.pagadoMesUsd) > 0.01) {
          return b.pagadoMesUsd - a.pagadoMesUsd;
        }
        return b.acumuladoAnioUsd - a.acumuladoAnioUsd;
      });

    return list;
  }, [resPeriodo, resAcumulado, sinDatosPeriodo, totalPagadoMes, totalAcumuladoAnio, busqueda]);

  const abrirDetalleSemanal = async (proyecto: FilaProyectoMod) => {
    setProyectoSeleccionado(proyecto);
    setSemanaTrabajadorAviso(null);
    setSemanasLoading(true);
    setSemanasError(null);

    const meses = resPeriodo?.mesesConsultados?.length
      ? resPeriodo.mesesConsultados
      : [mesCorte];

    const res = await getSemanasModPorProyecto({
      anio: filtros.anio,
      meses,
      cuentaAux: proyecto.cuentaAux,
    });

    if (res.requiereSesion) {
      setSemanasError('Inicia sesión con Supabase Auth para consultar el detalle semanal oficial.');
      setSemanasProyecto([]);
    } else if (res.error) {
      setSemanasError(res.error);
      setSemanasProyecto([]);
    } else {
      setSemanasProyecto(res.semanas);
    }
    setSemanasLoading(false);
  };

  // Conciliación devengado vs. pagado por mes
  const filasConciliacion = useMemo(() => {
    const serie = resAcumulado?.serieMensual || [];
    const devengadoPorMes = new Map<number, { devengado: number; nota: string }>();
    if (filtros.anio === 2026) {
      for (const d of DATOS_CONCILIACION_2026) {
        devengadoPorMes.set(d.mesNum, { devengado: d.devengoReal, nota: d.nota });
      }
    }

    return serie.map((m) => {
      const pagado = m.sinDatos ? null : (m.porCategoria['Mano de Obra Directa'] ?? 0);
      const devInfo = devengadoPorMes.get(m.mes) || null;
      const devengado = devInfo ? devInfo.devengado : null;
      const diferencia = pagado !== null && devengado !== null ? pagado - devengado : null;

      return {
        mes: m.mes,
        mesNombre: m.mesNombre,
        etiquetaEstado: m.etiquetaEstado,
        sinDatos: m.sinDatos,
        pagado,
        devengado,
        diferencia,
        nota: devInfo?.nota || (m.sinDatos ? PENDIENTE_DE_CARGA : INFORMACION_NO_DISPONIBLE),
      };
    });
  }, [resAcumulado, filtros.anio]);

  return (
    <div className="space-y-5 animate-in fade-in duration-300">
      {/* Cabecera */}
      <div className="bg-white rounded-2xl border border-neutral-200 p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            {onVolver && (
              <button
                onClick={onVolver}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-600 hover:text-neutral-900 bg-neutral-100 hover:bg-neutral-200/70 px-2.5 py-1.5 rounded-lg transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Volver
              </button>
            )}
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
              <Clock className="w-3.5 h-3.5" />
              Mano de Obra Directa (MOD)
            </span>
            {resPeriodo && (
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                  resPeriodo.estadoCierre === 'cerrado'
                    ? 'bg-slate-100 text-slate-700 border-slate-200'
                    : sinDatosPeriodo
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-blue-50 text-blue-700 border-blue-200'
                }`}
              >
                {resPeriodo.estadoCierre === 'cerrado' && <Lock className="w-3 h-3" />}
                {sinDatosPeriodo ? PENDIENTE_DE_CARGA : resPeriodo.etiquetaEstado}
              </span>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-neutral-900 tracking-tight">
            Mano de Obra Directa · {resPeriodo?.periodoLabel || `${filtros.anio}`}
          </h1>
          <p className="text-xs text-neutral-500">
            Criterio oficial: monto pagado en nómina (D3/D15). Doble clic en un proyecto para ver sus semanas de pago.
          </p>
        </div>

        {!soloLectura && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => setValidadorOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Subir Nómina Semanal (.xlsx)
            </button>
          </div>
        )}
      </div>

      {/* Avisos del servicio central */}
      {resPeriodo?.requiereSesionSupabase && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-amber-900">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>
            Inicia sesión con Supabase Auth para consultar los datos oficiales (2024–junio 2026) y preliminares de Drive (julio 2026+).
          </span>
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-red-800">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Solo 2 KPIs (§7.4) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-neutral-200 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-neutral-500">
              Pagado en el mes
            </span>
            <span className="p-2 rounded-xl bg-emerald-50 text-emerald-700">
              <Calendar className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-black text-neutral-900">
            {loading ? (
              <span className="text-neutral-400 text-lg">Cargando…</span>
            ) : sinDatosPeriodo ? (
              <span className="text-amber-700 text-xl font-bold">{PENDIENTE_DE_CARGA}</span>
            ) : (
              formatUSDVE(totalPagadoMes)
            )}
          </div>
          <p className="mt-1 text-xs text-neutral-500">
            Período seleccionado: {resPeriodo?.periodoLabel || '—'}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-neutral-200 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-neutral-500">
              Acumulado pagado del año
            </span>
            <span className="p-2 rounded-xl bg-blue-50 text-blue-700">
              <Layers className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-black text-neutral-900">
            {loading ? (
              <span className="text-neutral-400 text-lg">Cargando…</span>
            ) : sinDatosAcumulado ? (
              <span className="text-amber-700 text-xl font-bold">{PENDIENTE_DE_CARGA}</span>
            ) : (
              formatUSDVE(totalAcumuladoAnio)
            )}
          </div>
          <p className="mt-1 text-xs text-neutral-500">
            Enero – {nombreMesCortoMod(mesCorte)} {filtros.anio}
          </p>
        </div>
      </div>

      {/* Tabla principal: Proyecto · Pagado en el mes · Acumulado del año · % del total */}
      <div className="bg-white rounded-2xl border border-neutral-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-black text-neutral-900 flex items-center gap-2">
              <TableProperties className="w-4 h-4 text-emerald-600" />
              Distribución por Proyecto (de mayor a menor)
            </h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              Haz doble clic en cualquier fila para ver las semanas de pago (monto, horas y trabajadores).
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar proyecto o cuenta…"
              className="w-full pl-9 pr-3 py-1.5 text-xs border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-neutral-50 border-b border-neutral-200 text-neutral-600">
                <th className="py-2.5 px-4 text-left font-bold">Proyecto</th>
                <th className="py-2.5 px-4 text-right font-bold">Pagado en el mes</th>
                <th className="py-2.5 px-4 text-right font-bold">Acumulado del año</th>
                <th className="py-2.5 px-4 text-right font-bold">% del total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {loading ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-neutral-400">
                    Cargando proyectos de Mano de Obra…
                  </td>
                </tr>
              ) : filasProyectos.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-amber-700 font-medium">
                    {sinDatosPeriodo ? PENDIENTE_DE_CARGA : 'Sin registros de MOD para los filtros seleccionados.'}
                  </td>
                </tr>
              ) : (
                filasProyectos.map((row) => (
                  <tr
                    key={row.cuentaAux}
                    onDoubleClick={() => abrirDetalleSemanal(row)}
                    title="Doble clic para ver semanas de pago"
                    className="hover:bg-emerald-50/40 transition-colors cursor-pointer"
                  >
                    <td className="py-2.5 px-4">
                      <div className="font-bold text-neutral-900">{row.nombreCorto}</div>
                      <div className="text-[11px] text-neutral-500">{row.cuentaAux}</div>
                    </td>
                    <td className="py-2.5 px-4 text-right font-bold text-neutral-900 tabular-nums">
                      {row.sinDatosMes ? (
                        <span className="text-amber-700 font-semibold">{PENDIENTE_DE_CARGA}</span>
                      ) : (
                        formatUSDVE(row.pagadoMesUsd)
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right font-semibold text-neutral-700 tabular-nums">
                      {sinDatosAcumulado ? (
                        <span className="text-amber-700 font-semibold">{PENDIENTE_DE_CARGA}</span>
                      ) : (
                        formatUSDVE(row.acumuladoAnioUsd)
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right font-semibold text-neutral-700 tabular-nums">
                      {formatPorcentajeVE(row.porcentajeTotal)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {!loading && filasProyectos.length > 0 && (
              <tfoot>
                <tr className="bg-neutral-50 border-t border-neutral-200 font-black text-neutral-900">
                  <td className="py-2.5 px-4">Total MOD</td>
                  <td className="py-2.5 px-4 text-right tabular-nums">
                    {sinDatosPeriodo ? (
                      <span className="text-amber-700 font-semibold">{PENDIENTE_DE_CARGA}</span>
                    ) : (
                      formatUSDVE(totalPagadoMes)
                    )}
                  </td>
                  <td className="py-2.5 px-4 text-right tabular-nums">
                    {sinDatosAcumulado ? (
                      <span className="text-amber-700 font-semibold">{PENDIENTE_DE_CARGA}</span>
                    ) : (
                      formatUSDVE(totalAcumuladoAnio)
                    )}
                  </td>
                  <td className="py-2.5 px-4 text-right tabular-nums">{formatPorcentajeVE(100)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Conciliación devengado vs. pagado por mes (§7.4) */}
      <div className="bg-white rounded-2xl border border-neutral-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-neutral-200">
          <h2 className="text-sm font-black text-neutral-900">
            Conciliación Devengado vs. Pagado por Mes ({filtros.anio})
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Comparación mensual entre nómina pagada (criterio oficial D3/D15) y devengo 30/31 días.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-neutral-50 border-b border-neutral-200 text-neutral-600">
                <th className="py-2.5 px-4 text-left font-bold">Mes</th>
                <th className="py-2.5 px-4 text-left font-bold">Estado</th>
                <th className="py-2.5 px-4 text-right font-bold">Devengado (30/31)</th>
                <th className="py-2.5 px-4 text-right font-bold">Pagado (Nómina)</th>
                <th className="py-2.5 px-4 text-right font-bold">Diferencia</th>
                <th className="py-2.5 px-4 text-left font-bold">Observación</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {filasConciliacion.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-neutral-400">
                    {loading ? 'Cargando conciliación…' : INFORMACION_NO_DISPONIBLE}
                  </td>
                </tr>
              ) : (
                filasConciliacion.map((c) => (
                  <tr key={c.mes} className="hover:bg-neutral-50/70">
                    <td className="py-2 px-4 font-bold text-neutral-900">{c.mesNombre}</td>
                    <td className="py-2 px-4 text-neutral-600">
                      {c.sinDatos ? PENDIENTE_DE_CARGA : c.etiquetaEstado}
                    </td>
                    <td className="py-2 px-4 text-right tabular-nums text-neutral-700">
                      {c.devengado === null ? (
                        <span className="text-neutral-400 italic">{INFORMACION_NO_DISPONIBLE}</span>
                      ) : (
                        formatUSDVE(c.devengado)
                      )}
                    </td>
                    <td className="py-2 px-4 text-right tabular-nums font-bold text-neutral-900">
                      {c.pagado === null ? (
                        <span className="text-amber-700 font-semibold">{PENDIENTE_DE_CARGA}</span>
                      ) : (
                        formatUSDVE(c.pagado)
                      )}
                    </td>
                    <td className="py-2 px-4 text-right tabular-nums font-semibold">
                      {c.diferencia === null ? (
                        <span className="text-neutral-400 italic">
                          {c.pagado === null ? PENDIENTE_DE_CARGA : INFORMACION_NO_DISPONIBLE}
                        </span>
                      ) : (
                        <span className={c.diferencia >= 0 ? 'text-red-600' : 'text-emerald-600'}>
                          {c.diferencia >= 0 ? '+' : ''}
                          {formatUSDVE(c.diferencia)}
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-4 text-neutral-500 max-w-xs truncate" title={c.nota}>
                      {c.nota}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal / Drilldown: Semanas de pago del proyecto seleccionado */}
      {proyectoSeleccionado && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-neutral-200 shadow-2xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-neutral-200 flex items-start justify-between gap-3">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                  Semanas de pago · {proyectoSeleccionado.cuentaAux}
                </span>
                <h3 className="text-lg font-black text-neutral-900">
                  {proyectoSeleccionado.nombreCorto}
                </h3>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Período: {resPeriodo?.periodoLabel || filtros.anio}. Haz clic en una semana para consultar el detalle por trabajador.
                </p>
              </div>
              <button
                onClick={() => setProyectoSeleccionado(null)}
                className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
              {semanasLoading ? (
                <div className="py-10 text-center text-xs text-neutral-500">
                  Consultando semanas de pago…
                </div>
              ) : semanasError ? (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-xs text-amber-900 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <span>{semanasError}</span>
                </div>
              ) : semanasProyecto.length === 0 ? (
                <div className="py-10 text-center text-sm font-semibold text-neutral-500">
                  {INFORMACION_NO_DISPONIBLE}
                </div>
              ) : (
                <div className="overflow-x-auto border border-neutral-200 rounded-xl">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-neutral-50 border-b border-neutral-200 text-neutral-600">
                        <th className="py-2.5 px-3 text-left font-bold">Mes</th>
                        <th className="py-2.5 px-3 text-left font-bold">Semana</th>
                        <th className="py-2.5 px-3 text-right font-bold">Trabajadores</th>
                        <th className="py-2.5 px-3 text-right font-bold">Horas</th>
                        <th className="py-2.5 px-3 text-right font-bold">Monto Pagado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100">
                      {semanasProyecto.map((s) => (
                        <tr
                          key={`${s.anio}-${s.mes}-${s.semana}`}
                          onClick={() => setSemanaTrabajadorAviso(s.semana)}
                          onDoubleClick={() => setSemanaTrabajadorAviso(s.semana)}
                          className="hover:bg-emerald-50/40 cursor-pointer transition-colors"
                        >
                          <td className="py-2 px-3 font-medium text-neutral-700">
                            {nombreMesCortoMod(s.mes)} {s.anio}
                          </td>
                          <td className="py-2 px-3 font-bold text-neutral-900">
                            {s.semana > 0 ? `Semana ${s.semana}` : 'Ajuste / Sin semana'}
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums text-neutral-700">
                            <span className="inline-flex items-center gap-1">
                              <Users className="w-3.5 h-3.5 text-neutral-400" />
                              {formatNumeroVE(s.trabajadores, 0)}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums text-neutral-700">
                            {formatNumeroVE(s.horas, 2)} h
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums font-bold text-neutral-900">
                            {formatUSDVE(s.totalUsd)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {semanaTrabajadorAviso !== null && (
                <div className="bg-blue-50 border border-blue-200 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-blue-900">
                  <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">
                      Semana {semanaTrabajadorAviso} · Nivel trabajador (D17)
                    </p>
                    <p className="mt-0.5">
                      Detalle por trabajador disponible solo en el archivo de Drive.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal validador de nómina semanal (.xlsx) */}
      <ValidadorNominaModal
        isOpen={validadorOpen}
        onClose={() => setValidadorOpen(false)}
      />
    </div>
  );
};
