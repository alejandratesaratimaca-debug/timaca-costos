import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  AlertTriangle,
  Clock,
  Download,
  ExternalLink,
  Layers,
  Lock,
  Search,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useFiltrosGlobales } from '../context/FiltrosGlobalesContext';
import { useExploradorDetalle } from '../context/ExploradorDetalleContext';
import {
  ExploradorResultado,
  ResultadoCostosCentral,
  filtrosGlobalesAParametros,
  getCostos,
  getDetalleExplorador,
} from '../services/costosCentralService';
import {
  PENDIENTE_DE_CARGA,
  formatPorcentajeVE,
  formatUSDVE,
  formatVariacionVE,
} from '../utils/formato';

export const MaterialesDirectosPiloto: React.FC = () => {
  const { filtros } = useFiltrosGlobales();
  const { abrirExplorador } = useExploradorDetalle();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [costos, setCostos] = useState<ResultadoCostosCentral | null>(null);
  const [detalle, setDetalle] = useState<ExploradorResultado | null>(null);
  const [vistaLista, setVistaLista] = useState<'proyectos' | 'voces' | 'items'>('proyectos');
  const [busqueda, setBusqueda] = useState('');
  const [filtroProyectoLocal, setFiltroProyectoLocal] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    const params = filtrosGlobalesAParametros(filtros);
    Promise.all([
      getCostos(params),
      getDetalleExplorador({
        filtros: params,
        categoria: 'Materiales Directos',
        agruparPor: vistaLista === 'voces' ? 'voz_gasto' : vistaLista === 'items' ? 'item' : 'proyecto',
        incluirAjustes: false,
        filtroProyectoCuenta: filtroProyectoLocal || undefined,
      }),
    ])
      .then(([resCostos, resDet]) => {
        if (!active) return;
        setCostos(resCostos);
        setDetalle(resDet);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Error cargando Materiales Directos');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [filtros, vistaLista, filtroProyectoLocal]);

  const catMat = useMemo(
    () => costos?.porCategoria.find((c) => c.categoria === 'Materiales Directos') || null,
    [costos]
  );

  const proyectosMat = useMemo(() => {
    if (!costos) return [];
    return costos.porProyecto
      .map((p) => ({
        ...p,
        montoMat: p.porCategoria['Materiales Directos'] || 0,
      }))
      .filter((p) => Math.abs(p.montoMat) > 0.01)
      .sort((a, b) => b.montoMat - a.montoMat);
  }, [costos]);

  const filasFiltradas = useMemo(() => {
    if (!detalle) return [];
    const q = busqueda.trim().toLowerCase();
    if (!q) return detalle.nodos;
    return detalle.nodos.filter(
      (n) =>
        n.titulo.toLowerCase().includes(q) ||
        n.clave.toLowerCase().includes(q) ||
        (n.subtitulo || '').toLowerCase().includes(q)
    );
  }, [detalle, busqueda]);

  const totalCatMat = catMat?.totalMesUsd || 0;
  const totalAjuste = catMat?.ajusteNormalizacionUsd || 0;
  const totalConAjuste = catMat?.totalConAjusteUsd || 0;
  const variacionInfo = catMat?.variacionPct !== null && catMat?.variacionPct !== undefined
    ? formatVariacionVE(catMat.variacionPct, 1)
    : null;

  const abrirEnExplorador = (opts?: {
    titulo?: string;
    monto?: number;
    agruparPor?: 'proyecto' | 'voz_gasto' | 'item';
    incluirAjustes?: boolean;
    proyectoCuenta?: string;
  }) => {
    abrirExplorador({
      categoria: 'Materiales Directos',
      tituloOrigen: opts?.titulo || `Materiales Directos · ${costos?.periodoLabel || ''}`,
      montoOrigenEsperado: opts?.monto ?? (opts?.incluirAjustes ? totalConAjuste : totalCatMat),
      agruparPor: opts?.agruparPor || (vistaLista === 'voces' ? 'voz_gasto' : vistaLista === 'items' ? 'item' : 'proyecto'),
      incluirAjustes: opts?.incluirAjustes ?? false,
      filtroProyectoCuenta: opts?.proyectoCuenta || filtroProyectoLocal || undefined,
      rutaBase: [
        { id: 'orig-cat', etiqueta: 'Análisis por Categoría' },
      ],
    });
  };

  const exportarExcelPiloto = () => {
    if (!costos || !detalle) return;
    const wb = XLSX.utils.book_new();
    const resumenSheet = XLSX.utils.json_to_sheet([
      {
        Período: costos.periodoLabel,
        Estado: costos.etiquetaEstado,
        Categoría: 'Materiales Directos',
        'Total Mes (USD)': totalCatMat,
        'Línea Ajuste Normalización (USD)': totalAjuste,
        'Total con Ajuste (USD)': totalConAjuste,
        'Participación (%)': Math.round((catMat?.porcentajeParticipacion || 0) * 10) / 10,
      },
    ]);
    XLSX.utils.book_append_sheet(wb, resumenSheet, 'Resumen');

    const desgloseSheet = XLSX.utils.json_to_sheet(
      filasFiltradas.map((n, idx) => ({
        '#': idx + 1,
        Descripción: n.titulo,
        'Monto USD': n.totalUsd,
        '% Categoría': Math.round(n.porcentaje * 10) / 10,
      }))
    );
    XLSX.utils.book_append_sheet(wb, desgloseSheet, 'Desglose');
    XLSX.writeFile(wb, `SIGMA_Materiales_Directos_${filtros.anio}.xlsx`);
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-10 flex flex-col items-center justify-center gap-3">
        <div className="w-8 h-8 rounded-full border-2 border-blue-200 border-t-[#020C54] animate-spin" />
        <p className="text-xs font-semibold text-slate-600">
          Consultando Servicio Central de Costos para Materiales Directos...
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-2xl p-5 text-xs text-red-800">
        {error}
      </div>
    );
  }

  if (costos?.sinDatos) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
        <AlertCircle className="w-8 h-8 text-slate-400 mx-auto" />
        <h3 className="text-base font-bold text-slate-800">{PENDIENTE_DE_CARGA}</h3>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          {costos.mensajeEstado || `No hay datos cargados para ${costos.periodoLabel}.`}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Banner de origen / estado (D11 / D14 / Sesión Supabase) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
            <Layers className="w-3.5 h-3.5" />
            Materiales Directos · Servicio Central (Etapa 2)
          </span>

          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border ${
              costos?.estadoCierre === 'cerrado'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-amber-50 text-amber-800 border-amber-200'
            }`}
          >
            {costos?.estadoCierre === 'cerrado' ? (
              <Lock className="w-3.5 h-3.5" />
            ) : (
              <Clock className="w-3.5 h-3.5" />
            )}
            {costos?.etiquetaEstado} · {costos?.periodoLabel}
          </span>

          <span className="text-[11px] text-slate-500">
            Doble clic en cualquier KPI o fila para abrir el Explorador de Detalle hasta el vale SIP.
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => abrirEnExplorador()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#020C54] hover:bg-[#04147a] text-white cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Abrir Explorador</span>
          </button>
          <button
            type="button"
            onClick={exportarExcelPiloto}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar Excel</span>
          </button>
        </div>
      </div>

      {/* Aviso si falta sesión de Supabase Auth para leer sigma_oficial_* */}
      {costos?.requiereSesionSupabase && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 flex items-start gap-3 text-xs text-amber-900">
          <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Sesión de Supabase requerida para consultar el histórico cerrado (2024 – junio 2026)</p>
            <p className="mt-0.5 text-amber-800">{costos.mensajeEstado}</p>
          </div>
        </div>
      )}

      {/* Comparación automática contra LINEA_BASE §2 en jul-oct (sin corregir en silencio, §1.9) */}
      {catMat && catMat.diferenciaVsSec2Usd !== null && Math.abs(catMat.diferenciaVsSec2Usd) >= 1 && (
        <div className="bg-amber-50/80 border border-amber-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>Diferencia preliminar vs. Tablero (LINEA_BASE §2):</strong> fuente actual SIP{' '}
              <strong>{formatUSDVE(totalCatMat, filtros.mostrarDecimales)}</strong> frente a Línea Base §2{' '}
              <strong>{formatUSDVE(catMat.lineaBaseSec2Usd, filtros.mostrarDecimales)}</strong> (diferencia:{' '}
              <strong>{formatUSDVE(catMat.diferenciaVsSec2Usd, filtros.mostrarDecimales)}</strong>). Reportada sin corregir (§1.9).
            </span>
          </div>
        </div>
      )}

      {/* KPIs principales con doble clic al Explorador (§5, D13) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div
          onDoubleClick={() =>
            abrirEnExplorador({
              titulo: `Materiales Directos · ${costos?.periodoLabel || ''}`,
              monto: totalCatMat,
              incluirAjustes: false,
            })
          }
          title="Doble clic para abrir el Explorador de Detalle"
          className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs hover:border-blue-400 transition-colors cursor-pointer select-none"
        >
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
            Materiales Directos (Mes)
          </p>
          <p className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
            {formatUSDVE(totalCatMat, filtros.mostrarDecimales)}
          </p>
          <div className="flex items-center justify-between mt-2 text-xs">
            <span className="text-slate-500">
              Participación:{' '}
              <strong className="text-slate-700">
                {formatPorcentajeVE(catMat?.porcentajeParticipacion || 0, 1)}
              </strong>
            </span>
            {variacionInfo && (
              <span className={`inline-flex items-center gap-1 font-bold ${variacionInfo.colorClass}`}>
                {variacionInfo.direccion === 'sube' ? (
                  <TrendingUp className="w-3.5 h-3.5" />
                ) : variacionInfo.direccion === 'baja' ? (
                  <TrendingDown className="w-3.5 h-3.5" />
                ) : null}
                {variacionInfo.texto}
              </span>
            )}
          </div>
        </div>

        <div
          onDoubleClick={() =>
            abrirEnExplorador({
              titulo: `Materiales Directos + Línea Ajuste · ${costos?.periodoLabel || ''}`,
              monto: totalConAjuste,
              incluirAjustes: true,
            })
          }
          title="Doble clic para abrir con línea Ajuste (Normalización)"
          className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs hover:border-amber-400 transition-colors cursor-pointer select-none"
        >
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
            Línea Ajuste (Normalización · D13)
          </p>
          <p className="text-2xl font-black text-amber-700 mt-1 tabular-nums">
            {formatUSDVE(totalAjuste, filtros.mostrarDecimales)}
          </p>
          <p className="text-[11px] text-slate-500 mt-2">
            Total con Ajuste:{' '}
            <strong className="text-slate-800">
              {formatUSDVE(totalConAjuste, filtros.mostrarDecimales)}
            </strong>
          </p>
        </div>

        <div
          onDoubleClick={() => abrirEnExplorador()}
          className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs hover:border-blue-400 transition-colors cursor-pointer select-none"
        >
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
            Proyectos activos
          </p>
          <p className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
            {proyectosMat.length}
          </p>
          <p className="text-[11px] text-slate-500 mt-2 truncate">
            {proyectosMat[0]
              ? `Mayor: ${proyectosMat[0].cuentaAux} (${formatPorcentajeVE(
                  totalCatMat > 0 ? (proyectosMat[0].montoMat / totalCatMat) * 100 : 0,
                  1
                )})`
              : 'Sin proyectos con consumo'}
          </p>
        </div>

        <div
          onDoubleClick={() => abrirEnExplorador()}
          className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs hover:border-emerald-400 transition-colors cursor-pointer select-none"
        >
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
            Registros y Cuadre (§5)
          </p>
          <p className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
            {detalle?.registrosFuentePlanos.length || 0}
          </p>
          <p
            className={`text-[11px] font-semibold mt-2 ${
              detalle?.cuadra ? 'text-emerald-700' : 'text-red-700'
            }`}
          >
            {detalle?.cuadra
              ? 'Detalle cuadrado 100 % con origen'
              : `Diferencia: ${formatUSDVE(detalle?.diferenciaCuadreUsd || 0, true)}`}
          </p>
        </div>
      </div>

      {/* Evolución mensual cuando es acumulado o rango */}
      {costos && costos.serieMensual.length > 1 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide mb-3">
            Evolución Mensual · Materiales Directos (doble clic en mes para detalle)
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2 text-left font-bold">Concepto</th>
                  {costos.serieMensual.map((s) => (
                    <th key={s.mes} className="px-3 py-2 text-right font-bold">
                      {s.mesCorto}
                    </th>
                  ))}
                  <th className="px-3 py-2 text-right font-bold">Total Período</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr
                  onDoubleClick={() => abrirEnExplorador()}
                  className="hover:bg-blue-50/40 cursor-pointer"
                >
                  <td className="px-3 py-2 font-semibold text-slate-800">Materiales Directos</td>
                  {costos.serieMensual.map((s) => (
                    <td key={s.mes} className="px-3 py-2 text-right tabular-nums text-slate-800">
                      {s.sinDatos
                        ? PENDIENTE_DE_CARGA
                        : formatUSDVE(s.porCategoria['Materiales Directos'] || 0, filtros.mostrarDecimales)}
                    </td>
                  ))}
                  <td className="px-3 py-2 text-right tabular-nums font-bold text-[#020C54]">
                    {formatUSDVE(totalCatMat, filtros.mostrarDecimales)}
                  </td>
                </tr>
                <tr
                  onDoubleClick={() => abrirEnExplorador({ incluirAjustes: true })}
                  className="hover:bg-amber-50/40 cursor-pointer text-amber-800"
                >
                  <td className="px-3 py-2 font-semibold">Línea Ajuste (Normalización · D13)</td>
                  {costos.serieMensual.map((s) => (
                    <td key={s.mes} className="px-3 py-2 text-right tabular-nums">
                      {s.sinDatos ? '—' : formatUSDVE(s.ajusteUsd, filtros.mostrarDecimales)}
                    </td>
                  ))}
                  <td className="px-3 py-2 text-right tabular-nums font-bold">
                    {formatUSDVE(totalAjuste, filtros.mostrarDecimales)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tabla principal de Materiales Directos (Proyectos / Voces de gasto / Ítems de mayor a menor) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/60">
          <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 text-xs">
            {(
              [
                { id: 'proyectos', label: 'Por Proyecto' },
                { id: 'voces', label: 'Por Voz de gasto' },
                { id: 'items', label: 'Por Ítem' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setVistaLista(opt.id)}
                className={`px-3 py-1 rounded-md font-semibold cursor-pointer transition-colors ${
                  vistaLista === opt.id
                    ? 'bg-[#020C54] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filtrar proyecto en Materiales Directos"
              value={filtroProyectoLocal}
              onChange={(e) => setFiltroProyectoLocal(e.target.value)}
              className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 max-w-xs"
            >
              <option value="">Todos los proyectos ({proyectosMat.length})</option>
              {proyectosMat.map((p) => (
                <option key={p.cuentaAux} value={p.cuentaAux}>
                  {p.cuentaAux} · {p.nombreCorto}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar proyecto, voz o ítem..."
                className="h-8 pl-8 pr-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 w-56"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5 text-left font-bold">#</th>
                <th className="px-4 py-2.5 text-left font-bold">
                  {vistaLista === 'proyectos'
                    ? 'Proyecto / Cuenta Auxiliar'
                    : vistaLista === 'voces'
                    ? 'Voz de Gasto'
                    : 'Ítem / Descripción'}
                </th>
                <th className="px-4 py-2.5 text-right font-bold">Monto USD</th>
                <th className="px-4 py-2.5 text-right font-bold">% Categoría</th>
                <th className="px-4 py-2.5 text-right font-bold">Explorador</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filasFiltradas.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    Sin registros para los filtros seleccionados.
                  </td>
                </tr>
              )}
              {filasFiltradas.slice(0, 100).map((n, idx) => (
                <tr
                  key={n.id}
                  onDoubleClick={() =>
                    abrirEnExplorador({
                      titulo: n.titulo,
                      monto: n.totalUsd,
                      agruparPor: vistaLista === 'voces' ? 'voz_gasto' : vistaLista === 'items' ? 'item' : 'proyecto',
                      proyectoCuenta: vistaLista === 'proyectos' ? n.clave : undefined,
                    })
                  }
                  className="hover:bg-blue-50/50 cursor-pointer"
                  title="Doble clic para abrir en el Explorador de Detalle"
                >
                  <td className="px-4 py-2 text-slate-400 tabular-nums">{idx + 1}</td>
                  <td className="px-4 py-2 font-medium text-slate-900">
                    <div>{n.titulo}</div>
                    {n.subtitulo && n.subtitulo !== n.titulo && (
                      <div className="text-[11px] text-slate-400">{n.subtitulo}</div>
                    )}
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums font-bold text-slate-900">
                    {formatUSDVE(n.totalUsd, filtros.mostrarDecimales)}
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums text-slate-600">
                    {formatPorcentajeVE(n.porcentaje, 1)}
                  </td>
                  <td className="px-4 py-2 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        abrirEnExplorador({
                          titulo: n.titulo,
                          monto: n.totalUsd,
                          agruparPor: vistaLista === 'voces' ? 'voz_gasto' : vistaLista === 'items' ? 'item' : 'proyecto',
                          proyectoCuenta: vistaLista === 'proyectos' ? n.clave : undefined,
                        })
                      }
                      className="text-[11px] font-semibold text-[#020C54] hover:underline cursor-pointer"
                    >
                      Ver detalle
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-slate-100 border-t-2 border-slate-300 font-bold text-slate-900">
              <tr>
                <td className="px-4 py-2.5" colSpan={2}>
                  Total Materiales Directos (sin Normalización)
                </td>
                <td className="px-4 py-2.5 text-right tabular-nums text-[#020C54]">
                  {formatUSDVE(
                    filasFiltradas.reduce((s, n) => s + n.totalUsd, 0),
                    filtros.mostrarDecimales
                  )}
                </td>
                <td className="px-4 py-2.5 text-right tabular-nums">100,0 %</td>
                <td className="px-4 py-2.5 text-right text-[11px] font-medium text-slate-500">
                  {filasFiltradas.length} filas
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
};
