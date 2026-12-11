import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  ArrowDownUp,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Layers,
  Lock,
  Search,
  X,
} from 'lucide-react';
import { useFiltrosGlobales } from '../context/FiltrosGlobalesContext';
import { useExploradorDetalle } from '../context/ExploradorDetalleContext';
import {
  ExploradorNodoNivel1,
  ExploradorRegistroFuente,
  ExploradorResultado,
  NivelAgrupacionExplorador,
  filtrosGlobalesAParametros,
  getDetalleExplorador,
} from '../services/costosCentralService';
import {
  formatNumeroVE,
  formatPorcentajeVE,
  formatUSDVE,
} from '../utils/formato';

type SortField = 'titulo' | 'monto' | 'porcentaje' | `mes-${number}`;

export const ExploradorDetalle: React.FC = () => {
  const { filtros } = useFiltrosGlobales();
  const {
    estado,
    cerrarExplorador,
    actualizarOpciones,
    entrarARegistrosFuente,
    navegarAMiga,
  } = useExploradorDetalle();

  const [busqueda, setBusqueda] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resultado, setResultado] = useState<ExploradorResultado | null>(null);
  const [expandedN1, setExpandedN1] = useState<Set<string>>(new Set());
  const [expandedN2, setExpandedN2] = useState<Set<string>>(new Set());
  const [sortField, setSortField] = useState<SortField>('monto');
  const [sortAsc, setSortAsc] = useState(false);

  // Cargar datos cuando cambian los parámetros o filtros globales (conservando filtros de Etapa 1)
  useEffect(() => {
    if (!estado) return;
    let active = true;
    setLoading(true);
    setErrorMsg(null);

    const params = filtrosGlobalesAParametros(
      filtros,
      estado.clasificacionOverride
        ? { clasificacion: estado.clasificacionOverride }
        : undefined
    );
    getDetalleExplorador({
      filtros: params,
      categoria: estado.categoria,
      agruparPor: estado.agruparPor,
      incluirAjustes: estado.incluirAjustes,
      filtroProyectoCuenta: estado.filtroProyectoCuenta,
      busqueda,
      tituloOrigen: estado.tituloOrigen,
      montoOrigenEsperado: estado.montoOrigenEsperado,
    })
      .then((res) => {
        if (!active) return;
        setResultado(res);
        // Si hay un único proyecto/grupo, expandirlo por defecto para agilizar la lectura
        if (res.nodos.length === 1) {
          setExpandedN1(new Set([res.nodos[0].id]));
        }
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(err instanceof Error ? err.message : 'Error consultando el Explorador de Detalle');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    estado?.categoria,
    estado?.agruparPor,
    estado?.incluirAjustes,
    estado?.filtroProyectoCuenta,
    estado?.clasificacionOverride,
    estado?.montoOrigenEsperado,
    estado?.tituloOrigen,
    filtros,
    busqueda,
  ]);

  // Reset expansión al cerrar o cambiar agrupación
  useEffect(() => {
    setExpandedN1(new Set());
    setExpandedN2(new Set());
  }, [estado?.agruparPor, estado?.categoria]);

  // Lista única de proyectos disponibles para el selector interno
  const proyectosDisponibles = useMemo(() => {
    if (!resultado) return [];
    const map = new Map<string, string>();
    for (const r of resultado.registrosFuentePlanos) {
      if (!map.has(r.cuentaAux)) map.set(r.cuentaAux, r.proyectoNombre);
    }
    return Array.from(map.entries())
      .map(([cuenta, nombre]) => ({ cuenta, nombre }))
      .sort((a, b) => a.cuenta.localeCompare(b.cuenta));
  }, [resultado]);

  // Reordenamiento dinámico al hacer clic en encabezado (§5)
  const nodosOrdenados = useMemo<ExploradorNodoNivel1[]>(() => {
    if (!resultado) return [];
    const list = [...resultado.nodos];
    const dir = sortAsc ? 1 : -1;

    const getVal = (n: ExploradorNodoNivel1): number | string => {
      if (sortField === 'titulo') return n.titulo.toLowerCase();
      if (sortField === 'porcentaje') return n.porcentaje;
      if (sortField.startsWith('mes-')) {
        const m = Number(sortField.slice(4));
        return n.porMes[m] || 0;
      }
      return n.totalUsd;
    };

    list.sort((a, b) => {
      const va = getVal(a);
      const vb = getVal(b);
      if (typeof va === 'string' && typeof vb === 'string') return va.localeCompare(vb) * dir;
      return ((va as number) - (vb as number)) * dir;
    });

    return list;
  }, [resultado, sortField, sortAsc]);

  // Registros fuente filtrados para la vista de último nivel (§5)
  const registrosFuenteVista = useMemo<ExploradorRegistroFuente[]>(() => {
    if (!resultado || !estado?.vistaFuenteActiva) return [];
    const { nodoClave1, nodoClave2, itemClave } = estado.vistaFuenteActiva;
    const n1 = nodoClave1 ? resultado.nodos.find((x) => x.clave === nodoClave1) : undefined;
    const n2 = n1 && nodoClave2 ? n1.hijos.find((x) => x.clave === nodoClave2) : undefined;
    if (n2 && itemClave) {
      const it = n2.items.find((x) => x.id === itemClave);
      if (it) return it.registrosFuente;
    }
    if (n2) return n2.registrosFuente;
    if (n1) return n1.hijos.flatMap((h) => h.registrosFuente);
    return resultado.registrosFuentePlanos;
  }, [resultado, estado?.vistaFuenteActiva]);

  if (!estado) return null;

  const toggleSort = (field: SortField) => {
    if (sortField === field) setSortAsc((p) => !p);
    else {
      setSortField(field);
      setSortAsc(field === 'titulo');
    }
  };

  const toggleN1 = (id: string) => {
    setExpandedN1((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleN2 = (id: string) => {
    setExpandedN2((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const exportarExcel = () => {
    if (!resultado) return;
    const wb = XLSX.utils.book_new();

    // Hoja 1: Resumen jerárquico con columnas por mes
    const filasResumen: Array<Record<string, string | number>> = [];
    for (const n1 of nodosOrdenados) {
      const row1: Record<string, string | number> = {
        Nivel: '1 · Grupo',
        Descripción: n1.titulo,
        'Agrupación': estado.agruparPor,
      };
      for (const mc of resultado.mesesColumnas) {
        row1[mc.corto] = Math.round((n1.porMes[mc.mes] || 0) * 100) / 100;
      }
      row1['Total USD'] = n1.totalUsd;
      row1['% del Total'] = Math.round(n1.porcentaje * 10) / 10;
      filasResumen.push(row1);

      for (const n2 of n1.hijos) {
        const row2: Record<string, string | number> = {
          Nivel: '2 · Subgrupo',
          Descripción: `  ↳ ${n2.titulo}`,
          'Agrupación': n1.titulo,
        };
        for (const mc of resultado.mesesColumnas) {
          row2[mc.corto] = Math.round((n2.porMes[mc.mes] || 0) * 100) / 100;
        }
        row2['Total USD'] = n2.totalUsd;
        row2['% del Total'] = Math.round(n2.porcentaje * 10) / 10;
        filasResumen.push(row2);
      }
    }

    const ws1 = XLSX.utils.json_to_sheet(filasResumen);
    XLSX.utils.book_append_sheet(wb, ws1, 'Resumen Dinámico');

    // Hoja 2: Registros fuente
    const filasFuente = resultado.registrosFuentePlanos.map((r) => ({
      Fecha: r.fecha || '',
      Mes: r.mes,
      Documento: r.documento,
      Pedido_OC: r.pedido || '',
      Cuenta_Auxiliar: r.cuentaAux,
      Proyecto: r.proyectoNombre,
      Voz_Gasto: r.vozGasto,
      Codigo: r.codigo || '',
      Descripcion: r.descripcion,
      Unidad: r.unidad || '',
      Cantidad: r.cantidad ?? '',
      Precio_USD: r.precioUnitarioUsd ?? '',
      Total_USD: Math.round(r.totalUsd * 100) / 100,
      Tipo_Linea: r.tipoLinea,
      Origen: r.origen,
      Motivo: r.motivo || '',
    }));
    const ws2 = XLSX.utils.json_to_sheet(filasFuente);
    XLSX.utils.book_append_sheet(wb, ws2, 'Registros Fuente');

    const safeCat = estado.categoria.replace(/[^a-zA-Z0-9]+/g, '_');
    XLSX.writeFile(wb, `SIGMA_Explorador_${safeCat}_${filtros.anio}.xlsx`);
  };

  const showMesesCols = (resultado?.mesesColumnas.length || 0) > 1;
  const colSpanTotal = 3 + (showMesesCols ? resultado!.mesesColumnas.length : 0);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={`Explorador de Detalle · ${estado.categoria}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) cerrarExplorador();
      }}
    >
      <div className="bg-white w-full max-w-6xl h-full shadow-2xl flex flex-col border-l border-slate-200">
        {/* Cabecera fija */}
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/80 flex items-start justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-bold bg-[#020C54] text-white">
                <Layers className="w-3.5 h-3.5" />
                Explorador de Detalle
              </span>
              <span className="text-sm font-bold text-slate-900 truncate">
                {estado.tituloOrigen}
              </span>
              {resultado && (
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold border ${
                    resultado.estadoCierre === 'cerrado'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}
                >
                  {resultado.estadoCierre === 'cerrado' && <Lock className="w-3 h-3" />}
                  {resultado.etiquetaEstado}
                </span>
              )}
            </div>

            {/* Migas de pan (§5) */}
            <nav aria-label="Migas de pan" className="flex flex-wrap items-center gap-1 text-xs">
              {estado.migas.map((m, idx) => {
                const isLast = idx === estado.migas.length - 1;
                return (
                  <React.Fragment key={m.id}>
                    {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                    <button
                      type="button"
                      disabled={isLast || m.nivel === 'origen'}
                      onClick={() => navegarAMiga(m.id)}
                      className={`px-1.5 py-0.5 rounded transition-colors ${
                        isLast
                          ? 'font-bold text-[#020C54] bg-blue-50'
                          : m.nivel === 'origen'
                          ? 'text-slate-500 cursor-default'
                          : 'text-slate-600 hover:text-[#020C54] hover:bg-slate-200/70 cursor-pointer'
                      }`}
                    >
                      {m.etiqueta}
                    </button>
                  </React.Fragment>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={exportarExcel}
              disabled={!resultado || loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white shadow-2xs cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar Excel</span>
            </button>
            <button
              type="button"
              onClick={cerrarExplorador}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 cursor-pointer"
              aria-label="Cerrar Explorador"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Regla de cuadre + Barra de controles (§5) */}
        <div className="px-5 py-3 border-b border-slate-200 bg-white space-y-2.5">
          {resultado && !resultado.requiereSesionSupabase && (
            <div
              className={`rounded-xl px-3.5 py-2 border flex flex-wrap items-center justify-between gap-3 text-xs ${
                resultado.cuadra
                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-300 text-red-900'
              }`}
            >
              <div className="flex items-center gap-2">
                {resultado.cuadra ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                )}
                <span className="font-bold">
                  {resultado.cuadra ? 'Cuadre exacto con el origen' : 'Descuadre detectado vs. origen'}
                </span>
                <span className="text-slate-600">
                  Origen: <strong>{formatUSDVE(resultado.totalOrigenUsd, filtros.mostrarDecimales)}</strong>
                </span>
                <span className="text-slate-400">·</span>
                <span className="text-slate-600">
                  Suma del detalle: <strong>{formatUSDVE(resultado.sumaDetalleUsd, filtros.mostrarDecimales)}</strong>
                </span>
                {!resultado.cuadra && (
                  <span className="font-bold text-red-700">
                    (Diferencia: {formatUSDVE(resultado.diferenciaCuadreUsd, true)})
                  </span>
                )}
              </div>

              {resultado.totalAjusteDetalleUsd !== 0 && !estado.incluirAjustes && (
                <span className="text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                  Línea Ajuste (Normalización) aparte: {formatUSDVE(resultado.totalAjusteDetalleUsd, filtros.mostrarDecimales)}
                </span>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Agrupar por (§5) */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-600">Agrupar por:</span>
              <div className="inline-flex rounded-lg border border-slate-300 bg-slate-50 p-0.5 text-xs">
                {(
                  [
                    { id: 'proyecto', label: 'Proyecto' },
                    { id: 'voz_gasto', label: 'Voz de gasto' },
                    { id: 'item', label: 'Ítem' },
                  ] as Array<{ id: NivelAgrupacionExplorador; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => actualizarOpciones({ agruparPor: opt.id })}
                    className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition-colors ${
                      estado.agruparPor === opt.id
                        ? 'bg-[#020C54] text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Filtro de proyecto dentro del panel */}
            <select
              aria-label="Filtrar por proyecto"
              value={estado.filtroProyectoCuenta || ''}
              onChange={(e) =>
                actualizarOpciones({ filtroProyectoCuenta: e.target.value || undefined })
              }
              className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 max-w-xs"
            >
              <option value="">Todos los proyectos ({proyectosDisponibles.length})</option>
              {proyectosDisponibles.map((p) => (
                <option key={p.cuenta} value={p.cuenta}>
                  {p.cuenta} · {p.nombre}
                </option>
              ))}
            </select>

            {/* Buscador */}
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar proyecto, voz, código, ítem o documento..."
                className="w-full h-8 pl-8 pr-7 rounded-lg border border-slate-300 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#020C54]/20"
              />
              {busqueda && (
                <button
                  type="button"
                  onClick={() => setBusqueda('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Toggle Normalización / Línea Ajuste (D13) */}
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer select-none px-2 py-1 rounded-lg border border-slate-200 bg-slate-50">
              <input
                type="checkbox"
                checked={estado.incluirAjustes}
                onChange={(e) => actualizarOpciones({ incluirAjustes: e.target.checked })}
                className="rounded border-slate-300 text-[#020C54]"
              />
              <span>Incluir línea Ajuste (D13)</span>
            </label>
          </div>
        </div>

        {/* Contenido principal */}
        <div className="flex-1 overflow-auto p-5 bg-slate-50/40">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 text-slate-500 gap-2">
              <div className="w-8 h-8 rounded-full border-2 border-blue-200 border-t-[#020C54] animate-spin" />
              <p className="text-xs font-semibold">Cargando desglose del servicio central...</p>
            </div>
          ) : errorMsg ? (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-xs text-red-800">
              {errorMsg}
            </div>
          ) : resultado?.requiereSesionSupabase ? (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 text-sm text-amber-900 space-y-1">
              <p className="font-bold">Sesión de Supabase requerida</p>
              <p className="text-xs">{resultado.mensajeEstado}</p>
            </div>
          ) : estado.vistaFuenteActiva ? (
            /* Vista de último nivel: Registros fuente (§5) */
            <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 font-bold text-slate-800">
                  <FileSpreadsheet className="w-4 h-4 text-[#020C54]" />
                  <span>
                    Registros fuente ({registrosFuenteVista.length}) · {estado.vistaFuenteActiva.titulo}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => navegarAMiga('cat-raiz')}
                  className="text-[#020C54] font-semibold hover:underline cursor-pointer"
                >
                  ← Volver a la tabla dinámica
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2 text-left font-bold">Fecha</th>
                      <th className="px-3 py-2 text-left font-bold">Documento</th>
                      <th className="px-3 py-2 text-left font-bold">Proyecto</th>
                      <th className="px-3 py-2 text-left font-bold">Voz / Concepto</th>
                      <th className="px-3 py-2 text-left font-bold">Código / Descripción</th>
                      <th className="px-3 py-2 text-right font-bold">Cant.</th>
                      <th className="px-3 py-2 text-right font-bold">P. Unit.</th>
                      <th className="px-3 py-2 text-right font-bold">Total USD</th>
                      <th className="px-3 py-2 text-left font-bold">Tipo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {registrosFuenteVista.slice(0, 500).map((r) => (
                      <tr key={r.id} className="hover:bg-blue-50/40">
                        <td className="px-3 py-2 whitespace-nowrap text-slate-600">{r.fecha || '—'}</td>
                        <td className="px-3 py-2 whitespace-nowrap font-mono font-semibold text-slate-800">
                          {r.documento}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-slate-700">{r.cuentaAux}</td>
                        <td className="px-3 py-2 text-slate-700">{r.vozGasto}</td>
                        <td className="px-3 py-2 text-slate-800 max-w-md">
                          {r.codigo && (
                            <span className="font-mono text-[11px] text-slate-500 mr-1.5">
                              [{r.codigo}]
                            </span>
                          )}
                          <span>{r.descripcion}</span>
                          {r.motivo && (
                            <p className="text-[11px] text-slate-400 truncate max-w-md" title={r.motivo}>
                              {r.motivo}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-700">
                          {r.cantidad !== null ? `${formatNumeroVE(r.cantidad, 2, 0)} ${r.unidad || ''}` : '—'}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-700">
                          {r.precioUnitarioUsd !== null ? formatUSDVE(r.precioUnitarioUsd, true) : '—'}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums font-bold text-slate-900">
                          {formatUSDVE(r.totalUsd, filtros.mostrarDecimales)}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              r.tipoLinea === 'Ajuste'
                                ? 'bg-amber-100 text-amber-800'
                                : r.tipoLinea === 'Ajuste de conciliación'
                                ? 'bg-indigo-100 text-indigo-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {r.tipoLinea}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {registrosFuenteVista.length > 500 && (
                  <p className="p-3 text-[11px] text-slate-500 bg-slate-50 border-t border-slate-200">
                    Mostrando los primeros 500 registros de mayor monto de {registrosFuenteVista.length}. Usa Exportar Excel para descargar todos.
                  </p>
                )}
              </div>
            </div>
          ) : (
            /* Tabla dinámica multinivel (§5) */
            <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
              <div className="px-4 py-2 bg-slate-50/70 border-b border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
                <span>
                  Haz clic en ▸ para expandir niveles · <strong>Doble clic</strong> en un ítem o subgrupo para ver los registros fuente (vales / OC / nómina).
                </span>
                <span>{nodosOrdenados.length} grupos</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2.5 text-left font-bold">
                        <button
                          type="button"
                          onClick={() => toggleSort('titulo')}
                          className="inline-flex items-center gap-1 hover:text-[#020C54] cursor-pointer"
                        >
                          <span>Descripción</span>
                          <ArrowDownUp className="w-3 h-3" />
                        </button>
                      </th>
                      {showMesesCols &&
                        resultado?.mesesColumnas.map((mc) => (
                          <th key={mc.mes} className="px-3 py-2.5 text-right font-bold whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => toggleSort(`mes-${mc.mes}`)}
                              className="inline-flex items-center gap-1 hover:text-[#020C54] cursor-pointer"
                            >
                              <span>{mc.corto}</span>
                            </button>
                          </th>
                        ))}
                      <th className="px-3 py-2.5 text-right font-bold whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => toggleSort('monto')}
                          className="inline-flex items-center gap-1 hover:text-[#020C54] cursor-pointer"
                        >
                          <span>Monto USD</span>
                          <ArrowDownUp className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="px-3 py-2.5 text-right font-bold whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => toggleSort('porcentaje')}
                          className="inline-flex items-center gap-1 hover:text-[#020C54] cursor-pointer"
                        >
                          <span>% Total</span>
                        </button>
                      </th>
                      <th className="px-3 py-2.5 text-right font-bold whitespace-nowrap">Fuente</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {nodosOrdenados.length === 0 && (
                      <tr>
                        <td colSpan={colSpanTotal} className="px-4 py-10 text-center text-slate-500">
                          No hay registros para la combinación de filtros actual.
                        </td>
                      </tr>
                    )}

                    {nodosOrdenados.map((n1) => {
                      const open1 = expandedN1.has(n1.id);
                      return (
                        <React.Fragment key={n1.id}>
                          {/* Nivel 1 */}
                          <tr
                            onDoubleClick={() =>
                              entrarARegistrosFuente({
                                titulo: n1.titulo,
                                nodoClave1: n1.clave,
                              })
                            }
                            className="hover:bg-blue-50/50 bg-white font-semibold text-slate-900 cursor-pointer"
                          >
                            <td className="px-3 py-2">
                              <button
                                type="button"
                                onClick={() => toggleN1(n1.id)}
                                className="inline-flex items-center gap-1.5 text-left hover:text-[#020C54] cursor-pointer"
                              >
                                {open1 ? (
                                  <ChevronDown className="w-4 h-4 text-[#020C54] shrink-0" />
                                ) : (
                                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                                )}
                                <span>{n1.titulo}</span>
                              </button>
                            </td>
                            {showMesesCols &&
                              resultado?.mesesColumnas.map((mc) => (
                                <td key={mc.mes} className="px-3 py-2 text-right tabular-nums text-slate-700 font-normal">
                                  {formatUSDVE(n1.porMes[mc.mes] || 0, filtros.mostrarDecimales)}
                                </td>
                              ))}
                            <td className="px-3 py-2 text-right tabular-nums font-bold">
                              {formatUSDVE(n1.totalUsd, filtros.mostrarDecimales)}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums text-slate-600">
                              {formatPorcentajeVE(n1.porcentaje, 1)}
                            </td>
                            <td className="px-3 py-2 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  entrarARegistrosFuente({
                                    titulo: n1.titulo,
                                    nodoClave1: n1.clave,
                                  })
                                }
                                className="text-[11px] font-semibold text-[#020C54] hover:underline cursor-pointer"
                              >
                                Ver docs
                              </button>
                            </td>
                          </tr>

                          {/* Nivel 2 */}
                          {open1 &&
                            n1.hijos.map((n2) => {
                              const open2 = expandedN2.has(n2.id);
                              return (
                                <React.Fragment key={n2.id}>
                                  <tr
                                    onDoubleClick={() =>
                                      entrarARegistrosFuente({
                                        titulo: `${n1.clave} · ${n2.titulo}`,
                                        nodoClave1: n1.clave,
                                        nodoClave2: n2.clave,
                                      })
                                    }
                                    className="bg-slate-50/70 hover:bg-blue-50/40 text-slate-800 cursor-pointer"
                                  >
                                    <td className="px-3 py-1.5 pl-8">
                                      <button
                                        type="button"
                                        onClick={() => toggleN2(n2.id)}
                                        className="inline-flex items-center gap-1.5 text-left font-medium hover:text-[#020C54] cursor-pointer"
                                      >
                                        {open2 ? (
                                          <ChevronDown className="w-3.5 h-3.5 text-[#020C54] shrink-0" />
                                        ) : (
                                          <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                        )}
                                        <span>{n2.titulo}</span>
                                      </button>
                                    </td>
                                    {showMesesCols &&
                                      resultado?.mesesColumnas.map((mc) => (
                                        <td key={mc.mes} className="px-3 py-1.5 text-right tabular-nums text-slate-600">
                                          {formatUSDVE(n2.porMes[mc.mes] || 0, filtros.mostrarDecimales)}
                                        </td>
                                      ))}
                                    <td className="px-3 py-1.5 text-right tabular-nums font-semibold">
                                      {formatUSDVE(n2.totalUsd, filtros.mostrarDecimales)}
                                    </td>
                                    <td className="px-3 py-1.5 text-right tabular-nums text-slate-500">
                                      {formatPorcentajeVE(n2.porcentaje, 1)}
                                    </td>
                                    <td className="px-3 py-1.5 text-right">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          entrarARegistrosFuente({
                                            titulo: `${n1.clave} · ${n2.titulo}`,
                                            nodoClave1: n1.clave,
                                            nodoClave2: n2.clave,
                                          })
                                        }
                                        className="text-[11px] font-medium text-[#020C54] hover:underline cursor-pointer"
                                      >
                                        {n2.registrosFuente.length} reg.
                                      </button>
                                    </td>
                                  </tr>

                                  {/* Nivel 3 (Ítems) */}
                                  {open2 &&
                                    n2.items.map((it) => (
                                      <tr
                                        key={it.id}
                                        onDoubleClick={() =>
                                          entrarARegistrosFuente({
                                            titulo: it.descripcion,
                                            nodoClave1: n1.clave,
                                            nodoClave2: n2.clave,
                                            itemClave: it.id,
                                          })
                                        }
                                        className="bg-white hover:bg-amber-50/40 text-slate-700 cursor-pointer"
                                        title="Doble clic para ver registros fuente (vales / OC)"
                                      >
                                        <td className="px-3 py-1.5 pl-14">
                                          <div className="flex flex-col">
                                            <span>
                                              {it.codigo && (
                                                <span className="font-mono text-[11px] text-slate-400 mr-1.5">
                                                  {it.codigo}
                                                </span>
                                              )}
                                              {it.descripcion}
                                            </span>
                                            {it.cantidad !== null && (
                                              <span className="text-[11px] text-slate-400">
                                                {formatNumeroVE(it.cantidad, 2, 0)} {it.unidad || ''}
                                                {it.precioUnitarioUsd !== null
                                                  ? ` × ${formatUSDVE(it.precioUnitarioUsd, true)}`
                                                  : ''}
                                              </span>
                                            )}
                                          </div>
                                        </td>
                                        {showMesesCols &&
                                          resultado?.mesesColumnas.map((mc) => (
                                            <td key={mc.mes} className="px-3 py-1.5 text-right tabular-nums text-slate-500">
                                              {formatUSDVE(it.porMes[mc.mes] || 0, filtros.mostrarDecimales)}
                                            </td>
                                          ))}
                                        <td className="px-3 py-1.5 text-right tabular-nums font-medium text-slate-900">
                                          {formatUSDVE(it.totalUsd, filtros.mostrarDecimales)}
                                        </td>
                                        <td className="px-3 py-1.5 text-right tabular-nums text-slate-400">
                                          —
                                        </td>
                                        <td className="px-3 py-1.5 text-right">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              entrarARegistrosFuente({
                                                titulo: it.descripcion,
                                                nodoClave1: n1.clave,
                                                nodoClave2: n2.clave,
                                                itemClave: it.id,
                                              })
                                            }
                                            className="text-[11px] text-blue-700 hover:underline cursor-pointer"
                                          >
                                            {it.registrosCount} vale{it.registrosCount === 1 ? '' : 's'}
                                          </button>
                                        </td>
                                      </tr>
                                    ))}
                                </React.Fragment>
                              );
                            })}
                        </React.Fragment>
                      );
                    })}
                  </tbody>

                  {/* Fila Total y Línea Ajuste (D13, §5) */}
                  {resultado && (
                    <tfoot className="border-t-2 border-slate-300 bg-slate-100 font-bold text-slate-900">
                      <tr>
                        <td className="px-3 py-2.5">
                          Total {estado.incluirAjustes ? '(incluye Ajuste)' : 'mes'}
                        </td>
                        {showMesesCols &&
                          resultado.mesesColumnas.map((mc) => {
                            const sumMes = nodosOrdenados.reduce(
                              (acc, n) => acc + (n.porMes[mc.mes] || 0),
                              0
                            );
                            return (
                              <td key={mc.mes} className="px-3 py-2.5 text-right tabular-nums">
                                {formatUSDVE(sumMes, filtros.mostrarDecimales)}
                              </td>
                            );
                          })}
                        <td className="px-3 py-2.5 text-right tabular-nums text-[#020C54]">
                          {formatUSDVE(
                            nodosOrdenados.reduce((acc, n) => acc + n.totalUsd, 0),
                            filtros.mostrarDecimales
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">100,0 %</td>
                        <td className="px-3 py-2.5 text-right text-[11px] font-medium text-slate-500">
                          {resultado.registrosFuentePlanos.length} reg.
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
